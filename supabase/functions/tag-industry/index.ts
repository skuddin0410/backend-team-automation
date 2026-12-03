// tag-industry — quietly tags each submission with an industry (Claude Haiku) and an employee-size band.
// Not shown in the CRM yet; it powers the "Find leads" filter later.
// Same company = same tag (reused, not re-asked). 25 companies per Claude call.
// Cost: ~$0.20 one time for ~5,000 forms; cents per month after. Runs every 15 min via pg_cron; no-op when done.
// Needs the secret ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const INDUSTRIES = [
  "Manufacturing", "Technology & Software", "AI & Data", "Professional Services", "Marketing & Media",
  "Finance & Insurance", "Real Estate & Construction", "Health & Wellness", "Retail & E-commerce",
  "Food & Beverage", "Education & Training", "Non-profit & Associations", "Transportation & Logistics",
  "Energy & Environment", "Hospitality & Tourism", "HR & Staffing", "Beauty & Fashion", "Agriculture",
  "Government & Public Sector", "Other",
];
const BUDGET_MS = 110_000;
const norm = (s: string) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

function band(raw: string | null): string | null {
  const n = (raw || "").replace(/,/g, "").match(/\d+/g)?.map(Number) ?? [];
  if (!n.length) return null;
  const v = Math.max(...n.slice(0, 2));
  return v <= 10 ? "1-10" : v <= 50 ? "11-50" : v <= 200 ? "51-200" : v <= 1000 ? "201-1000" : "1000+";
}
// Loose match of Claude's answer to our list ("technology and software" → "Technology & Software")
const key = (s: string) => (s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
function match(v: string) {
  const k = key(v);
  return INDUSTRIES.find((x) => key(x) === k) ?? INDUSTRIES.find((x) => k && (key(x).startsWith(k) || k.startsWith(key(x).slice(0, 6)))) ?? "Other";
}
function about(answers: { q: string; value: unknown }[]) {
  const a = answers.find((x) => /description|about your (business|company)|what does your/i.test(x.q) && typeof x.value === "string");
  return (a?.value as string ?? "").slice(0, 500);
}

Deno.serve(async () => {
  const t0 = Date.now();
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "ANTHROPIC_API_KEY secret is not set yet" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Tags already known per company, so repeats cost nothing
  const known = new Map<string, string>();
  const { data: done } = await db.from("submissions").select("business_name,industry").not("industry", "is", null).limit(20000);
  for (const d of done ?? []) if (d.business_name) known.set(norm(d.business_name), d.industry);

  let tagged = 0, calls = 0, inTok = 0, outTok = 0, bad = 0, lastRaw = "";
  while (Date.now() - t0 < BUDGET_MS) {
    const { data: rows } = await db.from("submissions").select("id,business_name,website,employees,answers")
      .is("tagged_at", null).order("submitted_at", { ascending: false }).limit(150);
    if (!rows?.length) break;

    const ask: typeof rows = [];
    for (const r of rows) {
      const k = norm(r.business_name);
      if (!k || known.has(k)) {
        await db.from("submissions").update({ industry: k ? known.get(k) : null, employee_band: band(r.employees), tagged_at: new Date().toISOString() }).eq("id", r.id);
        tagged++;
      } else if (ask.length < 25 && !ask.some((x) => norm(x.business_name) === k)) ask.push(r);
    }
    if (!ask.length) continue;

    const list = ask.map((r, i) => `${i}. ${r.business_name} | ${r.website || "-"} | ${about(r.answers || []) || "-"}`).join("\n");
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: "claude-haiku-5-5", max_tokens: 2000,
        system: `You classify Canadian small businesses by industry. Choose exactly one from: ${INDUSTRIES.join("; ")}. Reply with only a JSON array: [{"i":0,"industry":"..."}]`,
        messages: [{ role: "user", content: `Companies (number. name | website | description):\n${list}` }],
      }),
    });
    calls++;
    if (!res.ok) return json({ error: `Claude ${res.status}: ${(await res.text()).slice(0, 200)}`, tagged, calls }, 502);
    const out = await res.json();
    inTok += out.usage?.input_tokens ?? 0; outTok += out.usage?.output_tokens ?? 0;
    // Read the text block (the reply may include other block types first)
    const text: string = (out.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
    // Pick out every {"i": n, "industry": "..."} pair, whatever surrounds them
    const picks = [...text.matchAll(/"i"\s*:\s*"?(\d+)"?\s*,\s*"industry"\s*:\s*"([^"]+)"/g)].map((m) => ({ i: Number(m[1]), industry: m[2] }));
    if (!picks.length) { lastRaw = text.slice(0, 300); bad++; if (bad >= 3) break; continue; }
    for (const p of picks) {
      const r = ask[Number(p.i)]; if (!r) continue;
      known.set(norm(r.business_name), match(p.industry));
    }
    // companies Claude skipped get "Other" so the loop moves on
    for (const r of ask) if (!known.has(norm(r.business_name))) known.set(norm(r.business_name), "Other");
  }
  const cost = (inTok * 0.10 + outTok * 0.50) / 1e6;
  return json({ ok: true, tagged, claude_calls: calls, cost_usd: Number(cost.toFixed(4)), ...(bad ? { unreadable_replies: bad, sample: lastRaw } : {}) });
});
