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

let sb = null, forms = [], subs = [], runs = [], docs = [], live = false, busy = false;
const DOCK = { sk_main: 'SK Sir main document', host: 'Host questions', guest: 'Guest questions' };
const dui = { q: '', show: 'all', brand: '' };
const ui = { brand: store.get('brand', 'CanadianSME'), type: 'podcast', form: '', status: '', q: '', page: 0, navOpen: store.get('navOpen', true) };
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
const COLS = 'id,form_id,brand,category,submitted_at,business_name,founder_name,email,phone,website,province,employees,status,guests,industry,employee_band';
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
  const d = await sb.from('podcast_docs').select('id,submission_id,guest_name,company,brand,kind,url,source,updated_at'); docs = d.data || [];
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
      email: answers[3].value, phone: answers[4].value, website: 'https://example.com', employees: String(5 + i * 3), industry: ['Manufacturing', 'Technology & Software', 'Professional Services', 'Food & Beverage', 'Marketing & Media'][i % 5], employee_band: ['1-10', '11-50', '51-200'][i % 3], province: prov, status: i < 3 ? 'new' : i % 6 === 5 ? 'not_fit' : 'reviewed', guests, answers, notes: '' };
  });
  forms.forEach((f) => (f.responses = subs.filter((s) => s.form_id === f.id).length));
  runs = [{ id: 1, started_at: ago(0.2), finished_at: ago(0.2), result: { forms_checked: 11, copied: 3 } }];
}

// ---------- views ----------
function route() { const h = location.hash.slice(1); if (h.startsWith('s-')) return ['record', h.slice(2)]; if (h.startsWith('d-')) return ['doc', h.slice(2)]; return [['settings', 'leads', 'docs'].includes(h) ? h : 'list', null]; }

