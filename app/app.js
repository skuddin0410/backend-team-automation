// Podcast Pipeline — admin panel (all steps, CanadianSME first).
// Runs against Supabase when config.js is filled in, otherwise in demo mode with sample data in memory.
{
const CFG = window.PP_CONFIG || {};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseKey);

// ---------- Stages ----------
const STAGES = [
  { k: 'lead',           n: 'Lead',                    who: 'sales',   act: 'Lead converted' },
  { k: 'converted',      n: 'Converted',               who: 'sales',   act: 'Meeting set, Fillout form sent' },
  { k: 'form_sent',      n: 'Form sent to guest',      who: 'sales',   act: 'Form received' },
  { k: 'form_received',  n: 'Form received',           who: 'backend', act: 'Docs ready' },
  { k: 'docs_ready',     n: 'Docs ready',              who: 'backend', act: 'Guest doc sent to sales' },
  { k: 'with_sales',     n: 'Guest doc with sales',    who: 'sales',   act: 'Guest doc shared with guest' },
  { k: 'awaiting_guest', n: 'Waiting for guest',       who: 'sales',   act: 'Guest confirmed' },
  { k: 'booked',         n: 'Recording booked',        who: 'studio',  act: 'Recording added' },
  { k: 'editing',        n: 'Editing + social posts',  who: 'editor',  act: 'Version uploaded for review' },
  { k: 'review',         n: 'Sales review',            who: 'sales',   act: 'Approved, ready to publish' },
  { k: 'ready',          n: 'Ready to publish',        who: 'backend', act: 'Published' },
  { k: 'published',      n: 'Published',               who: 'done',    act: '' },
];
const SI = Object.fromEntries(STAGES.map((s, i) => [s.k, i]));
const TEAM = { sales: 'Sales', backend: 'Backend', studio: 'Studio', editor: 'Editor', done: 'Done', admin: 'Admin' };
const DOCS = { sk_raw: 'SK Sir raw document', host: 'Host questions', guest: 'Guest questions', teleprompter: 'Canva teleprompter script' };
const MODES = { zoom: 'Zoom', studio: 'Studio', in_person: 'In-person / event' };
const TABLES = ['brands','team_members','episodes','guests','documents','recordings','versions','change_notes','social_posts','publish_targets','activity','fillout_submissions','settings'];

