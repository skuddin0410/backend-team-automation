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

// ---------- 2. AI document → Google Doc owned by info@ (same look as Rubeena's podcast documents) ----------
function makeDoc_(d) {
  const demo = /\(Demo\)/.test(d.company || '') ? '[DEMO] ' : '';
  const title = demo + `${d.guest_name} | ` + ({ guest: 'Podcast Interview Questions and Suggested Episode Titles', host: 'Host Questions', sk_main: 'Raw Document (Titles, Thumbnail Text, Script Flow)' }[d.kind] || 'Podcast Document');
  const doc = DocumentApp.create(title);
  writeStyled_(doc, String(d.body || ''), { guest: d.guest_name, company: d.company, website: d.website });
  const file = DriveApp.getFileById(doc.getId());
  file.moveTo(folder_());
  try {
    if (d.kind === 'guest') file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, GUEST_ACCESS);
    else file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.EDIT);
  } catch (e) { console.warn('sharing not changed (Workspace policy?): ' + e); }
  crm_({ action: 'docurl', doc_id: d.doc_id, url: doc.getUrl() });
}

// House style taken from the team's own documents (e.g. Fisher Wang, Mike Purkis):
// Calibri 12 pt black, 1" margins; header lines bold; "Suggested Title" green highlight; thumbnail text yellow;
// "(Note: …)" cyan; Intro/Outro/Segment headings bold; labels (Main Question, Opening, Host Reaction …) bold;
// guest name, company and show names bold; "Audio/Video Podcast" lines are links; ____ lines are horizontal rules.
const LINKS_ = {
  'Audio podcast': ['https://canadiansme-small-business-podcast.simplecast.com/'],
  'Video Podcast': ['https://www.youtube.com/watch?v=w0w1o4iHEcI', 'https://youtu.be/SaYEv9K5Fhw'],
};
const LABEL_ = /^(Main Question \d+|Special Message for Listeners|Wrap-Up Question|Warm Welcome|Opening|Host Reaction & Closing Statement|Next Topic Statement & Opening|Host Acknowledg(e)?ment|Rapid Fire.*|Closing.*|Title Suggestions|YouTube Thumbnail Text|Script Flow.*|Podcast Script Flow.*)$/i;
const HEADER_ = /^(Guest name|Hostname|Host name|Contact details|Podcast medium|Duration|Attire|To get a feel for our format)/i;

