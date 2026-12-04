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

let sb = null, forms = [], subs = [], runs = [], docs = [], flags = new Map(), epMap = new Map(), team = [], mailboxes = [], settingsKV = {}, live = false, busy = false, TEAM = null;
const DOCK = { sk_main: 'Raw document', host: 'Host questions', guest: 'Guest questions' };
const gb = { brand: store.get('gbrand', 'CanadianSME') }; // one brand for the whole admin panel ('' = all brands)
const dui = { q: '', show: 'active', get brand() { return gb.brand; }, owner: '', kind: '' };
const cui = { q: '', status: '' };
const ICONS = { podcast: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>', email: '<path d="M4 4h16v16H4z"/><path d="m4 6 8 7 8-7"/>', article: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>' };
const ico = (k) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
let eps = [], working = '';
// The podcast journey, in order (team = who acts at that step)
const STAGES = [
  ['new', 'Form received', 'Docs team'], ['docs_ready', 'Docs ready', 'Docs team'], ['with_sales', 'With sales', 'Sales'], ['guest_link_sent', 'Guest link sent', 'Sales'], ['client_approved', 'Guest OK', 'Sales'],
  ['scheduled', 'Booked', 'Studio'], ['recorded', 'Recorded', 'Studio'], ['editing', 'Editing', 'Editors'], ['in_review', 'Admin check', 'Admin'],
  ['ready_for_client', 'Ready for client', 'Sales'], ['to_publish', 'Client told', 'Admin'], ['published', 'Published', 'Done']];
const STAGE = Object.fromEntries(STAGES.map(([k, n, t], i) => [k, { n, t, i }]));
const SALES0 = ['Rubeena', 'Sagarika', 'Sadiya'];
const EDITORS0 = ['Editor 1', 'Editor 2', 'Editor 3'];
// people come from Settings → Team; the defaults stay until everyone has a login
const uniq = (a) => [...new Set(a)];
const salesList = () => uniq([...team.filter((t) => t.role === 'sales' && t.active).map((t) => t.name), ...SALES0, ...mailboxes.map((m) => m.name)]);
const ROLE_NAME = { sales: 'Sales', editor: 'Editor', studio: 'Studio' };
const editorList = () => uniq([...team.filter((t) => t.role === 'editor' && t.active).map((t) => t.name), ...EDITORS0]);
const demoTag = (s) => s?.is_demo ? '<span class="demotag">DEMO</span>' : '';
const MODEL_MODES = { zoom: 'Zoom', studio: 'In studio', in_person: 'In person / event' };
const ui = { brand: store.get('gbrand', 'CanadianSME'), type: 'podcast', form: '', status: '', q: '', page: 0, navOpen: store.get('navOpen', true) };
// Find leads: saved filters
const lf = Object.assign({ q: '', brands: [], types: [], industries: [], sizes: [], provinces: [], from: '', to: '', status: '', email: true, dedupe: true }, store.get('leads', {}));
const sel = new Set();
const INDUSTRIES = ['Manufacturing', 'Technology & Software', 'AI & Data', 'Professional Services', 'Marketing & Media', 'Finance & Insurance', 'Real Estate & Construction', 'Health & Wellness', 'Retail & E-commerce', 'Food & Beverage', 'Education & Training', 'Non-profit & Associations', 'Transportation & Logistics', 'Energy & Environment', 'Hospitality & Tourism', 'HR & Staffing', 'Beauty & Fashion', 'Agriculture', 'Government & Public Sector', 'Other'];
const SIZES = ['1-10', '11-50', '51-200', '201-1000', '1000+'];
const PROV = { ON: 'Ontario', BC: 'British Columbia', AB: 'Alberta', QC: 'Quebec', MB: 'Manitoba', SK: 'Saskatchewan', NS: 'Nova Scotia', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', PE: 'Prince Edward Island', YT: 'Yukon', NT: 'Northwest Territories', NU: 'Nunavut' };
// "ON", "ontario", "Toronto, Ontario" → "Ontario"; anything else → "Outside Canada / other"
function province(raw) {
  const t = String(raw || '').trim(); if (!t) return '';
  const up = t.toUpperCase().replace(/[^A-Z ]/g, ' ');
  for (const [k, v] of Object.entries(PROV)) if (up.split(/\s+/).includes(k) || up.includes(v.toUpperCase()) || (k === 'QC' && /QU[EÉ]BEC/i.test(t)) || (k === 'PE' && /PEI/.test(up))) return v;
  if (/TORONTO|OTTAWA|MISSISSAUGA|BRAMPTON|WATERLOO|HAMILTON|LONDON ON/.test(up)) return 'Ontario';
  if (/VANCOUVER|VICTORIA/.test(up)) return 'British Columbia';
  if (/CALGARY|EDMONTON/.test(up)) return 'Alberta';
  if (/MONTR[EÉ]AL/.test(up)) return 'Quebec';
  return 'Outside Canada / other';
}
const formName = (id) => forms.find((f) => f.id === id)?.name || '';

// ---------- data ----------
const COLS = 'id,form_id,brand,category,submitted_at,business_name,founder_name,email,phone,website,province,employees,status,guests,industry,employee_band,is_demo';
// Everything in parallel; list rows come from a light view (guest names only, no file links)
async function pages(table, cols, order) {
  const key = table === 'podcast_doc_flags' ? 'submission_id' : 'id';
  const { count, error } = await sb.from(table).select(key, { count: 'exact', head: true }); if (error) throw error;
  const n = Math.max(1, Math.ceil((count || 0) / 1000));
  const res = await Promise.all(Array.from({ length: n }, (_, i) => { let q = sb.from(table).select(cols); if (order) q = q.order(order, { ascending: false }).order('id'); else q = q.order(key); return q.range(i * 1000, i * 1000 + 999); }));
  const bad = res.find((r) => r.error); if (bad) throw bad.error;
  return res.flatMap((r) => r.data);
}
async function loadAll() {
  if (!LIVE) return demo();
  const [f, all, s, fl, e, t, mb, kv] = await Promise.all([
    sb.from('forms').select('*').order('name'),
    pages('submission_rows', COLS, 'submitted_at'),
    sb.from('sync_runs').select('*').order('id', { ascending: false }).limit(10),
    pages('podcast_doc_flags', 'submission_id,raw,host,guest,from_sheet').catch(() => []),
    sb.from('podcast_episodes').select('*'),
    sb.from('team_members').select('*').order('role').order('name'),
    sb.from('sales_mailboxes').select('*').order('name'),
    sb.from('app_settings').select('*')]);
  if (f.error) throw f.error;
  forms = f.data; subs = all; runs = s.data || [];
  flags = new Map(fl.map((x) => [x.submission_id, x]));
  eps = e.data || []; epMap = new Map(eps.map((x) => [x.submission_id, x]));
  team = t.data || []; mailboxes = mb.data || [];
  settingsKV = Object.fromEntries((kv.data || []).map((r) => [r.key, r.value]));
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
    if (!['record', 'as'].includes(route()[0])) render();
  }).subscribe((st) => { live = st === 'SUBSCRIBED'; if (!['record', 'as'].includes(route()[0])) render(); });
  // podcast steps change from the sales, studio and editor dashboards too — keep the admin view current
  sb.channel('eps').on('postgres_changes', { event: '*', schema: 'public', table: 'podcast_episodes' }, (p) => {
    const r = p.new; if (!r?.submission_id) return;
    const cur = epMap.get(r.submission_id); if (cur) Object.assign(cur, r); else { eps.push(r); epMap.set(r.submission_id, r); }
    const [v, id] = route();
    if (v === 'podcast' || (v === 'pod' && id === r.submission_id && !document.activeElement?.matches('input,textarea,select'))) render();
  }).subscribe();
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
      email: answers[3].value, phone: answers[4].value, website: 'https://example.com', employees: String(5 + i * 3), industry: ['Manufacturing', 'Technology & Software', 'Professional Services', 'Food & Beverage', 'Marketing & Media'][i % 5], employee_band: ['1-10', '11-50', '51-200'][i % 3], province: prov, status: i < 3 ? 'new' : i % 6 === 5 ? 'not_fit' : 'reviewed', guests, answers, notes: '' };
  });
  forms.forEach((f) => (f.responses = subs.filter((s) => s.form_id === f.id).length));
  runs = [{ id: 1, started_at: ago(0.2), finished_at: ago(0.2), result: { forms_checked: 11, copied: 3 } }];
}

