// generate-docs — Claude writes the 3 podcast documents for one podcast lead:
//   1. Raw document (title ideas, YouTube thumbnail text, full script flow)
//   2. Host questions and 3. Guest questions (written from the Raw document, in parallel)
// Pattern: the most recent real episode of the same brand from Rubeena's sheet (podcast_docs, source=sheet).
// POST { submission_id } with the admin's sign-in token. Saves to podcast_docs (source=claude) and moves the
// episode to "docs_ready". Needs ANTHROPIC_API_KEY. Model: Claude Sonnet 5.5 (~10–15 US cents per guest).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const MODEL = "claude-sonnet-5-5";
const NAMES: Record<string, string> = { sk_main: "Raw document (title ideas, YouTube thumbnail text and the full podcast script flow)", host: "Host questions document", guest: "Guest questions document" };
const RULES = `House rules (CanadianSME brand voice): plainspoken, specific, on the record; Canadian spelling; say "SME" (never "SMB"); no hype words such as "game-changing" or "ecosystem"; no emoji. Never invent facts, numbers, clients or awards that are not in the guest's form. Plain text only (no markdown symbols like ** or #). Keep the example's section order, headings, labels and length.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return res({ error: "ANTHROPIC_API_KEY secret is not set" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // admins only
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const { data: a } = u?.user ? await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle() : { data: null };
  if (!a) return res({ error: "admins only" }, 403);

  const { submission_id } = await req.json().catch(() => ({}));
  const { data: s } = await db.from("submissions").select("*").eq("id", submission_id).single();
  if (!s) return res({ error: "lead not found" }, 404);

  // Pattern episode: newest sheet row of the same brand that has all 3 docs (fallback: CanadianSME)
  const pattern = async (brand: string) => {
    const { data } = await db.from("podcast_docs").select("sheet_row,kind,body,guest_name").eq("source", "sheet").eq("brand", brand).not("sheet_row", "is", null).order("sheet_row", { ascending: false }).limit(60);
    const byRow = new Map<number, Record<string, string>>();
    for (const d of data ?? []) { const m = byRow.get(d.sheet_row) ?? {}; m[d.kind] = d.body; byRow.set(d.sheet_row, m); }
    return [...byRow.values()].find((m) => m.sk_main && m.host && m.guest) ?? null;
  };
  const ex = (await pattern(s.brand)) ?? (await pattern("CanadianSME"));
  if (!ex) return res({ error: "no example episode found yet — import the sheet docs first" }, 400);

  const form = (s.answers || []).filter((x: { type: string; value: unknown }) => !/captcha|signature/i.test(x.type) && x.value != null && x.value !== "")
    .map((x: { q: string; type: string; value: unknown }) => `${x.q}: ${/file/i.test(x.type) ? "(file uploaded)" : typeof x.value === "string" ? x.value : JSON.stringify(x.value)}`).join("\n");
  const guests = (s.guests || []).map((g: { name: string; title: string }) => `${g.name}${g.title ? ", " + g.title : ""}`).join("; ");
  const lead = `Brand / podcast series: ${s.brand}\nCompany: ${s.business_name}\nGuest(s): ${guests || s.founder_name}\n\nThe guest's podcast form:\n${form}`;

  let inTok = 0, outTok = 0;
  const ask = async (kind: string, extra = "") => {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: MODEL, max_tokens: 6000,
        system: `You write CanadianSME podcast preparation documents. ${RULES}`,
        messages: [{ role: "user", content: `Here is a real ${NAMES[kind]} from a recent episode. Copy its exact structure and style:\n\n<example>\n${ex[kind].slice(0, 12000)}\n</example>\n\nNow write the ${NAMES[kind]} for this new guest.\n\n<new_guest>\n${lead}\n</new_guest>${extra}\n\nReply with the document text only.` }],
      }),
    });
    if (!r.ok) throw new Error(`Claude ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const out = await r.json();
    inTok += out.usage?.input_tokens ?? 0; outTok += out.usage?.output_tokens ?? 0;
    return (out.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("").trim();
  };

  try {
    const raw = await ask("sk_main");
    const base = `\n\n<raw_document_for_this_guest>\n${raw}\n</raw_document_for_this_guest>\nUse the same title ideas, segments and questions as this Raw document.`;
    const [host, guest] = await Promise.all([ask("host", base), ask("guest", base)]);
    await db.from("podcast_docs").delete().eq("submission_id", s.id).in("source", ["claude"]);
    const now = new Date().toISOString();
    const g0 = (s.guests || [])[0]?.name || s.founder_name || s.business_name;
    const { error } = await db.from("podcast_docs").insert([["sk_main", raw], ["host", host], ["guest", guest]].map(([kind, body]) => ({
      submission_id: s.id, guest_name: g0, company: s.business_name, brand: s.brand, kind, body, source: "claude", created_at: now, updated_at: now })));
    if (error) throw new Error(error.message);
    const { data: ep } = await db.from("podcast_episodes").select("stage").eq("submission_id", s.id).maybeSingle();
    if (!ep || ep.stage === "new") await db.from("podcast_episodes").upsert({ submission_id: s.id, stage: "docs_ready", updated_at: now });
    const cost = (inTok * 2 + outTok * 10) / 1e6;
    await db.from("podcast_events").insert({ submission_id: s.id, stage: "docs_ready", note: `Claude wrote the Raw, Host and Guest documents (≈ $${cost.toFixed(2)})` });
    return res({ ok: true, cost_usd: Number(cost.toFixed(3)) });
  } catch (e) {
    return res({ error: (e as Error).message }, 502);
  }
});