function render() {
  const [v, id] = route();
  const nNew = (b) => subs.filter((s) => s.status === 'new' && (!b || s.brand === b)).length;
  const shown = BRANDS.filter((b) => forms.some((f) => f.brand === b && f.active) || subs.some((s) => s.brand === b));
  const onList = v === 'list';
  $('nav3').innerHTML = `<a href="#docs" ${v === 'docs' || v === 'doc' ? 'aria-current="page"' : ''}>Podcast documents<span class="n2">${new Set(docs.map((d) => d.submission_id)).size}</span></a>`;
  $('navhead').setAttribute('aria-expanded', ui.navOpen);
  $('nav').hidden = !ui.navOpen;
  $('nav').innerHTML = shown.map((b) => { const n = nNew(b); return `<a href="#" data-nav="${esc(b)}" ${onList && ui.brand === b ? 'aria-current="page"' : ''}>${esc(b)}${n ? `<span class="n">${n}</span>` : ''}</a>`; }).join('')
    + `<a href="#leads" class="special" ${v === 'leads' ? 'aria-current="page"' : ''}>Find leads</a>`
    + `<a href="#" data-nav="" class="special" ${onList && !ui.brand ? 'aria-current="page"' : ''}>All forms${nNew() ? `<span class="n">${nNew()}</span>` : ''}</a>`;
  $('nav2').innerHTML = `<a href="#settings" ${v === 'settings' ? 'aria-current="page"' : ''}>Settings</a>`;
  const th = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  document.querySelectorAll('[data-theme-set]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.themeSet === th));
  if (v === 'leads') return leads();
  if (v === 'docs') return docList();
  if (v === 'doc') return docPage(id);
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

// ---------- Podcast documents ----------
const docsFor = (sid) => docs.filter((d) => d.submission_id === sid);
function docList() {
  const q = dui.q.toLowerCase();
  const pods = subs.filter((s) => s.category === 'podcast' && (!dui.brand || s.brand === dui.brand));
  const rows = pods.filter((s) => { const n = docsFor(s.id).length; return (dui.show === 'all' || (dui.show === 'ready' ? n >= 3 : n < 3)) &&
    (!q || [s.business_name, s.email, ...(s.guests || []).map((g) => g.name)].join(' ').toLowerCase().includes(q)); }).slice(0, 200);
  const ready = pods.filter((s) => docsFor(s.id).length >= 3).length;
  const keep = document.activeElement?.id === 'dq';
  const tick = (s, k) => docsFor(s.id).some((d) => d.kind === k) ? '<span class="ok">✓</span>' : '<span class="mute">—</span>';
  $('main').innerHTML = `<div class="top"><h1>Podcast documents</h1><span class="stats">${ready} with all 3 docs · ${pods.length.toLocaleString()} podcast leads</span></div>
  <div class="tabrow"><div class="tabs">${[['all', 'All podcast leads'], ['needed', 'Docs needed'], ['ready', 'Docs ready']].map(([k, n]) => `<button data-dshow="${k}" aria-pressed="${dui.show === k}">${n}</button>`).join('')}</div></div>
  <div class="bar"><input id="dq" placeholder="Search guest, company, email" value="${esc(dui.q)}" aria-label="Search">
    <select id="dbrand" aria-label="Brand"><option value="">All brands</option>${BRANDS.filter((b) => subs.some((s) => s.brand === b && s.category === 'podcast')).map((b) => `<option ${dui.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
  ${rows.length ? `<div class="tbl"><table><thead><tr><th>Submitted</th><th>Guest</th><th>Company</th><th>Brand</th><th>Host doc</th><th>Guest doc</th><th>SK Sir doc</th></tr></thead><tbody>
  ${rows.map((s) => `<tr data-doc="${esc(s.id)}"><td class="d">${esc(day(s.submitted_at))}</td><td><b>${esc((s.guests || []).map((g) => g.name).join(', ') || s.founder_name || '')}</b></td><td>${esc(s.business_name)}</td><td>${esc(s.brand)}</td><td>${tick(s, 'host')}</td><td>${tick(s, 'guest')}</td><td>${tick(s, 'sk_main')}</td></tr>`).join('')}
  </tbody></table></div>` : '<div class="empty">No podcast leads match.</div>'}`;
  if (keep) { const i = $('dq'); i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); }
}
async function docPage(id) {
  $('main').innerHTML = '<p class="mute">Loading…</p>';
  let s, full = [];
  try {
    s = await getOne(id);
    if (LIVE) { const r = await sb.from('podcast_docs').select('*').eq('submission_id', id); if (r.error) throw r.error; full = r.data; } else full = docs.filter((d) => d.submission_id === id);
  } catch (e) { $('main').innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  if (!s) { $('main').innerHTML = '<a class="back" href="#docs">← Podcast documents</a><p>Not found.</p>'; return; }
  const pick = (q) => (s.answers || []).find((a) => q.test(a.q))?.value;
  const cur = dui.kind && full.some((d) => d.kind === dui.kind) ? dui.kind : (['sk_main', 'host', 'guest'].find((k) => full.some((d) => d.kind === k)) || 'sk_main');
  const doc = full.find((d) => d.kind === cur);
  const gs = (s.guests || []).map((g) => `${esc(g.name)}${g.title ? ` <span class="mute">· ${esc(g.title)}</span>` : ''}`).join('<br>') || esc(s.founder_name || '');
  $('main').innerHTML = `<a class="back" href="#docs">← Podcast documents</a>
  <div class="top"><div><h1>${esc((s.guests || [])[0]?.name || s.business_name)}</h1><p class="mute" style="margin:4px 0 0">${esc(s.business_name)} · ${esc(s.brand)} podcast · form ${esc(day(s.submitted_at))}</p></div></div>
  <div class="rec"><div>
    <div class="tabrow"><div class="tabs">${Object.entries(DOCK).map(([k, n]) => `<button data-dkind="${k}" aria-pressed="${cur === k}">${n}${full.some((d) => d.kind === k) ? '' : ' <span class="mute">(none)</span>'}</button>`).join('')}</div>
      ${doc?.url ? `<span class="topr"><button id="copydoc">Copy text</button><a class="btnlink" href="${esc(safe(doc.url))}" target="_blank" rel="noopener">Open in Google Docs</a></span>` : ''}</div>
    ${doc ? `<article class="card doc">${fmtDoc(doc.body || '')}</article>` : `<div class="empty">No ${esc(DOCK[cur].toLowerCase())} yet. Next step: Claude writes it from the form, in this same format.</div>`}
  </div>
  <div class="side-box"><div class="card"><h3>Lead</h3><dl><dt>Guests</dt><dd>${gs}</dd><dt>Company</dt><dd>${esc(s.business_name || '—')}</dd><dt>Email</dt><dd>${esc(s.email || '—')}</dd><dt>Phone</dt><dd>${esc(s.phone || '—')}</dd>
    <dt>Website</dt><dd>${safe(s.website) ? `<a href="${esc(s.website)}" target="_blank" rel="noopener">${esc(s.website)}</a>` : esc(s.website || '—')}</dd><dt>Province</dt><dd>${esc(s.province || '—')}</dd></dl>
    <p style="margin:12px 0 0"><a href="#s-${esc(s.id)}">Open the full form →</a></p></div>
    ${pick(/3 main topics/i) ? `<div class="card"><h3>Topics they asked for</h3><p class="pre">${esc(pick(/3 main topics/i))}</p></div>` : ''}
    ${pick(/prefer to avoid/i) ? `<div class="card"><h3>Avoid</h3><p class="pre">${esc(pick(/prefer to avoid/i))}</p></div>` : ''}</div></div>`;
  $('main').dataset.doctext = doc?.body || '';
}
// Plain-text Google Doc → readable page: section lines become headings, "Label:" lines get bold labels
function fmtDoc(t) {
  return t.replace(/\r/g, '').split(/\n{2,}|\n(?=\S)/).map((p) => p.trim()).filter(Boolean).map((p) => {
    if (/^_{5,}$/.test(p)) return '<hr>';
    if (/^(Segment \d+|Intro|Warm Welcome|Outro|Closing|Title Suggestions|YouTube Thumbnail Text|Suggested Title\s*\d*|CanadianSME Small Business Podcast.*|Rapid Fire.*|Special Message.*)/i.test(p) && p.length < 110) return `<h4>${esc(p)}</h4>`;
    const m = p.match(/^([A-Z][^:\n]{2,60}):\s*(.*)$/s);
    if (m) return `<p><b>${esc(m[1])}:</b> ${esc(m[2])}</p>`;
    if (/^[*•-]\s/.test(p)) return `<p class="li">${esc(p.replace(/^[*•-]\s+/, ''))}</p>`;
    return `<p>${esc(p)}</p>`;
  }).join('');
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
  const th = e.target.closest('[data-theme-set]');
  if (th) { document.documentElement.dataset.theme = th.dataset.themeSet; store.set('theme', th.dataset.themeSet); return render(); }
  const chip = e.target.closest('[data-lf]');
  if (chip) { const arr = lf[chip.dataset.lf], v = chip.dataset.v; const k = arr.indexOf(v); k >= 0 ? arr.splice(k, 1) : arr.push(v); saveLf(); return leads(); }
  const clr = e.target.closest('[data-lfclear]');
  if (clr) { lf[clr.dataset.lfclear] = []; saveLf(); return leads(); }
  if (e.target.id === 'lreset') { Object.assign(lf, { q: '', brands: [], types: [], industries: [], sizes: [], provinces: [], from: '', to: '', status: '', email: true, dedupe: true }); sel.clear(); saveLf(); return leads(); }
  if (e.target.id === 'dlall') return csv(leadRows());
  if (e.target.id === 'dlsel') return csv(leadRows().filter((s) => sel.has(s.id)));
  const nav = e.target.closest('[data-nav]');
  if (nav) { e.preventDefault(); ui.brand = nav.dataset.nav; ui.type = 'podcast'; ui.form = ''; ui.page = 0; store.set('brand', ui.brand); if (location.hash && location.hash !== '#') location.hash = ''; else render(); scrollTo(0, 0); return; }
  const dr = e.target.closest('tr[data-doc]'); if (dr) { location.hash = 'd-' + dr.dataset.doc; return; }
  const ds = e.target.closest('[data-dshow]'); if (ds) { dui.show = ds.dataset.dshow; return docList(); }
  const dk = e.target.closest('[data-dkind]'); if (dk) { dui.kind = dk.dataset.dkind; return docPage(route()[1]); }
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
document.addEventListener('input', (e) => { if (e.target.id === 'dq') { dui.q = e.target.value; return docList(); } if (e.target.id === 'lq') { lf.q = e.target.value; saveLf(); return leads(); } if (e.target.id === 'q') { ui.q = e.target.value; ui.page = 0; list(); } });
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'dbrand') { dui.brand = el.value; return docList(); }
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
  $('shell').hidden = false; $('main').innerHTML = '<p class="mute">Loading submissions…</p>';
  try { await loadAll(); } catch (e) { $('main').innerHTML = `<p class="err">Could not load: ${esc(e.message)}</p>`; return; }
  if (LIVE && !forms.length) $('main').innerHTML = '<p class="err">Signed in, but this account is not an admin yet.</p>';
  else { render(); if (LIVE) listen(); }
}
boot();
}
