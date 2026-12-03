// fillout-webhook — Fillout calls this the moment a podcast form is submitted.
// URL: /functions/v1/fillout-webhook?token=<secret>&form=<fillout form id>
// The token lives in public.app_secrets (service role only). No JWT: Fillout can't send one.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { toRow, type Sub } from "../_shared/parse.ts";

Deno.serve(async (req) => {
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return res({ error: "POST only" }, 405);

  const url = new URL(req.url);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: secret } = await db.from("app_secrets").select("value").eq("key", "fillout_webhook_token").single();
  if (!secret || url.searchParams.get("token") !== secret.value) return res({ error: "forbidden" }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return res({ error: "bad json" }, 400); }
  const sub = ((body.submission as Sub) ?? (body as unknown as Sub));
  const formId = String(body.formId ?? url.searchParams.get("form") ?? "");
  if (!sub?.submissionId || !formId) return res({ error: "no submission" }, 400);

  const { data: form } = await db.from("forms").select("id,brand").eq("id", formId).maybeSingle();
  if (!form) return res({ error: "unknown form" }, 404);

  const { error } = await db.from("submissions").upsert(toRow(sub, form), { onConflict: "id" });
  if (error) return res({ error: error.message }, 500);
  return res({ ok: true });
});
