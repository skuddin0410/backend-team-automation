// import-docs — loads existing podcast docs (from Rubeena's sheet) into public.podcast_docs.
// POST /functions/v1/import-docs?token=<fillout_webhook_token>
// body: [{ submission_id, guest_name, company, brand, kind: "sk_main"|"host"|"guest", url, body }]
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: secret } = await db.from("app_secrets").select("value").eq("key", "fillout_webhook_token").single();
  if (!secret || new URL(req.url).searchParams.get("token") !== secret.value) return res({ error: "forbidden" }, 403);
  const rows = (await req.json()) as Record<string, string>[];
  const clean = rows.filter((r) => r.guest_name && ["sk_main", "host", "guest"].includes(r.kind))
    .map((r) => ({ submission_id: r.submission_id || null, guest_name: r.guest_name, company: r.company, brand: r.brand, kind: r.kind, url: r.url, body: r.body, source: "sheet" }));
  // replace earlier imports of the same doc
  for (const r of clean) await db.from("podcast_docs").delete().eq("url", r.url).eq("source", "sheet");
  const { error } = await db.from("podcast_docs").insert(clean);
  return error ? res({ error: error.message }, 500) : res({ ok: true, imported: clean.length });
});
