// team-admin — admins add team logins (sales, editors) from Settings → Team.
// The admin types the password in the CRM; it goes straight to Supabase Auth and is never stored or logged here.
// POST { action: "create", email, password, name, role }  → new login + team_members row
// POST { action: "password", user_id, password }           → set a new password
// POST { action: "active", user_id, active }                → turn a login on/off
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const { data: a } = u?.user ? await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle() : { data: null };
  if (!a) return res({ error: "admins only" }, 403);

  const b = await req.json().catch(() => ({}));
  const strong = (p: unknown) => typeof p === "string" && p.length >= 10;

  if (b.action === "create") {
    const email = String(b.email || "").trim().toLowerCase(), name = String(b.name || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) return res({ error: "name and email needed" }, 400);
    if (!["sales", "editor"].includes(b.role)) return res({ error: "role must be sales or editor" }, 400);
    if (!strong(b.password)) return res({ error: "password must be at least 10 characters" }, 400);
    const { data: c, error } = await db.auth.admin.createUser({ email, password: b.password, email_confirm: true, user_metadata: { name, role: b.role } });
    if (error || !c.user) return res({ error: error?.message || "could not create login" }, 400);
    const { error: e2 } = await db.from("team_members").insert({ user_id: c.user.id, email, name, role: b.role });
    if (e2) { await db.auth.admin.deleteUser(c.user.id); return res({ error: e2.message }, 400); }
    return res({ ok: true, user_id: c.user.id });
  }
  if (b.action === "password") {
    if (!strong(b.password)) return res({ error: "password must be at least 10 characters" }, 400);
    const { data: m } = await db.from("team_members").select("user_id").eq("user_id", b.user_id).maybeSingle();
    if (!m) return res({ error: "not a team login" }, 404);
    const { error } = await db.auth.admin.updateUserById(b.user_id, { password: b.password });
    return error ? res({ error: error.message }, 400) : res({ ok: true });
  }
  if (b.action === "active") {
    const { error } = await db.from("team_members").update({ active: !!b.active }).eq("user_id", b.user_id);
    if (!error) await db.auth.admin.updateUserById(b.user_id, { ban_duration: b.active ? "none" : "876000h" });
    return error ? res({ error: error.message }, 400) : res({ ok: true });
  }
  return res({ error: "unknown action" }, 400);
});