function writeStyled_(doc, text, meta) {
  const body = doc.getBody();
  body.setMarginTop(72).setMarginBottom(72).setMarginLeft(72).setMarginRight(72);
  body.clear();
  const base = {};
  base[DocumentApp.Attribute.FONT_FAMILY] = 'Calibri';
  base[DocumentApp.Attribute.FONT_SIZE] = 12;
  base[DocumentApp.Attribute.FOREGROUND_COLOR] = '#000000';
  base[DocumentApp.Attribute.BOLD] = false;
  // never more than one empty line in a row (the team's documents use single blank lines)
  const lines = text.replace(/\r/g, '').replace(/\n(\s*\n){2,}/g, '\n\n').split('\n');
  const videoUsed = {};
  let first = true, afterSuggested = false;
  lines.forEach((line) => {
    const t = line.trim();
    if (/^_{6,}$/.test(t)) { body.appendHorizontalRule(); return; }
    const p = first ? body.getChild(0).asParagraph() : body.appendParagraph(line || ' ');
    if (first && line) p.setText(line);
    first = false;
    p.setHeading(DocumentApp.ParagraphHeading.NORMAL);
    p.setAttributes(base);
    p.setLineSpacing(1.15).setSpacingBefore(t ? 12 : 0).setSpacingAfter(t ? 12 : 0);
    if (!t) { p.editAsText().setFontSize(11); return; }
    const txt = p.editAsText();
    const all = (f) => f(txt, 0, line.length - 1);
    if (/^CanadianSME Small Business Podcast$/i.test(t) && p.getParent().getChildIndex(p) === 0) {
      all((x, a, b) => x.setBold(a, b, true).setUnderline(a, b, true));
    } else if (/^\(Note:/i.test(t)) {
      p.setLineSpacing(1.8).setSpacingBefore(0).setSpacingAfter(10);
      all((x, a, b) => x.setBold(a, b, true).setBackgroundColor(a, b, '#00ffff'));
    } else if (HEADER_.test(t)) {
      p.setLineSpacing(1.8).setSpacingBefore(0).setSpacingAfter(0);
      all((x, a, b) => x.setBold(a, b, true));
      const em = line.match(/[\w.+-]+@[\w.-]+/);
      if (em) { const i = line.indexOf(em[0]); txt.setLinkUrl(i, i + em[0].length - 1, 'mailto:' + em[0]).setUnderline(i, i + em[0].length - 1, true).setForegroundColor(i, i + em[0].length - 1, '#000000'); }
      // Guest name line: company linked to its website in blue, as in the team's documents
      if (/^Guest name/i.test(t) && meta.company && /^https?:/.test(meta.website || '')) {
        const i = line.indexOf(meta.company);
        if (i >= 0) txt.setLinkUrl(i, i + meta.company.length - 1, meta.website).setUnderline(i, i + meta.company.length - 1, true).setForegroundColor(i, i + meta.company.length - 1, '#1155cc');
      }
    } else if (LINKS_[t]) {
      p.setLineSpacing(1.8).setSpacingBefore(0).setSpacingAfter(0);
      const n = videoUsed[t] || 0; videoUsed[t] = n + 1;
      const url = LINKS_[t][Math.min(n, LINKS_[t].length - 1)];
      all((x, a, b) => x.setBold(a, b, true).setLinkUrl(a, b, url).setUnderline(a, b, true).setForegroundColor(a, b, '#000000'));
    } else if (/^Suggested Title\s*\d*$/i.test(t)) {
      p.setLineSpacing(1.656).setSpacingBefore(0).setSpacingAfter(0);
      all((x, a, b) => x.setBold(a, b, true).setBackgroundColor(a, b, '#00ff00'));
      afterSuggested = true; return;
    } else if (afterSuggested) {
      all((x, a, b) => x.setBold(a, b, true));
    } else if (/^YouTube thumbnail text:/i.test(t)) {
      p.setLineSpacing(1.0).setSpacingBefore(0).setSpacingAfter(6);
      all((x, a, b) => x.setBold(a, b, true).setBackgroundColor(a, b, '#ffff00'));
    } else if (/^(Intro|Outro)$/i.test(t)) {
      p.setHeading(DocumentApp.ParagraphHeading.HEADING2); p.setAttributes(base);
      p.setSpacingBefore(18).setSpacingAfter(4);
      all((x, a, b) => x.setBold(a, b, true));
    } else if (/^Please review the questions/i.test(t)) {
      p.setHeading(DocumentApp.ParagraphHeading.HEADING3); p.setAttributes(base);
      p.setLineSpacing(1.38).setSpacingBefore(0).setSpacingAfter(0);
      all((x, a, b) => x.setBold(a, b, true).setBackgroundColor(a, b, '#ffff00'));
    } else if (/^(Segment \d+|Final Wrap-Up)\b/i.test(t)) {
      p.setHeading(DocumentApp.ParagraphHeading.HEADING3); p.setAttributes(base);
      p.setSpacingBefore(14).setSpacingAfter(4);
      all((x, a, b) => x.setBold(a, b, true));
    } else if (LABEL_.test(t)) {
      all((x, a, b) => x.setBold(a, b, true));
    } else if (/^-{10,}$/.test(t)) {
      p.setLineSpacing(3.6).setSpacingBefore(0).setSpacingAfter(0);
    } else {
      boldNames_(txt, line, meta);
    }
    afterSuggested = false;
  });
  doc.saveAndClose();
}

// Inside normal paragraphs: guest name, company and show names in bold; company and CanadianSME pages linked
function boldNames_(txt, line, meta) {
  const marks = [
    [meta.guest, null], [meta.company, null], ['CanadianSME Small Business Foundation', 'https://smbfoundation.ca/'],
    ['CanadianSME Small Business Podcast', null], ['UPS', null],
  ];
  marks.forEach(([word, url]) => {
    if (!word || word.length < 3) return;
    let from = 0, i;
    while ((i = line.indexOf(word, from)) >= 0) {
      const ok = (i === 0 || !/\w/.test(line[i - 1])) && !/\w/.test(line[i + word.length] || '');
      if (ok) { txt.setBold(i, i + word.length - 1, !url); if (url && /^https?:/.test(url)) txt.setLinkUrl(i, i + word.length - 1, url).setForegroundColor(i, i + word.length - 1, '#1155cc').setUnderline(i, i + word.length - 1, true); }
      from = i + word.length;
    }
  });
  // "Joining us is Fisher Wang, Founder and CEO of IDO Media." — name through company in one bold run
  if (meta.guest && meta.company) {
    let from = 0, i;
    while ((i = line.indexOf(meta.guest, from)) >= 0) {
      const j = line.indexOf(meta.company, i);
      if (j > i && j - i < 140 && !/[.!?]\s/.test(line.slice(i, j))) txt.setBold(i, j + meta.company.length - 1, true);
      from = i + meta.guest.length;
    }
  }
  const m = line.match(/explore (CanadianSME)( and)/);
  if (m) { const i = line.indexOf(m[0]) + 8; txt.setBold(i, i + 10, false).setLinkUrl(i, i + 10, 'https://canadiansme.ca/').setForegroundColor(i, i + 10, '#1155cc').setUnderline(i, i + 10, true); }
}

// One-off: give the Docs already in the CRM folder the house style (keeps the same links)
function restyleExisting() {
  const it = folder_().getFilesByType(MimeType.GOOGLE_DOCS);
  let n = 0;
  while (it.hasNext()) {
    const f = it.next();
    if (!/^\[DEMO\] /.test(f.getName())) continue; // only demo documents
    const doc = DocumentApp.openById(f.getId());
    const text = doc.getBody().getText();
    const guest = f.getName().replace(/^\[DEMO\] /, '').split(' | ')[0];
    const gl = (text.match(/Guest name:\s*([^\n]+)/) || [])[1] || '';
    const company = (gl.match(/\b(?:of|at)\s+(.+)$/) || [])[1] || '';
    writeStyled_(doc, text, { guest, company: company.trim(), website: '' });
    n++;
  }
  console.log('restyled ' + n + ' documents');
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
