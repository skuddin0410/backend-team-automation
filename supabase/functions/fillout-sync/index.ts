// fillout-sync: pulls new Fillout podcast-form submissions for every active brand
// and turns each one into an episode at stage "form_received".
// Runs daily at 09:00 IST (03:30 UTC) via pg_cron, or from the admin panel's "Sync now".
// Secrets needed (set in Supabase > Edge Functions > Secrets, never in git):
//   FILLOUT_API_KEY
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Q = { id: string; name: string; type: string; value: unknown };
type Sub = { submissionId: string; submissionTime: string; questions: Q[] };

const str = (v: unknown) => (v == null ? "" : typeof v === "string" ? v.trim() : JSON.stringify(v));
const pick = (qs: Q[], re: RegExp) => str(qs.find((q) => re.test(q.name))?.value);

// Guests 1-4: looks for "Guest 2 name", "Second guest name" etc.; falls back to the main name field.
function guestsFrom(qs: Q[]) {
  const out: { position: number; name: string; email: string; job_title: string; linkedin: string }[] = [];
  const ord = ["", "2|second", "3|third", "4|fourth"];
  ord.forEach((o, i) => {
    const pre = o ? `(${o})` : "";
    const name = o
      ? pick(qs, new RegExp(`(guest\\s*${pre}|${pre}\\s*guest).*name`, "i"))
      : pick(qs, /^(full\s*)?name|guest.*name|your name/i);
    if (!name) return;
    out.push({
      position: i + 1,
      name,
      email: o ? pick(qs, new RegExp(`${pre}.*email`, "i")) : pick(qs, /e-?mail/i),
      job_title: o ? pick(qs, new RegExp(`${pre}.*(title|designation|role)`, "i")) : pick(qs, /title|designation|role/i),
      linkedin: o ? pick(qs, new RegExp(`${pre}.*linkedin`, "i")) : pick(qs, /linkedin/i),
    });
  });
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const apiKey = Deno.env.get("FILLOUT_API_KEY");
  const db = createClient(url, service);

  // Caller must be an admin (panel) or the cron job (service key).
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (token !== service) {
    const { data: u } = await db.auth.getUser(token);
    if (!u?.user) return json({ error: "not signed in" }, 401);
    const { data: a } = await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle();
    if (!a) return json({ error: "admins only" }, 403);
  }
  if (!apiKey) return json({ error: "FILLOUT_API_KEY secret is not set" }, 400);

  const { data: brands, error } = await db.from("brands").select("id,name,fillout_form_id").eq("active", true);
  if (error) return json({ error: error.message }, 500);

  const report: Record<string, number | string> = {};
  for (const b of brands ?? []) {
    if (!b.fillout_form_id) { report[b.name] = "no Fillout form id"; continue; }
    const { data: last } = await db.from("fillout_submissions").select("received_at")
      .eq("brand_id", b.id).order("received_at", { ascending: false }).limit(1).maybeSingle();
    const after = last ? new Date(new Date(last.received_at).getTime() - 3 * 864e5).toISOString() : "";
    let page = 0, added = 0, total = 1;
    while (page * 150 < total) {
      const qs = new URLSearchParams({ limit: "150", offset: String(page * 150), sort: "asc" });
      if (after) qs.set("afterDate", after);
      const r = await fetch(`https://api.fillout.com/v1/api/forms/${b.fillout_form_id}/submissions?${qs}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!r.ok) { report[b.name] = `Fillout error ${r.status}`; break; }
      const body = await r.json() as { responses: Sub[]; totalResponses: number };
      total = body.totalResponses ?? 0;
      for (const s of body.responses ?? []) {
        const { data: seen } = await db.from("fillout_submissions").select("id").eq("submission_id", s.submissionId).maybeSingle();
        if (seen) continue;
        const guests = guestsFrom(s.questions);
        const company = pick(s.questions, /company|business|organi[sz]ation/i);
        const { data: ep, error: e1 } = await db.from("episodes").insert({
          brand_id: b.id, company, stage: "form_received",
          title: guests.map((g) => g.name).join(", ") || company || "New guest",
          fillout_submission_id: s.submissionId,
        }).select("id").single();
        if (e1) { report[b.name] = e1.message; continue; }
        if (guests.length) await db.from("guests").insert(guests.map((g) => ({ ...g, episode_id: ep.id })));
        await db.from("fillout_submissions").insert({
          brand_id: b.id, submission_id: s.submissionId, payload: s, episode_id: ep.id,
          received_at: s.submissionTime,
        });
        await db.from("activity").insert({ episode_id: ep.id, message: `Fillout form received (${b.name})` });
        added++;
      }
      page++;
    }
    if (!(b.name in report)) report[b.name] = added;
  }
  return json({ ok: true, added: report });
});
