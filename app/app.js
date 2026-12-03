// Podcast CRM — step 1: Fillout podcast submissions.
// Uses Supabase when config.js has values; otherwise demo mode with sample data.
{
const CFG = window.PP_CONFIG || {};
const LIVE = !!(CFG.supabaseUrl && CFG.supabaseKey);
const STATUS = { new: 'New', reviewed: 'Read', not_fit: 'Not a fit' };
// Brand tabs, in this order. Indigenous has no Fillout podcast form connected yet.
const BRANDS = ['CanadianSME', 'She & Success', 'Indigenous', 'Startup Growth', 'Black Business', 'AI Business'];
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>';
const PAGE = 50;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
const day = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const when = (t) => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'never';
function toast(t) { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (e.style.display = 'none'), 3000); }

let sb = null, forms = [], subs = [], runs = [], live = false, busy = false;
const ui = { brand: '', status: '', q: '', page: 0 };

// ---------- data ----------
async function loadAll() {
  if (!LIVE) return demo();
  const f = await sb.from('forms').select('*').order('brand'); if (f.error) throw f.error; forms = f.data;
  subs = [];
  for (let from = 0; ; from += 1000) {
    const r = await sb.from('submissions').select('id,form_id,brand,submitted_at,business_name,founder_name,email,phone,province,status,guests')
      .order('submitted_at', { ascending: false }).range(from, from + 999);
    if (r.error) throw r.error; subs.push(...r.data); if (r.data.length < 1000) break;
  }
  const s = await sb.from('sync_runs').select('*').order('id', { ascending: false }).limit(10); runs = s.data || [];
}
async function getOne(id) {
  if (!LIVE) return subs.find((s) => s.id === id);
  const r = await sb.from('submissions').select('*').eq('id', id).single(); if (r.error) throw r.error; return r.data;
}
async function save(id, patch) {
  if (LIVE) { const r = await sb.from('submissions').update(patch).eq('id', id); if (r.error) throw r.error; }
  Object.assign(subs.find((s) => s.id === id), patch);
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
    const i = subs.findIndex((x) => x.id === r.id);
    const row = { id: r.id, form_id: r.form_id, brand: r.brand, submitted_at: r.submitted_at, business_name: r.business_name, founder_name: r.founder_name, email: r.email, phone: r.phone, province: r.province, status: r.status, guests: r.guests };
    if (i >= 0) subs[i] = { ...subs[i], ...row };
    else { subs.unshift(row); toast(`New form: ${r.business_name || 'submission'} (${r.brand})`); }
    if (route()[0] !== 'record') render();
  }).subscribe((st) => { live = st === 'SUBSCRIBED'; if (route()[0] !== 'record') render(); });
}

// ---------- demo data (invented) ----------
function demo() {
  if (forms.length) return;
  const now = Date.now();
  forms = [['vYKtcqmkiUus', 'CanadianSME'], ['qGSSGe3b5Cus', 'She & Success'], ['bJXfUQtDH3us', 'Black Business'], ['7N5DxhxiK3us', 'AI Business'], ['c6ZnSrrCwNus', 'Startup Growth']]
    .map(([id, brand]) => ({ id, brand, name: brand + ' Podcast Submission', active: true, last_synced_at: new Date(now - 5 * 36e5).toISOString() }));
  const people = [['Northfield Analytics', 'Priya Malhotra', 'CEO', 'Ontario'], ['Bloom Skin Co.', 'Dana Whitford', 'Founder', 'British Columbia'], ['Fleetwise', 'Marcus Lee', 'Co-founder', 'Alberta'],
    ['Harbour Freight Labs', 'Tom Gallagher', 'President', 'Nova Scotia'], ['Maple Ledger', 'Sandra Choi', 'Managing Partner', 'Ontario'], ['Rise Studio', 'Leah Novak', 'Creative Director', 'Quebec'],
    ['Tidewater Solar', 'Omar Haddad', 'CEO', 'New Brunswick'], ['Crown Coffee', 'Nia Thompson', 'Owner', 'Manitoba'], ['Laurentian Tools', 'Paul Martel', 'General Manager', 'Quebec'],
    ['Prairie Code', 'Ivy Chen', 'CTO', 'Saskatchewan'], ['Kindred HR', 'Ruth Asante', 'Principal', 'Ontario'], ['Ubuntu Ventures', 'Kemi Adeyemi', 'Founder', 'Alberta']];
  subs = people.map(([co, name, title, prov], i) => {
    const f = forms[i % 5], two = i % 4 === 2;
    const guests = [{ name, title, phone: '', bio: [{ url: 'https://example.com/bio.pdf', filename: 'Bio.pdf' }], headshot: null }];
    if (two) guests.push({ name: 'Ana Ruiz', title: 'COO', phone: '', bio: null, headshot: null });
    const answers = [['Business Name', 'ShortAnswer', co], ["Founder's Name", 'ShortAnswer', name], ['Establishment year', 'DatePicker', '2016-01-01'], ['Website', 'ShortAnswer', 'https://example.com'],
      ['Work Email Only', 'EmailInput', name.split(' ')[0].toLowerCase() + '@example.com'], ['Phone number', 'PhoneNumber', '+1 416 555 01' + String(10 + i)], ['Province', 'ShortAnswer', prov], ['No of Employees', 'ShortAnswer', String(5 + i * 3)],
      ['Podcast Guest 1: Full Name', 'ShortAnswer', name], ['Designation/Title', 'ShortAnswer', title], ['Podcast Guest 1: Bio', 'FileUpload', guests[0].bio],
      ['Description of your business, products and services offered ( please leave empty if not applicable)', 'LongAnswer', `${co} helps Canadian small businesses work smarter.`],
      ["What are the 3 main topics or areas you'd like to discuss during the podcast?", 'LongAnswer', '1. Growing a team\n2. Cash flow in year one\n3. Using AI day to day'],
      ['Are there specific questions you would like us to ask you?', 'LongAnswer', 'What was your biggest early mistake?'],
      ['Are there any topics or questions you would prefer to avoid?', 'LongAnswer', 'None'],
      ['Please share a brief personal/business anecdote or story that might interest our audience.', 'LongAnswer', 'We started from a kitchen table with one client.'],
      ["Do you have any recent accomplishments, product launches, or upcoming events you'd like to highlight?", 'LongAnswer', 'New product launching next quarter.']]
      .map(([q, type, value]) => ({ q, type, value }));
    return { id: 'demo' + i, form_id: f.id, brand: f.brand, submitted_at: new Date(now - i * 2.3 * 864e5).toISOString(), business_name: co, founder_name: name,
      email: answers[4].value, phone: answers[5].value, province: prov, status: i < 4 ? 'new' : i % 5 === 0 ? 'not_fit' : 'reviewed', guests, answers, notes: '' };
  });
  runs = [{ id: 1, started_at: forms[0].last_synced_at, finished_at: forms[0].last_synced_at, result: { CanadianSME: 3, 'She & Success': 1 } }];
}