// ---------- Helpers ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const now = () => new Date().toISOString();
const daysSince = (t) => Math.floor((Date.now() - new Date(t).getTime()) / 864e5);
const fmt = (t) => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const fmtD = (t) => t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
const safeUrl = (u) => /^https?:\/\//i.test(u || '') ? u : '';
const lnk = (u, t) => safeUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t || u)}</a>` : esc(t || u || '');
function toast(t) { const el = $('toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (el.style.display = 'none'), 2800); }

// ---------- Data layer ----------
const D = Object.fromEntries(TABLES.map((t) => [t, []]));
let sb = null;
const api = {
  async load() {
    if (!LIVE) return;
    const res = await Promise.all(TABLES.map((t) => sb.from(t).select('*').limit(5000)));
    res.forEach((r, i) => { if (r.error) throw r.error; D[TABLES[i]] = r.data; });
  },
  async ins(t, row) {
    if (LIVE) { const { data, error } = await sb.from(t).insert(row).select().single(); if (error) throw error; D[t].push(data); return data; }
    const r = { id: uid(), created_at: now(), ...row }; D[t].push(r); return r;
  },
  async upd(t, id, patch, key = 'id') {
    if (t === 'episodes' && patch.stage) patch.stage_changed_at = now();
    if (LIVE) { const { data, error } = await sb.from(t).update(patch).eq(key, id).select().single(); if (error) throw error; Object.assign(D[t].find((r) => r[key] === id), data); return data; }
    const r = D[t].find((x) => x[key] === id); Object.assign(r, patch); return r;
  },
  async del(t, id) {
    if (LIVE) { const { error } = await sb.from(t).delete().eq('id', id); if (error) throw error; }
    D[t] = D[t].filter((r) => r.id !== id);
    if (t === 'episodes') for (const c of TABLES) if (D[c][0] && 'episode_id' in D[c][0]) D[c] = D[c].filter((r) => r.episode_id !== id);
  },
};
async function run(fn) { try { await fn(); } catch (e) { console.error(e); toast('Error: ' + (e.message || e)); } render(); }
const setting = (k, d) => { const s = D.settings.find((x) => x.key === k); return s ? s.value : d; };
const of = (t, ep) => D[t].filter((r) => r.episode_id === ep.id);
const person = (id) => D.team_members.find((m) => m.id === id);
const brandOf = (ep) => D.brands.find((b) => b.id === ep.brand_id);
const guestNames = (ep) => of('guests', ep).sort((a, b) => a.position - b.position).map((g) => g.name).join(', ') || ep.title || 'New guest';
const log = (ep, msg) => api.ins('activity', { episode_id: ep.id, message: msg });
const stale = (ep) => ep.stage !== 'published' && daysSince(ep.stage_changed_at || ep.created_at) >= +setting('stale_after_days', 2);

// ---------- Demo data ----------
function seed() {
  const b = { id: uid(), name: 'CanadianSME', fillout_form_id: '', doc_format_notes: 'Format to be learned from 10-15 past SK Sir raw / host / guest docs', active: true };
  D.brands.push(b);
  const tm = (name, team) => { const m = { id: uid(), name, email: '', team, active: true }; D.team_members.push(m); return m; };
  const s1 = tm('Sales 1', 'sales'), s2 = tm('Sales 2', 'sales'); tm('Backend 1', 'backend'); tm('Studio 1', 'studio');
  const e1 = tm('Editor 1', 'editor'), e2 = tm('Editor 2', 'editor'), e3 = tm('Editor 3', 'editor');
  D.settings.push({ key: 'fillout_sync_time_ist', value: '09:00' }, { key: 'publish_platforms', value: ['YouTube', 'Spotify', 'Apple Podcasts', 'LinkedIn', 'Instagram', 'Facebook', 'X', 'Website article'] },
    { key: 'social_formats', value: ['Instagram post', 'Instagram story', 'LinkedIn post', 'YouTube Shorts cover'] }, { key: 'stale_after_days', value: 2 });
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
  const rows = [
    ['Priya Malhotra', 'Northfield Analytics', s1, 'lead', 1],
    ['Dana Whitford', 'Bloom Skin Co.', s2, 'converted', 3],
    ['Marcus Lee|Ana Ruiz', 'Fleetwise', s1, 'form_sent', 1],
    ['Tom Gallagher', 'Harbour Freight Labs', s2, 'form_received', 0],
    ['Kemi Adeyemi|Joel Mensah|Ruth Asante', 'Ubuntu Ventures', s1, 'docs_ready', 0],
    ['Sandra Choi', 'Maple Ledger', s2, 'awaiting_guest', 3],
    ['Leah Novak', 'Rise Studio', s1, 'booked', 1],
    ['Omar Haddad', 'Tidewater Solar', s2, 'editing', 2],
    ['Ivy Chen|Ben Okafor|Sara Lind|Raj Patel', 'Founders Roundtable', s1, 'review', 1],
    ['Nia Thompson', 'Crown Coffee', s2, 'ready', 0],
    ['Paul Martel', 'Laurentian Tools', s1, 'published', 6],
  ];
  rows.forEach(([gs, co, rep, stage, d], i) => {
    const ep = { id: uid(), brand_id: b.id, company: co, sales_rep_id: rep.id, stage, stage_changed_at: ago(d), created_at: ago(d + 10), title: '', notes: '' };
    const si = SI[stage];
    if (si >= SI.booked) { ep.recording_mode = i % 2 ? 'zoom' : 'studio'; ep.recording_at = new Date(Date.now() + (si === SI.booked ? 5 : -6) * 864e5).toISOString(); }
    if (si >= SI.editing) ep.editor_id = [e1, e2, e3][i % 3].id;
    D.episodes.push(ep);
    gs.split('|').forEach((n, p) => D.guests.push({ id: uid(), episode_id: ep.id, position: p + 1, name: n, email: '', job_title: 'Founder', linkedin: '' }));
    if (si >= SI.form_received) D.fillout_submissions.push({ id: uid(), brand_id: b.id, submission_id: 'demo-' + i, episode_id: ep.id, received_at: ago(d + 2), payload: { questions: [{ name: 'Full name', value: gs.split('|')[0] }, { name: 'Company', value: co }, { name: 'Topic you want to talk about', value: 'Scaling a small business in Canada' }] } });
    if (si >= SI.docs_ready) Object.keys(DOCS).forEach((k) => D.documents.push({ id: uid(), episode_id: ep.id, kind: k, url: 'https://docs.google.com/document/d/demo', created_at: ago(d + 1) }));
    if (si >= SI.editing) D.recordings.push({ id: uid(), episode_id: ep.id, source: ep.recording_mode === 'zoom' ? 'zoom' : 'drive', url: 'https://drive.google.com/demo', created_at: ago(d) });
    if (si >= SI.review) { D.versions.push({ id: uid(), episode_id: ep.id, number: 1, video_url: 'https://drive.google.com/demo-v1', note: 'First cut', created_at: ago(d) });
      setting('social_formats', []).forEach((p) => D.social_posts.push({ id: uid(), episode_id: ep.id, platform: p, canva_url: 'https://www.canva.com/', status: 'draft' })); }
    if (si === SI.published) setting('publish_platforms', []).forEach((p) => D.publish_targets.push({ id: uid(), episode_id: ep.id, platform: p, url: 'https://youtube.com/', published_at: ago(d) }));
    D.activity.push({ id: uid(), episode_id: ep.id, message: `${STAGES[si].n}`, created_at: ago(d) });
  });
}

// ---------- Views ----------
const VIEWS = {
  overview: 'Overview', pipeline: 'Pipeline', episodes: 'All episodes', inbox: 'Fillout inbox', docs: 'Docs to make',
  recordings: 'Recordings', editing: 'Editing', review: 'Sales review', publish: 'Publish', team: 'Team', settings: 'Settings',
};
const VIEW_COUNT = {
  inbox: () => D.episodes.filter((e) => e.stage === 'form_received').length,
  docs: () => D.episodes.filter((e) => e.stage === 'form_received').length,
  recordings: () => D.episodes.filter((e) => e.stage === 'booked').length,
  editing: () => D.episodes.filter((e) => e.stage === 'editing').length,
  review: () => D.episodes.filter((e) => e.stage === 'review').length,
  publish: () => D.episodes.filter((e) => e.stage === 'ready').length,
};
let view = 'overview', openId = null, filt = { q: '', rep: '', stage: '' };

function card(ep) {
  const s = STAGES[SI[ep.stage]], st = stale(ep);
  return `<button class="card" data-ep="${esc(ep.id)}"><b>${esc(guestNames(ep))}</b><small>${esc(ep.company || '')}${person(ep.sales_rep_id) ? ' · ' + esc(person(ep.sales_rep_id).name) : ''}</small>
  ${st ? `<small class="late">Waiting ${daysSince(ep.stage_changed_at)} days</small>` : ''}${ep.recording_at && ep.stage === 'booked' ? `<small>${esc(MODES[ep.recording_mode] || '')} · ${esc(fmt(ep.recording_at))}</small>` : ''}</button>`;
}
function table(eps, extra) {
  if (!eps.length) return '<div class="empty">Nothing here right now.</div>';
  return `<table class="stack"><thead><tr><th>Guests</th><th>Company</th><th>Stage</th><th>Sales rep</th><th>${extra ? esc(extra[0]) : 'Updated'}</th></tr></thead><tbody>${eps.map((e) => {
    const s = STAGES[SI[e.stage]];
    return `<tr class="click" data-ep="${esc(e.id)}"><td>${esc(guestNames(e))}</td><td>${esc(e.company)}</td><td><span class="tag t-${s.who}">${esc(s.n)}</span>${stale(e) ? ' <span class="late">' + daysSince(e.stage_changed_at) + 'd</span>' : ''}</td><td>${esc(person(e.sales_rep_id)?.name || '')}</td><td>${extra ? esc(extra[1](e)) : esc(fmtD(e.stage_changed_at))}</td></tr>`;
  }).join('')}</tbody></table>`;
}
const byStage = (k) => D.episodes.filter((e) => e.stage === k);

const RENDER = {
  overview() {
    const groups = [['Leads with sales', ['lead', 'converted', 'form_sent']], ['New forms', ['form_received']], ['Docs / with sales', ['docs_ready', 'with_sales', 'awaiting_guest']],
      ['To record', ['booked']], ['Editing', ['editing']], ['Sales review', ['review']], ['Ready to publish', ['ready']], ['Published', ['published']]];
    const stuck = D.episodes.filter(stale).sort((a, b) => new Date(a.stage_changed_at) - new Date(b.stage_changed_at));
    const upcoming = D.episodes.filter((e) => e.stage === 'booked').sort((a, b) => new Date(a.recording_at) - new Date(b.recording_at));
    const act = D.activity.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 12);
    return `<div class="head"><div><h1>Overview</h1><p class="mute">CanadianSME podcast — every episode from lead to published.</p></div><button class="pri" data-do="new">New lead</button></div>
    <div class="lanes"><div class="lane l-sales"><b>Sales</b>Lead → Fillout form → share guest doc → confirm date → approve</div><div class="lane l-backend"><b>Backend</b>Fillout sync 9am IST → docs → publish</div><div class="lane l-studio"><b>Studio</b>Studio Drive link · Zoom cloud</div><div class="lane l-editor"><b>Editors</b>Edit + Canva posts → v1, v2… → fixes</div></div>
    <div class="stats">${groups.map(([n, ks]) => `<button class="stat" data-go="${ks.length === 1 ? ({ form_received: 'inbox', booked: 'recordings', editing: 'editing', review: 'review', ready: 'publish' }[ks[0]] || 'pipeline') : 'pipeline'}"><b>${D.episodes.filter((e) => ks.includes(e.stage)).length}</b><span>${n}</span></button>`).join('')}</div>
    <div class="grid2" style="margin-top:18px"><div class="panel"><h3>Waiting ${esc(setting('stale_after_days', 2))}+ days (${stuck.length})</h3>${stuck.length ? `<ul class="list">${stuck.map((e) => `<li><button class="link" data-ep="${esc(e.id)}">${esc(guestNames(e))}</button><span><span class="tag t-${STAGES[SI[e.stage]].who}">${esc(STAGES[SI[e.stage]].n)}</span> <span class="late">${daysSince(e.stage_changed_at)}d</span></span></li>`).join('')}</ul>` : '<p class="mute">Nobody is stuck.</p>'}</div>
    <div class="panel"><h3>Upcoming recordings</h3>${upcoming.length ? `<ul class="list">${upcoming.map((e) => `<li><button class="link" data-ep="${esc(e.id)}">${esc(guestNames(e))}</button><span>${esc(MODES[e.recording_mode] || '')} · ${esc(fmt(e.recording_at))}</span></li>`).join('')}</ul>` : '<p class="mute">None booked.</p>'}</div></div>
    <h2>Recent activity</h2><div class="panel"><ul class="list">${act.map((a) => { const e = D.episodes.find((x) => x.id === a.episode_id); return `<li><span>${e ? `<button class="link" data-ep="${esc(e.id)}">${esc(guestNames(e))}</button> · ` : ''}${esc(a.message)}</span><span class="mute">${esc(fmt(a.created_at))}</span></li>`; }).join('') || '<li class="mute">No activity yet.</li>'}</ul></div>`;
  },
  pipeline() {
    const list = D.episodes.filter((e) => (!filt.rep || e.sales_rep_id === filt.rep) && (!filt.q || (guestNames(e) + ' ' + e.company).toLowerCase().includes(filt.q.toLowerCase())));
    return `<div class="head"><div><h1>Pipeline</h1><p class="mute">Colour shows which team holds the episode.</p></div><button class="pri" data-do="new">New lead</button></div>${filters(false)}
    <div class="board">${STAGES.map((s) => { const es = list.filter((e) => e.stage === s.k); return `<div class="col"><h4><span>${esc(s.n)}</span><span class="tag t-${s.who}">${es.length}</span></h4>${es.map(card).join('')}</div>`; }).join('')}</div>`;
  },
  episodes() {
    const list = D.episodes.filter((e) => (!filt.rep || e.sales_rep_id === filt.rep) && (!filt.stage || e.stage === filt.stage) && (!filt.q || (guestNames(e) + ' ' + e.company).toLowerCase().includes(filt.q.toLowerCase())))
      .sort((a, b) => SI[a.stage] - SI[b.stage]);
    return `<div class="head"><div><h1>All episodes</h1><p class="mute">${D.episodes.length} total</p></div><button class="pri" data-do="new">New lead</button></div>${filters(true)}${table(list)}`;
  },
  inbox() {
    const subs = D.fillout_submissions.slice().sort((a, b) => new Date(b.received_at) - new Date(a.received_at));
    return `<div class="head"><div><h1>Fillout inbox</h1><p class="mute">Checked every day at ${esc(setting('fillout_sync_time_ist', '09:00'))} IST. Each form becomes an episode at “Form received”.</p></div><button class="pri" data-do="sync">Sync Fillout now</button></div>
    ${subs.length ? `<table class="stack"><thead><tr><th>Received</th><th>Guest</th><th>Brand</th><th>Episode stage</th></tr></thead><tbody>${subs.map((s) => { const e = D.episodes.find((x) => x.id === s.episode_id); return `<tr class="click" ${e ? `data-ep="${esc(e.id)}"` : ''}><td>${esc(fmt(s.received_at))}</td><td>${esc(e ? guestNames(e) : s.submission_id)}</td><td>${esc(D.brands.find((b) => b.id === s.brand_id)?.name || '')}</td><td>${e ? `<span class="tag t-${STAGES[SI[e.stage]].who}">${esc(STAGES[SI[e.stage]].n)}</span>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">No forms yet. Add the Fillout form id in Settings, then Sync.</div>'}`;
  },
  docs() { return `<h1>Docs to make</h1><p class="mute">Forms received — make the SK Sir raw doc, host and guest questions and the teleprompter script, then send the guest doc to sales.</p>${table(byStage('form_received'), ['Form received', (e) => fmtD(e.stage_changed_at)])}<h2>Docs ready, not yet sent to sales</h2>${table(byStage('docs_ready'))}`; },
  recordings() { return `<h1>Recordings</h1><p class="mute">Studio person adds the Drive link. Zoom recordings come from the Zoom cloud.</p>${table(byStage('booked').sort((a, b) => new Date(a.recording_at) - new Date(b.recording_at)), ['Recording', (e) => (MODES[e.recording_mode] || '') + ' · ' + fmt(e.recording_at)])}`; },
  editing() { return `<h1>Editing</h1><p class="mute">Edited video + Canva social posts. Change notes from sales come back here.</p>${table(byStage('editing'), ['Editor', (e) => person(e.editor_id)?.name || 'Not assigned'])}`; },
  review() { return `<h1>Sales review</h1><p class="mute">Sales approves, or sends change notes back to the editor.</p>${table(byStage('review'), ['Latest version', (e) => 'v' + (of('versions', e).length || 0)])}`; },
  publish() { return `<h1>Publish</h1><p class="mute">Approved by sales — publish on every platform, paste each link.</p>${table(byStage('ready'))}<h2>Published</h2>${table(byStage('published'), ['Links', (e) => of('publish_targets', e).filter((p) => p.url).length + ' platforms'])}`; },
  team() {
    return `<div class="head"><div><h1>Team</h1><p class="mute">People only for now — logins and per-team dashboards come later.</p></div><button class="pri" data-do="addMember">Add person</button></div>
    <table class="stack"><thead><tr><th>Name</th><th>Email</th><th>Team</th><th>Episodes</th><th></th></tr></thead><tbody>${D.team_members.map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.email)}</td><td><span class="tag t-${m.team === 'admin' ? 'done' : m.team}">${esc(TEAM[m.team])}</span></td><td>${D.episodes.filter((e) => e.sales_rep_id === m.id || e.editor_id === m.id).length}</td><td><button class="link" data-do="toggleMember" data-id="${esc(m.id)}">${m.active ? 'Deactivate' : 'Activate'}</button></td></tr>`).join('')}</tbody></table>`;
  },
  settings() {
    const b = D.brands;
    return `<h1>Settings</h1><h2>Brands</h2>${b.map((x) => `<form class="panel" data-brand="${esc(x.id)}" style="margin-bottom:10px"><div class="row"><label>Brand<input name="name" value="${esc(x.name)}"></label><label>Fillout form id<input name="fillout_form_id" value="${esc(x.fillout_form_id)}" placeholder="from the Fillout form URL"></label></div><label>Doc format notes<textarea name="doc_format_notes" rows="2">${esc(x.doc_format_notes)}</textarea></label><label class="chk"><input type="checkbox" name="active" ${x.active ? 'checked' : ''}> Active</label><div class="row"><button class="pri" type="submit">Save brand</button></div></form>`).join('')}
    <button data-do="addBrand">Add brand</button>
    <h2>Workflow</h2><form class="panel" id="wf"><div class="row"><label>Fillout check time (IST)<input name="fillout_sync_time_ist" value="${esc(setting('fillout_sync_time_ist', '09:00'))}"></label><label>Flag as waiting after (days)<input name="stale_after_days" type="number" min="1" value="${esc(setting('stale_after_days', 2))}"></label></div>
    <label>Publish platforms (one per line)<textarea name="publish_platforms" rows="5">${esc(setting('publish_platforms', []).join('\n'))}</textarea></label>
    <label>Canva social formats (one per line)<textarea name="social_formats" rows="4">${esc(setting('social_formats', []).join('\n'))}</textarea></label><div class="row"><button class="pri" type="submit">Save workflow</button></div></form>
    <p class="mute" style="margin-top:14px">${LIVE ? 'Connected to Supabase.' : 'Demo mode: sample data, nothing is saved. Fill in app/config.js to connect Supabase.'}</p>${LIVE ? '<button data-do="logout">Sign out</button>' : ''}`;
  },
};
function filters(withStage) {
  const reps = D.team_members.filter((m) => m.team === 'sales');
  return `<div class="filters"><input id="fq" placeholder="Search guest or company" value="${esc(filt.q)}" aria-label="Search"><select id="frep" aria-label="Sales rep"><option value="">All sales reps</option>${reps.map((r) => `<option value="${esc(r.id)}" ${filt.rep === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>
  ${withStage ? `<select id="fst" aria-label="Stage"><option value="">All stages</option>${STAGES.map((s) => `<option value="${s.k}" ${filt.stage === s.k ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select>` : ''}</div>`;
}

// ---------- Episode file (drawer) ----------
function opts(list, cur, empty) { return `<option value="">${esc(empty)}</option>` + list.map((m) => `<option value="${esc(m.id)}" ${m.id === cur ? 'selected' : ''}>${esc(m.name)}</option>`).join(''); }
function nextBox(ep) {
  const i = SI[ep.stage], s = STAGES[i];
  if (ep.stage === 'published') return '<p class="mute">Live on all platforms.</p>';
  const head = `<p class="mute">Held by <span class="tag t-${s.who}">${TEAM[s.who]}</span></p>`;
  const go = (label) => `<div class="row"><button class="pri" data-do="advance">${esc(label)}</button></div>`;
  switch (ep.stage) {
    case 'converted': return head + `<p class="mute">Send the guest the ${esc(brandOf(ep)?.name || '')} Fillout podcast form after the meeting is set.</p>` + go(s.act);
    case 'form_sent': return head + `<p class="mute">Moves on its own when the Fillout sync finds the form. Use this only if the guest sent details another way.</p>` + go(s.act);
    case 'form_received': {
      const have = Object.keys(DOCS).filter((k) => of('documents', ep).some((d) => d.kind === k));
      return head + `<p class="mute">Docs made: ${have.length}/4. Add each doc link below (Claude writing them in your exact format comes next).</p>
      <div class="row"><select id="dkind">${Object.entries(DOCS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select><input id="durl" placeholder="Google Doc / Canva link"><button data-do="addDoc">Add</button></div>
      <div class="row"><button disabled title="Phase 1b: needs 10-15 sample docs first">Generate all 4 with Claude</button></div>` + go(s.act);
    }
    case 'docs_ready': return head + `<p class="mute">Send the guest questions doc to ${esc(person(ep.sales_rep_id)?.name || 'the sales rep')}.</p>` + go(s.act);
    case 'with_sales': return head + go(s.act);
    case 'awaiting_guest': return head + `<div class="row"><select id="rmode">${Object.entries(MODES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select><input id="rat" type="datetime-local" aria-label="Recording date and time"></div>` + go(s.act);
    case 'booked': return head + `<p class="mute">${ep.recording_mode === 'zoom' ? 'Zoom: paste the Zoom cloud link (auto-pull comes with the nightly Zoom script).' : 'Studio: paste the Drive link of the studio recording.'}</p>
      <div class="row"><select id="rsrc"><option value="drive" ${ep.recording_mode !== 'zoom' ? 'selected' : ''}>Drive</option><option value="zoom" ${ep.recording_mode === 'zoom' ? 'selected' : ''}>Zoom cloud</option><option value="other">Other</option></select><input id="rurl" placeholder="Recording link"></div>
      <div class="row"><select id="red">${opts(D.team_members.filter((m) => m.team === 'editor' && m.active), ep.editor_id, 'Assign editor')}</select></div>` + go(s.act);
    case 'editing': {
      const open = of('change_notes', ep).filter((c) => !c.resolved);
      return head + (open.length ? `<p class="late">${open.length} change note(s) to fix — see below.</p>` : '') + `<div class="row"><input id="vurl" placeholder="Edited video link"><input id="vnote" placeholder="What changed (optional)"></div>
      <p class="mute">Canva social posts for this episode are listed below — add each design link.</p>` + go(`Upload v${of('versions', ep).length + 1} for review`);
    }
    case 'review': return head + `<label>Change notes (only if edits are needed)<textarea id="cn" rows="3"></textarea></label><div class="row"><button data-do="edits">Request edits</button><button class="pri" data-do="advance">${esc(s.act)}</button></div>`;
    case 'ready': return head + `<p class="mute">Paste each platform link in “Publish” below, then mark published.</p>` + go('Mark published');
    default: return head + go(s.act);
  }
}
function drawer() {
  const ep = D.episodes.find((e) => e.id === openId); if (!ep) { closeDrawer(); return; }
  const i = SI[ep.stage], gs = of('guests', ep).sort((a, b) => a.position - b.position);
  const sub = D.fillout_submissions.find((s) => s.episode_id === ep.id);
  const vers = of('versions', ep).sort((a, b) => a.number - b.number), notes = of('change_notes', ep);
  const posts = of('social_posts', ep), pubs = of('publish_targets', ep);
  const acts = of('activity', ep).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  $('drawer').innerHTML = `<div class="dh"><div><span class="mute">${esc(brandOf(ep)?.name || '')}</span><h2 style="margin:2px 0">${esc(guestNames(ep))}</h2><span class="mute">${esc(ep.company || '')}</span></div><button data-do="close">Close</button></div>
  <div class="steps">${STAGES.map((s, j) => `<i class="${j < i ? 'ok' : j === i ? 'cur' : ''}" title="${esc(s.n)}"></i>`).join('')}</div>
  <div class="sec now"><h5>Now: ${esc(STAGES[i].n)}</h5>${nextBox(ep)}</div>
  <div class="sec"><h5>Details</h5><div class="row"><label>Company<input id="xco" value="${esc(ep.company)}"></label><label>Brand<select id="xbr">${D.brands.map((b) => `<option value="${esc(b.id)}" ${b.id === ep.brand_id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label></div>
   <div class="row"><label>Sales rep<select id="xrep">${opts(D.team_members.filter((m) => m.team === 'sales'), ep.sales_rep_id, 'None')}</select></label><label>Editor<select id="xed">${opts(D.team_members.filter((m) => m.team === 'editor'), ep.editor_id, 'None')}</select></label></div>
   <div class="row"><label>Recording<select id="xmode"><option value="">Not set</option>${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${ep.recording_mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label><label>Stage (admin override)<select id="xst">${STAGES.map((s) => `<option value="${s.k}" ${s.k === ep.stage ? 'selected' : ''}>${esc(s.n)}</option>`).join('')}</select></label></div>
   <label>Notes<textarea id="xnotes" rows="2">${esc(ep.notes)}</textarea></label><div class="row"><button data-do="saveDetails">Save details</button></div></div>
  <div class="sec"><h5>Guests (${gs.length}/4)${gs.length < 4 ? '<button class="link" data-do="addGuest">Add guest</button>' : ''}</h5><ul class="list">${gs.map((g) => `<li><span><b>${esc(g.name)}</b>${g.job_title ? ' · ' + esc(g.job_title) : ''}${g.email ? ' · ' + esc(g.email) : ''}${g.linkedin ? ' · ' + lnk(g.linkedin, 'LinkedIn') : ''}</span><button class="link danger" data-do="delRow" data-t="guests" data-id="${esc(g.id)}">Remove</button></li>`).join('') || '<li class="mute">No guests yet.</li>'}</ul></div>
  <div class="sec"><h5>Documents</h5><ul class="list">${Object.entries(DOCS).map(([k, v]) => { const d = of('documents', ep).find((x) => x.kind === k); return `<li><span>${esc(v)}</span><span>${d ? lnk(d.url, 'Open') + ` <button class="link danger" data-do="delRow" data-t="documents" data-id="${esc(d.id)}">Remove</button>` : '<span class="mute">Not made</span>'}</span></li>`; }).join('')}</ul></div>
  <div class="sec"><h5>Recording${ep.recording_at ? ' · ' + esc(fmt(ep.recording_at)) : ''}</h5><ul class="list">${of('recordings', ep).map((r) => `<li><span>${esc(r.source)}</span>${lnk(r.url, 'Open recording')}</li>`).join('') || '<li class="mute">No recording yet.</li>'}</ul></div>
  <div class="sec"><h5>Versions and change notes</h5><ul class="list">${vers.map((v) => `<li><span><b>v${v.number}</b> ${esc(v.note || '')}</span>${lnk(v.video_url, 'Watch')}</li>`).join('') || '<li class="mute">No versions yet.</li>'}</ul>
   ${notes.length ? `<ul class="list">${notes.map((c) => `<li><span>${c.resolved ? '✓ ' : ''}${c.version_number ? 'v' + c.version_number + ': ' : ''}${esc(c.note)}</span>${c.resolved ? '' : `<button class="link" data-do="resolve" data-id="${esc(c.id)}">Mark fixed</button>`}</li>`).join('')}</ul>` : ''}</div>
  <div class="sec"><h5>Canva social posts<button class="link" data-do="makePosts">Add standard set</button></h5><ul class="list">${posts.map((p) => `<li><span>${esc(p.platform)} · <span class="mute">${esc(p.status)}</span></span><span>${p.canva_url ? lnk(p.canva_url, 'Canva') : `<button class="link" data-do="postLink" data-id="${esc(p.id)}">Add link</button>`} <button class="link" data-do="postStatus" data-id="${esc(p.id)}">${p.status === 'draft' ? 'Approve' : p.status === 'approved' ? 'Mark posted' : 'Reset'}</button></span></li>`).join('') || '<li class="mute">None yet.</li>'}</ul></div>
  ${i >= SI.ready ? `<div class="sec"><h5>Publish</h5><ul class="list">${setting('publish_platforms', []).map((p) => { const t = pubs.find((x) => x.platform === p); return `<li><span>${t?.url ? '✓ ' : ''}${esc(p)}</span>${t?.url ? lnk(t.url, 'Open') : `<button class="link" data-do="pubLink" data-p="${esc(p)}">Add link</button>`}</li>`; }).join('')}</ul></div>` : ''}
  ${sub ? `<div class="sec"><h5>Fillout answers</h5><pre>${esc((sub.payload?.questions || []).map((q) => `${q.name}: ${typeof q.value === 'string' ? q.value : JSON.stringify(q.value)}`).join('\n'))}</pre></div>` : ''}
  <div class="sec"><h5>Activity</h5><ul class="list">${acts.map((a) => `<li><span>${esc(a.message)}</span><span class="mute">${esc(fmt(a.created_at))}</span></li>`).join('') || '<li class="mute">Nothing yet.</li>'}</ul></div>
  <div class="row"><button class="danger" data-do="delEp">Delete episode</button></div>`;
  $('drawer').classList.add('open'); $('shade').classList.add('open');
}
function closeDrawer() { openId = null; $('drawer').classList.remove('open'); $('shade').classList.remove('open'); }

// ---------- Small modal form ----------
function ask(title, fields, onOk) {
  const m = $('modal');
  m.innerHTML = `<form class="mbox"><h3 style="margin-top:0">${esc(title)}</h3>${fields.map((f) => f.options
    ? `<label>${esc(f.label)}<select name="${f.name}">${f.options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`
    : `<label>${esc(f.label)}<input name="${f.name}" ${f.req ? 'required' : ''} placeholder="${esc(f.ph || '')}"></label>`).join('')}
    <div class="row"><button type="button" data-x>Cancel</button><button class="pri" type="submit">Save</button></div></form>`;
  m.hidden = false;
  const f = m.querySelector('form'); f.querySelector('input,select')?.focus();
  f.querySelector('[data-x]').onclick = () => (m.hidden = true);
  f.onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); m.hidden = true; run(() => onOk(v)); };
}

// ---------- Actions ----------
const val = (id) => ($(id)?.value || '').trim();
async function advance(ep) {
  const i = SI[ep.stage], s = STAGES[i];
  const patch = { stage: STAGES[i + 1].k };
  if (ep.stage === 'awaiting_guest') { patch.recording_mode = val('rmode') || 'zoom'; if (val('rat')) patch.recording_at = new Date(val('rat')).toISOString(); }
  if (ep.stage === 'booked') { if (val('rurl')) await api.ins('recordings', { episode_id: ep.id, source: val('rsrc') || 'drive', url: val('rurl') }); if (val('red')) patch.editor_id = val('red'); }
  if (ep.stage === 'editing') {
    const n = of('versions', ep).length + 1;
    await api.ins('versions', { episode_id: ep.id, number: n, video_url: val('vurl'), note: val('vnote') });
    for (const c of of('change_notes', ep).filter((c) => !c.resolved)) await api.upd('change_notes', c.id, { resolved: true });
  }
  await api.upd('episodes', ep.id, patch);
  await log(ep, s.act || STAGES[i + 1].n);
  toast(`${guestNames(ep)} → ${STAGES[i + 1].n}`);
}
const ACTIONS = {
  close: closeDrawer,
  new: () => ask('New lead', [{ name: 'g', label: 'Guest name', req: 1 }, { name: 'co', label: 'Company' }, { name: 'rep', label: 'Sales rep', options: [['', 'None'], ...D.team_members.filter((m) => m.team === 'sales').map((m) => [m.id, m.name])] }, { name: 'br', label: 'Brand', options: D.brands.map((b) => [b.id, b.name]) }],
    async (v) => { const ep = await api.ins('episodes', { brand_id: v.br || null, company: v.co, sales_rep_id: v.rep || null, stage: 'lead', title: v.g, stage_changed_at: now() }); await api.ins('guests', { episode_id: ep.id, position: 1, name: v.g }); await log(ep, 'Lead created'); openId = ep.id; }),
  advance: () => { const ep = cur(); run(() => advance(ep)); },
  edits: () => { const ep = cur(), note = val('cn'); if (!note) { toast('Write the change notes first'); return; }
    run(async () => { await api.ins('change_notes', { episode_id: ep.id, version_number: of('versions', ep).length, note }); await api.upd('episodes', ep.id, { stage: 'editing' }); await log(ep, 'Sales requested edits'); toast('Sent back to the editor'); }); },
  addDoc: () => { const ep = cur(), k = val('dkind'), u = val('durl'); if (!u) { toast('Paste the link first'); return; }
    run(async () => { const old = of('documents', ep).find((d) => d.kind === k); if (old) await api.del('documents', old.id); await api.ins('documents', { episode_id: ep.id, kind: k, url: u }); await log(ep, DOCS[k] + ' added'); }); },
  saveDetails: () => { const ep = cur(); run(async () => {
    const patch = { company: val('xco'), brand_id: val('xbr') || null, sales_rep_id: val('xrep') || null, editor_id: val('xed') || null, recording_mode: val('xmode') || null, notes: $('xnotes').value };
    if (val('xst') !== ep.stage) patch.stage = val('xst');
    await api.upd('episodes', ep.id, patch); if (patch.stage) await log(ep, 'Admin moved stage to ' + STAGES[SI[patch.stage]].n); toast('Saved'); }); },
  addGuest: () => { const ep = cur(); ask('Add guest', [{ name: 'name', label: 'Name', req: 1 }, { name: 'job_title', label: 'Title' }, { name: 'email', label: 'Email' }, { name: 'linkedin', label: 'LinkedIn URL' }],
    async (v) => { await api.ins('guests', { episode_id: ep.id, position: of('guests', ep).length + 1, ...v }); await log(ep, 'Guest added: ' + v.name); }); },
  delRow: (b) => run(() => api.del(b.dataset.t, b.dataset.id)),
  resolve: (b) => run(() => api.upd('change_notes', b.dataset.id, { resolved: true })),
  makePosts: () => { const ep = cur(); run(async () => { for (const p of setting('social_formats', [])) if (!of('social_posts', ep).some((x) => x.platform === p)) await api.ins('social_posts', { episode_id: ep.id, platform: p, status: 'draft' }); }); },
  postLink: (b) => ask('Canva design link', [{ name: 'u', label: 'Link', req: 1, ph: 'https://www.canva.com/design/…' }], (v) => api.upd('social_posts', b.dataset.id, { canva_url: v.u })),
  postStatus: (b) => { const p = D.social_posts.find((x) => x.id === b.dataset.id); run(() => api.upd('social_posts', p.id, { status: { draft: 'approved', approved: 'posted', posted: 'draft' }[p.status] })); },
  pubLink: (b) => { const ep = cur(); ask(b.dataset.p + ' link', [{ name: 'u', label: 'Published link', req: 1 }], async (v) => {
    const t = of('publish_targets', ep).find((x) => x.platform === b.dataset.p);
    if (t) await api.upd('publish_targets', t.id, { url: v.u, published_at: now() }); else await api.ins('publish_targets', { episode_id: ep.id, platform: b.dataset.p, url: v.u, published_at: now() }); }); },
  delEp: () => { const ep = cur(); ask(`Delete ${guestNames(ep)}? Type DELETE to confirm`, [{ name: 'c', label: 'Confirm', req: 1 }], async (v) => { if (v.c !== 'DELETE') { toast('Not deleted'); return; } await api.del('episodes', ep.id); closeDrawer(); }); },
  addMember: () => ask('Add person', [{ name: 'name', label: 'Name', req: 1 }, { name: 'email', label: 'Email' }, { name: 'team', label: 'Team', options: Object.entries(TEAM).filter(([k]) => k !== 'done').map(([k, v]) => [k, v]) }], (v) => api.ins('team_members', { ...v, active: true })),
  toggleMember: (b) => { const m = D.team_members.find((x) => x.id === b.dataset.id); run(() => api.upd('team_members', m.id, { active: !m.active })); },
  addBrand: () => ask('Add brand', [{ name: 'name', label: 'Brand name', req: 1, ph: 'She & Success' }, { name: 'fillout_form_id', label: 'Fillout form id' }], (v) => api.ins('brands', { ...v, active: true })),
  sync: () => run(async () => {
    if (!LIVE) { toast('Demo mode: sync runs once Supabase is connected'); return; }
    const { data, error } = await sb.functions.invoke('fillout-sync'); if (error) throw error;
    await api.load(); toast('Fillout: ' + JSON.stringify(data.added));
  }),
  logout: async () => { await sb.auth.signOut(); location.reload(); },
};
const cur = () => D.episodes.find((e) => e.id === openId);

// ---------- Render + events ----------
function render() {
  const h = location.hash.slice(1); view = VIEWS[h] ? h : 'overview';
  $('nav').innerHTML = Object.entries(VIEWS).map(([k, v]) => { const c = VIEW_COUNT[k]?.(); return `<a href="#${k}" ${k === view ? 'aria-current="page"' : ''}>${esc(v)}${c ? `<span>${c}</span>` : ''}</a>`; }).join('');
  const focus = document.activeElement?.id, pos = document.activeElement?.selectionStart;
  $('main').innerHTML = RENDER[view]();
  if (focus && $(focus) && $('main').contains($(focus))) { $(focus).focus(); try { $(focus).setSelectionRange(pos, pos); } catch {} }
  if (openId) drawer();
}
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-ep],[data-do],[data-go]'); if (!t) return;
  if (t.dataset.do) { ACTIONS[t.dataset.do]?.(t); return; }
  if (t.dataset.go) { location.hash = t.dataset.go; return; }
  if (t.dataset.ep) { openId = t.dataset.ep; drawer(); }
});
document.addEventListener('input', (ev) => { if (ev.target.id === 'fq') { filt.q = ev.target.value; render(); } });
document.addEventListener('change', (ev) => { if (ev.target.id === 'frep') { filt.rep = ev.target.value; render(); } if (ev.target.id === 'fst') { filt.stage = ev.target.value; render(); } });
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  if (f.dataset.brand) { ev.preventDefault(); const v = Object.fromEntries(new FormData(f)); run(async () => { await api.upd('brands', f.dataset.brand, { name: v.name, fillout_form_id: v.fillout_form_id, doc_format_notes: v.doc_format_notes, active: !!v.active }); toast('Brand saved'); }); }
  if (f.id === 'wf') { ev.preventDefault(); const v = Object.fromEntries(new FormData(f)); const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
    run(async () => { for (const [k, val2] of [['fillout_sync_time_ist', v.fillout_sync_time_ist], ['stale_after_days', +v.stale_after_days || 2], ['publish_platforms', lines(v.publish_platforms)], ['social_formats', lines(v.social_formats)]]) {
      if (D.settings.some((s) => s.key === k)) await api.upd('settings', k, { value: val2 }, 'key'); else await api.ins('settings', { key: k, value: val2 }); } toast('Workflow saved'); }); }
});
$('shade').addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('modal').hidden) $('modal').hidden = true; else closeDrawer(); } });
window.addEventListener('hashchange', render);

// ---------- Boot ----------
async function boot() {
  $('mode').textContent = LIVE ? 'Admin · CanadianSME' : 'Demo mode · sample data';
  if (!LIVE) { seed(); render(); return; }
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    $('shell').hidden = true; $('login').hidden = false;
    $('loginForm').onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email: $('lEmail').value, password: $('lPass').value }); if (error) $('lErr').textContent = error.message; else location.reload(); };
    return;
  }
  try { await api.load(); } catch (e) { $('main').innerHTML = `<p class="err">Could not load data: ${esc(e.message)}. Is this account in the admins table?</p>`; return; }
  render();
}
boot();
}
