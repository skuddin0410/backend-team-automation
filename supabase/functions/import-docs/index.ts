// import-docs — loads podcast docs from Rubeena's "Podcast Questions" sheet into public.podcast_docs.
// POST /functions/v1/import-docs?token=<fillout_webhook_token>
// body: [{ sheet_row, guest_name, company, kind: "sk_main"|"host"|"guest", url, body, series, lead_by, submission_id? }]
// Rows without submission_id are matched to a podcast submission by company, guest name or email.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type" };
type Sub = { id: string; brand: string; business_name: string; email: string; guests: { name: string }[] };
let cache: { at: number; subs: Sub[]; idx: Map<string, Sub> } | null = null;
const norm = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9@.]+/g, "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: secret } = await db.from("app_secrets").select("value").eq("key", "fillout_webhook_token").single();
  if (!secret || new URL(req.url).searchParams.get("token") !== secret.value) return res({ error: "forbidden" }, 403);
  const rows = (await req.json()) as Record<string, string>[];

  // podcast submissions index for matching (kept warm for 10 minutes between calls)
  if (!cache || Date.now() - cache.at > 600_000) {
    const subs: Sub[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await db.from("submissions").select("id,brand,business_name,email,guests").eq("category", "podcast").range(from, from + 999);
      subs.push(...(data ?? [])); if (!data || data.length < 1000) break;
    }
    const idx = new Map<string, Sub>();
    for (const s of subs) for (const k of [s.business_name, s.email, ...(s.guests || []).map((g) => g.name)]) { const n = norm(k); if (n.length >= 4 && !idx.has(n)) idx.set(n, s); }
    cache = { at: Date.now(), subs, idx };
  }
  const { subs, idx } = cache;
  const find = (r: Record<string, string>) => {
    for (const k of [r.company, r.guest_name, ...(r.guest_name || "").split(/&| and |,/)]) { const n = norm(k); if (n.length >= 4 && idx.get(n)) return idx.get(n)!; }
    return null;
  };

  const clean = rows.filter((r) => r.guest_name && ["sk_main", "host", "guest"].includes(r.kind) && (r.body || "").trim().length > 40).map((r) => {
    const m = r.submission_id ? subs.find((s) => s.id === r.submission_id) ?? null : find(r);
    return { submission_id: m?.id ?? null, guest_name: r.guest_name, company: r.company, brand: m?.brand ?? r.brand ?? null, kind: r.kind, url: r.url, body: r.body,
      source: "sheet", sheet_row: r.sheet_row ? Number(r.sheet_row) : null, series: r.series || null, lead_by: r.lead_by || null };
  });
  if (clean.length) await db.from("podcast_docs").delete().in("url", clean.map((r) => r.url)).eq("source", "sheet");
  const { error } = clean.length ? await db.from("podcast_docs").insert(clean) : { error: null };
  return error ? res({ error: error.message }, 500) : res({ ok: true, imported: clean.length, matched: clean.filter((c) => c.submission_id).length });
});
