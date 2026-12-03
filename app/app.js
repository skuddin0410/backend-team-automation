// Podcast CRM — every Fillout form, organised by brand and type of form.
// Uses Supabase when config.js has values; otherwise demo mode with sample data.
{
const CFG = window.PP_CONFIG || {};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseKey);
const STATUS = { new: 'New', reviewed: 'Read', not_fit: 'Not a fit' };
// Brands in the menu, in this order
const BRANDS = ['CanadianSME', 'She & Success', 'Indigenous', 'Startup Growth', 'Black Business', 'AI Business', 'B2B Market', 'Enable Canada', 'European SME'];
// Types of form, as tabs inside a brand (Podcast opens first)
const TYPES = { podcast: 'Podcast', email_interview: 'Email interview', article: 'Articles', awards: 'Awards', events: 'Events', contact: 'Contact us', other: 'Other forms' };
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';
const PAGE = 50;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
const day = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const when = (t) => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'never';
function toast(t) { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (e.style.display = 'none'), 3000); }
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('pcrm_' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('pcrm_' + k, JSON.stringify(v)); } catch {} } };

let sb = null, forms = [], subs = [], runs = [], live = false, busy = false;
const ui = { brand: store.get('brand', 'CanadianSME'), type: 'podcast', form: '', status: '', q: '', page: 0 };
const formName = (id) => forms.find((f) => f.id === id)?.name || '';

// ---------- data ----------
const COLS = 'id,form_id,brand,category,submitted_at,business_name,founder_name,email,phone,province,status,guests';
async function loadAll() {
  if (!LIVE) return demo();
  const f = await sb.from('forms').select('*').order('name'); if (f.error) throw f.error; forms = f.data;
  const all = [];
  for (let from = 0; ; from += 1000) {
    const r = await sb.from('submissions').select(COLS).order('submitted_at', { ascending: false }).range(from, from + 999);
    if (r.error) throw r.error; all.push(...r.data); if (r.data.length < 1000) break;
  }
  subs = all;
  const s = await sb.from('sync_runs').select('*').order('id', { ascending: false }).limit(10); runs = s.data || [];
}
async function getOne(id) {
  if (!LIVE) return subs.find((s) => s.id === id);
  const r = await sb.from('submissions').select('*').eq('id', id).single(); if (r.error) throw r.error; return r.data;
}
async function save(id, patch) {
  if (LIVE) { const r = await sb.from('submissions').update(patch).eq('id', id); if (r.error) throw r.error; }
  Object.assign(subs.find((s) => s.id === id) || {}, patch);
}
async function saveForm(id, patch) {
  if (LIVE) { const r = await sb.from('forms').update(patch).eq('id', id); if (r.error) throw r.error; }
  const f = forms.find((x) => x.id === id); Object.assign(f, patch);
  if (patch.brand || patch.category) subs.forEach((s) => { if (s.form_id === id) { s.brand = f.brand; s.category = f.category; } });
}
// Refresh: reload from the database at once, then ask Fillout for anything missed and reload again.
async function refresh() {
  if (busy) return;
  busy = true; render();
  try {
    if (LIVE) {
      await loadAll(); render();
      const { error } = await sb.functions.invoke('fillout-sync');
      if (error) throw error;
      await loadAll();
    } else await new Promise((r) => setTimeout(r, 600));
    toast('Up to date');
  } catch (e) { toast('Refresh failed: ' + e.message); }
  busy = false; render();
}
function listen() {
  sb.channel('subs').on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, (p) => {
    const r = p.new; if (!r?.id) return;
    const row = Object.fromEntries(COLS.split(',').map((k) => [k, r[k]]));
    const i = subs.findIndex((x) => x.id === r.id);
    if (i >= 0) subs[i] = { ...subs[i], ...row };
    else { subs.unshift(row); toast(`New ${TYPES[r.category] || 'form'}: ${r.business_name || 'submission'} (${r.brand})`); }
    if (route()[0] !== 'record') render();
  }).subscribe((st) => { live = st === 'SUBSCRIBED'; if (route()[0] !== 'record') render(); });
}

