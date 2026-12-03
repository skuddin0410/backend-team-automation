// fillout-sync — keeps the CRM in step with Fillout.
//  1. Catalogue: finds every Fillout form and files new ones under a brand + type (classify.ts).
//  2. Catch-up: copies submissions of active forms (full history the first time, then recent days).
//  3. Instant: switches on the Fillout webhook (→ fillout-webhook) for active forms that lack one.
// Works within a time budget and continues on the next run, so big first imports take a few runs.
// Runs daily at 09:00 IST (pg_cron) and from the CRM's Refresh button. Returns counts only.
// Needs the secret FILLOUT_API_KEY (Supabase → Edge Functions → Secrets).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { toRow, type Sub } from "../_shared/parse.ts";
import { classify } from "../_shared/classify.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const API = "https://api.fillout.com/v1/api";
const BUDGET_MS = 110_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (b: unknown, s = 200) =>
    new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const t0 = Date.now(), left = () => BUDGET_MS - (Date.now() - t0);

  const apiKey = Deno.env.get("FILLOUT_API_KEY");
  if (!apiKey) return json({ error: "FILLOUT_API_KEY secret is not set yet" }, 400);
  const base = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Fillout call with a gentle pace and retry on "too many requests"
  const fillout = async (path: string, init?: RequestInit): Promise<Response> => {
    for (let i = 0; ; i++) {
      const r = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" } });
      if (r.status !== 429 || i >= 4) { await sleep(150); return r; }
      await sleep(1500 * (i + 1));
    }
  };
  const hook = async (f: { id: string; webhook_id: string | null }) => {
    const { data: secret } = await db.from("app_secrets").select("value").eq("key", "fillout_webhook_token").single();
    if (f.webhook_id) await fillout("/webhook/delete", { method: "POST", body: JSON.stringify({ webhookId: Number(f.webhook_id) || f.webhook_id }) });
    const r = await fillout("/webhook/create", {
      method: "POST",
      body: JSON.stringify({ formId: f.id, url: `${base}/functions/v1/fillout-webhook?token=${secret!.value}&form=${f.id}` }),
    });
    const b = await r.json().catch(() => ({}));
    if (r.ok && b.id != null) { await db.from("forms").update({ webhook_id: String(b.id) }).eq("id", f.id); return true; }
    return false;
  };

  let action = "sync";
  try { action = (await req.json())?.action ?? "sync"; } catch { /* empty body = sync */ }

  // Re-point every active form's webhook (admins only)
  if (action === "register") {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(token);
    const { data: a } = u?.user ? await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle() : { data: null };
    if (!a) return json({ error: "admins only" }, 403);
    const { data: forms } = await db.from("forms").select("id,webhook_id").eq("active", true);
    let on = 0; for (const f of forms ?? []) { if (left() < 5000) break; if (await hook(f)) on++; }
    return json({ ok: true, webhooks_on: on });
  }

  const { data: run } = await db.from("sync_runs").insert({}).select("id").single();
  const result: Record<string, unknown> = {};

  // 1. Catalogue: file any form we haven't seen (existing rows keep admin edits)
  try {
    const r = await fillout("/forms");
    if (r.ok) {
      const list = (await r.json()) as { formId: string; name: string }[];
      const { data: known } = await db.from("forms").select("id");
      const have = new Set((known ?? []).map((k) => k.id));
      const fresh = list.filter((f) => !have.has(f.formId)).map((f) => ({ id: f.formId, name: f.name, ...classify(f.name) }));
      if (fresh.length) await db.from("forms").insert(fresh);
      result.new_forms = fresh.length;
    } else result.catalogue = `Fillout ${r.status}`;
  } catch (e) { result.catalogue = (e as Error).message; }

  // 2. Catch-up, least recently checked first
  const { data: forms } = await db.from("forms").select("*").eq("active", true).order("last_synced_at", { ascending: true, nullsFirst: true });
  let copied = 0, checked = 0, pending = 0;
  for (const f of forms ?? []) {
    if (left() < 15000) { pending++; continue; }
    try {
      const first = !f.last_synced_at;
      const after = first ? "" : new Date(new Date(f.last_synced_at).getTime() - 2 * 864e5).toISOString();
      const startedAt = new Date().toISOString();
      let offset = 0;
      for (;;) {
        const qs = new URLSearchParams({ limit: "150", offset: String(offset), sort: "asc" });
        if (after) qs.set("afterDate", after);
        const r = await fillout(`/forms/${f.id}/submissions?${qs}`);
        if (!r.ok) throw new Error(`Fillout ${r.status}`);
        const body = (await r.json()) as { responses: Sub[]; totalResponses?: number };
        // First import of a non-podcast form: history counts as already seen
        const rows = (body.responses ?? []).map((s) => ({ ...toRow(s, f), ...(first && f.category !== "podcast" ? { status: "reviewed" } : {}) }));
        if (rows.length) {
          const { error: e } = await db.from("submissions").upsert(rows, { onConflict: "id" });
          if (e) throw new Error(e.message);
        }
        copied += rows.length; offset += 150;
        if (rows.length < 150) break;
      }
      const { count } = await db.from("submissions").select("id", { count: "exact", head: true }).eq("form_id", f.id);
      await db.from("forms").update({ last_synced_at: startedAt, responses: count ?? 0 }).eq("id", f.id);
      checked++;
    } catch (e) { result[`error ${f.name}`] = (e as Error).message; }
  }
  Object.assign(result, { forms_checked: checked, forms_waiting: pending, copied });

  // 3. Instant delivery for active forms that don't have it yet
  let hooked = 0, hookWaiting = 0;
  for (const f of (forms ?? []).filter((x) => !x.webhook_id)) {
    if (left() < 5000) { hookWaiting++; continue; }
    if (await hook(f)) hooked++; else hookWaiting++;
  }
  Object.assign(result, { webhooks_added: hooked, webhooks_waiting: hookWaiting });

  if (run) await db.from("sync_runs").update({ finished_at: new Date().toISOString(), result }).eq("id", run.id);
  return json({ ok: true, ...result });
});
