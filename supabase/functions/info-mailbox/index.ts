// info-mailbox — the Apps Script running inside info@canadiansme.ca talks to the CRM here.
// It (1) finds whose client a new podcast lead is (the CanadianSME sender of the invitation thread, cc info@),
// and (2) turns the CRM's AI documents into Google Docs owned by info@ and sends back the links.
// Auth: header x-crm-token (or ?token=) = app_secrets.info_mailbox_token. No JWT (Apps Script has none).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handOver } from "../_shared/docs.ts";

Deno.serve(async (req) => {
  const res = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return res({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: secret } = await db.from("app_secrets").select("value").eq("key", "info_mailbox_token").single();
  const tok = req.headers.get("x-crm-token") || new URL(req.url).searchParams.get("token");
  if (!secret || tok !== secret.value) return res({ error: "forbidden" }, 403);
  const b = await req.json().catch(() => ({}));
  const now = new Date().toISOString();

  if (b.action === "pending") {
    // Until the admin switches "mailbox_live" on (Settings), only DEMO leads are handled — real leads are left alone
    const { data: lv } = await db.from("app_settings").select("value").eq("key", "mailbox_live").maybeSingle();
    const isLive = lv?.value === true;
    // leads whose salesperson is not known yet (searched at most every 30 minutes, for 30 days)
    const since = new Date(Date.now() - 30 * 864e5).toISOString(), again = new Date(Date.now() - 30 * 6e4).toISOString();
    const { data: eps } = await db.from("podcast_episodes").select("submission_id,owner_checked_at,submissions!inner(email,business_name,website,guests,submitted_at,is_demo)")
      .is("sales_owner", null).eq("auto", true).in("stage", ["new", "docs_ready"]).eq("submissions.is_demo", false).gte("submissions.submitted_at", since).limit(40);
    const owners = !isLive ? [] : (eps ?? []).filter((e) => !e.owner_checked_at || e.owner_checked_at < again).slice(0, 15).map((e) => {
      const s = e.submissions as unknown as { email: string; business_name: string; website: string; guests: { name: string }[] };
      return { id: e.submission_id, email: s.email, company: s.business_name, website: s.website, guests: (s.guests || []).map((g) => g.name) };
    });
    // AI documents that have no Google Doc yet — only for leads that started automatically or are with a salesperson
    // (demo leads: guest document only)
    const { data: live } = await db.from("podcast_episodes").select("submission_id").or("auto.eq.true,sales_owner.not.is.null")
      .not("stage", "in", "(published,declined)").limit(1000);
    const ids = (live ?? []).map((e) => e.submission_id);
    const { data: dd } = ids.length ? await db.from("podcast_docs").select("id,submission_id,kind,guest_name,company,brand,body,submissions!inner(is_demo,website)")
      .is("url", null).in("source", ["claude", "edited"]).in("submission_id", ids).order("created_at").limit(30) : { data: [] };
    const sub = (d: { submissions: unknown }) => d.submissions as unknown as { is_demo: boolean; website: string };
    const docs = (dd ?? []).filter((d) => sub(d).is_demo ? d.kind !== "sk_main" : isLive).slice(0, 12)
      .map((d) => ({ doc_id: d.id, submission_id: d.submission_id, kind: d.kind, guest_name: d.guest_name, company: d.company, brand: d.brand, body: d.body, website: sub(d).website }));
    return res({ owners, docs });
  }

  if (b.action === "owner") {
    const sender = String(b.sender || "").toLowerCase().trim();
    if (!/@canadiansme\.ca$/.test(sender) || sender === "info@canadiansme.ca") return res({ error: "not a CanadianSME sender" }, 400);
    const { data: m } = await db.from("sales_mailboxes").select("name").eq("email", sender).maybeSingle();
    const local = sender.split("@")[0];
    const name = m?.name || local.charAt(0).toUpperCase() + local.slice(1);
    const { data: ep } = await db.from("podcast_episodes").update({ sales_owner: name, owner_source: "gmail", thread_id: b.thread_id || null, owner_checked_at: now })
      .eq("submission_id", b.id).is("sales_owner", null).select("submission_id");
    if (!ep?.length) return res({ ok: true, skipped: "already has a salesperson" });
    await db.from("podcast_events").insert({ submission_id: b.id, stage: null, note: `Salesperson found in info@: ${name} (${sender})` });
    const moved = await handOver(db, b.id);
    return res({ ok: true, name, moved });
  }

  if (b.action === "owner_none") {
    await db.from("podcast_episodes").update({ owner_checked_at: now }).eq("submission_id", b.id);
    return res({ ok: true });
  }

  if (b.action === "docurl") {
    if (!/^https:\/\/docs\.google\.com\//.test(String(b.url || ""))) return res({ error: "not a Google Doc link" }, 400);
    const { error } = await db.from("podcast_docs").update({ url: b.url, updated_at: now }).eq("id", b.doc_id).is("url", null);
    return error ? res({ error: error.message }, 500) : res({ ok: true });
  }
  return res({ error: "unknown action" }, 400);
});
