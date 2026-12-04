// Sales CRM — the salesperson's whole workspace, laid out like CSME Sales:
// Overview · My Leads · Activity · Daily Report · Daily Sheet · Blacklisted, and the lead page with its Journey Timeline.
// After "Converted" the same timeline carries the podcast journey (form link → docs → guest link → booked → recorded →
// editing → review → ready for the client → published). Data only through the role-checked crm_* database functions.
window.SalesApp = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
  const P = {
    trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>', bars: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    sheet: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>', mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    swap: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>', flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
    note: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6"/>',
    refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.8 9.8 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5M3 12a9 9 0 0 0 9 9 9.8 9.8 0 0 0 6.7-2.7L21 16"/><path d="M16 16h5v5"/>',
    down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>', search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3zM12 9v4M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    logo: '<path d="M4 20v-6M10 20V10M16 20V4" stroke-width="3"/><path d="m14 7 2-3 2 3" stroke-width="2"/>', up: '<path d="m5 12 7-7 7 7M12 19V5"/>',
  };
  const I = (k, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;

  const STATUS = { new: 'New', attempted: 'Attempted', contacted: 'Contacted', follow_up: 'Follow Up', qualified: 'Qualified', converted: 'Converted', lost: 'Lost' };
  const GOALS = ['Podcast / Interview Guest', 'Event Sponsor', 'Partnership', 'Direct Pitch / Sale', 'General Introduction'];
  const OUTCOMES = ['Reached — spoke with them', 'Left voicemail', 'No answer', 'Requested a callback', 'Meeting booked', 'Not interested'];
  const MODES = { zoom: 'Zoom', studio: 'In studio', in_person: 'In person / event' };
  const SHEET = [['leads_generation', 'Leads Generation'], ['new_emails', 'New Emails Sent For Podcast and EI'], ['email_followups', 'Email Follow-ups & Response Back'],
    ['summit_emails', 'Summit Emails Sent'], ['linkedin', 'LinkedIn Reach Out'], ['zoom_confirmed', 'Zoom Podcasts Confirmed'],
    ['studio_confirmed', 'Studio Podcasts Confirmed'], ['sponsor_meetings', 'Sponsorship/Partnership Meeting Scheduled'], ['summit_meetings', 'Summit Meeting Scheduled'],
    ['podcast_meetings', 'Podcast Discussion Meeting Scheduled'], ['email_interview', 'Email Interview'], ['new_calls', 'New Calls Made']];
  // podcast journey after "Converted" (same steps the admin sees)
  const STEPS = [['converted', 'Converted'], ['form_sent', 'Form link sent'], ['new', 'Form filled'], ['docs_ready', 'Docs ready'], ['guest_link_sent', 'Guest link sent'],
    ['client_approved', 'Guest OK'], ['scheduled', 'Booked'], ['recorded', 'Recorded'], ['editing', 'Editing started'], ['in_review', 'Sent for review'],
    ['ready_for_client', 'Approved for client'], ['to_publish', 'Client told'], ['published', 'Published']];
  const POD_TITLE = { new: 'Podcast form filled', docs_ready: 'Docs ready', with_sales: 'Docs sent to you', guest_link_sent: 'Guest link sent', client_approved: 'Guest said OK',
    scheduled: 'Podcast booked', recorded: 'Podcast recorded', editing: 'Editing started', in_review: 'Sent for review', ready_for_client: 'Approved for client', to_publish: 'Client told', published: 'Published', declined: 'Client declined' };
  const POD_NOW = { with_sales: 'Docs ready — send the guest link', guest_link_sent: 'Guest link sent', client_approved: 'Guest OK — book it', scheduled: 'Booked', recorded: 'Recorded',
    editing: 'Editing', in_review: 'Admin check', ready_for_client: 'Ready — tell the client', to_publish: 'Client told', published: 'Published', declined: 'Declined', new: 'Form filled', docs_ready: 'Docs ready' };

  // dates
  const D = (t) => t ? new Date(t) : null;
  const dateOnly = (d) => d ? new Date(d + 'T12:00') : null;
  const fmtD = (d) => d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  // times are shown in Toronto time, like CSME Sales
const TZ = 'America/Toronto';
  const fmtDT = (t) => t ? new Date(t).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const fmtDay = (t) => new Date(t).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' });
  const et = (t) => t ? new Date(t).toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : '';
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
  const daysFromToday = (d) => Math.round((dateOnly(d) - today0()) / 864e5);
  const ago = (t) => Math.floor((Date.now() - new Date(t)) / 864e5);

  let S = null; // { sb, as, name, email, data, page, leadId, ui, onExit, onLogout }
  const el = () => document.getElementById('csApp');
  const toast = (t) => { const e = document.getElementById('csToast'); if (!e) return; e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (e.style.display = 'none'), 3000); };
  const leads = () => S.data?.leads || [];
  const lead = (id) => leads().find((l) => l.id === id);
  const realActs = (l) => (l.acts || []).filter((a) => ['call', 'email', 'meeting', 'response'].includes(a.kind));
  const lastAct = (l) => [(l.acts || [])[0]?.created_at, (l.pod?.events || [])[0]?.at].filter(Boolean).sort().pop() || null;
  const formSent = (l) => (l.acts || []).some((a) => a.purpose === 'form_link' || (a.kind === 'podcast' && /form link sent/i.test(a.subject || '')));
  const isPod = (l) => !!l.pod || (l.status === 'converted' && (l.goal || '').startsWith('Podcast'));
  const podStep = (l) => l.pod ? (l.pod.stage === 'with_sales' ? 'docs_ready' : l.pod.stage) : formSent(l) ? 'form_sent' : 'converted';
  // podcast steps that wait on the salesperson
  const podTodo = (l) => isPod(l) && (l.pod ? ['with_sales', 'guest_link_sent', 'client_approved', 'ready_for_client'].includes(l.pod.stage) : !formSent(l));
  const dueInfo = (l) => {
    if (!l.follow_up_at) return '';
    const n = daysFromToday(l.follow_up_at);
    if (n < 0) return `<span class="due over">${-n}d overdue</span>`;
    if (n === 0) return '<span class="due today">Due today</span>';
    return `<span class="due soon">in ${n}d</span>`;
  };
  const overdue = (l) => l.follow_up_at && daysFromToday(l.follow_up_at) <= 0 && !['lost'].includes(l.status);
  const pill = (s) => `<span class="cs-pill st-${s}"><i></i>${STATUS[s] || s}</span>`;

  async function rpc(fn, args = {}) {
    if (S.as) args.p_as = S.as;
    const { data, error } = await S.sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  }
  async function load() { S.data = await rpc('crm_data'); }
  async function act(leadId, action, p = {}) {
    try { await rpc('crm_act', { p_lead: leadId, p_action: action, p }); await load(); return true; }
    catch (e) { toast('Could not save: ' + e.message); return false; }
  }

  // ---------- shell ----------
  function shell() {
    const nav = (k, ic, n, extra = '') => `<button data-nav="${k}" ${S.page === k || (k === 'leads' && S.page === 'lead') ? 'aria-current="page"' : ''}>${I(ic)}<span>${n}</span>${extra}</button>`;
    const todo = leads().filter(podTodo).length;
    return `<aside class="cs-side">
      <div class="cs-logo">${I('logo')}<span><b>CSME Sales</b><small>Pipeline CRM</small></span></div>
      <nav class="cs-nav">${nav('overview', 'trend', 'Overview')}
        <div class="sec">PIPELINE</div>${nav('leads', 'list', 'My Leads', todo ? `<span class="cnt" title="Podcast steps waiting for you">${todo}</span>` : '')}${nav('activity', 'activity', 'Activity')}
        <div class="sec">REPORTS</div>${nav('report', 'bars', 'Daily Report')}${nav('sheet', 'sheet', 'Daily Sheet')}
        <div class="sec">COMPLIANCE</div>${nav('black', 'ban', 'Blacklisted')}</nav>
      <div class="cs-foot">
        <label class="cs-work"><i style="background:${S.ui.work === 'Working' ? '#16A34A' : S.ui.work === 'On a break' ? '#F59E0B' : '#94A3B8'}"></i><select id="csWork" aria-label="Status">${['Working', 'On a break', 'In a meeting', 'Away'].map((w) => `<option ${S.ui.work === w ? 'selected' : ''}>${w}</option>`).join('')}</select></label>
        <div class="cs-user"><span><b>${esc(S.name)}</b><small>${esc(S.email || '')}</small></span>${S.as ? '' : `<button id="csLogout" title="Sign out" aria-label="Sign out">${I('out')}</button>`}</div>
        <div class="cs-org"><span><b>CanadianSME</b><small>Business Network</small></span><span class="q">?</span></div>
      </div></aside>
    <div class="cs-main">${S.as ? `<div class="cs-prev">Previewing ${esc(S.name)}’s sales dashboard — exactly what she sees. Anything you click is saved as ${esc(S.name)}. <a id="csExit">← Back to admin</a></div>` : ''}
      <div class="cs-top" id="csTitle"></div><div class="cs-body" id="csBody"></div></div>
    <div class="cs-toast" id="csToast"></div><div id="csModal"></div>`;
  }
  const TITLES = { overview: 'Overview', leads: 'My Leads', activity: 'My Activity', report: 'Daily Report', sheet: 'Daily Sheet', black: 'Blacklisted Companies' };

  function draw() {
    if (!el()) return;
    el().innerHTML = shell();
    const l = S.page === 'lead' ? lead(S.leadId) : null;
    document.getElementById('csTitle').textContent = l ? l.name : TITLES[S.page];
    const b = document.getElementById('csBody');
    b.innerHTML = { overview, leads: leadList, lead: () => leadPage(l), activity: activityPage, report: reportPage, sheet: () => '<p class="mute">Loading…</p>', black: blackPage }[S.page]();
    if (S.page === 'sheet') sheetPage();
    b.scrollTop = S.ui.scroll || 0; S.ui.scroll = 0;
  }
  const go = (page, leadId) => { S.page = page; S.leadId = leadId || null; draw(); };

  // ---------- overview ----------
  const spark = (c) => `<svg class="sp" viewBox="0 0 46 16" stroke="${c}"><path d="M1 12c4 0 5-7 9-7s5 8 9 8 5-10 9-10 5 7 9 7 4-4 8-4"/></svg>`;
  function overview() {
    const L = leads(), n = (f) => L.filter(f).length;
    const prog = n((l) => ['attempted', 'contacted', 'follow_up', 'qualified'].includes(l.status));
    const conv = n((l) => l.status === 'converted');
    const acts = L.flatMap((l) => realActs(l));
    const t0 = today0(), wk = new Date(t0); wk.setDate(wk.getDate() - ((wk.getDay() + 6) % 7));
    const on = (k, from) => acts.filter((a) => a.kind === k && new Date(a.created_at) >= from).length;
    const fu = n(overdue), untouched = n((l) => l.status === 'new' && !realActs(l).length), pt = n(podTodo);
    const kpi = (k, ic, lb, v, sm, c) => `<button class="cs-kpi" data-kpi="${k}"><div class="ic">${I(ic)}</div><span class="ch">— 0%</span><div class="lb">${lb}</div><b>${v}</b><small>${sm}</small>${spark(c)}</button>`;
    return `<div class="cs-hello"><div><h1>Good day, ${esc(S.name)} 👋</h1><p>Here's your pipeline snapshot for today.</p></div>
      <div style="display:flex;gap:8px"><span class="cs-chip">${I('cal')} ${new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span><button class="cs-btn dark" data-refresh>${I('refresh')} Refresh</button></div></div>
    <div class="cs-sec cs-label">${I('trend')} Pipeline</div>
    <div class="cs-kpis">${kpi('all', 'users', 'My Leads', L.length, 'Total assigned', '#1A2D42')}${kpi('new', 'target', 'New', n((l) => l.status === 'new'), 'Not contacted', '#1A2D42')}
      ${kpi('progress', 'phone', 'In Progress', prog, 'Active outreach', '#38BDF8')}${kpi('converted', 'cal', 'Converted', conv, `${L.length ? Math.round(conv / L.length * 100) : 0}% rate`, '#22C55E')}
      ${kpi('lost', 'clock', 'Lost', n((l) => l.status === 'lost'), 'No further action', '#EF4444')}</div>
    <div class="cs-2col">
      <div class="cs-card cs-panel"><h3>${I('clock')} Needs Attention <span class="badge">${fu + untouched + pt}</span><span class="r" data-kpi="overdue">View all →</span></h3>
        <button class="cs-att red" data-kpi="overdue"><span class="ic">${I('clock')}</span><span><b>Follow-ups due</b><small>Due today or overdue</small></span><span class="n">${fu}</span></button>
        <button class="cs-att" data-kpi="untouched"><span class="ic">${I('users')}</span><span><b>New leads untouched</b><small>No contact made yet</small></span><span class="n">${untouched}</span></button>
        <button class="cs-att purple" data-kpi="podcast"><span class="ic">${I('mic')}</span><span><b>Podcast steps waiting for you</b><small>Form link, guest link, booking or telling the client</small></span><span class="n">${pt}</span></button></div>
      <div class="cs-card cs-panel"><h3>${I('trend')} Today's Activity <span class="r cs-chip" style="height:22px">Today</span></h3>
        <div class="cs-today"><div>${I('phone')}<span><b>${on('call', t0)}</b><small>CALLS</small></span></div><div>${I('mail')}<span><b>${on('email', t0)}</b><small>EMAILS</small></span></div><div>${I('cal')}<span><b>${on('meeting', t0)}</b><small>MEETINGS</small></span></div></div>
        <div class="cs-bar"><span>Calls this week</span><b>${on('call', wk)} / 30</b><em>${Math.round(on('call', wk) / 30 * 100)}%</em></div>
        <div class="cs-bar"><span>Emails this week</span><b>${on('email', wk)} / 20</b><em>${Math.round(on('email', wk) / 20 * 100)}%</em></div></div></div>
    <div style="display:flex;gap:8px"><button class="cs-btn dark" data-nav="leads">View My Leads →</button><button class="cs-btn" data-nav="activity">Activity Log</button><button class="cs-btn" data-nav="report">Daily Report</button></div>`;
  }

  // ---------- my leads ----------
  function filtered() {
    const u = S.ui, q = (u.q || '').toLowerCase();
    return leads().filter((l) => (!q || `${l.name} ${l.company || ''}`.toLowerCase().includes(q))
      && (!u.status || (u.status === 'overdue' ? overdue(l) : u.status === 'progress' ? ['attempted', 'contacted', 'follow_up', 'qualified'].includes(l.status)
        : u.status === 'untouched' ? l.status === 'new' && !realActs(l).length : u.status === 'podcast' ? podTodo(l) : l.status === u.status))
      && (!u.source || l.source === u.source))
      .sort((a, b) => (a.follow_up_at || '9999') < (b.follow_up_at || '9999') ? -1 : (a.follow_up_at || '9999') > (b.follow_up_at || '9999') ? 1 : 0);
  }
  function leadList() {
    const rows = filtered(), u = S.ui, per = 50, pages = Math.max(1, Math.ceil(rows.length / per)); u.pg = Math.min(u.pg || 0, pages - 1);
    const shown = rows.slice(u.pg * per, u.pg * per + per);
    return `<div class="cs-lhead"><h2>All Leads<span class="ct">${leads().length} Leads</span></h2><span class="sp"></span>
      <span class="cs-search">${I('search')}<input class="cs-in" id="csQ" placeholder="Search by name or company..." value="${esc(u.q || '')}"></span>
      <select class="cs-sel" id="csStatus"><option value="">All Statuses</option><option value="overdue" ${u.status === 'overdue' ? 'selected' : ''}>⏰ Overdue Follow-ups</option><option value="podcast" ${u.status === 'podcast' ? 'selected' : ''}>🎙 Podcast steps for me</option><option disabled>──────────────</option>${Object.entries(STATUS).map(([k, n]) => `<option value="${k}" ${u.status === k ? 'selected' : ''}>${n}</option>`).join('')}${['progress', 'untouched'].includes(u.status) ? `<option value="${u.status}" selected>${u.status === 'progress' ? 'In Progress' : 'New — untouched'}</option>` : ''}</select>
      <select class="cs-sel" id="csSource"><option value="">All Sources</option><option value="self" ${u.source === 'self' ? 'selected' : ''}>Self-Sourced</option><option value="intel" ${u.source === 'intel' ? 'selected' : ''}>Has Intel</option></select>
      <button class="cs-btn" data-export>${I('down')} Export</button><button class="cs-btn" data-refresh title="Refresh" aria-label="Refresh">${I('refresh')}</button><button class="cs-btn dark" data-addlead>${I('plus')} Add Lead</button></div>
    <div class="cs-card cs-tbl">${shown.length ? `<table><thead><tr><th>Name</th><th>Company</th><th>Phone</th><th>Email</th><th>Status</th><th>Follow-up Due</th><th>Last Activity</th><th>Actions</th></tr></thead><tbody>
      ${shown.map((l) => `<tr data-open="${l.id}"><td class="nm">${esc(l.name)}</td><td>${esc(l.company || '—')}${l.source === 'intel' ? '<span class="intel">✦ Intel</span>' : ''}</td>
        <td class="sm">${esc(l.phone1 || '—')}</td><td class="sm">${esc(l.email1 || '—')}</td>
        <td>${pill(l.status)}${isPod(l) ? `<span class="podline">🎙 ${esc(POD_NOW[l.pod?.stage] || (formSent(l) ? 'Waiting for form' : 'Send form link'))}</span>` : ''}</td>
        <td>${dueInfo(l) || '<span class="mute">—</span>'}</td><td class="sm">${esc(fmtD(D(lastAct(l))) || '—')}</td>
        <td><button class="cs-btn dark sm" data-open="${l.id}">View →</button></td></tr>`).join('')}</tbody></table>
      <div class="cs-pager"><span>Showing ${u.pg * per + 1}–${u.pg * per + shown.length} of ${rows.length} · sorted by follow-up date</span>
        <span>${pages > 1 ? `<button class="cs-btn sm" data-pg="-1" ${u.pg ? '' : 'disabled'}>‹</button> Page ${u.pg + 1} of ${pages} <button class="cs-btn sm" data-pg="1" ${u.pg < pages - 1 ? '' : 'disabled'}>›</button>` : ''}</span></div>`
      : `<div class="cs-empty">${I('list')}<b>No leads found</b>Try a different search or filter.</div>`}</div>`;
  }

  // ---------- lead page ----------
  // ---------- the lead's journey: outreach, then (after Converted) the podcast ----------
  const RANK = { new: 0, attempted: 1, follow_up: 2, contacted: 3, qualified: 4, converted: 5, lost: -1 };
  const OUT_STEPS = [['new', 'New'], ['emailed', 'First email'], ['followed', 'Follow-up'], ['replied', 'Replied'], ['qualified', 'Qualified'], ['converted', 'Converted']];
  const POD_STEPS = STEPS.slice(1);
  // who has the ball at each podcast step
  const NOW_WITH = {
    converted: ['You', 'send the podcast form link'], form_sent: ['Guest', 'fills the podcast form — documents are made automatically within 5 minutes'],
    new: ['Automatic', 'writing the host and guest documents'], docs_ready: ['You', 'send the guest link'], with_sales: ['You', 'send the guest link'],
    guest_link_sent: ['Guest', 'reviews the questions and says OK — you follow up'], client_approved: ['You', 'book the date and how it is recorded'],
    scheduled: ['Studio / host', 'record it on the booked date'], recorded: ['Admin → editor', 'an editor is assigned and starts editing'],
    editing: ['Editor', 'editing — expected ready date below'], in_review: ['Admin', 'checks the edit (usually 1–2 days)'],
    ready_for_client: ['You', 'share the YouTube unlisted link and tell the client it is ready'], to_publish: ['Admin', 'publishes it'],
    published: ['Done', 'published'], declined: ['—', 'the client declined'] };
  const ACTOR = { new: 'Guest', docs_ready: 'Automatic', with_sales: 'Automatic', guest_link_sent: 'You', client_approved: 'You', scheduled: 'You',
    recorded: 'Studio / admin', editing: 'Editor', in_review: 'Editor', ready_for_client: 'Admin', to_publish: 'You', published: 'Admin', declined: 'You' };
  const outreach = (l) => realActs(l).filter((a) => !a.purpose || ['invite', 'followup', 'other'].includes(a.purpose)).slice().reverse();
  function outDates(l) {
    const o = outreach(l), sent = o.filter((a) => ['email', 'call'].includes(a.kind)), st = (l.acts || []).filter((a) => a.kind === 'status');
    const reply = o.find((a) => a.kind === 'response' || a.kind === 'meeting' || ['Reached — spoke with them', 'Meeting booked'].includes(a.outcome));
    const to = (s) => st.slice().reverse().find((a) => (a.outcome || '').endsWith('→ ' + s))?.created_at;
    return { emailed: sent[0]?.created_at, followed: sent[1]?.created_at, replied: reply?.created_at, qualified: to('Qualified') || o.find((a) => a.outcome === 'Meeting held')?.created_at, converted: to('Converted') };
  }
  function podDates(l) {
    const d = {}; const f = (l.acts || []).slice().reverse().find((a) => a.purpose === 'form_link' || (a.kind === 'podcast' && /form link/i.test(a.subject || ''))); if (f) d.form_sent = f.created_at;
    (l.pod?.events || []).slice().reverse().forEach((e) => { const k = e.stage === 'with_sales' ? 'docs_ready' : e.stage; if (!d[k]) d[k] = e.at; });
    return d;
  }
  const shortD = (t) => t ? new Date(t).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' }) : '';
  function bar(label, steps, doneIdx, nowIdx, dates, off) {
    return `<div class="cs-lane${off ? ' off' : ''}"><span class="cs-lanel">${label}</span><ol class="cs-steps">${steps.map(([k, n], i) =>
      `<li class="${i <= doneIdx ? 'done' : i === nowIdx ? 'now' : ''}"><span>${n}</span><small>${i <= doneIdx && dates[k] ? shortD(dates[k]) : i === nowIdx ? 'now' : ''}</small></li>`).join('')}</ol></div>`;
  }
  function journeyBox(l) {
    const r = RANK[l.status], od = outDates(l), lost = l.status === 'lost';
    // outreach: steps reached by status or by logged activity
    const reached = OUT_STEPS.map(([k], i) => i === 0 || !!od[k] || (k === 'emailed' && r >= 1) || (k === 'followed' && r >= 2 && r !== 3 && od.followed) || (k === 'replied' && r >= 3) || (k === 'qualified' && r >= 4) || (k === 'converted' && r >= 5));
    let oDone = 0; reached.forEach((v, i) => { if (v) oDone = i; });
    const oNow = l.status === 'converted' ? -1 : Math.min(oDone + 1, OUT_STEPS.length - 1);
    const pod = isPod(l), step = podStep(l), pAt = POD_STEPS.findIndex(([k]) => k === step);
    const pd = podDates(l);
    // a step is done once it has happened; the next one is "now"
    const pDone = step === 'converted' ? -1 : pAt;
    const pNow = step === 'converted' ? 0 : step === 'published' || step === 'declined' ? -1 : pAt + 1;
    const bars = bar('Outreach', OUT_STEPS, lost ? oDone : (l.status === 'converted' ? OUT_STEPS.length - 1 : oDone), lost ? -1 : oNow, od)
      + (pod || l.status === 'converted' ? bar('Podcast', POD_STEPS, pDone, pNow, pd) : bar('Podcast', POD_STEPS, -1, -1, {}, true));
    return `<div class="cs-pod">${bars}<div class="cs-next">${nextStep(l)}</div></div>`;
  }
  const B = (attrs, ic, txt, cls = '') => `<button class="cs-btn ${cls}" ${attrs}>${ic ? I(ic) : ''} ${txt}</button>`;
  function nextStep(l) {
    const due = l.follow_up_at ? daysFromToday(l.follow_up_at) : null;
    const dueTxt = due == null ? '' : due < 0 ? `<div class="warn">Follow-up was due <b>${fmtD(dateOnly(l.follow_up_at))}</b> — ${-due} day${due === -1 ? '' : 's'} overdue.</div>` : due === 0 ? '<div class="warn" style="background:#FFF7E6;border-color:#F5DDAE;color:#8A5300">Follow-up is due <b>today</b>.</div>' : `<p class="mute" style="font-size:11.5px">Next follow-up: ${fmtD(dateOnly(l.follow_up_at))} (in ${due} day${due === 1 ? '' : 's'}).</p>`;
    const head = (t, who = 'You') => `<div class="lb">NEXT STEP <span class="who">Now with: ${esc(who)}</span></div><p><b>${t}</b></p>`;
    const no = B('data-lg="response:Not interested"', '', 'Not interested');
    if (l.status === 'new') return `${head('Send the first invite email')}<p>Email the podcast guest invite (or call). Logging it moves the lead to <b>Attempted</b>.</p>
      <div class="row">${B('data-lg="email:invite"', 'mail', 'Log invite email', 'dark')}${B('data-lg="call"', 'phone', 'Log a call')}</div>`;
    if (l.status === 'attempted' || l.status === 'follow_up') return `${head(l.status === 'follow_up' ? 'Follow up — they asked to talk later' : 'No reply yet — follow up')}${dueTxt}
      <p>Send a follow-up or call. When they answer, log their reply — it moves the lead on.</p>
      <div class="row">${B('data-lg="email:followup"', 'mail', 'Log follow-up email', 'dark')}${B('data-lg="call"', 'phone', 'Log a call')}${B('data-lg="response"', 'msg', 'They replied')}${no}</div>`;
    if (l.status === 'contacted') return `${head('They replied — move them forward')}${dueTxt}
      <p>Book a short call if they need details, or log their yes.</p>
      <div class="row">${B('data-lg="response:Said yes — let\'s do it"', 'check', 'They said yes', 'green')}${B('data-lg="meeting"', 'cal', 'Book a meeting', 'dark')}${B('data-st="qualified"', '', 'Mark Qualified')}${B('data-lg="email:followup"', 'mail', 'Follow-up email')}${no}</div>`;
    if (l.status === 'qualified') return `${head('Interested — get a clear yes')}${dueTxt}
      <div class="row">${B('data-lg="response:Said yes — let\'s do it"', 'check', 'They said yes — convert', 'green')}${B('data-lg="meeting"', 'cal', 'Log a meeting')}${B('data-lg="email:followup"', 'mail', 'Follow-up email')}${no}</div>`;
    if (l.status === 'lost') return `${head('Lost', '—')}<p>No further action. If they come back, reopen the lead.</p><div class="row">${B('data-st="follow_up"', 'refresh', 'Reopen as Follow Up')}</div>`;
    if (!isPod(l)) return `${head(`Converted — ${esc(l.goal || 'no goal set')}`)}<p>Set the goal to <b>Podcast / Interview Guest</b> (Lead Info, top right) to start the podcast steps.</p>`;
    return podNext(l);
  }
  function podNext(l) {
    const p = l.pod, step = podStep(l), [who, what] = NOW_WITH[p?.stage || step] || ['You', ''];
    const head = (t) => `<div class="lb">NEXT STEP <span class="who">Now with: ${esc(who)}</span></div><p><b>${t}</b>${who !== 'You' ? ` <span class="mute">— ${esc(who.toLowerCase().startsWith('guest') ? 'the guest ' : '')}${esc(what)}</span>` : ''}</p>`;
    const docs = (p?.docs || []), g = docs.find((d) => d.kind === 'guest'), h = docs.find((d) => d.kind === 'host');
    const links = `<div class="cs-doclinks">${safe(g?.url) ? `<a class="cs-btn sm" href="${esc(g.url)}" target="_blank" rel="noopener">${I('note')} Guest doc</a><button class="cs-btn sm" data-copy="${esc(g.url)}">${I('copy')} Copy guest link</button>` : '<span class="mute" style="font-size:11.5px">Guest doc link from info@ arrives here within 5 minutes…</span>'}${safe(h?.url) ? `<a class="cs-btn sm" href="${esc(h.url)}" target="_blank" rel="noopener">${I('note')} Host doc</a>` : ''}</div>`;
    const wait = (days, lim) => days >= lim ? `<div class="warn">Waiting <b>${days} days</b> on this step — follow up with the client today.</div>` : '';
    const dtLocal = (t) => t ? new Date(new Date(t).getTime() - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
    if (!p && !formSent(l)) return `${head('Send the podcast form link')}<p>They said yes. Email them the <b>podcast form link</b> — when they fill it, the documents are made for you.</p>
      <div class="row">${B('data-lg="email:form_link"', 'mail', 'Log the form-link email', 'dark')}${B('data-pod="form_sent"', 'check', 'I sent the form link')}</div>`;
    if (!p) { const s = (l.acts || []).find((a) => a.purpose === 'form_link'); const d = s ? ago(s.created_at) : 0;
      return `${head('Waiting for the podcast form')}${wait(d, 5)}<p>Form link sent ${s ? (d === 0 ? 'today' : d + ' days ago') : ''}. Remind them if it takes long.</p><div class="row">${B('data-lg="email:followup"', 'mail', 'Log a reminder email')}${B('data-lg="call"', 'phone', 'Log a call')}</div>`; }
    if (['with_sales', 'docs_ready', 'new'].includes(p.stage)) return `${head('Send the guest link')}${wait(ago(p.updated_at), 1)}<p>Send the <b>guest questions link</b> to the guest from your own email thread, then tick it here.</p>${links}
      <div class="row" style="margin-top:8px">${B('data-pod="link_sent"', 'check', 'I sent the guest link', 'dark')}${B('data-lg="email:guest_link"', 'mail', 'Log the email')}${B('data-pod="declined"', '', 'Client declined')}</div>`;
    if (p.stage === 'guest_link_sent') return `${head('Get the guest’s OK')}${wait(ago(p.updated_at), 3)}<p>When the guest says OK to the questions, tick it — then book the podcast.</p>${links}
      <div class="row" style="margin-top:8px">${B('data-pod="approved"', 'check', 'Guest said OK', 'dark')}${B('data-lg="email:followup"', 'mail', 'Log a reminder')}${B('data-pod="declined"', '', 'Client declined')}</div>`;
    if (p.stage === 'client_approved' || p.stage === 'scheduled') return `${head(p.stage === 'scheduled' ? 'Booked — recording coming up' : 'Book the podcast')}${p.stage === 'client_approved' ? wait(ago(p.updated_at), 3) : ''}
      <p>${p.stage === 'scheduled' ? `Booked for <b>${esc(et(p.recording_at))}</b> (${esc(MODES[p.mode] || '')}). Change it if the guest moves it.` : 'Choose how and when it is recorded.'}</p>
      <div class="cs-modes">${Object.entries(MODES).map(([k, n]) => `<label><input type="radio" name="csMode" value="${k}" ${(p.mode || 'zoom') === k ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <label>Date and time (your time — shown to the team in ET)</label><input class="cs-in" type="datetime-local" id="csAt" value="${esc(dtLocal(p.recording_at))}">
      <label id="csZoomL" ${(p.mode || 'zoom') === 'zoom' ? '' : 'hidden'}>Zoom link</label><input class="cs-in" id="csZoom" ${(p.mode || 'zoom') === 'zoom' ? '' : 'hidden'} style="width:100%" placeholder="https://zoom.us/j/…" value="${esc(p.zoom_link || '')}">
      <div class="row" style="margin-top:8px">${B('data-pod="schedule"', 'cal', p.stage === 'scheduled' ? 'Save changes' : 'Book podcast', 'dark')}${p.stage === 'client_approved' ? B('data-pod="declined"', '', 'Client declined') : ''}</div>`;
    if (['recorded', 'editing', 'in_review', 'to_publish'].includes(p.stage)) {
      const late = p.stage === 'editing' && p.editing_eta && dateOnly(p.editing_eta) < today0();
      return `${head({ recorded: 'Recorded', editing: 'In editing', in_review: 'Edit being checked', to_publish: 'Publishing' }[p.stage])}
        ${p.stage === 'editing' && p.editing_eta ? `<p>Expected ready <b>${esc(fmtD(dateOnly(p.editing_eta)))}</b>${late ? ' <span style="color:#DC2626">— late, the admin is following up</span>' : ''}.</p>` : ''}
        <p class="mute" style="margin:0">Nothing to do now — you can tell the client where it stands. You’ll see the next step here.</p>`;
    }
    if (p.stage === 'ready_for_client') return `${head('Tell the client it’s ready')}${wait(ago(p.updated_at), 1)}<p>Share these with the client and tell them <b>“your podcast is ready to publish”</b>.</p>
      <div class="cs-doclinks">${safe(p.youtube_url) ? `<a class="cs-btn sm" href="${esc(p.youtube_url)}" target="_blank" rel="noopener">▶ YouTube (unlisted)</a><button class="cs-btn sm" data-copy="${esc(p.youtube_url)}">${I('copy')} Copy YouTube link</button>` : ''}${safe(p.social_url) ? `<a class="cs-btn sm" href="${esc(p.social_url)}" target="_blank" rel="noopener">Social post</a><button class="cs-btn sm" data-copy="${esc(p.social_url)}">${I('copy')} Copy post link</button>` : ''}</div>
      <div class="row" style="margin-top:8px">${B('data-pod="told"', 'check', 'I told the client', 'dark')}</div>`;
    if (p.stage === 'published') return `${head('Published 🎉')}${safe(p.published_url) ? `<p><a style="text-decoration:underline" href="${esc(p.published_url)}" target="_blank" rel="noopener">Open the episode</a> — a good moment to offer the next package.</p>` : ''}`;
    return `${head('Client declined')}<p>The client declined the podcast.</p>`;
  }
  function timeline(l) {
    const items = [];
    (l.acts || []).forEach((a) => items.push({ at: a.created_at, a }));
    (l.pod?.events || []).forEach((e) => items.push({ at: e.at, e }));
    // newest first; a status change made by the same action shows above it
    items.sort((x, y) => new Date(y.at) - new Date(x.at) || (y.a?.kind === 'status') - (x.a?.kind === 'status'));
    if (!items.length) return '<div class="cs-empty">No activity yet. Use <b style="display:inline">Log Activity</b> after your first call or email.</div>';
    let out = '', prev = null;
    const groups = [];
    items.forEach((it) => { const k = dayKey(it.at); if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, at: it.at, items: [] }); groups[groups.length - 1].items.push(it); });
    groups.forEach((g) => {
      if (prev) { const gap = Math.round((new Date(prev.k + 'T12:00') - new Date(g.k + 'T12:00')) / 864e5); if (gap > 1) out += `<div class="cs-gap"><span>↓ ${gap} days before</span></div>`; }
      out += `<div class="cs-day">${fmtDay(g.at)}</div>` + g.items.map((it) => row(it, l)).join('');
      prev = g;
    });
    return out;
  }
  function row(it, l) {
    if (it.e) {
      const e = it.e, p = l.pod || {}, docs = p.docs || [];
      let extra = '';
      if (e.stage === 'with_sales') extra = `<div class="cs-doclinks">${docs.filter((d) => safe(d.url)).map((d) => `<a class="cs-btn sm" href="${esc(d.url)}" target="_blank" rel="noopener">${I('note')} ${d.kind === 'guest' ? 'Guest doc' : 'Host doc'}</a>`).join('')}</div>`;
      if (e.stage === 'ready_for_client') extra = `<div class="cs-doclinks">${safe(p.youtube_url) ? `<a class="cs-btn sm" href="${esc(p.youtube_url)}" target="_blank" rel="noopener">▶ YouTube (unlisted)</a>` : ''}${safe(p.social_url) ? `<a class="cs-btn sm" href="${esc(p.social_url)}" target="_blank" rel="noopener">Social post</a>` : ''}</div>`;
      return `<div class="cs-it"><span class="dot pod">${I('mic')}</span><div><div class="t">${esc(e.note === 'Editor assigned' ? 'Editor assigned' : /^Expected ready/.test(e.note) ? 'Ready date changed' : /^Admin asked/.test(e.note) ? 'Changes asked' : POD_TITLE[e.stage] || 'Podcast update')}<span class="tg pod">Podcast</span><span class="actor">${esc(ACTOR[e.stage] || '')}</span></div>
        <div class="s">${esc(e.note.replace(/\s*\(by [^)]*\)\s*$/, ''))}</div><div class="w">${esc(fmtDT(e.at))}</div>${extra}</div></div>`;
    }
    const a = it.a, fu = a.follow_up_at ? `<span class="cs-fu ${a.follow_up_done ? 'done' : 'open'}">${a.follow_up_done ? '✓ ' : ''}Follow-up: ${esc(fmtD(dateOnly(a.follow_up_at)))}${a.follow_up_done ? ' · done' : ''}</span>` : '';
    const podEmail = ['form_link', 'guest_link'].includes(a.purpose);
    const ic = { email: ['mail', podEmail ? 'pod' : ''], call: ['phone', ''], meeting: ['cal', 'meet'], response: ['msg', 'resp'], status: ['swap', 'stat'], podcast: ['mic', 'pod'] }[a.kind];
    const title = { email: a.num ? `Email #${a.num}` : 'Email', call: `Call #${a.num || 1}`, meeting: 'Meeting', response: 'Reply', status: 'Status changed', podcast: a.subject || 'Podcast' }[a.kind];
    const tag = a.kind === 'podcast' ? '<span class="tg pod">Podcast</span>' : a.touch ? `<span class="tg ${a.touch === 'First Touch' ? 'first' : podEmail ? 'pod' : ''}">${esc(a.touch)}</span>` : a.closing ? '<span class="tg">Closing</span>' : '';
    const lines = [];
    if (a.kind === 'status') lines.push(a.outcome);
    else if (a.kind === 'call') lines.push(a.outcome);
    else if (a.kind === 'response') { if (a.outcome) lines.push(`<b>${esc(a.outcome)}</b>`); if (a.subject) lines.push(esc(a.subject)); }
    else if (a.kind === 'meeting') { if (a.subject) lines.push(esc(a.subject)); if (a.meeting_at) lines.push(`${esc(a.outcome || 'Meeting')} · ${esc(et(a.meeting_at))}`); else if (a.outcome) lines.push(esc(a.outcome)); }
    else if (a.subject) lines.push(esc(a.subject));
    return `<div class="cs-it"><span class="dot ${ic[1]}">${I(ic[0])}</span><div><div class="t">${esc(title)}${tag}</div>
      ${lines.map((x) => `<div class="s">${a.kind === 'status' || a.kind === 'call' ? esc(x) : x}</div>`).join('')}${a.note && a.kind !== 'podcast' ? `<div class="s mute">${esc(a.note)}</div>` : ''}
      <div class="w">${esc(fmtDT(a.created_at))}</div>${fu}</div></div>`;
  }
  function leadPage(l) {
    if (!l) return '<button class="cs-back" data-nav="leads">← Back</button><p>Lead not found.</p>';
    const ra = realActs(l), c = (k) => String(ra.filter((a) => a.kind === k).length).padStart(2, '0');
    const kv = (k, v) => `<div class="cs-kv"><span>${k}</span><span>${v || '—'}</span></div>`;
    const link = (u, t) => safe(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : '';
    const fuOver = l.follow_up_at && daysFromToday(l.follow_up_at) < 0;
    return `<button class="cs-back" data-nav="leads">${I('back')} Back</button>
    <div class="cs-lead"><div>
      <div class="cs-card cs-hcard"><div class="cs-hrow"><div><h1>${esc(l.name)}${l.is_demo ? ' <span class="cs-pill pr-medium" style="font-size:9.5px;vertical-align:4px">DEMO</span>' : ''}</h1>
          <div class="cs-sub">${l.title ? `<span>${esc(l.title)}</span>` : ''}${l.company ? `<span class="co">${I('building')} ${esc(l.company)}</span>` : ''}${l.industry ? `<span class="ind">${esc(l.industry)}</span>` : ''}</div></div>
        <div class="cs-cnts"><span>Emails Logged <b>${c('email')}</b></span><span>Calls Logged <b>${c('call')}</b></span><span>Meetings Scheduled <b>${c('meeting')}</b></span></div></div>
        <div class="cs-acts"><div><button class="cs-btn dark" data-m="log">${I('plus')} Log Activity</button><button class="cs-btn" data-m="status">${I('swap')} Change Status</button><button class="cs-btn" data-copydetails>${I('copy')} Copy Details</button><button class="cs-btn" data-m="trail">${I('book')} Lead Trail</button></div>
          <div><button class="cs-btn black" data-flag>${I('flag')} ${l.flagged ? 'Flagged for Review' : 'Flag for Review'}</button><button class="cs-btn pink" data-m="black">${I('ban')} Blacklist</button></div></div></div>
      <div class="cs-grid2"><div class="cs-card"><div class="cs-tl-h">${I('phone')} Journey Timeline <small>— calls, emails, meetings${isPod(l) ? ' & podcast' : ''}</small></div>
          <div class="cs-tl">${journeyBox(l)}${timeline(l)}</div></div>
        <div class="cs-card cs-notes"><div class="hd"><span style="display:flex;gap:6px;align-items:center">${I('note')} Notes</span><button data-addnote>${I('plus')} Add</button></div>
          <div class="bd">${S.ui.noting ? `<textarea class="cs-ta" id="csNote" rows="3" placeholder="Context, reminders, observations…"></textarea><div style="display:flex;gap:6px;margin:6px 0 10px"><button class="cs-btn dark sm" data-savenote>Save</button><button class="cs-btn sm" data-addnote>Cancel</button></div>` : ''}
          ${(l.notes || []).length ? l.notes.map((n) => `<div class="cs-note">${esc(n.body)}<small>${esc(n.by_name || '')} · ${esc(fmtDT(n.created_at))}</small></div>`).join('') : S.ui.noting ? '' : '<div class="cs-empty" style="padding:16px 0"><b style="margin-top:0;font-weight:500;color:#5B7088">No notes yet.</b>Add a note to record context, reminders, or observations.</div>'}</div></div></div>
    </div>
    <div class="cs-card cs-info"><div class="blk"><div class="hdr"><span class="cs-label">Lead Info</span><select id="csGoal"><option value="">Set goal...</option>${GOALS.map((g) => `<option ${l.goal === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
        ${kv('Assigned to', esc(l.owner))}${kv('Status', pill(l.status))}
        <div class="cs-kv"><span>Priority</span><span><select id="csPrio" class="cs-pill pr-${l.priority}" style="border-width:1px;cursor:pointer">${['low', 'medium', 'high'].map((p) => `<option value="${p}" ${l.priority === p ? 'selected' : ''}>● ${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}</select></span></div>
        ${kv('Assigned', esc(fmtD(D(l.assigned_at))))}${kv('Activities', ra.length)}
        <div class="cs-kv"><span>Follow-up</span><span>${l.follow_up_at ? `<span class="${fuOver ? 'red' : ''}">${I('cal')} ${esc(fmtD(dateOnly(l.follow_up_at)))}</span><button class="clear" data-clearfu>Clear</button>` : '—'}</span></div></div>
      ${l.pod ? `<div class="blk"><div class="hdr"><span class="cs-label">Podcast</span></div>${kv('Step', esc(POD_NOW[l.pod.stage] || l.pod.stage))}${l.pod.recording_at ? kv('Recording', esc(et(l.pod.recording_at)) + `<br><small class="mute">${esc(MODES[l.pod.mode] || '')}</small>`) : ''}${l.pod.editing_eta ? kv('Expected ready', esc(fmtD(dateOnly(l.pod.editing_eta)))) : ''}${safe(l.pod.youtube_url) ? kv('YouTube', link(l.pod.youtube_url, 'Unlisted link')) : ''}</div>` : ''}
      <div class="blk"><div class="hdr"><span class="cs-label">Contact</span></div>
        ${kv('Phone 1', esc(l.phone1))}${kv('Phone 2', esc(l.phone2))}${kv('Email 1', esc(l.email1))}${kv('Email 2', esc(l.email2))}
        ${kv('Website', link(l.website, esc((l.website || '').replace(/^https?:\/\/(www\.)?/, ''))))}${kv('LinkedIn', link(l.linkedin, 'View Profile'))}${kv('Co. LinkedIn', link(l.company_linkedin, 'View Page'))}
        ${kv('Company', esc(l.company))}${kv('Industry', esc(l.industry))}${kv('Title', esc(l.title))}</div></div></div>`;
  }

  // ---------- activity ----------
  function allActs() {
    return leads().flatMap((l) => [...(l.acts || []).map((a) => ({ ...a, lead: l })), ...(l.pod?.events || []).map((e) => ({ kind: 'pod', created_at: e.at, subject: POD_TITLE[e.stage], note: e.note, lead: l }))])
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  function activityPage() {
    const u = S.ui, all = allActs();
    const rows = all.filter((a) => (!u.atype || a.kind === u.atype || (u.atype === 'podcast' && a.kind === 'pod')) && (!u.afrom || dayKey(a.created_at) >= u.afrom) && (!u.ato || dayKey(a.created_at) <= u.ato));
    const n = (k) => all.filter((a) => a.kind === k).length;
    const label = (a) => ({ email: `Email to ${a.lead.name}`, call: `Call with ${a.lead.name}`, meeting: `Meeting with ${a.lead.name}`, response: `Response from ${a.lead.name}`, podcast: `${a.subject} — ${a.lead.name}`, pod: `Podcast: ${a.subject} — ${a.lead.name}` }[a.kind]);
    let out = '', k0 = '';
    rows.slice(0, 300).forEach((a) => {
      const k = dayKey(a.created_at); if (k !== k0) { out += `<div class="cs-day">${fmtDay(a.created_at)}</div>`; k0 = k; }
      const ic = { email: 'mail', call: 'phone', meeting: 'cal', response: 'msg', status: 'swap', podcast: 'mic', pod: 'mic' }[a.kind];
      out += `<div class="cs-frow" data-open="${a.lead.id}"><span class="ic">${I(ic)}</span><span>${a.kind === 'status' ? `<b>Status changed on ${esc(a.lead.name)}:</b> ${(a.outcome || '').split(' → ').map((x, i) => `${i ? ' → ' : ''}${pill(Object.keys(STATUS).find((s) => STATUS[s] === x) || 'new')}`).join('')}` : `<b>${esc(label(a))}</b>`}<small>${esc(fmtDT(a.created_at))}</small></span></div>`;
    });
    return `<div class="cs-stats"><div>Total Activities <b>${all.filter((a) => a.kind !== 'pod').length}</b></div><div>Calls Logged <b>${n('call')}</b></div><div>Emails Logged <b>${n('email')}</b></div><div>Meetings <b>${n('meeting')}</b></div><div>Notes Added <b>${leads().reduce((s, l) => s + (l.notes || []).length, 0)}</b></div></div>
    <div class="cs-filters"><select class="cs-sel" id="csAType"><option value="">All Types</option>${[['call', 'Calls'], ['email', 'Emails'], ['meeting', 'Meetings'], ['response', 'Responses'], ['status', 'Status changes'], ['podcast', 'Podcast']].map(([k, n]) => `<option value="${k}" ${u.atype === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <input class="cs-in" type="date" id="csAFrom" value="${esc(u.afrom || '')}"> <span class="mute">to</span> <input class="cs-in" type="date" id="csATo" value="${esc(u.ato || '')}"><span style="flex:1"></span><button class="cs-btn" data-exportacts>${I('down')} Export All</button></div>
    <div class="cs-card" style="padding:4px 16px 12px">${out || '<div class="cs-empty">No activity for these filters.</div>'}</div>`;
  }

  // ---------- daily report ----------
  function reportPage() {
    const u = S.ui; if (!u.rfrom) { const f = new Date(); f.setDate(f.getDate() - 14); u.rfrom = iso(f); u.rto = iso(new Date()); }
    const acts = allActs().filter((a) => a.kind !== 'pod' && dayKey(a.created_at) >= u.rfrom && dayKey(a.created_at) <= u.rto);
    const days = [...new Set(acts.map((a) => dayKey(a.created_at)))].sort().reverse();
    const c = (list, k) => list.filter((a) => a.kind === k).length;
    return `<div class="cs-filters"><span class="mute">From</span><input class="cs-in" type="date" id="csRFrom" value="${esc(u.rfrom)}"><span class="mute">To</span><input class="cs-in" type="date" id="csRTo" value="${esc(u.rto)}"><button class="cs-btn" data-refresh>${I('refresh')} Refresh</button><span style="flex:1"></span><button class="cs-btn" data-exportreport>${I('down')} Export Report</button></div>
    ${days.length ? `<div class="cs-card cs-tbl"><table><thead><tr><th>Date</th><th>Calls</th><th>Emails</th><th>Meetings</th><th>Responses</th><th>Status changes</th><th>Podcast steps</th><th>Total</th></tr></thead><tbody>
      ${days.map((d) => { const l = acts.filter((a) => dayKey(a.created_at) === d); return `<tr><td class="nm">${esc(fmtD(new Date(d + 'T12:00')))}</td><td>${c(l, 'call')}</td><td>${c(l, 'email')}</td><td>${c(l, 'meeting')}</td><td>${c(l, 'response')}</td><td>${c(l, 'status')}</td><td>${c(l, 'podcast')}</td><td><b>${l.length}</b></td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="cs-empty" style="padding-top:60px">${I('cal')}<b>No activity in this range</b>No logged calls, emails, or meetings found for the selected dates.</div>`}`;
  }

  // ---------- daily sheet ----------
  async function sheetPage() {
    const u = S.ui; u.sday = u.sday || iso(new Date());
    let saved = {}; try { saved = (await rpc('crm_sheet', { p_day: u.sday })).metrics || {}; } catch (e) { toast(e.message); }
    if (S.page !== 'sheet') return;
    const m = (k) => Number(saved[k] || 0);
    const half = (a) => `<div class="cs-card cs-mt"><table><thead><tr><th>METRIC</th><th>COUNT</th></tr></thead><tbody>${a.map(([k, n]) => `<tr><td>${n}</td><td><input type="number" min="0" data-metric="${k}" value="${m(k)}"></td></tr>`).join('')}</tbody></table></div>`;
    const d = new Date(u.sday + 'T12:00');
    document.getElementById('csBody').innerHTML = `<div class="cs-card" style="display:flex;align-items:center;gap:10px;padding:8px 12px;margin-bottom:12px">
        <button class="cs-btn sm" data-sday="-1">‹</button><b style="font-size:12.5px">${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</b>${u.sday === iso(new Date()) ? '<span class="cs-pill st-new">Today</span>' : ''}<button class="cs-btn sm" data-sday="1">›</button>
        <input class="cs-in" type="date" id="csSDay" value="${u.sday}"><span style="flex:1"></span><button class="cs-btn dark" data-savesheet>${I('note')} Save Sheet</button></div>
      <div class="cs-sheet">${half(SHEET.slice(0, 6))}${half(SHEET.slice(6))}
        <div class="cs-card cs-nums"><h4>Today's Numbers</h4>${SHEET.map(([k, n]) => `<div><span>${n}</span><span data-num="${k}">${m(k)}</span></div>`).join('')}<div class="tot"><span>Total Activities</span><span id="csTot">${SHEET.reduce((s, [k]) => s + m(k), 0)}</span></div></div></div>`;
  }

  // ---------- blacklist ----------
  function blackPage() {
    const q = (S.ui.bq || '').toLowerCase(), list = (S.data.blacklist || []).filter((b) => !q || b.company.toLowerCase().includes(q));
    return `<div class="cs-legal">${I('alert')}<span><b>Do Not Contact — Legal Risk</b>The companies listed below must not be contacted under any circumstances. Contacting them may result in contractual penalties or legal action. If any of your assigned leads belong to these companies, notify your manager immediately.</span></div>
    <div class="cs-lhead"><span class="cs-search" style="flex:1">${I('search')}<input class="cs-in" id="csBQ" style="width:100%" placeholder="Search company name..." value="${esc(S.ui.bq || '')}"></span><span class="mute" style="font-size:11.5px">${(S.data.blacklist || []).length} blacklisted</span><button class="cs-btn dark" data-m="addblack">${I('plus')} Add Company</button></div>
    <div class="cs-card cs-tbl"><table><thead><tr><th>Company Name</th><th>Website</th><th>Reason</th><th>Added On</th><th>Added By</th></tr></thead><tbody>
      ${list.map((b) => `<tr style="cursor:default"><td class="nm">${I('ban', 'i ban')}${esc(b.company)}</td><td class="sm">${esc(b.website || '—')}</td><td class="sm">${esc(b.reason || '—')}</td><td class="sm">${esc(fmtD(D(b.created_at)))}</td><td class="sm mute">${esc(b.added_by)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  // ---------- modals ----------
  function modal(html) { document.getElementById('csModal').innerHTML = `<div class="cs-modal" data-close-bg><div class="cs-dlg" role="dialog" aria-modal="true">${html}</div></div>`; }
  const closeModal = () => { const m = document.getElementById('csModal'); if (m) m.innerHTML = ''; };
  const PURPOSES = [['invite', 'Invite', 'Exclusive Podcast Guest Invite: Earned Media Opportunity'], ['followup', 'Follow-up', 'Following up on the podcast invite'],
    ['form_link', 'Podcast form link', 'Next step: your podcast guest form'], ['guest_link', 'Guest doc link', 'Your podcast questions'], ['other', 'Other', '']];
  const REPLIES = [['Interested — wants details', 'moves the lead to Contacted'], ['Said yes — let\'s do it', 'moves the lead to Converted — next: send the podcast form link'],
    ['Asked to talk later', 'moves the lead to Follow Up'], ['Not interested', 'moves the lead to Lost']];
  const CALLS = OUTCOMES.map((o) => [o, { 'Reached — spoke with them': 'moves the lead to Contacted', 'Meeting booked': 'moves the lead to Contacted', 'Not interested': 'log their “no” as a reply to close the lead' }[o] || '']);
  // opts: { purpose, outcome } preset by the Next-step buttons
  function logModal(l, kind = 'call', opts = {}) {
    S.ui.logKind = kind;
    const t = (k, ic, n) => `<button data-logkind="${k}" aria-pressed="${kind === k}">${I(ic)}${n}</button>`;
    const okPurpose = (k) => k === 'form_link' ? l.status === 'converted' && !l.pod : k === 'guest_link' ? l.pod?.stage === 'with_sales' : true;
    const purpose = opts.purpose && okPurpose(opts.purpose) ? opts.purpose : (realActs(l).some((a) => a.kind === 'email') ? 'followup' : 'invite');
    const radios = (name, list, pick) => `<div class="cs-outs">${list.map(([o, h], i) => `<label><input type="radio" name="${name}" value="${esc(o)}" ${(pick ? o === pick : !i) ? 'checked' : ''}> <span>${esc(o)}${h ? `<small class="mute"> — ${esc(h)}</small>` : ''}</span></label>`).join('')}</div>`;
    const body = {
      call: `<label class="cs-fl">Outcome</label>${radios('csOut', CALLS, opts.outcome)}`,
      email: `<label class="cs-fl">What was this email?</label><div class="cs-purp">${PURPOSES.filter(([k]) => okPurpose(k)).map(([k, n]) => `<label><input type="radio" name="csPurpose" value="${k}" ${k === purpose ? 'checked' : ''}> ${n}</label>`).join('')}</div>
        <label class="cs-fl">Email subject</label><input class="cs-in" id="csSubj" value="${esc((PURPOSES.find(([k]) => k === purpose) || [])[2] || '')}" placeholder="e.g. Following up on our conversation">
        <p class="cs-hint" id="csPurpHint">${purposeHint(purpose)}</p>
        <label style="display:flex;gap:6px;align-items:center;margin-top:4px;font-size:11.5px"><input type="checkbox" id="csClosing"> Closing email — no follow-up needed</label>`,
      meeting: `<label class="cs-fl">Meeting</label><input class="cs-in" id="csSubj" placeholder="e.g. Podcast discussion call">
        <label class="cs-fl">When</label><input class="cs-in" type="datetime-local" id="csMeetAt">${radios('csOut', [['Meeting booked', 'moves the lead to Contacted'], ['Meeting held', 'moves the lead to Qualified']], opts.outcome)}`,
      response: `<label class="cs-fl">What did they say?</label>${radios('csOut', REPLIES, opts.outcome)}<label class="cs-fl">Their words (optional)</label><input class="cs-in" id="csSubj" placeholder="e.g. Happy to join in January">` }[kind];
    const chip = (n, lbl) => { const d = new Date(); d.setDate(d.getDate() + n); return `<button class="cs-btn sm" data-fuin="${iso(d)}">${lbl}</button>`; };
    modal(`<div class="hd">Log Activity — ${esc(l.name)}<button data-close aria-label="Close">${I('x')}</button></div><div class="bd">
      <div class="cs-tabs">${t('call', 'phone', 'Call')}${t('email', 'mail', 'Email')}${t('meeting', 'cal', 'Meeting')}${t('response', 'msg', 'Reply')}</div>
      ${l.follow_up_at ? `<label class="cs-check"><input type="checkbox" id="csIsFu" checked> This is a follow-up to the scheduled follow-up on <b>${esc(fmtD(dateOnly(l.follow_up_at)))}</b></label>` : ''}
      ${body}<div style="margin-top:10px"><button class="cs-btn sm" data-shownote>+ Add a note</button><textarea class="cs-ta" id="csLogNote" rows="2" hidden style="margin-top:6px"></textarea></div>
      <div id="csFuBox"><label class="cs-fl">Next follow-up date <span id="csFuStar">* (required)</span></label><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input class="cs-in" type="date" id="csFu">${chip(2, '+2 days')}${chip(3, '+3 days')}${chip(7, '+1 week')}</div><div class="cs-req" id="csFuReq">⚠ Required — commit to a follow-up before saving</div></div></div>
      <div class="ft"><button class="cs-btn" data-close>Cancel</button><button class="cs-btn dark" data-savelog>Save</button></div>`);
    fuRule();
  }
  const purposeHint = (k) => ({ invite: 'First podcast guest invite. Moves a New lead to Attempted.', followup: 'Follow-up on the invite or a reminder.',
    form_link: 'Ticks “Form link sent” on the podcast journey. No follow-up date needed.', guest_link: 'Ticks “Guest link sent” on the podcast journey. No follow-up date needed.', other: '' }[k] || '');
  // a follow-up date is needed unless the activity closes the loop
  function fuRule() {
    const out = document.querySelector('#csModal input[name=csOut]:checked')?.value, pur = document.querySelector('#csModal input[name=csPurpose]:checked')?.value;
    const closing = document.getElementById('csClosing')?.checked;
    const free = closing || ['Said yes — let\'s do it', 'Not interested'].includes(out) || ['form_link', 'guest_link'].includes(pur);
    const star = document.getElementById('csFuStar'), req = document.getElementById('csFuReq');
    if (star) star.textContent = free ? '(optional)' : '* (required)'; if (req) req.hidden = free || !!document.getElementById('csFu')?.value;
    return free;
  }
  const STATUS_HELP = { new: 'Not contacted yet', attempted: 'Emailed or called — no reply yet', contacted: 'They replied or you spoke', follow_up: 'Talk again later — set the date',
    qualified: 'Interested — details being worked out', converted: 'Said yes — the podcast steps start', lost: 'Not interested — no further action' };
  function statusModal(l) {
    modal(`<div class="hd">Change Status — ${esc(l.name)}<button data-close aria-label="Close">${I('x')}</button></div><div class="bd">
      <p style="margin-top:0">Logging calls, emails and replies moves the status for you. Use this when the situation changes another way.</p>
      <div class="cs-outs">${Object.entries(STATUS).map(([k, n]) => `<label class="${l.status === k ? 'cur' : ''}"><input type="radio" name="csNewSt" value="${k}" ${l.status === k ? 'checked' : ''}> ${pill(k)} <small class="mute">${STATUS_HELP[k]}${l.status === k ? ' · current' : ''}</small></label>`).join('')}</div>
      <div id="csConvGoal" hidden><label class="cs-fl">Converted for</label><select class="cs-sel" id="csStGoal">${GOALS.map((g) => `<option ${(l.goal || GOALS[0]) === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
      <div id="csStFu" hidden><label class="cs-fl">Talk again on</label><input class="cs-in" type="date" id="csStFuD" value="${esc(l.follow_up_at || '')}"></div>
      <label class="cs-fl">Note (optional)</label><input class="cs-in" id="csStNote" placeholder="Why it changed"></div>
      <div class="ft"><button class="cs-btn" data-close>Cancel</button><button class="cs-btn dark" data-savestatus>Save</button></div>`);
  }

  // ---------- events ----------
  async function onClick(e) {
    if (!S || !el()) return;
    const t = e.target, c = (s) => t.closest(s);
    if (c('#csExit')) { e.preventDefault(); const f = S.onExit; close(); f && f(); return; }
    if (c("#csLogout")) return S.onLogout && S.onLogout();
    if (t.matches('[data-close-bg]') || c('[data-close]')) return closeModal();
    const nav = c('[data-nav]'); if (nav) { S.ui.status = ''; S.ui.noting = false; return go(nav.dataset.nav); }
    const k = c('[data-kpi]'); if (k) { const v = k.dataset.kpi; S.ui.status = { all: '', progress: 'progress' }[v] ?? v; S.ui.pg = 0; return go('leads'); }
    const o = c('[data-open]'); if (o) { S.ui.noting = false; return go('lead', o.dataset.open); }
    if (c('[data-refresh]')) { await load(); draw(); return toast('Up to date'); }
    const pg = c('[data-pg]'); if (pg) { S.ui.pg += +pg.dataset.pg; return draw(); }
    if (c('[data-export]')) return csv('my-leads.csv', [['Name', 'Company', 'Phone', 'Email', 'Status', 'Follow-up', 'Last activity', 'Podcast step'], ...filtered().map((l) => [l.name, l.company, l.phone1, l.email1, STATUS[l.status], l.follow_up_at, fmtD(D(lastAct(l))), l.pod ? POD_NOW[l.pod.stage] : ''])]);
    if (c('[data-exportacts]')) return csv('activity.csv', [['When', 'Lead', 'Type', 'Detail'], ...allActs().map((a) => [fmtDT(a.created_at), a.lead.name, a.kind, a.subject || a.outcome || a.note || ''])]);
    if (c('[data-exportreport]')) return csv('daily-report.csv', [...document.querySelectorAll('#csBody tr')].map((r) => [...r.children].map((x) => x.innerText)));
    const cp = c('[data-copy]'); if (cp) return navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast('Link copied — paste it into your email'));
    const l = lead(S.leadId);
    if (c('[data-copydetails]') && l) return navigator.clipboard?.writeText([`Name: ${l.name}`, `Title: ${l.title || ''}`, `Company: ${l.company || ''}`, `Industry: ${l.industry || ''}`, `Email: ${l.email1 || ''}`, `Phone: ${l.phone1 || ''}`, `Website: ${l.website || ''}`, `Status: ${STATUS[l.status]}`, `Goal: ${l.goal || ''}`].join('\n')).then(() => toast('Lead details copied'));
    if (c('[data-flag]') && l) { if (await act(l.id, 'flag')) { draw(); toast(lead(l.id).flagged ? 'Flagged for review' : 'Flag removed'); } return; }
    if (c('[data-clearfu]') && l) { if (await act(l.id, 'clear_followup')) draw(); return; }
    if (c('[data-addnote]')) { S.ui.noting = !S.ui.noting; return draw(); }
    if (c('[data-savenote]') && l) { const v = document.getElementById('csNote').value.trim(); if (!v) return toast('Write the note first'); S.ui.noting = false; if (await act(l.id, 'note', { body: v })) { draw(); toast('Note saved'); } return; }
    const pd = c('[data-pod]'); if (pd && l) {
      const a = pd.dataset.pod, p = {};
      if (a === 'schedule') { const at = document.getElementById('csAt').value; if (!at) return toast('Pick the date and time'); p.mode = document.querySelector('input[name=csMode]:checked')?.value || 'zoom'; p.at = new Date(at).toISOString(); p.link = p.mode === 'zoom' ? document.getElementById('csZoom').value.trim() : null; }
      if (a === 'declined' && !confirmDecline()) return;
      pd.disabled = true; S.ui.scroll = document.getElementById('csBody').scrollTop;
      if (await act(l.id, a, p)) { draw(); toast({ form_sent: 'Marked: form link sent', link_sent: 'Marked: guest link sent', approved: 'Marked: guest said OK', schedule: 'Podcast booked', told: 'Marked: client told', declined: 'Marked: client declined' }[a]); } else pd.disabled = false;
      return;
    }
    const m = c('[data-m]'); if (m) {
      const k2 = m.dataset.m;
      if (k2 === 'log') return logModal(l);
      if (k2 === 'status') return statusModal(l);
      if (k2 === 'trail') return modal(trail(l));
      if (k2 === 'black') return modal(`<div class="hd">Blacklist ${esc(l.company || l.name)}?<button data-close aria-label="Close">${I('x')}</button></div><div class="bd"><p>The company goes on the Do Not Contact list for the whole team and this lead is marked <b>Lost</b>.</p><label class="cs-fl">Reason</label><input class="cs-in" id="csBReason" placeholder="e.g. Asked not to be contacted"></div><div class="ft"><button class="cs-btn" data-close>Cancel</button><button class="cs-btn pink" data-saveblack>Add to blacklist</button></div>`);
      if (k2 === 'addblack') return modal(`<div class="hd">Add Company<button data-close aria-label="Close">${I('x')}</button></div><div class="bd"><label class="cs-fl">Company name</label><input class="cs-in" id="csBC"><label class="cs-fl">Website</label><input class="cs-in" id="csBW" placeholder="https://"><label class="cs-fl">Reason</label><input class="cs-in" id="csBR"></div><div class="ft"><button class="cs-btn" data-close>Cancel</button><button class="cs-btn dark" data-saveaddblack>Add Company</button></div>`);
    }
    if (c('[data-addlead]')) return modal(`<div class="hd">Add Lead<button data-close aria-label="Close">${I('x')}</button></div><div class="bd">${[['name', 'Full name *'], ['title', 'Title'], ['company', 'Company'], ['industry', 'Industry'], ['email', 'Email'], ['phone', 'Phone'], ['website', 'Website'], ['linkedin', 'LinkedIn']].map(([k3, n]) => `<label class="cs-fl">${n}</label><input class="cs-in" data-nl="${k3}">`).join('')}</div><div class="ft"><button class="cs-btn" data-close>Cancel</button><button class="cs-btn dark" data-saveadd>Add Lead</button></div>`);
    const lk = c('[data-logkind]'); if (lk && l) return logModal(l, lk.dataset.logkind);
    const lg = c('[data-lg]'); if (lg && l) { const [kind, x] = lg.dataset.lg.split(/:(.*)/s); return logModal(l, kind, kind === 'email' ? { purpose: x } : { outcome: x }); }
    const stb = c('[data-st]'); if (stb && l) { if (await act(l.id, 'status', { status: stb.dataset.st })) { draw(); toast('Status: ' + STATUS[stb.dataset.st]); } return; }
    const fi = c('[data-fuin]'); if (fi) { document.getElementById('csFu').value = fi.dataset.fuin; fuRule(); return; }
    if (c('[data-shownote]')) { const n = document.getElementById('csLogNote'); n.hidden = !n.hidden; return; }
    if (c('[data-savelog]') && l) {
      const kind = S.ui.logKind, closing = document.getElementById('csClosing')?.checked, fu = document.getElementById('csFu').value;
      if (!fu && !fuRule()) return toast('Commit to a follow-up date before saving');
      const out = document.querySelector('#csModal input[name=csOut]:checked')?.value || null, meetAt = document.getElementById('csMeetAt')?.value;
      const p = { kind, follow_up_at: fu || null, closing: !!closing, is_followup: !!document.getElementById('csIsFu')?.checked, note: document.getElementById('csLogNote').value.trim(),
        subject: document.getElementById('csSubj')?.value.trim() || null, outcome: ['call', 'response', 'meeting'].includes(kind) ? out : null,
        purpose: kind === 'email' ? document.querySelector('#csModal input[name=csPurpose]:checked')?.value || null : null, meeting_at: meetAt ? new Date(meetAt).toISOString() : null };
      S.ui.scroll = document.getElementById('csBody').scrollTop;
      if (await act(l.id, 'log', p)) { closeModal(); draw(); const nl = lead(l.id); toast(nl.status !== l.status ? `Logged — status is now ${STATUS[nl.status]}` : 'Activity logged'); }
      return;
    }
    if (c('[data-savestatus]') && l) { const v = document.querySelector('#csModal input[name=csNewSt]:checked')?.value; if (!v || v === l.status) return toast('Pick a different status');
      if (await act(l.id, 'status', { status: v, goal: v === 'converted' ? document.getElementById('csStGoal').value : null, follow_up_at: v === 'follow_up' ? document.getElementById('csStFuD').value : null, note: document.getElementById('csStNote').value.trim() })) { closeModal(); draw(); toast('Status: ' + STATUS[v]); } return; }
    if (c('[data-saveblack]') && l) { if (await act(l.id, 'blacklist', { reason: document.getElementById('csBReason').value.trim() })) { closeModal(); draw(); toast('Added to the blacklist'); } return; }
    if (c('[data-saveaddblack]')) { try { await rpc('crm_blacklist_add', { p_company: document.getElementById('csBC').value, p_website: document.getElementById('csBW').value, p_reason: document.getElementById('csBR').value }); await load(); closeModal(); draw(); toast('Company added'); } catch (er) { toast(er.message); } return; }
    if (c('[data-saveadd]')) { const p = {}; document.querySelectorAll('[data-nl]').forEach((i) => (p[i.dataset.nl] = i.value)); try { const r = await rpc('crm_lead_add', { p }); await load(); closeModal(); go('lead', r.id); toast('Lead added'); } catch (er) { toast(er.message); } return; }
    const sd = c('[data-sday]'); if (sd) { const d = new Date(S.ui.sday + 'T12:00'); d.setDate(d.getDate() + +sd.dataset.sday); S.ui.sday = iso(d); return sheetPage(); }
    if (c('[data-savesheet]')) { const m2 = {}; document.querySelectorAll('[data-metric]').forEach((i) => (m2[i.dataset.metric] = +i.value || 0)); try { await rpc('crm_sheet_save', { p_day: S.ui.sday, p_metrics: m2 }); toast('Sheet saved'); } catch (er) { toast(er.message); } return; }
  }
  const confirmDecline = () => window.confirm('Mark that the client declined the podcast?');
  function trail(l) {
    const acts = [...(l.acts || [])].reverse(), lines = [];
    acts.forEach((a, i) => {
      const d = fmtD(D(a.created_at)), gap = i ? Math.round((new Date(a.created_at) - new Date(acts[i - 1].created_at)) / 864e5) : 0;
      const pre = i && gap > 1 ? `After a ${gap}-day gap, on ${d}, ` : `On ${d}, `;
      if (a.kind === 'email') lines.push(`${pre}${a.num === 1 ? 'the first' : 'email #' + a.num + ' —'} email was sent to ${l.name}${a.subject ? ` with subject "${a.subject}"` : ''}.${a.follow_up_at ? ` A follow-up was scheduled for ${fmtD(dateOnly(a.follow_up_at))}.` : ''}`);
      else if (a.kind === 'call') lines.push(`${pre}a call was made — ${(a.outcome || '').toLowerCase()}.${a.follow_up_at ? ` Follow-up set for ${fmtD(dateOnly(a.follow_up_at))}.` : ''}`);
      else if (a.kind === 'response') lines.push(`${pre}${l.name} replied: "${a.subject || ''}".`);
      else if (a.kind === 'meeting') lines.push(`${pre}a meeting was scheduled${a.subject ? `: ${a.subject}` : ''}.`);
      else if (a.kind === 'status') lines.push(`${pre}the status changed: ${a.outcome}.`);
      else if (a.kind === 'podcast') lines.push(`${pre}${(a.subject || '').toLowerCase()}.`);
    });
    if (l.pod) lines.push(`Podcast: now at “${POD_NOW[l.pod.stage]}”.`);
    const nextTxt = l.pod && podTodo(l) ? `Next Step: ${POD_NOW[l.pod.stage]}.` : l.follow_up_at ? `Next Step: Follow-up scheduled for ${fmtD(dateOnly(l.follow_up_at))}.` : 'Next Step: none scheduled.';
    return `<div class="hd">${I('book')} Lead Trail — ${esc(l.name)}<button data-close aria-label="Close">${I('x')}</button></div>
      <div class="cs-trail">This is a summary of all outreach activity for ${esc(l.name)}.${l.goal ? `<br>The goal of this outreach is: ${esc(l.goal)}.` : ''}</div>
      <div class="cs-trail" style="background:#fff;padding:0;border:0"><ul>${lines.map((x) => `<li>${esc(x)}</li>`).join('') || '<li>No activity yet.</li>'}</ul></div><div class="cs-trail-next">${esc(nextTxt)}</div>`;
  }
  function onInput(e) {
    if (!S || !el()) return;
    const id = e.target.id;
    if (id === 'csQ') { S.ui.q = e.target.value; S.ui.pg = 0; const pos = e.target.selectionStart; draw(); const i = document.getElementById('csQ'); i.focus(); i.setSelectionRange(pos, pos); }
    if (id === 'csBQ') { S.ui.bq = e.target.value; const pos = e.target.selectionStart; draw(); const i = document.getElementById('csBQ'); i.focus(); i.setSelectionRange(pos, pos); }
    if (e.target.dataset?.metric) { const v = +e.target.value || 0, k = e.target.dataset.metric; const n = document.querySelector(`[data-num="${k}"]`); if (n) n.textContent = v; let s = 0; document.querySelectorAll('[data-metric]').forEach((i) => (s += +i.value || 0)); document.getElementById('csTot').textContent = s; }
  }
  async function onChange(e) {
    if (!S || !el()) return;
    const id = e.target.id, v = e.target.value, l = lead(S.leadId);
    if (id === 'csStatus') { S.ui.status = v; S.ui.pg = 0; draw(); }
    if (id === 'csSource') { S.ui.source = v; S.ui.pg = 0; draw(); }
    if (id === 'csWork') { S.ui.work = v; draw(); }
    if (id === 'csAType') { S.ui.atype = v; draw(); }
    if (id === 'csAFrom') { S.ui.afrom = v; draw(); }
    if (id === 'csATo') { S.ui.ato = v; draw(); }
    if (id === 'csRFrom') { S.ui.rfrom = v; draw(); }
    if (id === 'csRTo') { S.ui.rto = v; draw(); }
    if (id === 'csSDay' && v) { S.ui.sday = v; sheetPage(); }
    if (id === 'csGoal' && l) { if (await act(l.id, 'goal', { goal: v })) { draw(); toast('Goal saved'); } }
    if (id === 'csPrio' && l) { if (await act(l.id, 'priority', { priority: v })) { draw(); toast('Priority saved'); } }
    if (e.target.name === 'csPurpose') { const pp = PURPOSES.find(([k]) => k === v); const sj = document.getElementById('csSubj'); if (sj && pp) sj.value = pp[2]; document.getElementById('csPurpHint').textContent = purposeHint(v); fuRule(); }
    if (e.target.name === 'csOut' || id === 'csClosing' || id === 'csFu') fuRule();
    if (e.target.name === 'csNewSt') { document.getElementById('csConvGoal').hidden = v !== 'converted'; document.getElementById('csStFu').hidden = v !== 'follow_up'; }
    if (e.target.name === 'csMode') { const z = document.getElementById('csZoom'), zl = document.getElementById('csZoomL'); const on = v === 'zoom'; if (z) z.hidden = !on; if (zl) zl.hidden = !on; }
  }
  function csv(name, rows) {
    const s = rows.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }

  function close() { if (S?.timer) clearInterval(S.timer); S = null; el()?.remove(); document.body.style.overflow = ''; }
  return {
    async mount(opts) {
      window.CrewApp?.close(); close();
      S = { page: 'overview', leadId: null, ui: { work: 'Working' }, data: null, ...opts };
      const root = document.createElement('div'); root.id = 'csApp'; document.body.appendChild(root); document.body.style.overflow = 'hidden';
      root.innerHTML = '<div style="margin:auto;color:#8096AD">Loading…</div>';
      // handled here only, so the admin page underneath never reacts to these clicks
      root.addEventListener('click', (e) => { e.stopPropagation(); onClick(e); });
      root.addEventListener('input', (e) => { e.stopPropagation(); onInput(e); });
      root.addEventListener('change', (e) => { e.stopPropagation(); onChange(e); });
      const me = S;
      try { await load(); } catch (e) { if (S === me) root.innerHTML = `<div style="margin:auto;color:#C2283D">Could not load: ${esc(e.message)}</div>`; return; }
      if (S !== me) return;
      draw();
      // quietly pick up changes made by the admin, studio or editors (every minute, when nothing is being typed)
      me.timer = setInterval(async () => {
        if (S !== me) return clearInterval(me.timer);
        if (document.getElementById('csModal')?.innerHTML || document.activeElement?.matches('#csApp input,#csApp textarea,#csApp select') || S.page === 'sheet') return;
        try { await load(); S.ui.scroll = document.getElementById('csBody')?.scrollTop || 0; draw(); } catch {}
      }, 60000);
    },
    close,
    showing(name) { return S?.as === name && !!el(); },
  };
})();
