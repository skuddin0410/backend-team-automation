// podcast-auto — runs every 5 minutes (pg_cron). For each new podcast form that started its journey by itself
// (podcast_episodes.auto = true, stage "new"), Claude writes the 3 documents; if the salesperson is already known
// (found in the info@ mailbox), the lead moves straight to their dashboard. Max 4 leads per run.
// Switch: app_settings.auto_docs (Settings → Automation). Auth: ?token=<fillout_webhook_token> (cron only).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handOver, writeDocs } from "../_shared/docs.ts";

Deno.serve(async (req) => {
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: secret } = await db.from("app_secrets").select("value").eq("key", "fillout_webhook_token").single();
  if (!secret || new URL(req.url).searchParams.get("token") !== secret.value) return res({ error: "forbidden" }, 403);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return res({ error: "ANTHROPIC_API_KEY secret is not set" }, 400);

  const { data: on } = await db.from("app_settings").select("value").eq("key", "auto_docs").maybeSingle();
  const done: unknown[] = [];
  if (on?.value === true) {
    const { data: todo } = await db.from("podcast_episodes").select("submission_id").eq("auto", true).eq("stage", "new").order("updated_at").limit(4);
    for (const t of todo ?? []) {
      try {
        // claim it first so two runs never pay twice
        const { data: claimed } = await db.from("podcast_episodes").update({ updated_at: new Date().toISOString() })
          .eq("submission_id", t.submission_id).eq("stage", "new").select("submission_id");
        if (!claimed?.length) continue;
        const cost = await writeDocs(db, key, t.submission_id);
        const moved = await handOver(db, t.submission_id);
        done.push({ id: t.submission_id, cost, to_sales: moved });
      } catch (e) {
        // stop trying automatically (no repeat charges); the admin can press "Create documents with AI"
        await db.from("podcast_episodes").update({ auto: false }).eq("submission_id", t.submission_id);
        await db.from("podcast_events").insert({ submission_id: t.submission_id, stage: "new", note: `Automatic documents failed — use the AI button: ${(e as Error).message}`.slice(0, 300) });
        done.push({ id: t.submission_id, error: (e as Error).message });
      }
    }
  }
  return res({ ok: true, done });
});