// ---------- views ----------
function route() { const h = location.hash.slice(1); if (h.startsWith('as-')) return ['as', decodeURIComponent(h.slice(3))]; if (h.startsWith('s-')) return ['record', h.slice(2)]; if (h.startsWith('p-') || h.startsWith('d-')) return ['pod', h.slice(2)]; if (h === 'docs') return ['podcast', null]; return [['settings', 'leads', 'podcast', 'email', 'articles'].includes(h) ? h : 'list', null]; }

function render() {
  if (TEAM) return; // team members have their own dashboard (team.js)
  const [v, id] = route();
  if (v !== 'as') window.TeamDash?.stop();
  const nNew = (b) => subs.filter((s) => s.status === 'new' && (!b || s.brand === b)).length;
  const shown = BRANDS.filter((b) => forms.some((f) => f.brand === b && f.active) || subs.some((s) => s.brand === b));
  const onList = v === 'list';
  const inB = (s) => !gb.brand || s.brand === gb.brand;
  const todo = subs.filter((s) => s.category === 'podcast' && inB(s) && podStage(s) === 'new').length;
  const nCat = (c) => subs.filter((s) => s.category === c && inB(s) && s.status === 'new').length;
  const shownB = BRANDS.filter((b) => subs.some((s) => s.brand === b));
  $('gbrand').innerHTML = `<option value="">All brands</option>` + shownB.map((b) => `<option ${gb.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('');
  const item = (href, k, label, n, on) => `<a href="#${href}" ${on ? 'aria-current="page"' : ''}>${ico(k)}<span class="lbl">${label}</span>${n ? `<span class="n">${n}</span>` : ''}</a>`;
  $('nav3').innerHTML = item('podcast', 'podcast', 'Podcast', todo, v === 'podcast' || v === 'pod')
    + item('email', 'email', 'Email interview', nCat('email_interview'), v === 'email')
    + item('articles', 'article', 'Articles', nCat('article'), v === 'articles');
  $('navhead').setAttribute('aria-expanded', ui.navOpen);
  $('nav').hidden = !ui.navOpen;
  $('nav').innerHTML = shown.map((b) => { const n = nNew(b); return `<a href="#" data-nav="${esc(b)}" ${onList && ui.brand === b ? 'aria-current="page"' : ''}>${esc(b)}${n ? `<span class="n">${n}</span>` : ''}</a>`; }).join('')
    + `<a href="#leads" class="special" ${v === 'leads' ? 'aria-current="page"' : ''}>Find leads</a>`
    + `<a href="#" data-nav="" class="special" ${onList && !ui.brand ? 'aria-current="page"' : ''}>All forms${nNew() ? `<span class="n">${nNew()}</span>` : ''}</a>`;
  $('settingsLink').toggleAttribute('aria-current', v === 'settings');
  if (v !== 'as') { window.SalesApp?.close(); window.CrewApp?.close(); }
  if (v === 'as') { const m = team.find((t) => t.name === id); if (!m) { $('main').innerHTML = '<p class="err">No team member with that name.</p>'; return; }
    if (m.role === 'sales' && window.SalesApp) { if (window.SalesApp.showing(m.name)) return; return window.SalesApp.mount({ sb, name: m.name, email: m.email, as: m.name, onExit: () => { location.hash = 'settings'; } }); }
    if (window.CrewApp) { if (window.CrewApp.showing(m.name)) return; return window.CrewApp.mount({ sb, role: m.role, name: m.name, email: m.email, as: m.name, onExit: () => { location.hash = 'settings'; } }); }
    if (window.TeamDash.showing(m.name)) return; return window.TeamDash.mount($('main'), { sb, role: m.role, name: m.name, as: m.name }); }
  if (v === 'leads') return leads();
  if (v === 'podcast') return podList();
  if (v === 'email') return catList('email_interview');
  if (v === 'articles') return catList('article');
  if (v === 'pod') return podPage(id);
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
  const keep = document.activeElement?.id === 'q';
  const days = (n) => inType.filter((s) => Date.now() - new Date(s.submitted_at) < n * 864e5).length;
  const many = typeForms.length > 1;
  const people = (s) => (s.guests || []).map((g) => `${esc(g.name)}${g.title ? `<small>${esc(g.title)}</small>` : ''}`).join('') || esc(s.founder_name || '');
  $('main').innerHTML = `<div class="top"><h1>${esc(ui.brand || 'All forms')}</h1>
    <div class="topr"><span class="live ${live || !LIVE ? '' : 'off'}"><i></i>${LIVE ? (live ? 'Live' : 'Connecting…') : 'Demo'}</span><button class="refresh ${busy ? 'spin' : ''}" id="refresh" ${busy ? 'disabled' : ''}>${ICON}${busy ? 'Refreshing…' : 'Refresh'}</button></div></div>
  <div class="tabrow"><div class="tabs">${types.map((t) => { const n = inBrand.filter((s) => s.category === t && s.status === 'new').length;
    return `<button data-type="${t}" aria-pressed="${ui.type === t}">${esc(TYPES[t])}${n ? `<em>${n} new</em>` : ''}</button>`; }).join('')}</div>
    <span class="stats">${inType.filter((s) => s.status === 'new').length} new · ${days(7)} this week · ${days(30)} last 30 days · ${inType.length.toLocaleString()} total</span></div>
  ${ui.brand === 'Indigenous' && !inBrand.some((s) => s.category === 'podcast') && ui.type === 'podcast' ? '<p class="hint">No Indigenous podcast form in Fillout yet — send the link and it will show here.</p>' : ''}
  <div class="bar"><input id="q" placeholder="Search business, person, email, province" value="${esc(ui.q)}" aria-label="Search">
    ${many ? `<select id="fm" aria-label="Form"><option value="">All ${typeForms.length} ${esc(TYPES[ui.type].toLowerCase())} forms</option>${typeForms.map((f) => `<option value="${esc(f.id)}" ${ui.form === f.id ? 'selected' : ''}>${esc(f.name)} (${f.n})</option>`).join('')}</select>` : ''}
    <select id="st" aria-label="Status"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${ui.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  ${show.length ? `<div class="tbl"><table><thead><tr><th>Submitted</th><th>Business</th><th>${ui.type === 'podcast' ? 'Guests' : 'Person'}</th><th>Email</th><th>Phone</th><th>Province</th>${many && !ui.form ? '<th>Form</th>' : ''}${ui.brand ? '' : '<th>Brand</th>'}<th>Status</th></tr></thead><tbody>
  ${show.map((s) => `<tr data-id="${esc(s.id)}" class="${s.status === 'new' ? 'isnew' : ''}"><td class="d">${esc(day(s.submitted_at))}</td><td>${s.status === 'new' ? '<i class="dot" aria-label="Unread"></i>' : ''}<b>${esc(s.business_name || '—')}</b></td><td>${people(s)}</td><td>${esc(s.email)}</td><td class="d">${esc(s.phone)}</td><td>${esc(s.province)}</td>${many && !ui.form ? `<td class="fn">${esc(formName(s.form_id))}</td>` : ''}${ui.brand ? '' : `<td>${esc(s.brand)}</td>`}<td><span class="pill ${esc(s.status)}">${esc(STATUS[s.status])}</span></td></tr>`).join('')}
  </tbody></table></div><div class="pager"><span class="mute">${ui.page * PAGE + 1}–${ui.page * PAGE + show.length} of ${rows.length.toLocaleString()}</span><button id="prev" ${ui.page ? '' : 'disabled'}>Previous</button><button id="next" ${ui.page < pages - 1 ? '' : 'disabled'}>Next</button></div>`
  : `<div class="empty">${inType.length ? 'Nothing matches these filters.' : 'No forms submitted here yet.'}</div>`}`;
  if (keep) { const i = $('q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

// ---------- Find leads ----------
function leadRows() {
  const q = lf.q.toLowerCase(), from = lf.from ? new Date(lf.from) : null, to = lf.to ? new Date(lf.to + 'T23:59:59') : null;
  let rows = subs.filter((s) => (!lf.brands.length || lf.brands.includes(s.brand)) && (!lf.types.length || lf.types.includes(s.category)) &&
    (!lf.industries.length || lf.industries.includes(s.industry || 'Not tagged yet')) && (!lf.sizes.length || lf.sizes.includes(s.employee_band || 'Unknown')) &&
    (!lf.provinces.length || lf.provinces.includes(province(s.province) || 'Not given')) && (!lf.status || s.status === lf.status) && (!lf.email || s.email) &&
    (!from || new Date(s.submitted_at) >= from) && (!to || new Date(s.submitted_at) <= to) &&
    (!q || [s.business_name, s.founder_name, s.email, s.website, ...(s.guests || []).map((g) => g.name + ' ' + g.title)].join(' ').toLowerCase().includes(q)));
  if (lf.dedupe) { const seen = new Set(); rows = rows.filter((s) => { const k = (s.email || s.business_name || s.id).toLowerCase().trim(); if (seen.has(k)) return false; seen.add(k); return true; }); }
  return rows;
}
function leads() {
  const rows = leadRows(), show = rows.slice(0, 500);
  const count = (key, v) => subs.filter((s) => key(s) === v).length;
  const chips = (field, opts, label = (x) => x) => `<div class="chips">${opts.map((o) => `<button data-lf="${field}" data-v="${esc(o)}" aria-pressed="${lf[field].includes(o)}">${esc(label(o))}</button>`).join('')}</div>`;
  const head = (t, f) => `<h3>${t}${lf[f].length ? `<button class="link" data-lfclear="${f}">Clear</button>` : ''}</h3>`;
  const tagged = subs.filter((s) => s.industry).length;
  const provs = [...Object.values(PROV), 'Outside Canada / other', 'Not given'].filter((p) => count((s) => province(s.province) || 'Not given', p));
  const person = (s) => (s.guests?.[0]?.name || s.founder_name || '');
  const title = (s) => (s.guests?.[0]?.title || '');
  const allOn = show.length && show.every((s) => sel.has(s.id));
  const keep = document.activeElement?.id === 'lq';
  const panelTop = document.querySelector('.fpanel')?.scrollTop || 0, pageTop = window.scrollY;
  $('main').innerHTML = `<div class="top"><h1>Find leads</h1><div class="topr"><span class="stats">${tagged.toLocaleString()} of ${subs.length.toLocaleString()} forms tagged by industry</span></div></div>
  <div class="leads"><aside class="fpanel">
    <h3>Search</h3><input id="lq" placeholder="Name, company, title, email" value="${esc(lf.q)}">
    ${head('Industry', 'industries')}${chips('industries', [...INDUSTRIES, 'Not tagged yet'])}
    ${head('Employees', 'sizes')}${chips('sizes', [...SIZES, 'Unknown'])}
    ${head('Province', 'provinces')}${chips('provinces', provs)}
    ${head('Brand', 'brands')}${chips('brands', BRANDS.filter((b) => subs.some((s) => s.brand === b)))}
    ${head('Type of form', 'types')}${chips('types', Object.keys(TYPES), (t) => TYPES[t])}
    <h3>Submitted</h3><div class="two"><input type="date" id="lfrom" value="${esc(lf.from)}" aria-label="From"><input type="date" id="lto" value="${esc(lf.to)}" aria-label="To"></div>
    <h3>Status</h3><select id="lst"><option value="">Any</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${lf.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <h3>Options</h3><label class="chk"><input type="checkbox" id="lemail" ${lf.email ? 'checked' : ''}> Has an email</label>
    <label class="chk" style="margin-top:6px"><input type="checkbox" id="ldedupe" ${lf.dedupe ? 'checked' : ''}> One row per company</label>
    <p style="margin-top:14px"><button id="lreset">Reset filters</button></p>
  </aside>
  <section><div class="lbar"><span><span class="big">${rows.length.toLocaleString()}</span> <span class="mute">leads${sel.size ? ` · ${sel.size} selected` : ''}</span></span>
    <span class="topr"><button id="dlsel" ${sel.size ? '' : 'disabled'}>Download selected</button><button class="pri" id="dlall" ${rows.length ? '' : 'disabled'}>Download all ${rows.length.toLocaleString()} (CSV)</button></span></div>
  ${rows.length ? `<div class="tbl"><table><thead><tr><th class="cb"><input type="checkbox" id="selall" aria-label="Select all shown" ${allOn ? 'checked' : ''}></th><th>Business</th><th>Person</th><th>Email</th><th>Industry</th><th>Employees</th><th>Province</th><th>Brand · form</th><th>Submitted</th></tr></thead><tbody>
  ${show.map((s) => `<tr><td class="cb"><input type="checkbox" data-sel="${esc(s.id)}" aria-label="Select" ${sel.has(s.id) ? 'checked' : ''}></td><td><a href="#s-${esc(s.id)}"><b>${esc(s.business_name || '—')}</b></a></td><td>${esc(person(s))}${title(s) ? `<small>${esc(title(s))}</small>` : ''}</td><td>${esc(s.email)}</td><td>${s.industry ? `<span class="tagpill">${esc(s.industry)}</span>` : '<span class="mute">—</span>'}</td><td class="d">${esc(s.employee_band || s.employees || '')}</td><td>${esc(province(s.province))}</td><td><small>${esc(s.brand)} · ${esc(TYPES[s.category] || '')}</small></td><td class="d">${esc(day(s.submitted_at))}</td></tr>`).join('')}
  </tbody></table></div>${rows.length > show.length ? `<p class="mute" style="font-size:13px">Showing the first 500 here — the download includes all ${rows.length.toLocaleString()}.</p>` : ''}`
  : '<div class="empty">No leads match these filters.</div>'}</section></div>`;
  const p = document.querySelector('.fpanel'); if (p) p.scrollTop = panelTop; window.scrollTo(0, pageTop);
  if (keep) { const i = $('lq'); i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); }
}
function csv(rows) {
  const cols = [['Business', (s) => s.business_name], ['Contact person', (s) => s.guests?.[0]?.name || s.founder_name], ['Title', (s) => s.guests?.[0]?.title], ['Email', (s) => s.email], ['Phone', (s) => s.phone],
    ['Website', (s) => s.website], ['Province', (s) => province(s.province)], ['Employees', (s) => s.employees], ['Employee band', (s) => s.employee_band], ['Industry', (s) => s.industry],
    ['Brand', (s) => s.brand], ['Type of form', (s) => TYPES[s.category]], ['Form', (s) => formName(s.form_id)], ['Submitted', (s) => s.submitted_at?.slice(0, 10)], ['Status', (s) => STATUS[s.status]]];
  const cell = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const text = [cols.map((c) => c[0]).join(','), ...rows.map((r) => cols.map((c) => cell(c[1](r))).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = `leads-${new Date().toLocaleDateString('en-CA')}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`Downloaded ${rows.length.toLocaleString()} leads`);
}
const saveLf = () => store.set('leads', lf);

// ---------- Podcast: the journey from form to published ----------
const flagOf = (sid) => flags.get(sid);
const epOf = (sid) => epMap.get(sid);
// Stage: the journey record if there is one; leads already done in Rubeena's sheet count as "Earlier"; else Form received
// Leads already handled in Rubeena's sheet, or older than 3 weeks with no journey, count as "Earlier"
function podStage(s) { const e = epOf(s.id); if (e) return e.stage; return flagOf(s.id)?.from_sheet || Date.now() - new Date(s.submitted_at) > 21 * 864e5 ? 'earlier' : 'new'; }
// days a lead has sat on a step where someone must act (shown when 3 or more)
const podLate = (e) => { if (!e?.updated_at || !['with_sales', 'guest_link_sent', 'client_approved', 'in_review', 'ready_for_client', 'to_publish'].includes(e.stage)) return 0; const d = Math.floor((Date.now() - new Date(e.updated_at)) / 864e5); return d >= 3 ? d : 0; };
const stageName = (k) => k === 'earlier' ? 'Earlier' : k === 'declined' ? 'Client declined' : STAGE[k]?.n || k;
const guestOf = (s) => (s.guests || []).map((g) => g.name).join(', ') || s.founder_name || s.business_name || '';
const when2 = (t) => t ? new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

function podList() {
  const q = dui.q.toLowerCase();
  const pods = subs.filter((s) => s.category === 'podcast' && (!dui.brand || s.brand === dui.brand)).map((s) => ({ s, st: podStage(s), e: epOf(s.id) }));
  const inShow = (x) => dui.show === 'active' ? !['earlier', 'published', 'declined'].includes(x.st) : dui.show === 'all' ? true : x.st === dui.show;
  const rows = pods.filter((x) => inShow(x) && (!dui.owner || (dui.owner === '-' ? !x.e?.sales_owner : x.e?.sales_owner === dui.owner)) &&
    (!q || [x.s.business_name, x.s.email, guestOf(x.s)].join(' ').toLowerCase().includes(q))).slice(0, 300);
  const n = (k) => pods.filter((x) => x.st === k).length;
  const chip = (k, label, c) => `<button data-pshow="${k}" aria-pressed="${dui.show === k}">${label}${c ? `<span class="c">${c}</span>` : ''}</button>`;
  const keep = document.activeElement?.id === 'dq';
  const ticks = (s) => { const f = flagOf(s.id) || {}; return ['raw', 'host', 'guest'].map((k) => f[k] ? '<span class="ok">●</span>' : '<span class="no">○</span>').join(''); };
  $('main').innerHTML = `<div class="top"><div><h1>Podcast</h1><p class="sub">${esc(gb.brand || 'All brands')}</p></div><span class="stats">${n('new')} waiting for documents · ${pods.filter((x) => !['earlier', 'new', 'published', 'declined'].includes(x.st)).length} in progress · ${n('published')} published</span></div>
  <div class="chips stagechips">${chip('active', 'Active', pods.filter((x) => !['earlier', 'published', 'declined'].includes(x.st)).length)}${STAGES.map(([k, nm]) => chip(k, nm, n(k))).join('')}${chip('declined', 'Declined', n('declined'))}${chip('earlier', 'Earlier', n('earlier'))}</div>
  <div class="bar"><input id="dq" placeholder="Search guest, company, email" value="${esc(dui.q)}" aria-label="Search">
    <select id="downer" aria-label="Follow-up by"><option value="">Everyone following up</option>${salesList().map((p) => `<option ${dui.owner === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}<option value="-" ${dui.owner === '-' ? 'selected' : ''}>Not assigned</option></select></div>
  ${rows.length ? `<div class="tbl"><table><thead><tr><th>Form</th><th>Guest</th><th>Company</th><th>Step</th><th>Follow-up by</th><th>Recording</th><th title="Raw · Host · Guest">Docs</th></tr></thead><tbody>
  ${rows.map(({ s, st, e }) => `<tr data-pod="${esc(s.id)}" class="${st === 'new' ? 'isnew' : ''}"><td class="d">${esc(day(s.submitted_at))}</td><td><b>${esc(guestOf(s))}</b>${demoTag(s)}</td><td>${esc(s.business_name)}</td><td><span class="spill s-${st}">${esc(stageName(st))}</span>${podLate(e) ? `<small class="warnline">${podLate(e)} days on this step</small>` : ''}</td><td>${esc(e?.sales_owner || '')}</td><td class="d">${e?.recording_at ? `${esc(MODEL_MODES[e.mode] || '')}<small>${esc(when2(e.recording_at))}</small>` : ''}</td><td class="ticks">${ticks(s)}</td></tr>`).join('')}
  </tbody></table></div>` : '<div class="empty">No podcast leads at this step.</div>'}`;
  if (keep) { const i = $('dq'); i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); }
}

async function logStep(s, patch, note) {
  const row = { submission_id: s.id, ...patch, updated_at: new Date().toISOString() };
  if (LIVE) {
    const r = await sb.from('podcast_episodes').upsert(row); if (r.error) throw r.error;
    const ev = await sb.from('podcast_events').insert({ submission_id: s.id, stage: patch.stage || null, note }); if (ev.error) throw ev.error;
  }
  const cur = epMap.get(s.id); if (cur) Object.assign(cur, row); else { const n = { stage: 'new', social_status: 'not_started', ...row }; eps.push(n); epMap.set(s.id, n); }
  toast(note);
}

async function podPage(id) {
  if (!$('main').dataset.podid || $('main').dataset.podid !== id) $('main').innerHTML = '<p class="mute">Loading…</p>';
  let s, full = [], events = [];
  try {
    s = await getOne(id);
    if (LIVE) {
      // always read the latest step: sales, studio and editors change it from their own dashboards
      const [r1, r2, r3] = await Promise.all([sb.from('podcast_docs').select('*').eq('submission_id', id).order('updated_at', { ascending: false }), sb.from('podcast_events').select('*').eq('submission_id', id).order('created_at', { ascending: false }), sb.from('podcast_episodes').select('*').eq('submission_id', id).maybeSingle()]);
      if (r1.error) throw r1.error; full = r1.data; events = r2.data || [];
      if (r3.data) { const cur = epMap.get(id); if (cur) Object.assign(cur, r3.data); else { eps.push(r3.data); epMap.set(id, r3.data); } }
    } else full = [];
  } catch (e) { $('main').innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  if (!s) { $('main').innerHTML = '<a class="back" href="#podcast">← Podcast</a><p>Not found.</p>'; return; }
  const e = epOf(s.id) || { stage: podStage(s), social_status: 'not_started' };
  const st = e.stage === 'earlier' ? 'earlier' : e.stage;
  // newest doc of each kind (Claude / edited beats the sheet copy)
  const pickDoc = (k) => full.filter((d) => d.kind === k).sort((a, b) => (a.source === 'sheet') - (b.source === 'sheet') || new Date(b.updated_at) - new Date(a.updated_at))[0];
  const cur = dui.kind && pickDoc(dui.kind) ? dui.kind : 'sk_main';
  const doc = pickDoc(cur), hasDocs = ['sk_main', 'host', 'guest'].every((k) => pickDoc(k));
  const form = (re) => (s.answers || []).find((a) => re.test(a.q))?.value;
  const step = STAGE[st]?.i ?? -1;
  const stepper = window.TeamDash && st !== 'earlier' && st !== 'declined' ? TeamDash.stepper(st)
    : `<ol class="journey">${STAGES.map(([k, n], i) => `<li class="${i < step || st === 'published' ? 'done' : i === step ? 'now' : ''}"><span>${n}</span></li>`).join('')}</ol>`;
  const atDays = e.updated_at ? Math.floor((Date.now() - new Date(e.updated_at)) / 864e5) : 0;
  const stuck = ['with_sales', 'guest_link_sent', 'client_approved', 'ready_for_client', 'in_review', 'to_publish'].includes(st) && atDays >= 3
    ? `<div class="note warnbox">This lead has been on “${esc(stageName(st))}” for <b>${atDays} days</b>.</div>` : '';
  const etaTxt = e.editing_eta ? new Date(e.editing_eta + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const opts = (list, cur2) => list.map((x) => `<option ${x === cur2 ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const dtLocal = (t) => t ? new Date(new Date(t).getTime() - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  const salesSees = { new: 'Not with sales yet', docs_ready: 'Not with sales yet', with_sales: 'Send the guest link to the guest', guest_link_sent: 'Guest link sent — waiting for their OK', client_approved: 'Guest said OK — book the podcast', scheduled: `Podcast booked · ${MODEL_MODES[e.mode] || ''} · ${when2(e.recording_at)}`, recorded: 'Recorded — editing starts soon', editing: `Editing${etaTxt ? ` — expected ready ${etaTxt}` : ''}`, in_review: 'Edited — admin is checking it', ready_for_client: 'Ready — tell the client (YouTube unlisted + social post)', to_publish: 'Client told — publishing soon', published: 'Published', declined: 'Client declined', earlier: 'Handled earlier in the sheet' }[st] || '';
  const working2 = working === s.id;
  let next = '';
  if (st === 'new' && e.auto) next = `<p>New form — Claude is writing the 3 documents automatically (within about 5 minutes), then the lead goes to the salesperson whose invitation thread is in info@.</p>
    <button class="link" id="gen" ${working2 ? 'disabled' : ''}>${working2 ? 'Claude is writing…' : 'Write them now instead'}</button>`;
  else if (st === 'new' || st === 'earlier') next = `<p>${st === 'earlier' ? 'This lead was handled earlier in Rubeena’s sheet. Start a fresh journey with new AI documents if needed.' : 'Claude writes the Raw document, Host questions and Guest questions from this guest’s form, in the same format as your recent episodes.'}</p>
    <button class="pri ai" id="gen" ${working2 ? 'disabled' : ''}>${working2 ? '<span class="spin">✦</span> Claude is writing… about a minute' : '✦ Create documents with AI'}</button>`;
  else if (st === 'docs_ready') next = `<p>${e.auto ? 'Documents are ready. The salesperson is being looked up in info@ (every 5 minutes) — or choose one now.' : 'Documents are ready. Check them below, then send the guest to the person who follows up.'}</p>
    <div class="row2"><select id="owner" aria-label="Follow-up by">${opts(salesList(), e.sales_owner || salesList()[0])}</select><button class="pri" data-step="send">Send to sales</button></div>
    <button class="link" id="gen" ${working2 ? 'disabled' : ''}>${working2 ? 'Claude is rewriting…' : '↻ Write the documents again'}</button>`;
  else if (st === 'with_sales' || st === 'guest_link_sent') next = `${stuck}<p><b>${esc(e.sales_owner || '')}</b> ${st === 'with_sales' ? 'has the documents and sends the guest link to the guest from their own email.' : 'sent the guest link and is waiting for the guest’s OK.'} Sales tick these steps on their dashboard; you can also mark them here.</p>
    <div class="row2">${st === 'with_sales' ? '<button data-step="linksent">Guest link sent</button>' : ''}<button class="pri" data-step="approved">Guest said OK</button><button data-step="declined">Client declined</button></div>
    <div class="row2"><select id="owner" aria-label="Follow-up by">${opts(salesList(), e.sales_owner)}</select><button data-step="reassign">Change person</button></div>`;
  else if (st === 'client_approved' || st === 'scheduled') next = `${st === 'client_approved' ? stuck : ''}<p>${st === 'scheduled' ? 'Podcast confirmed. Change the details if needed, or add the recording once it is done.' : 'Client approved. Confirm how and when the podcast is recorded.'}</p>
    <div class="seg">${Object.entries(MODEL_MODES).map(([k, n]) => `<label><input type="radio" name="mode" value="${k}" ${(e.mode || 'zoom') === k ? 'checked' : ''}> ${n}</label>`).join('')}</div>
    <label>Date and time<input type="datetime-local" id="recAt" value="${esc(dtLocal(e.recording_at))}"></label>
    <label id="zoomRow">Zoom link<input id="zoomLink" placeholder="https://zoom.us/j/…" value="${esc(e.zoom_link || '')}"></label>
    <button class="${st === 'scheduled' ? '' : 'pri'}" data-step="schedule">${st === 'scheduled' ? 'Save changes' : 'Confirm podcast'}</button>
    ${st === 'scheduled' && ['studio', 'in_person'].includes(e.mode) ? '<p class="mute">The studio team adds the recording link from their dashboard after the recording.</p>' : ''}
    ${st === 'scheduled' ? `<hr><label>Recording file (admins only)<input id="recUrl" placeholder="Drive or Zoom cloud link" value="${esc(e.recording_url || '')}"></label><button class="pri" data-step="recorded">Mark recorded</button>` : ''}`;
  else if (st === 'recorded') next = `<p>Recorded. ${e.recording_url ? `<a href="${esc(safe(e.recording_url))}" target="_blank" rel="noopener">Open recording</a> <span class="mute">(admins only)</span>` : ''}</p>
    ${e.editor ? `<p>Assigned to <b>${esc(e.editor)}</b> — waiting for them to start (they give the expected ready date on their dashboard).</p>` : '<p>Choose the editor. It appears on their dashboard under “To start”.</p>'}
    <div class="row2"><select id="editor" aria-label="Editor">${opts(editorList(), e.editor)}</select><button class="pri" data-step="assign">${e.editor ? 'Change editor' : 'Assign editor'}</button></div>
    <details style="margin-top:8px"><summary class="mute">Start editing for them</summary><div class="row2" style="margin-top:6px"><input type="date" id="etaDate" aria-label="Expected ready date" title="Expected ready date"><button data-step="editing">Start editing</button></div></details>`;
  else if (st === 'editing') next = `<p><b>${esc(e.editor || 'Editor')}</b> is editing${etaTxt ? ` — expected ready <b>${esc(etaTxt)}</b>${new Date(e.editing_eta + 'T23:59') < Date.now() ? ' <span class="warnline">(late)</span>' : ''}` : ''}.${e.review_notes ? ` Changes asked: <i>${esc(e.review_notes)}</i>` : ''}</p>
    <label>Edited episode link<input id="editUrl" placeholder="Drive / Frame.io link" value="${esc(e.edited_url || '')}"></label><button class="pri" data-step="review">Send for review</button>
    <hr><div class="row2"><input type="date" id="etaDate" aria-label="Expected ready date" value="${esc(e.editing_eta || '')}"><button data-step="eta">Change expected date</button></div>`;
  else if (st === 'in_review') next = `${stuck}<p>Check the edit${e.edited_url ? ` — <a href="${esc(safe(e.edited_url))}" target="_blank" rel="noopener">watch it</a>` : ''}.</p>
    <label>Changes needed<textarea id="revNotes" rows="2" placeholder="Only if something must change"></textarea></label><button data-step="changes">Send back to editor</button>
    <hr><p>If it is good, upload it to YouTube as <b>unlisted</b> and add the social post — both go to ${esc(e.sales_owner || 'the salesperson')} for the client.</p>
    <label>YouTube unlisted link<input id="ytUrl" placeholder="https://youtu.be/…" value="${esc(e.youtube_url || '')}"></label>
    <label>Social post link<input id="spUrl" placeholder="Canva / post link" value="${esc(e.social_url || '')}"></label>
    <button class="pri" data-step="ready">Approve — send to sales for the client</button>`;
  else if (st === 'ready_for_client' || st === 'to_publish') next = `${stuck}<p>${st === 'ready_for_client' ? `With <b>${esc(e.sales_owner || 'sales')}</b> to share with the client and tell them it is ready to publish.` : `<b>${esc(e.sales_owner || 'Sales')}</b> told the client. Publish it and add the public link.`}</p>
    <p>${safe(e.youtube_url) ? `<a href="${esc(e.youtube_url)}" target="_blank" rel="noopener">YouTube (unlisted)</a>` : ''}${safe(e.social_url) ? ` · <a href="${esc(e.social_url)}" target="_blank" rel="noopener">Social post</a>` : ''}</p>
    ${st === 'ready_for_client' ? '<button data-step="told">Mark: client told</button><hr>' : ''}
    <label>Published link<input id="pubUrl" placeholder="YouTube / Spotify link" value="${esc(e.published_url || e.youtube_url || '')}"></label><button class="${st === 'to_publish' ? 'pri' : ''}" data-step="publish">Mark published</button>`;
  else if (st === 'published') next = `<p>Published${e.published_url ? ` — <a href="${esc(safe(e.published_url))}" target="_blank" rel="noopener">open episode</a>` : ''}. 🎉</p>`;
  else if (st === 'declined') next = `<p>The client declined.</p><button data-step="reopen">Reopen with sales</button>`;

  $('main').dataset.podid = s.id;
  $('main').innerHTML = `<a class="back" href="#podcast">← Podcast</a>
  <div class="top"><div><h1>${esc(guestOf(s))} ${demoTag(s)}</h1><p class="mute" style="margin:4px 0 0">${esc(s.business_name)} · ${esc(s.brand)} podcast · form ${esc(day(s.submitted_at))}</p></div><span class="spill s-${st}">${esc(stageName(st))}</span></div>
  ${stepper}
  <div class="rec"><div>
    <div class="card nextstep"><h3>Next step</h3>${next}</div>
    <div class="tabrow"><div class="tabs">${Object.entries(DOCK).map(([k, n]) => `<button data-dkind="${k}" aria-pressed="${cur === k}">${n}${pickDoc(k) ? '' : ' <span class="mute">(none)</span>'}</button>`).join('')}</div>
      ${doc ? `<span class="topr"><span class="stats">${doc.source === 'sheet' ? 'From Rubeena’s sheet' : doc.source === 'claude' ? 'Written by Claude' : 'Edited'}</span><button id="editdoc">Edit</button><button id="copydoc">Copy</button>${doc.url ? `<a class="btnlink" href="${esc(safe(doc.url))}" target="_blank" rel="noopener">Google Doc</a>` : ''}</span>` : ''}</div>
    ${doc ? `<article class="card doc" id="docview">${fmtDoc(doc.body || '')}</article>` : `<div class="empty">No ${esc(DOCK[cur].toLowerCase())} yet — use “Create documents with AI”.</div>`}
  </div>
  <div class="side-box">
    <div class="card"><h3>Lead</h3><dl><dt>Guests</dt><dd>${(s.guests || []).map((g) => `${esc(g.name)}${g.title ? `<small class="mute"> · ${esc(g.title)}</small>` : ''}`).join('<br>') || esc(s.founder_name || '—')}</dd><dt>Company</dt><dd>${esc(s.business_name || '—')}</dd><dt>Email</dt><dd>${esc(s.email || '—')}</dd><dt>Phone</dt><dd>${esc(s.phone || '—')}</dd><dt>Website</dt><dd>${safe(s.website) ? `<a href="${esc(s.website)}" target="_blank" rel="noopener">${esc(s.website.replace(/^https?:\/\//, ''))}</a>` : esc(s.website || '—')}</dd><dt>Follow-up</dt><dd>${esc(e.sales_owner || '—')}</dd></dl>
      <p style="margin:10px 0 0"><a href="#s-${esc(s.id)}">Full form →</a></p></div>
    <div class="card"><h3>What sales sees</h3><p class="pre">${esc(salesSees)}</p></div>
    <div class="card"><h3>Social posts</h3><select id="social" aria-label="Social posts">${[['not_started', 'Not started'], ['in_progress', 'In progress'], ['ready', 'Ready'], ['posted', 'Posted']].map(([k, n]) => `<option value="${k}" ${e.social_status === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <input id="socialUrl" style="margin-top:6px" placeholder="Canva / post link" value="${esc(e.social_url || '')}"><button style="margin-top:6px" data-step="social">Save</button></div>
    ${form(/3 main topics/i) ? `<div class="card"><h3>Topics they asked for</h3><p class="pre">${esc(form(/3 main topics/i))}</p></div>` : ''}
    <div class="card"><h3>History</h3>${events.length ? `<ul class="timeline">${events.map((v) => `<li><span>${esc(v.note)}</span><small>${esc(when(v.created_at))}</small></li>`).join('')}</ul>` : '<p class="mute">Nothing yet.</p>'}</div>
  </div></div>`;
  $('main').dataset.doctext = doc?.body || '';
  $('main').dataset.docid = doc?.id || '';
  const zr = $('zoomRow'); if (zr) { const upd = () => (zr.hidden = (document.querySelector('input[name=mode]:checked')?.value || 'zoom') !== 'zoom'); upd(); document.querySelectorAll('input[name=mode]').forEach((r) => (r.onchange = upd)); }
}

async function podAction(kind) {
  const id = $('main').dataset.podid, s = subs.find((x) => x.id === id) || await getOne(id);
  const v = (x) => ($(x)?.value || '').trim();
  try {
    if (kind === 'send') await logStep(s, { stage: 'with_sales', sales_owner: v('owner') }, `Sent to ${v('owner')} (sales)`);
    if (kind === 'reassign') await logStep(s, { sales_owner: v('owner') }, `Follow-up moved to ${v('owner')}`);
    if (kind === 'linksent') await logStep(s, { stage: 'guest_link_sent' }, 'Guest link sent to the guest (marked by admin)');
    if (kind === 'approved') await logStep(s, { stage: 'client_approved' }, 'Guest said OK — ready to book the podcast (marked by admin)');
    if (kind === 'told') await logStep(s, { stage: 'to_publish' }, 'Client told: the podcast is ready to publish (marked by admin)');
    if (kind === 'eta') { if (!v('etaDate')) { toast('Pick the expected date'); return; } await logStep(s, { stage: 'editing', editing_eta: v('etaDate') }, `Expected ready date moved to ${new Date(v('etaDate') + 'T12:00').toDateString().slice(0, 10)}`); }
    if (kind === 'ready') {
      if (!/^https?:\/\//.test(v('ytUrl'))) { toast('Add the YouTube unlisted link'); return; }
      await logStep(s, { stage: 'ready_for_client', youtube_url: v('ytUrl'), social_url: v('spUrl') || null, social_status: v('spUrl') ? 'ready' : undefined, review_notes: null },
        'Approved by admin — YouTube unlisted link and social post ready for the client');
    }
    if (kind === 'declined') await logStep(s, { stage: 'declined' }, 'Client declined');
    if (kind === 'reopen') await logStep(s, { stage: 'with_sales' }, 'Reopened with sales');
    if (kind === 'schedule') {
      const mode = document.querySelector('input[name=mode]:checked')?.value || 'zoom', at = v('recAt');
      if (!at) { toast('Pick the date and time'); return; }
      const was = epOf(s.id)?.stage;
      await logStep(s, { stage: was === 'scheduled' ? 'scheduled' : 'scheduled', mode, recording_at: new Date(at).toISOString(), zoom_link: mode === 'zoom' ? v('zoomLink') : null },
        `${was === 'scheduled' ? 'Rescheduled' : 'Podcast confirmed'}: ${MODEL_MODES[mode]} · ${when2(new Date(at).toISOString())}`);
    }
    if (kind === 'recorded') { if (!v('recUrl')) { toast('Add the recording link'); return; } await logStep(s, { stage: 'recorded', recording_url: v('recUrl') }, 'Recorded — file added'); }
    if (kind === 'assign') await logStep(s, { stage: 'recorded', editor: v('editor') }, `Assigned to ${v('editor')} for editing`);
    if (kind === 'editing') {
      if (!v('etaDate')) { toast('Pick the expected ready date'); return; }
      await logStep(s, { stage: 'editing', editor: v('editor'), editing_eta: v('etaDate') }, `Editing started — expected ready ${new Date(v('etaDate') + 'T12:00').toDateString().slice(0, 10)} (by ${v('editor')})`);
    }
    if (kind === 'review') { if (!v('editUrl')) { toast('Add the edited episode link'); return; } await logStep(s, { stage: 'in_review', edited_url: v('editUrl'), review_notes: null }, 'Edit uploaded — sent for review'); }
    if (kind === 'changes') { if (!v('revNotes')) { toast('Write what needs to change'); return; } await logStep(s, { stage: 'editing', review_notes: v('revNotes') }, `Changes asked: ${v('revNotes')}`); }
    if (kind === 'publish') await logStep(s, { stage: 'published', published_url: v('pubUrl') || null }, 'Published');
    if (kind === 'social') await logStep(s, { social_status: v('social'), social_url: v('socialUrl') || null }, `Social posts: ${$('social').selectedOptions[0].text}`);
  } catch (er) { toast('Error: ' + er.message); }
  podPage(id);
}
async function generate() {
  const id = $('main').dataset.podid; if (working) return;
  working = id; podPage(id);
  try {
    if (!LIVE) { await new Promise((r) => setTimeout(r, 1200)); toast('Demo mode — on the live site Claude writes the 3 documents'); }
    else {
      const { data, error } = await sb.functions.invoke('generate-docs', { body: { submission_id: id } });
      if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch {} throw new Error(m); }
      await loadAll();
      toast(`Documents ready (cost ≈ $${data.cost_usd})`);
    }
  } catch (e) { toast('Could not write the documents: ' + e.message); }
  working = ''; if (route()[1] === id) podPage(id); else render();
}
function editDoc() {
  const box = $('docview'); if (!box) return;
  box.outerHTML = `<div class="card"><textarea id="docedit" rows="28" style="font-size:15px;line-height:1.5">${esc($('main').dataset.doctext)}</textarea><div class="row2" style="margin-top:8px"><button class="pri" id="savedoc">Save</button><button id="canceldoc">Cancel</button></div></div>`;
}
async function saveDoc() {
  const id = $('main').dataset.docid, body = $('docedit').value;
  try { if (LIVE) { const r = await sb.from('podcast_docs').update({ body, source: 'edited', updated_at: new Date().toISOString() }).eq('id', id); if (r.error) throw r.error; } toast('Saved'); }
  catch (e) { toast('Error: ' + e.message); }
  podPage($('main').dataset.podid);
}
// Plain-text Google Doc → readable page: section lines become headings, "Label:" lines get bold labels
function fmtDoc(t) {
  return t.replace(/\r/g, '').split(/\n{2,}|\n(?=\S)/).map((p) => p.trim()).filter(Boolean).map((p) => {
    if (/^_{5,}$/.test(p)) return '<hr>';
    if (/^(Segment \d+|Intro|Warm Welcome|Outro|Closing|Title Suggestions|YouTube Thumbnail Text|Suggested Title\s*\d*|CanadianSME Small Business Podcast.*|.{0,40}Podcast Script Flow|Rapid Fire.*|Special Message.*)/i.test(p) && p.length < 110) return `<h4>${esc(p)}</h4>`;
    const m = p.match(/^([A-Z][^:\n]{2,60}):\s*(.*)$/s);
    if (m) return `<p><b>${esc(m[1])}:</b> ${esc(m[2])}</p>`;
    if (/^[*•-]\s/.test(p)) return `<p class="li">${esc(p.replace(/^[*•-]\s+/, ''))}</p>`;
    return `<p>${esc(p)}</p>`;
  }).join('');
}

// Email interview and Articles: the brand's submissions (their journeys come next)
function catList(cat) {
  const title = cat === 'article' ? 'Articles' : 'Email interview';
  const q = cui.q.toLowerCase();
  const all = subs.filter((s) => s.category === cat && (!gb.brand || s.brand === gb.brand));
  const rows = all.filter((s) => (!cui.status || s.status === cui.status) && (!q || [s.business_name, s.founder_name, s.email].join(' ').toLowerCase().includes(q))).slice(0, 300);
  const keep = document.activeElement?.id === 'cq';
  $('main').innerHTML = `<div class="top"><div><h1>${title}</h1><p class="sub">${esc(gb.brand || 'All brands')}</p></div><span class="stats">${all.filter((s) => s.status === 'new').length} new · ${all.length.toLocaleString()} total</span></div>
  <div class="note">The ${title.toLowerCase()} journey (drafts, sales, client approval, publish) is set up next, the same way as Podcast. For now, these are the forms.</div>
  <div class="bar"><input id="cq" placeholder="Search business, person, email" value="${esc(cui.q)}" aria-label="Search"><select id="cst" aria-label="Status"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${cui.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  ${rows.length ? `<div class="tbl"><table><thead><tr><th>Submitted</th><th>Business</th><th>Person</th><th>Email</th><th>Form</th>${gb.brand ? '' : '<th>Brand</th>'}<th>Status</th></tr></thead><tbody>
  ${rows.map((s) => `<tr data-id="${esc(s.id)}" class="${s.status === 'new' ? 'isnew' : ''}"><td class="d">${esc(day(s.submitted_at))}</td><td>${s.status === 'new' ? '<i class="dot"></i>' : ''}<b>${esc(s.business_name || '—')}</b></td><td>${esc(s.founder_name || '')}</td><td>${esc(s.email)}</td><td class="fn">${esc(formName(s.form_id))}</td>${gb.brand ? '' : `<td>${esc(s.brand)}</td>`}<td><span class="pill ${esc(s.status)}">${esc(STATUS[s.status])}</span></td></tr>`).join('')}
  </tbody></table></div>` : `<div class="empty">No ${title.toLowerCase()} forms for ${esc(gb.brand || 'any brand')} yet.</div>`}`;
  if (keep) { const i = $('cq'); i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); }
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
  if (s.status === 'new') { s.status = 'reviewed'; save(s.id, { status: 'reviewed' }).then(() => render()).catch(() => {}); }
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
  <h2>Team logins</h2><p class="mute">Sales see only their own podcast leads (never the recording file). Studio sees in-studio recordings and adds the recording links. Editors see only the episodes given to them. You type the password here; it goes straight to Supabase and is not stored anywhere else.</p>
  ${team.length ? `<div class="tbl"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Login</th><th></th></tr></thead><tbody>${team.map((m) => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.email)}</td><td>${ROLE_NAME[m.role]}</td><td>${m.active ? 'On' : '<span class="mute">Off</span>'}</td><td class="acts"><a class="btnlink" href="#as-${encodeURIComponent(m.name)}">Preview dashboard</a><button data-tmact="${esc(m.user_id)}" data-on="${m.active ? 0 : 1}">${m.active ? 'Turn off' : 'Turn on'}</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No team logins yet.</div>'}
  <div class="teamforms"><form id="tmForm" class="card"><h3>Add a login</h3><div class="grid2"><label>Name (as used in the CRM)<input id="tmName" required placeholder="Sagarika"></label><label>Email<input id="tmEmail" type="email" required autocomplete="off"></label>
    <label>Role<select id="tmRole"><option value="sales">Sales</option><option value="editor">Editor</option><option value="studio">Studio</option></select></label><label>Password (10+ characters)<input id="tmPass" type="password" minlength="10" required autocomplete="new-password"></label></div><button class="pri" type="submit">Add login</button></form>
    ${team.length ? `<form id="tmPwForm" class="card"><h3>Set a new password</h3><label>Team member<select id="tmWho">${team.map((m) => `<option value="${esc(m.user_id)}">${esc(m.name)} · ${esc(m.email)}</option>`).join('')}</select></label><label>New password (10+ characters)<input id="tmPw" type="password" minlength="10" required autocomplete="new-password"></label><button type="submit">Save password</button></form>` : ''}</div>
  <h2>Automation</h2>
  <div class="card autocard"><label class="chk"><input type="checkbox" id="autoDocs" ${settingsKV.auto_docs === true ? 'checked' : ''}> <b>New podcast forms: Claude writes the 3 documents automatically</b></label>
    <p class="mute">About $0.14 per form (≈ 100–200 forms a month → $14–28). Then the lead goes straight to the salesperson whose invitation thread is in info@ (found by the info@ helper script). If nobody is found, it waits on the Podcast page for you to pick.</p>
    <h3>Sales mailboxes</h3><p class="mute">Invitation sender → salesperson name on the dashboard. Anyone else @canadiansme.ca is named from their email.</p>
    <div class="chips">${mailboxes.map((m) => `<span class="tagpill">${esc(m.email)} → ${esc(m.name)}</span>`).join(' ')}</div>
    <form id="mbForm" class="row2"><input id="mbEmail" type="email" placeholder="name@canadiansme.ca" required style="max-width:260px"><input id="mbName" placeholder="Name in the CRM" required style="max-width:200px"><button type="submit">Add / change</button></form></div>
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
  if (e.target.closest('#navhead')) { ui.navOpen = !ui.navOpen; store.set('navOpen', ui.navOpen); return render(); }
  if (e.target.closest('#themeBtn')) { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.set('theme', t); return; }
  const chip = e.target.closest('[data-lf]');
  if (chip) { const arr = lf[chip.dataset.lf], v = chip.dataset.v; const k = arr.indexOf(v); k >= 0 ? arr.splice(k, 1) : arr.push(v); saveLf(); return leads(); }
  const clr = e.target.closest('[data-lfclear]');
  if (clr) { lf[clr.dataset.lfclear] = []; saveLf(); return leads(); }
  if (e.target.id === 'lreset') { Object.assign(lf, { q: '', brands: [], types: [], industries: [], sizes: [], provinces: [], from: '', to: '', status: '', email: true, dedupe: true }); sel.clear(); saveLf(); return leads(); }
  if (e.target.id === 'dlall') return csv(leadRows());
  if (e.target.id === 'dlsel') return csv(leadRows().filter((s) => sel.has(s.id)));
  const nav = e.target.closest('[data-nav]');
  if (nav) { e.preventDefault(); ui.brand = nav.dataset.nav; gb.brand = nav.dataset.nav; ui.type = 'podcast'; ui.form = ''; ui.page = 0; store.set('gbrand', ui.brand); if (location.hash && location.hash !== '#') location.hash = ''; else render(); scrollTo(0, 0); return; }
  const pr = e.target.closest('tr[data-pod]'); if (pr) { dui.kind = ''; location.hash = 'p-' + pr.dataset.pod; return; }
  const ps = e.target.closest('[data-pshow]'); if (ps) { dui.show = ps.dataset.pshow; return podList(); }
  const dk = e.target.closest('[data-dkind]'); if (dk) { dui.kind = dk.dataset.dkind; return podPage(route()[1]); }
  const sp = e.target.closest('[data-step]'); if (sp) { sp.disabled = true; return podAction(sp.dataset.step); }
  if (e.target.closest('#gen')) return generate();
  if (e.target.id === 'editdoc') return editDoc();
  if (e.target.id === 'savedoc') return saveDoc();
  if (e.target.id === 'canceldoc') return podPage(route()[1]);
  if (e.target.id === 'copydoc') { navigator.clipboard?.writeText($('main').dataset.doctext || '').then(() => toast('Copied'), () => toast('Copy failed')); return; }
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
async function teamAdmin(body, ok) {
  try { const { data, error } = await sb.functions.invoke('team-admin', { body }); if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch {} throw new Error(m); }
    toast(ok); const t = await sb.from('team_members').select('*').order('role').order('name'); team = t.data || []; settings(); return data; }
  catch (er) { toast('Error: ' + er.message); }
}
document.addEventListener('submit', (e) => {
  if (e.target.id === 'mbForm') { e.preventDefault(); if (!LIVE) return toast('Demo mode');
    sb.from('sales_mailboxes').upsert({ email: $('mbEmail').value.trim().toLowerCase(), name: $('mbName').value.trim() }).then(async ({ error }) => { if (error) return toast('Error: ' + error.message); const mb = await sb.from('sales_mailboxes').select('*').order('name'); mailboxes = mb.data || []; toast('Saved'); settings(); }); }
  if (e.target.id === 'tmForm') { e.preventDefault(); if (!LIVE) return toast('Demo mode'); teamAdmin({ action: 'create', name: $('tmName').value, email: $('tmEmail').value, role: $('tmRole').value, password: $('tmPass').value }, 'Login added'); }
  if (e.target.id === 'tmPwForm') { e.preventDefault(); if (!LIVE) return toast('Demo mode'); teamAdmin({ action: 'password', user_id: $('tmWho').value, password: $('tmPw').value }, 'Password changed'); }
});
document.addEventListener('click', (e) => { const b = e.target.closest('[data-tmact]'); if (b) teamAdmin({ action: 'active', user_id: b.dataset.tmact, active: b.dataset.on === '1' }, b.dataset.on === '1' ? 'Login turned on' : 'Login turned off'); });
document.addEventListener('input', (e) => { if (e.target.id === 'cq') { cui.q = e.target.value; return catList(route()[0] === 'articles' ? 'article' : 'email_interview'); } if (e.target.id === 'dq') { dui.q = e.target.value; return podList(); } if (e.target.id === 'lq') { lf.q = e.target.value; saveLf(); return leads(); } if (e.target.id === 'q') { ui.q = e.target.value; ui.page = 0; list(); } });
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'cst') { cui.status = el.value; return catList(route()[0] === 'articles' ? 'article' : 'email_interview'); }
  if (el.id === 'gbrand') { gb.brand = el.value; ui.brand = el.value; ui.form = ''; ui.page = 0; store.set('gbrand', el.value); return render(); }
  if (el.id === 'downer') { dui.owner = el.value; return podList(); }
  if (el.id === 'autoDocs') { if (!LIVE) return toast('Demo mode'); sb.from('app_settings').upsert({ key: 'auto_docs', value: el.checked }).then(({ error }) => { if (error) return toast('Error: ' + error.message); settingsKV.auto_docs = el.checked; toast(el.checked ? 'Automatic documents on' : 'Automatic documents off'); }); return; }
  if (el.dataset.sel) { el.checked ? sel.add(el.dataset.sel) : sel.delete(el.dataset.sel); return leads(); }
  if (el.id === 'selall') { leadRows().slice(0, 500).forEach((s) => (el.checked ? sel.add(s.id) : sel.delete(s.id))); return leads(); }
  if (el.id === 'lfrom' || el.id === 'lto') { lf[el.id === 'lfrom' ? 'from' : 'to'] = el.value; saveLf(); return leads(); }
  if (el.id === 'lst') { lf.status = el.value; saveLf(); return leads(); }
  if (el.id === 'lemail' || el.id === 'ldedupe') { lf[el.id === 'lemail' ? 'email' : 'dedupe'] = el.checked; saveLf(); return leads(); }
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
  if (LIVE) {
    const { data: me } = await sb.rpc('whoami');
    if (['sales', 'editor', 'studio'].includes(me?.role)) return teamBoot(me);
    if (me?.role !== 'admin') { $('shell').hidden = false; $('side').hidden = true; $('main').innerHTML = '<p class="err">You are signed in, but this login has no access yet. Ask the admin.</p><p><button id="logout">Sign out</button></p>'; return; }
  }
  $('shell').hidden = false; $('main').innerHTML = '<p class="mute">Loading submissions…</p>';
  try { await loadAll(); } catch (e) { $('main').innerHTML = `<p class="err">Could not load: ${esc(e.message)}</p>`; return; }
  if (LIVE && !forms.length) $('main').innerHTML = '<p class="err">Signed in, but this account is not an admin yet.</p>';
  else { render(); if (LIVE) listen(); }
}
// Sales / editor: same look, their own menu, only their own work
function teamBoot(me) {
  TEAM = me;
  // salespeople get the full sales CRM (same layout as CSME Sales)
  // editors and the studio get their own workspace in the same layout
  const App = me.role === 'sales' ? window.SalesApp : window.CrewApp;
  if (App) {
    $('shell').hidden = true;
    sb.auth.getSession().then(({ data }) => App.mount({ sb, role: me.role, name: me.name, email: data?.session?.user?.email || '', onLogout: () => sb.auth.signOut().then(() => location.reload()) }));
    return;
  }
  document.body.classList.add('teammode');
  $('shell').hidden = false;
  $('mode').textContent = `${ROLE_NAME[me.role]} · ${me.name}`;
  document.querySelector('.brandpick').hidden = true; document.querySelector('.navgroup').hidden = true; $('settingsLink').hidden = true;
  const label = { sales: 'My podcast leads', editor: 'My editing', studio: 'Studio recordings' }[me.role];
  const nav = (n) => ($('nav3').innerHTML = `<a href="#" aria-current="page">${ico('podcast')}<span class="lbl">${label}</span>${n ? `<span class="n">${n}</span>` : ''}</a>`);
  nav(0);
  const out = document.createElement('button'); out.id = 'logout'; out.className = 'iconbtn'; out.title = 'Sign out'; out.setAttribute('aria-label', 'Sign out');
  out.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>';
  document.querySelector('.sidefoot').prepend(out);
  window.TeamDash.mount($('main'), { sb, role: me.role, name: me.name, onCount: nav });
}
boot();
}