// ---------- views ----------
function route() { const h = location.hash.slice(1); if (h.startsWith('s-')) return ['record', h.slice(2)]; return [h === 'settings' ? 'settings' : 'list', null]; }

function render() {
  const [v, id] = route();
  const newCount = subs.filter((s) => s.status === 'new').length;
  $('nav').innerHTML = `<a href="#" ${v !== 'settings' ? 'aria-current="page"' : ''}>Form submissions${newCount ? `<span class="n">${newCount}</span>` : ''}</a>`;
  $('nav2').innerHTML = `<a href="#settings" ${v === 'settings' ? 'aria-current="page"' : ''}>Settings</a>`;
  if (v === 'settings') return settings();
  if (v === 'record') return record(id);
  list();
}

function filtered() {
  const q = ui.q.toLowerCase();
  return subs.filter((s) => (!ui.brand || s.brand === ui.brand) && (!ui.status || s.status === ui.status) &&
    (!q || [s.business_name, s.founder_name, s.email, s.province, ...(s.guests || []).map((g) => g.name)].join(' ').toLowerCase().includes(q)));
}
function list() {
  const rows = filtered(), pages = Math.max(1, Math.ceil(rows.length / PAGE));
  ui.page = Math.min(ui.page, pages - 1);
  const show = rows.slice(ui.page * PAGE, ui.page * PAGE + PAGE);
  const last = forms.map((f) => f.last_synced_at).filter(Boolean).sort().pop();
  const keep = document.activeElement?.id === 'q';
  const inBrand = ui.brand ? subs.filter((s) => s.brand === ui.brand) : subs;
  const days = (n) => inBrand.filter((s) => Date.now() - new Date(s.submitted_at) < n * 864e5).length;
  const guestCell = (s) => (s.guests || []).map((g) => `${esc(g.name)}${g.title ? `<small>${esc(g.title)}</small>` : ''}`).join('') || esc(s.founder_name || '');
  $('main').innerHTML = `<div class="top"><div><h1>Form submissions</h1><p class="mute">Podcast forms from Fillout · arrive instantly · <span class="live ${live || !LIVE ? '' : 'off'}"><i></i>${LIVE ? (live ? 'live' : 'connecting…') : 'demo'}</span> · last full check ${esc(when(last))}</p></div>
    <button class="refresh ${busy ? 'spin' : ''}" id="refresh" ${busy ? 'disabled' : ''}>${ICON}${busy ? 'Refreshing…' : 'Refresh'}</button></div>
  <div class="tabs">${[['', 'All brands', subs.length], ...BRANDS.map((b) => [b, b, subs.filter((s) => s.brand === b).length])].map(([k, n, c]) => `<button data-brand="${esc(k)}" aria-pressed="${ui.brand === k}" class="${k && !c ? 'empty-tab' : ''}">${esc(n)}<span>${c}</span></button>`).join('')}</div>
  ${ui.brand === 'Indigenous' && !inBrand.length ? '<p class="hint">No Indigenous podcast form is connected yet — send the Fillout link and it will show here.</p>' : ''}
  <div class="stats"><span><b>${inBrand.filter((s) => s.status === 'new').length}</b>new</span><span><b>${days(7)}</b>this week</span><span><b>${days(30)}</b>last 30 days</span><span><b>${inBrand.length}</b>total</span></div>
  <div class="bar"><input id="q" placeholder="Search business, guest, email, province" value="${esc(ui.q)}" aria-label="Search"><select id="st" aria-label="Status"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${ui.status === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
  ${show.length ? `<table><thead><tr><th>Submitted</th><th>Business</th><th>Guests</th><th>Email</th><th>Phone</th><th>Province</th><th>Brand</th><th>Status</th></tr></thead><tbody>
  ${show.map((s) => `<tr data-id="${esc(s.id)}" class="${s.status === 'new' ? 'isnew' : ''}"><td class="d">${esc(day(s.submitted_at))}</td><td><b>${esc(s.business_name || '—')}</b></td><td>${guestCell(s)}</td><td>${esc(s.email)}</td><td class="d">${esc(s.phone)}</td><td>${esc(s.province)}</td><td>${esc(s.brand)}</td><td><span class="pill ${esc(s.status)}">${esc(STATUS[s.status])}</span></td></tr>`).join('')}
  </tbody></table><div class="pager"><span class="mute">${ui.page * PAGE + 1}–${ui.page * PAGE + show.length} of ${rows.length}</span><button id="prev" ${ui.page ? '' : 'disabled'}>Previous</button><button id="next" ${ui.page < pages - 1 ? '' : 'disabled'}>Next</button></div>`
  : `<div class="empty">${subs.length ? 'Nothing matches these filters.' : 'No submissions yet.'}</div>`}`;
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
  if (!s) { $('main').innerHTML = '<a class="back" href="#">← All submissions</a><p>Not found.</p>'; return; }
  const gs = s.guests || [];
  $('main').innerHTML = `<a class="back" href="#">← All submissions</a>
  <div class="top"><div><h1>${esc(s.business_name || 'Submission')}</h1><p class="mute">${esc(s.brand)} · submitted ${esc(day(s.submitted_at))}</p></div></div>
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
  $('main').innerHTML = `<h1>Settings</h1><h2>Fillout forms</h2><p class="mute">One podcast form per brand. New forms arrive instantly; a full check also runs daily at 9:00 am IST.</p>
  <table><thead><tr><th>Brand</th><th>Form</th><th>Fillout form id</th><th>Submissions here</th><th>Instant</th><th>Last full check</th></tr></thead><tbody>
  ${forms.map((f) => `<tr><td><b>${esc(f.brand)}</b></td><td>${esc(f.name)}</td><td>${esc(f.id)}</td><td>${subs.filter((s) => s.form_id === f.id).length}</td><td>${f.webhook_id || !LIVE ? 'On' : '<span class="mute">Off</span>'}</td><td>${esc(when(f.last_synced_at))}</td></tr>`).join('')}</tbody></table>
  <h2>Full check history</h2>${runs.length ? `<table><thead><tr><th>Started</th><th>Result</th></tr></thead><tbody>${runs.map((r) => `<tr><td class="d">${esc(when(r.started_at))}</td><td>${r.result ? esc(Object.entries(r.result).map(([k, v]) => `${k}: ${v}`).join(' · ')) : '<span class="mute">Running or failed</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No syncs yet.</div>'}
  <p style="margin-top:20px"><button class="refresh" id="refresh">${ICON}Run a full check now</button></p>
  ${LIVE ? '<p><button id="logout">Sign out</button></p>' : '<p class="mute">Demo mode: sample data only.</p>'}`;
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const t = e.target.closest('button,tr[data-id]'); if (!t) return;
  if (t.matches('tr[data-id]')) { location.hash = 's-' + t.dataset.id; return; }
  if (t.id === 'refresh') return refresh();
  if (t.dataset.brand !== undefined) { ui.brand = t.dataset.brand; ui.page = 0; return render(); }
  if (t.id === 'prev') { ui.page--; render(); scrollTo(0, 0); return; }
  if (t.id === 'next') { ui.page++; render(); scrollTo(0, 0); return; }
  const id = $('main').dataset.id;
  if (t.dataset.status) { save(id, { status: t.dataset.status }).then(() => { document.querySelectorAll('[data-status]').forEach((b) => b.setAttribute('aria-pressed', b === t)); toast('Status: ' + STATUS[t.dataset.status]); }).catch((er) => toast('Error: ' + er.message)); return; }
  if (t.id === 'saveNotes') { save(id, { notes: $('notes').value }).then(() => toast('Notes saved')).catch((er) => toast('Error: ' + er.message)); return; }
  if (t.id === 'logout') sb.auth.signOut().then(() => location.reload());
});
document.addEventListener('input', (e) => { if (e.target.id === 'q') { ui.q = e.target.value; ui.page = 0; list(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'st') { ui.status = e.target.value; ui.page = 0; list(); } });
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
