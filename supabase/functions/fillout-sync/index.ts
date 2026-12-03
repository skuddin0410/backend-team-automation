// fillout-sync — backup copy of Fillout podcast-form submissions into public.submissions.
// New forms normally arrive instantly through fillout-webhook; this catches anything missed.
// Runs daily at 09:00 IST (pg_cron) and from the CRM's Refresh button.
// POST {"action":"register"} (admins only) points every form's Fillout webhook at fillout-webhook.
// Needs the secret FILLOUT_API_KEY (Supabase → Edge Functions → Secrets). Returns counts only.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { toRow, type Sub } from "../_shared/parse.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const API = "https://api.fillout.com/v1/api";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

  const apiKey = Deno.env.get("FILLOUT_API_KEY");
  if (!apiKey) return json({ error: "FILLOUT_API_KEY secret is not set yet" }, 400);
  const base = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const fillout = (path: string, init?: RequestInit) =>
    fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" } });

  // Points one form's Fillout webhook at fillout-webhook (replacing any older one).
  const hook = async (f: { id: string; brand: string; webhook_id: string | null }) => {
    const { data: secret } = await db.from("app_secrets").select("value").eq("key", "fillout_webhook_token").single();
    if (f.webhook_id) await fillout("/webhook/delete", { method: "POST", body: JSON.stringify({ webhookId: Number(f.webhook_id) || f.webhook_id }) });
    const r = await fillout("/webhook/create", {
      method: "POST",
      body: JSON.stringify({ formId: f.id, url: `${base}/functions/v1/fillout-webhook?token=${secret!.value}&form=${f.id}` }),
    });
    const b = await r.json().catch(() => ({}));
    if (r.ok && b.id != null) { await db.from("forms").update({ webhook_id: String(b.id) }).eq("id", f.id); return "instant on"; }
    return `error ${r.status}: ${JSON.stringify(b).slice(0, 150)}`;
  };

  let action = "sync";
  try { action = (await req.json())?.action ?? "sync"; } catch { /* empty body = sync */ }

  // ---- register instant webhooks (admins only) ----
  if (action === "register") {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(token);
    const { data: a } = u?.user ? await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle() : { data: null };
    if (!a) return json({ error: "admins only" }, 403);
    const { data: forms } = await db.from("forms").select("*").eq("active", true);
    const out: Record<string, string> = {};
    for (const f of forms ?? []) out[f.brand] = await hook(f);
    return json({ ok: true, webhooks: out });
  }

  // ---- catch-up sync ----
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
        const r = await fillout(`/forms/${f.id}/submissions?${qs}`);
        if (!r.ok) throw new Error(`Fillout ${r.status}: ${(await r.text()).slice(0, 200)}`);
        const rows = ((await r.json()) as { responses: Sub[] }).responses?.map((s) => toRow(s, f)) ?? [];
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
  // Switch on instant delivery for any form that doesn't have it yet
  for (const f of (forms ?? []).filter((x) => !x.webhook_id)) result[`${f.brand} webhook`] = await hook(f);
  if (run) await db.from("sync_runs").update({ finished_at: new Date().toISOString(), result }).eq("id", run.id);
  return json({ ok: true, copied: result });
});
