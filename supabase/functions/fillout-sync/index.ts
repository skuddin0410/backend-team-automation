// fillout-sync — copies Fillout podcast-form submissions into public.submissions.
// First run copies the full history; later runs only fetch the last few days.
// Triggered daily at 09:00 IST by pg_cron, and by "Sync now" in the admin panel.
// Needs the secret FILLOUT_API_KEY (Supabase → Edge Functions → Secrets). Returns counts only.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
type Q = { id: string; name: string; type: string; value: unknown };
type Sub = { submissionId: string; submissionTime: string; questions: Q[] };
type Guest = { name: string; title: string; phone: string; bio: unknown; headshot: unknown };

const text = (v: unknown) => (v == null ? "" : typeof v === "string" ? v.trim() : String(v));
const clean = (n: string) => n.replace(/Note:.*$/s, "").trim();

// Reads the form in order. "Podcast Guest N: ..." starts guest N; the Title/Phone
// questions that follow belong to that guest.
function parse(qs: Q[]) {
  const row: Record<string, string> = {};
  const guests: Guest[] = [];
  let g: Guest | null = null;
  const titles: string[] = []; // "Designation/Title", "Designation/Title (1)"… in form order = guest 1, 2…
  const answers = qs
    .filter((q) => q.type !== "Captcha")
    .map((q) => ({ q: clean(q.name), type: q.type, value: q.value ?? null }));
  for (const q of qs) {
    const n = clean(q.name), v = q.value;
    const gm = n.match(/guest\s*(\d)\s*:?\s*(.*)$/i);
    if (gm) {
      const idx = +gm[1] - 1, part = gm[2].toLowerCase();
      if (/name/.test(part) && text(v) && !/^(n\/?a|none|nil|no|-+|\.+)$/i.test(text(v))) { g = guests[idx] = { name: text(v), title: "", phone: "", bio: null, headshot: null }; }
      else if (guests[idx]) { g = guests[idx]; if (/bio/.test(part)) g.bio = v ?? null; if (/headshot|photo/.test(part)) g.headshot = v ?? null; }
      continue;
    }
    if (/^designation|^title\b|job title/i.test(n)) { titles.push(text(v)); continue; }
    if (/^phone/i.test(n) && g && !g.phone && /\(\d\)/.test(n)) { g.phone = text(v); continue; }
    if (/^business name|company name|organi[sz]ation name/i.test(n) && !row.business_name) row.business_name = text(v);
    else if (/founder/i.test(n) && !row.founder_name) row.founder_name = text(v);
    else if (/e-?mail/i.test(n) && !row.email) row.email = text(v);
    else if (/^phone/i.test(n) && !row.phone) row.phone = text(v);
    else if (/website/i.test(n) && !row.website) row.website = text(v);
    else if (/province|state/i.test(n) && !row.province) row.province = text(v);
    else if (/employees/i.test(n) && !row.employees) row.employees = text(v);
  }
  guests.forEach((x, i) => { if (x && !x.title) x.title = titles[i] || ""; });
  return { ...row, guests: guests.filter(Boolean), answers };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

  const apiKey = Deno.env.get("FILLOUT_API_KEY");
  if (!apiKey) return json({ error: "FILLOUT_API_KEY secret is not set yet" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: run } = await db.from("sync_runs").insert({}).select("id").single();
  const { data: forms, error } = await db.from("forms").select("*").eq("active", true);
  if (error) return json({ error: error.message }, 500);

  const result: Record<string, unknown> = {};
  for (const f of forms ?? []) {
    try {
      const after = f.last_synced_at ? new Date(new Date(f.last_synced_at).getTime() - 2 * 864e5).toISOString() : "";
      let offset = 0, copied = 0;
      const startedAt = new Date().toISOString();
      for (;;) {
        const qs = new URLSearchParams({ limit: "150", offset: String(offset), sort: "asc" });
        if (after) qs.set("afterDate", after);
        const r = await fetch(`https://api.fillout.com/v1/api/forms/${f.id}/submissions?${qs}`, {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!r.ok) throw new Error(`Fillout ${r.status}: ${(await r.text()).slice(0, 200)}`);
        const body = await r.json() as { responses: Sub[] };
        const rows = (body.responses ?? []).map((s) => ({
          id: s.submissionId, form_id: f.id, brand: f.brand, submitted_at: s.submissionTime,
          synced_at: new Date().toISOString(), ...parse(s.questions ?? []),
        }));
        if (rows.length) {
          const { error: e } = await db.from("submissions").upsert(rows, { onConflict: "id" });
          if (e) throw new Error(e.message);
        }
        copied += rows.length;
        offset += 150;
        if (rows.length < 150) break; // last page
      }
      await db.from("forms").update({ last_synced_at: startedAt }).eq("id", f.id);
      result[f.brand] = copied;
    } catch (e) {
      result[f.brand] = `error: ${(e as Error).message}`;
    }
  }
  if (run) await db.from("sync_runs").update({ finished_at: new Date().toISOString(), result }).eq("id", run.id);
  return json({ ok: true, copied: result });
});
