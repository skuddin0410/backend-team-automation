/**
 * CanadianSME CRM — helper that runs inside info@canadiansme.ca (Google Apps Script).
 *
 * Every 5 minutes it:
 *  1. Finds whose client each new podcast lead is: it searches info@'s mailbox for the guest's email and takes
 *     the CanadianSME person who wrote in that thread (sales cc info@ on invitations). The CRM then puts the lead
 *     on that salesperson's dashboard.
 *  2. Turns the CRM's AI documents into Google Docs owned by info@ (folder "CanadianSME CRM – Podcast Documents")
 *     and sends the links back, so sales share info@ documents with the client.
 *
 * It only reads mail and creates Docs. It never sends email and never changes Rubeena's sheet.
 *
 * Setup (once, signed in as info@canadiansme.ca):
 *  - script.google.com → New project → paste this file.
 *  - Project Settings → Script properties: CRM_URL = https://zuyqpbvfjrzgiqhngbpm.supabase.co/functions/v1/info-mailbox
 *                                          CRM_TOKEN = (the token from Claude)
 *  - Run setup() once and allow access (Gmail read, Drive, Docs, external requests).
 */

const GUEST_ACCESS = DriveApp.Permission.EDIT; // clients may add or remove questions, as in today's emails
const FOLDER_NAME = 'CanadianSME CRM – Podcast Documents';
const PUBLIC_MAIL = /@(gmail|yahoo|hotmail|outlook|live|icloud|aol|proton(mail)?|me|msn)\./i;

function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncCrm').timeBased().everyMinutes(5).create();
  syncCrm();
}

function syncCrm() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const p = crm_({ action: 'pending' });
    (p.owners || []).forEach(findOwner_);
    (p.docs || []).forEach(makeDoc_);
    console.log(`owners checked: ${(p.owners || []).length}, docs made: ${(p.docs || []).length}`);
  } finally { lock.releaseLock(); }
}

// ---------- 1. whose client is this? ----------
function findOwner_(lead) {
  const queries = [];
  if (lead.email) queries.push(`{from:${lead.email} to:${lead.email} cc:${lead.email}} newer_than:120d`);
  const domain = (lead.email || '').split('@')[1] || String(lead.website || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  if (domain && !PUBLIC_MAIL.test('@' + domain)) queries.push(`{from:${domain} to:${domain} cc:${domain}} newer_than:120d`);
  for (const q of queries) {
    const threads = GmailApp.search(q, 0, 10);
    // oldest thread first: the invitation is usually the first contact
    threads.sort((a, b) => a.getLastMessageDate() - b.getLastMessageDate());
    for (const t of threads) {
      for (const m of t.getMessages()) {
        const from = (m.getFrom().match(/[\w.+-]+@[\w.-]+/) || [''])[0].toLowerCase();
        if (/@canadiansme\.ca$/.test(from) && from !== 'info@canadiansme.ca') {
          crm_({ action: 'owner', id: lead.id, sender: from, thread_id: t.getId() });
          return;
        }
      }
    }
  }
  crm_({ action: 'owner_none', id: lead.id });
}

// ---------- 2. AI document → Google Doc owned by info@ ----------
function makeDoc_(d) {
  const demo = /\(Demo\)/.test(d.company || '') ? '[DEMO] ' : '';
  const title = demo + `${d.guest_name} | ` + ({ guest: 'Podcast Interview Questions and Suggested Episode Titles', host: 'Host Questions', sk_main: 'Raw Document (Titles, Thumbnail Text, Script Flow)' }[d.kind] || 'Podcast Document');
  const doc = DocumentApp.create(title);
  const body = doc.getBody();
  body.clear();
  String(d.body || '').replace(/\r/g, '').split('\n').forEach((line, i) => {
    const p = i === 0 ? body.getChild(0).asParagraph() : body.appendParagraph(line);
    if (i === 0) p.setText(line);
    const t = line.trim();
    if (/^(Title Suggestions|Suggested titles?|YouTube Thumbnail Text|Questions|Segment \d+.*|Intro.*|Outro.*|Closing.*|Rapid Fire.*|Script flow|Title ideas)$/i.test(t)) p.setHeading(DocumentApp.ParagraphHeading.HEADING2);
  });
  doc.saveAndClose();
  const file = DriveApp.getFileById(doc.getId());
  file.moveTo(folder_());
  try {
    if (d.kind === 'guest') file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, GUEST_ACCESS);
    else file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.EDIT);
  } catch (e) { console.warn('sharing not changed (Workspace policy?): ' + e); }
  crm_({ action: 'docurl', doc_id: d.doc_id, url: doc.getUrl() });
}

function folder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', f.getId());
  return f;
}

function crm_(payload) {
  const props = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch(props.getProperty('CRM_URL'), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-crm-token': props.getProperty('CRM_TOKEN') }, payload: JSON.stringify(payload),
  });
  if (r.getResponseCode() >= 300) throw new Error(`CRM ${r.getResponseCode()}: ${r.getContentText().slice(0, 200)}`);
  return JSON.parse(r.getContentText());
}