// ---------- demo data (invented) ----------
function demo() {
  if (forms.length) return;
  const now = Date.now(), ago = (d) => new Date(now - d * 864e5).toISOString();
  const F = (id, brand, category, name) => ({ id, brand, category, name, active: true, webhook_id: '1', responses: 0, last_synced_at: ago(0.2) });
  forms = [F('f1', 'CanadianSME', 'podcast', 'Podcast Submission'), F('f2', 'CanadianSME', 'email_interview', 'Email Interview Form 2025'), F('f3', 'CanadianSME', 'awards', 'RBC Small Business Awards (upto 10 employees)'),
    F('f4', 'CanadianSME', 'awards', 'Tech Business of the Year - 2025'), F('f5', 'CanadianSME', 'events', 'Exhibitor Registration Form Summit 2026'), F('f6', 'CanadianSME', 'contact', 'Contact Us'),
    F('f7', 'She & Success', 'podcast', 'She & Success Podcast Submission'), F('f8', 'She & Success', 'awards', 'Indigenous Woman Entrepreneur of the Year'), F('f9', 'Startup Growth', 'podcast', 'Startup Growth Podcast Submission'),
    F('f10', 'Black Business', 'email_interview', 'Black Business Magazine Email Interview Form'), F('f11', 'AI Business', 'podcast', 'AI Business Podcast Submission'), { ...F('f12', 'CanadianSME', 'other', 'Meeting with SK'), active: false }];
  const people = [['Northfield Analytics', 'Priya Malhotra', 'CEO', 'Ontario'], ['Bloom Skin Co.', 'Dana Whitford', 'Founder', 'British Columbia'], ['Fleetwise', 'Marcus Lee', 'Co-founder', 'Alberta'],
    ['Harbour Freight Labs', 'Tom Gallagher', 'President', 'Nova Scotia'], ['Maple Ledger', 'Sandra Choi', 'Managing Partner', 'Ontario'], ['Rise Studio', 'Leah Novak', 'Creative Director', 'Quebec'],
    ['Tidewater Solar', 'Omar Haddad', 'CEO', 'New Brunswick'], ['Crown Coffee', 'Nia Thompson', 'Owner', 'Manitoba'], ['Laurentian Tools', 'Paul Martel', 'General Manager', 'Quebec'],
    ['Prairie Code', 'Ivy Chen', 'CTO', 'Saskatchewan'], ['Kindred HR', 'Ruth Asante', 'Principal', 'Ontario'], ['Ubuntu Ventures', 'Kemi Adeyemi', 'Founder', 'Alberta']];
  const pick = [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0, 1, 2, 6];
  subs = pick.map((fi, i) => {
    const f = forms[fi], [co, name, title, prov] = people[i % people.length];
    const guests = f.category === 'podcast' ? [{ name, title, phone: '', bio: [{ url: 'https://example.com/bio.pdf', filename: 'Bio.pdf' }], headshot: null }] : [];
    if (f.category === 'podcast' && i % 4 === 2) guests.push({ name: 'Ana Ruiz', title: 'COO', phone: '', bio: null, headshot: null });
    const answers = [['Business Name', 'ShortAnswer', co], ["Founder's Name", 'ShortAnswer', name], ['Website', 'ShortAnswer', 'https://example.com'],
      ['Work Email Only', 'EmailInput', name.split(' ')[0].toLowerCase() + '@example.com'], ['Phone number', 'PhoneNumber', '+1 416 555 01' + String(10 + i)], ['Province', 'ShortAnswer', prov], ['No of Employees', 'ShortAnswer', String(5 + i * 3)],
      ['Description of your business, products and services offered', 'LongAnswer', `${co} helps Canadian small businesses work smarter.`]].map(([q, type, value]) => ({ q, type, value }));
    return { id: 'demo' + i, form_id: f.id, brand: f.brand, category: f.category, submitted_at: ago(i * 2.3), business_name: co, founder_name: name,
      email: answers[3].value, phone: answers[4].value, province: prov, status: i < 3 ? 'new' : i % 6 === 5 ? 'not_fit' : 'reviewed', guests, answers, notes: '' };
  });
  forms.forEach((f) => (f.responses = subs.filter((s) => s.form_id === f.id).length));
  runs = [{ id: 1, started_at: ago(0.2), finished_at: ago(0.2), result: { forms_checked: 11, copied: 3 } }];
}

