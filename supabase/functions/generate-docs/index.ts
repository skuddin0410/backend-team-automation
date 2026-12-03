// generate-docs — admin button "Create documents with AI": Claude writes the Raw document, Host questions and
// Guest questions for one podcast lead (see _shared/docs.ts). POST { submission_id } with the admin's sign-in token.
// Needs ANTHROPIC_API_KEY. Model: Claude Sonnet 5.5 (~10–15 US cents per guest).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handOver, writeDocs } from "../_shared/docs.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return res({ error: "ANTHROPIC_API_KEY secret is not set" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const { data: a } = u?.user ? await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle() : { data: null };
  if (!a) return res({ error: "admins only" }, 403);

  const { submission_id } = await req.json().catch(() => ({}));
  try {
    const cost = await writeDocs(db, key, submission_id);
    await handOver(db, submission_id);
    return res({ ok: true, cost_usd: Number(cost.toFixed(3)) });
  } catch (e) {
    return res({ error: (e as Error).message }, 502);
  }
});