// ---------- views ----------
function route() { const h = location.hash.slice(1); if (h.startsWith('s-')) return ['record', h.slice(2)]; return [h === 'settings' ? 'settings' : 'list', null]; }

function render() {
  const [v, id] = route();
  const nNew = (b) => subs.filter((s) => s.status === 'new' && (!b || s.brand === b)).length;
  const shown = BRANDS.filter((b) => forms.some((f) => f.brand === b && f.active) || subs.some((s) => s.brand === b));
  $('nav').innerHTML = shown.map((b) => { const n = nNew(b); return `<a href="#" data-nav="${esc(b)}" ${v !== 'settings' && ui.brand === b ? 'aria-current="page"' : ''}>${esc(b)}${n ? `<span class="n">${n}</span>` : ''}</a>`; }).join('')
    + `<a href="#" data-nav="" class="allnav" ${v !== 'settings' && !ui.brand ? 'aria-current="page"' : ''}>All forms${nNew() ? `<span class="n">${nNew()}</span>` : ''}</a>`;
  $('nav2').innerHTML = `<a href="#settings" ${v === 'settings' ? 'aria-current="page"' : ''}>Settings</a>`;
  if (v === 'settings') return settings();
  if (v === 'record') return record(id);
  list();
}

// types that have forms in the chosen brand, in fixed order
function typesFor(brand) {
  const have = new Set([...forms.filter((f) => f.active && (!brand || f.brand === brand)).map((f) => f.category), ...subs.filter((s) => !brand || s.brand === brand).map((s) => s.category)]);
  const list = Object.keys(TYPES).filter((t) => have.has(t));
  return list.length ? list : ['podcast'];
}
function filtered() {
  const q = ui.q.toLowerCase();
  return subs.filter((s) => (!ui.brand || s.brand === ui.brand) && s.category === ui.type && (!ui.form || s.form_id === ui.form) && (!ui.status || s.status === ui.status) &&
    (!q || [s.business_name, s.founder_name, s.email, s.province, ...(s.guests || []).map((g) => g.name)].join(' ').toLowerCase().includes(q)));
}
function list() {
  const types = typesFor(ui.brand);
  if (!types.includes(ui.type)) { ui.type = types[0]; ui.form = ''; }
  const inBrand = subs.filter((s) => !ui.brand || s.brand === ui.brand);
  const inType = inBrand.filter((s) => s.category === ui.type);
  const typeForms = forms.filter((f) => (!ui.brand || f.brand === ui.brand) && f.category === ui.type && (f.active || inType.some((s) => s.form_id === f.id)))
    .map((f) => ({ ...f, n: inType.filter((s) => s.form_id === f.id).length })).sort((a, b) => b.n - a.n);
  if (ui.form && !typeForms.some((f) => f.id === ui.form)) ui.form = '';
  const rows = filtered(), pages = Math.max(1, Math.ceil(rows.length / PAGE));
  ui.page = Math.min(ui.page, pages - 1);
  const show = rows.slice(ui.page * PAGE, ui.page * PAGE + PAGE);
  const last = forms.map((f) => f.last_synced_at).filter(Boolean).sort().pop();
  const keep = document.activeElement?.id === 'q';
  const days = (n) => inType.filter((s) => Date.now() - new Date(s.submitted_at) < n * 864e5).length;
  const many = typeForms.length > 1;
  const people = (s) => (s.guests || []).map((g) => `${esc(g.name)}${g.title ? `<small>${esc(g.title)}</small>` : ''}`).join('') || esc(s.founder_name || '');
  $('main').innerHTML = `<div class="top"><div><h1>${esc(ui.brand || 'All forms')}</h1><p class="mute">Fillout forms · arrive instantly · <span class="live ${live || !LIVE ? '' : 'off'}"><i></i>${LIVE ? (live ? 'live' : 'connecting…') : 'demo'}</span> · last full check ${esc(when(last))}</p></div>
    <button class="refresh ${busy ? 'spin' : ''}" id="refresh" ${busy ? 'disabled' : ''}>${ICON}${busy ? 'Refreshing…' : 'Refresh'}</button></div>
  <div class="tabs">${types.map((t) => { const c = inBrand.filter((s) => s.category === t); const n = c.filter((s) => s.status === 'new').length;
    return `<button data-type="${t}" aria-pressed="${ui.type === t}">${esc(TYPES[t])}<span>${c.length}</span>${n ? `<em>${n} new</em>` : ''}</button>`; }).join('')}</div>
  ${ui.brand === 'Indigenous' && !inBrand.some((s) => s.category === 'podcast') && ui.type === 'podcast' ? '<p class="hint">No Indigenous podcast form in Fillout yet — send the link and it will show here.</p>' : ''}
  <div class="stats"><span><b>${inType.filter((s) => s.status === 'new').length}</b>new</span><span><b>${days(7)}</b>this week</span><span><b>${days(30)}</b>last 30 days</span><span><b>${inType.length}</b>total</span></div>
  <div class="bar"><input id="q" placeholder="Search business, person, email, province" value="${esc(ui.q)}" aria-label="Search">
    ${many ? `<select id="fm" aria-label="Form"><option value="">All ${typeForms.length} ${esc(TYPES[ui.type].toLowerCase())} forms</option>${typeForms.map((f) => `<option value="${esc(f.id)}" ${ui.form === f.id ? 'selected' : ''}>${esc(f.name)} (${f.n})</option>`).join('')}</select>` : ''}
    <select id="st" aria-label="Status"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${ui.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  ${show.length ? `<table><thead><tr><th>Submitted</th><th>Business</th><th>${ui.type === 'podcast' ? 'Guests' : 'Person'}</th><th>Email</th><th>Phone</th><th>Province</th>${many && !ui.form ? '<th>Form</th>' : ''}${ui.brand ? '' : '<th>Brand</th>'}<th>Status</th></tr></thead><tbody>
  ${show.map((s) => `<tr data-id="${esc(s.id)}" class="${s.status === 'new' ? 'isnew' : ''}"><td class="d">${esc(day(s.submitted_at))}</td><td><b>${esc(s.business_name || '—')}</b></td><td>${people(s)}</td><td>${esc(s.email)}</td><td class="d">${esc(s.phone)}</td><td>${esc(s.province)}</td>${many && !ui.form ? `<td class="fn">${esc(formName(s.form_id))}</td>` : ''}${ui.brand ? '' : `<td>${esc(s.brand)}</td>`}<td><span class="pill ${esc(s.status)}">${esc(STATUS[s.status])}</span></td></tr>`).join('')}
  </tbody></table><div class="pager"><span class="mute">${ui.page * PAGE + 1}–${ui.page * PAGE + show.length} of ${rows.length}</span><button id="prev" ${ui.page ? '' : 'disabled'}>Previous</button><button id="next" ${ui.page < pages - 1 ? '' : 'disabled'}>Next</button></div>`
  : `<div class="empty">${inType.length ? 'Nothing matches these filters.' : 'No forms submitted here yet.'}</div>`}`;
  if (keep) { const i = $('q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

function fileLinks(v, img) {
  const arr = Array.isArray(v) ? v : v && typeof v === 'object' ? [v] : [];
  return arr.filter((f) => safe(f.url)).map((f) => img ? `<a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="${esc(f.filename || 'image')}" loading="lazy"></a>` : `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.filename || 'Open file')}</a>`).join(' ');
}
function answer(a) {
  const v = a.value;
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '<span class="mute">—</span>';
  if (/file/i.test(a.type)) return fileLinks(v, /headshot|logo|photo/i.test(a.q)) || '<span class="mute">—</span>';
  if (/signature/i.test(a.type)) return safe(v) ? `<img src="${esc(v)}" alt="Signature">` : esc(v);
  if (typeof v === 'string' && safe(v)) return `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>`;
  if (typeof v === 'object') return esc(JSON.stringify(v));
  return esc(v);
}
async function record(id) {
  $('main').innerHTML = '<p class="mute">Loading…</p>';
  let s; try { s = await getOne(id); } catch (e) { $('main').innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  if (!s) { $('main').innerHTML = '<a class="back" href="#">← Back to the list</a><p>Not found.</p>'; return; }
  const gs = s.guests || [];
  $('main').innerHTML = `<a class="back" href="#">← Back to the list</a>
  <div class="top"><div><h1>${esc(s.business_name || 'Submission')}</h1><p class="mute">${esc(s.brand)} · ${esc(formName(s.form_id) || TYPES[s.category] || '')} · submitted ${esc(day(s.submitted_at))}</p></div></div>
  <div class="rec"><div>
    <div class="card"><h3>Guests (${gs.length})</h3><div class="guests">${gs.map((g) => { const hs = (Array.isArray(g.headshot) ? g.headshot : [g.headshot]).find((f) => f && safe(f.url));
      return `<div class="guest">${hs ? `<img src="${esc(hs.url)}" alt="">` : '<div class="ph"></div>'}<div><b>${esc(g.name)}</b><span class="mute">${esc(g.title)}</span>${g.phone ? `<div>${esc(g.phone)}</div>` : ''}<div>${fileLinks(g.bio) || '<span class="mute">No bio file</span>'}</div></div></div>`; }).join('') || '<p class="mute">No guest names in this form.</p>'}</div></div>
    <div class="card"><h3>Contact</h3><dl><dt>Founder</dt><dd>${esc(s.founder_name || '—')}</dd><dt>Email</dt><dd>${esc(s.email || '—')}</dd><dt>Phone</dt><dd>${esc(s.phone || '—')}</dd>
      <dt>Website</dt><dd>${safe(s.website) ? `<a href="${esc(s.website)}" target="_blank" rel="noopener">${esc(s.website)}</a>` : esc(s.website || '—')}</dd><dt>Province</dt><dd>${esc(s.province || '—')}</dd><dt>Employees</dt><dd>${esc(s.employees || '—')}</dd></dl></div>
    <div class="card"><h3>Full form</h3><ul class="qa">${(s.answers || []).map((a) => `<li><div class="q">${esc(a.q)}</div><div class="a">${answer(a)}</div></li>`).join('')}</ul></div>
  </div>
  <div class="side-box"><div class="card"><h3>Status</h3><div class="status">${Object.entries(STATUS).map(([k, n]) => `<button data-status="${k}" aria-pressed="${s.status === k}">${n}</button>`).join('')}</div>
    <label>Internal notes<textarea id="notes" rows="6">${esc(s.notes || '')}</textarea></label><button id="saveNotes">Save notes</button></div></div></div>`;
  $('main').dataset.id = s.id;
}
function settings() {
  const brands = [...BRANDS, ...new Set(forms.map((f) => f.brand).filter((b) => !BRANDS.includes(b)))];
  const sel = (id, name, opts, cur) => `<select data-form="${esc(id)}" data-field="${name}" aria-label="${name}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const group = (b) => forms.filter((f) => f.brand === b).sort((x, y) => (y.responses || 0) - (x.responses || 0));
  $('main').innerHTML = `<h1>Settings</h1>
  <h2>Fillout forms</h2><p class="mute">Every form in your Fillout account, filed by brand and type. Change a form's brand or type here and its submissions move with it. Switched-off forms (internal or test) are not imported.</p>
  ${brands.filter((b) => group(b).length).map((b) => `<details class="fgroup" ${b === ui.brand ? 'open' : ''}><summary><b>${esc(b)}</b> <span class="mute">${group(b).length} forms · ${group(b).reduce((a, f) => a + (f.responses || 0), 0)} submissions</span></summary>
    <table class="ftable"><thead><tr><th>Form</th><th>Brand</th><th>Type</th><th>Submissions</th><th>Instant</th><th>Import</th></tr></thead><tbody>
    ${group(b).map((f) => `<tr><td>${esc(f.name)}</td><td>${sel(f.id, 'brand', brands.map((x) => [x, x]), f.brand)}</td><td>${sel(f.id, 'category', Object.entries(TYPES), f.category)}</td><td>${f.responses ?? '…'}</td><td>${f.webhook_id ? 'On' : '<span class="mute">—</span>'}</td><td><label class="chk"><input type="checkbox" data-form="${esc(f.id)}" data-field="active" ${f.active ? 'checked' : ''}> ${f.active ? 'On' : 'Off'}</label></td></tr>`).join('')}
    </tbody></table></details>`).join('')}
  <h2>Full check history</h2>${runs.length ? `<table><thead><tr><th>Started</th><th>Result</th></tr></thead><tbody>${runs.map((r) => `<tr><td class="d">${esc(when(r.started_at))}</td><td>${r.result ? esc(Object.entries(r.result).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ')) : '<span class="mute">Running…</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No checks yet.</div>'}
  <p style="margin-top:20px"><button class="refresh" id="refresh">${ICON}Run a full check now</button></p>
  ${LIVE ? '<p><button id="logout">Sign out</button></p>' : '<p class="mute">Demo mode: sample data only.</p>'}`;
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { e.preventDefault(); ui.brand = nav.dataset.nav; ui.type = 'podcast'; ui.form = ''; ui.page = 0; store.set('brand', ui.brand); if (location.hash && location.hash !== '#') location.hash = ''; else render(); scrollTo(0, 0); return; }
  const t = e.target.closest('button,tr[data-id]'); if (!t) return;
  if (t.matches('tr[data-id]')) { location.hash = 's-' + t.dataset.id; return; }
  if (t.id === 'refresh') return refresh();
  if (t.dataset.type) { ui.type = t.dataset.type; ui.form = ''; ui.page = 0; return render(); }
  if (t.id === 'prev') { ui.page--; render(); scrollTo(0, 0); return; }
  if (t.id === 'next') { ui.page++; render(); scrollTo(0, 0); return; }
  const id = $('main').dataset.id;
  if (t.dataset.status) { save(id, { status: t.dataset.status }).then(() => { document.querySelectorAll('[data-status]').forEach((b) => b.setAttribute('aria-pressed', b === t)); toast('Status: ' + STATUS[t.dataset.status]); }).catch((er) => toast('Error: ' + er.message)); return; }
  if (t.id === 'saveNotes') { save(id, { notes: $('notes').value }).then(() => toast('Notes saved')).catch((er) => toast('Error: ' + er.message)); return; }
  if (t.id === 'logout') sb.auth.signOut().then(() => location.reload());
});
document.addEventListener('input', (e) => { if (e.target.id === 'q') { ui.q = e.target.value; ui.page = 0; list(); } });
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'st') { ui.status = el.value; ui.page = 0; list(); }
  if (el.id === 'fm') { ui.form = el.value; ui.page = 0; list(); }
  if (el.dataset.form && el.dataset.field) {
    const v = el.type === 'checkbox' ? el.checked : el.value;
    saveForm(el.dataset.form, { [el.dataset.field]: v }).then(() => { toast('Form updated'); render(); }).catch((er) => toast('Error: ' + er.message));
  }
});
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

// ---------- start ----------
async function boot() {
  $('mode').textContent = LIVE ? 'Admin' : 'Demo · sample data';
  if (LIVE) {
    try {
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
    } catch { document.body.innerHTML = '<p style="padding:24px">Could not reach Supabase from this page.</p>'; return; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      $('login').hidden = false;
      $('loginForm').onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email: $('lEmail').value, password: $('lPass').value }); if (error) $('lErr').textContent = error.message; else location.reload(); };
      return;
    }
  }
  $('shell').hidden = false; $('main').innerHTML = '<p class="mute">Loading submissions…</p>';
  try { await loadAll(); } catch (e) { $('main').innerHTML = `<p class="err">Could not load: ${esc(e.message)}</p>`; return; }
  if (LIVE && !forms.length) $('main').innerHTML = '<p class="err">Signed in, but this account is not an admin yet.</p>';
  else { render(); if (LIVE) listen(); }
}
boot();
}
