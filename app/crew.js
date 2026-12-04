// Editor and studio workspaces — same layout as the sales CRM (sidebar, overview, list, item page with a journey and timeline).
// Editors: recorded episodes assigned to them → start with an expected date → send the edit → changes loop → approved.
// Studio: in-studio / in-person bookings → add the recording link after the session.
// Data only through editor_jobs / editor_update and studio_jobs / studio_update (role-checked).
window.CrewApp = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
  const P = {
    trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    film: '<rect x="2" y="2" width="20" height="20" rx="2.2"/><path d="M7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5"/>', check: '<path d="M20 6 9 17l-5-5"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>', back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
    note: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5z"/><path d="M14 2v6h6"/>', link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.8 9.8 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5M3 12a9 9 0 0 0 9 9 9.8 9.8 0 0 0 6.7-2.7L21 16"/><path d="M16 16h5v5"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3zM12 9v4M12 17h.01"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>', building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/>',
    logo: '<path d="M4 20v-6M10 20V10M16 20V4" stroke-width="3"/><path d="m14 7 2-3 2 3" stroke-width="2"/>', search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  };
  const I = (k, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;
  const TZ = 'America/Toronto';
  const fmtDT = (t) => t ? new Date(t).toLocaleString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const et = (t) => t ? new Date(t).toLocaleString('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : '';
  const fmtDay = (t) => new Date(t).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' });
  const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
  const dOnly = (d) => d ? new Date(d + 'T12:00') : null;
  const fmtD = (d) => d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const ago = (t) => Math.floor((Date.now() - new Date(t)) / 864e5);
  const guest = (r) => (r.guests || []).map((g) => g.name).join(', ') || r.founder_name || r.business_name || '';
  const MODES = { zoom: 'Zoom', studio: 'In studio', in_person: 'In person / event' };

  const ROLE = {
    editor: { fn: ['editor_jobs', 'editor_update'], app: 'CSME Editing', list: 'My Jobs', title: 'Editing' },
    studio: { fn: ['studio_jobs', 'studio_update'], app: 'CSME Studio', list: 'Bookings', title: 'Studio' },
  };
  // editor states, as the editor sees them
  const E_ST = (r) => r.stage === 'recorded' ? 'todo' : r.stage === 'editing' ? (r.review_notes ? 'changes' : 'editing') : r.stage === 'in_review' ? 'review' : 'done';
  const E_LBL = { todo: 'To start', editing: 'Editing', changes: 'Changes asked', review: 'With admin', done: 'Approved' };
  const E_CLS = { todo: 'st-new', editing: 'st-attempted', changes: 'st-lost', review: 'st-follow_up', done: 'st-converted' };
  const S_ST = (r) => r.stage === 'scheduled' ? (new Date(r.recording_at) < Date.now() ? 'missing' : dayKey(r.recording_at) === dayKey(new Date()) ? 'today' : 'upcoming') : 'recorded';
  const S_LBL = { upcoming: 'Upcoming', today: 'Today', missing: 'Add the link', recorded: 'Recorded' };
  const S_CLS = { upcoming: 'st-new', today: 'st-follow_up', missing: 'st-lost', recorded: 'st-converted' };
  const lateEdit = (r) => r.stage === 'editing' && r.editing_eta && dOnly(r.editing_eta) < today0();

  let S = null;
  const el = () => document.getElementById('csApp');
  const toast = (t) => { const e = document.getElementById('csToast'); if (!e) return; e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (e.style.display = 'none'), 3000); };
  const job = (id) => S.rows.find((r) => r.id === id);
  async function load() { const { data, error } = await S.sb.rpc(ROLE[S.role].fn[0], S.as ? { p_as: S.as } : {}); if (error) throw new Error(error.message); S.rows = data || []; }
  async function update(args) {
    if (S.as) args.p_as = S.as;
    const { error } = await S.sb.rpc(ROLE[S.role].fn[1], args);
    if (error) { toast('Could not save: ' + error.message); return false; }
    await load(); return true;
  }

  function shell() {
    const R = ROLE[S.role], nav = (k, ic, n, x = '') => `<button data-nav="${k}" ${S.page === k || (k === 'list' && S.page === 'job') ? 'aria-current="page"' : ''}>${I(ic)}<span>${n}</span>${x}</button>`;
    const todo = S.role === 'editor' ? S.rows.filter((r) => ['todo', 'changes'].includes(E_ST(r)) || lateEdit(r)).length : S.rows.filter((r) => ['today', 'missing'].includes(S_ST(r))).length;
    return `<aside class="cs-side"><div class="cs-logo">${I('logo')}<span><b>${R.app}</b><small>Podcast pipeline</small></span></div>
      <nav class="cs-nav">${nav('overview', 'trend', 'Overview')}<div class="sec">${S.role === 'editor' ? 'EDITING' : 'RECORDINGS'}</div>${nav('list', S.role === 'editor' ? 'film' : 'cal', R.list, todo ? `<span class="cnt">${todo}</span>` : '')}${nav('done', 'check', S.role === 'editor' ? 'Approved' : 'Recorded')}</nav>
      <div class="cs-foot"><div class="cs-user"><span><b>${esc(S.name)}</b><small>${esc(S.email || '')}</small></span>${S.as ? '' : `<button id="crLogout" title="Sign out" aria-label="Sign out">${I('out')}</button>`}</div>
        <div class="cs-org"><span><b>CanadianSME</b><small>Business Network</small></span><span class="q">?</span></div></div></aside>
      <div class="cs-main">${S.as ? `<div class="cs-prev">Previewing ${esc(S.name)}’s ${S.role} dashboard — exactly what they see. Anything you click is saved as ${esc(S.name)}. <a id="crExit">← Back to admin</a></div>` : ''}
        <div class="cs-top" id="crTitle"></div><div class="cs-body" id="crBody"></div></div><div class="cs-toast" id="csToast"></div>`;
  }
  function draw() {
    if (!el()) return;
    const sc = document.getElementById('crBody')?.scrollTop || 0;
    el().innerHTML = shell();
    const r = S.page === 'job' ? job(S.jobId) : null;
    document.getElementById('crTitle').textContent = r ? guest(r) : { overview: 'Overview', list: ROLE[S.role].list, done: S.role === 'editor' ? 'Approved' : 'Recorded' }[S.page];
    document.getElementById('crBody').innerHTML = S.page === 'overview' ? overview() : S.page === 'job' ? page(r) : list(S.page === 'done');
    if (S.keepScroll) { document.getElementById('crBody').scrollTop = sc; S.keepScroll = false; }
  }
  const go = (p, id) => { S.page = p; S.jobId = id || null; draw(); };

  // ---------- overview ----------
  function overview() {
    const R = S.rows, n = (f) => R.filter(f).length;
    const kpi = (k, ic, lb, v, sm) => `<button class="cs-kpi" data-filter="${k}"><div class="ic">${I(ic)}</div><div class="lb">${lb}</div><b>${v}</b><small>${sm}</small></button>`;
    const att = (k, cls, ic, t, sm, v) => `<button class="cs-att ${cls}" data-filter="${k}"><span class="ic">${I(ic)}</span><span><b>${t}</b><small>${sm}</small></span><span class="n">${v}</span></button>`;
    const hello = `<div class="cs-hello"><div><h1>Good day, ${esc(S.name)} 👋</h1><p>${S.role === 'editor' ? 'Your editing queue for today.' : 'Your studio bookings.'}</p></div><button class="cs-btn dark" data-refresh>${I('refresh')} Refresh</button></div>`;
    if (S.role === 'editor') {
      const st = (k) => n((r) => E_ST(r) === k);
      return `${hello}<div class="cs-kpis">${kpi('todo', 'film', 'To start', st('todo'), 'Recorded, waiting for you')}${kpi('editing', 'clock', 'Editing', st('editing'), 'In progress')}${kpi('changes', 'alert', 'Changes asked', st('changes'), 'Admin wants changes')}${kpi('review', 'send', 'With admin', st('review'), 'Sent for review')}${kpi('done', 'check', 'Approved', st('done'), 'Done')}</div>
      <div class="cs-2col"><div class="cs-card cs-panel"><h3>${I('alert')} Needs Attention</h3>
        ${att('late', 'red', 'clock', 'Past the expected date', 'Send it or set a new date — sales tell the client this date', n(lateEdit))}
        ${att('changes', 'purple', 'alert', 'Changes asked by admin', 'Fix and send again', st('changes'))}
        ${att('todo', '', 'film', 'Recorded, not started', 'Start and give an expected date', st('todo'))}</div>
        <div class="cs-card cs-panel"><h3>${I('cal')} Due soon</h3>${R.filter((r) => r.stage === 'editing' && r.editing_eta).sort((a, b) => a.editing_eta < b.editing_eta ? -1 : 1).slice(0, 5).map((r) => `<button class="cs-att" data-open="${r.id}"><span class="ic">${I('film')}</span><span><b>${esc(guest(r))}</b><small>${esc(r.business_name || '')}</small></span><span class="n" style="font-size:12px;${lateEdit(r) ? 'color:#C2283D' : ''}">${esc(fmtD(dOnly(r.editing_eta)))}</span></button>`).join('') || '<div class="cs-empty">Nothing due.</div>'}</div></div>`;
    }
    const st = (k) => n((r) => S_ST(r) === k);
    return `${hello}<div class="cs-kpis" style="grid-template-columns:repeat(4,1fr)">${kpi('today', 'mic', 'Today', st('today'), 'Recording today')}${kpi('upcoming', 'cal', 'Upcoming', st('upcoming'), 'Booked')}${kpi('missing', 'alert', 'Add the link', st('missing'), 'Recording time passed')}${kpi('recorded', 'check', 'Recorded', st('recorded'), 'Last 60 days')}</div>
      <div class="cs-2col"><div class="cs-card cs-panel"><h3>${I('alert')} Needs Attention</h3>${att('missing', 'red', 'alert', 'Recording link missing', 'The session time has passed — paste the recording link', st('missing'))}${att('today', 'purple', 'mic', 'Recording today', 'Check the host and guest documents', st('today'))}</div>
        <div class="cs-card cs-panel"><h3>${I('cal')} Next sessions</h3>${R.filter((r) => r.stage === 'scheduled' && new Date(r.recording_at) >= Date.now()).slice(0, 5).map((r) => `<button class="cs-att" data-open="${r.id}"><span class="ic">${I('mic')}</span><span><b>${esc(guest(r))}</b><small>${esc(MODES[r.mode] || '')} · booked by ${esc(r.sales_owner || '')}</small></span><span class="n" style="font-size:12px">${esc(et(r.recording_at))}</span></button>`).join('') || '<div class="cs-empty">No sessions booked.</div>'}</div></div>`;
  }

  // ---------- list ----------
  function list(doneOnly) {
    const f = S.filter, q = (S.q || '').toLowerCase();
    const stOf = S.role === 'editor' ? E_ST : S_ST, LBL = S.role === 'editor' ? E_LBL : S_LBL, CLS = S.role === 'editor' ? E_CLS : S_CLS;
    let rows = S.rows.filter((r) => (doneOnly ? ['done', 'recorded'].includes(stOf(r)) : !['done', 'recorded'].includes(stOf(r)) || f === 'recorded' || f === 'done')
      && (!f || (f === 'late' ? lateEdit(r) : stOf(r) === f)) && (!q || `${guest(r)} ${r.business_name || ''}`.toLowerCase().includes(q)));
    if (S.role === 'studio') rows = rows.sort((a, b) => new Date(a.recording_at) - new Date(b.recording_at)); else rows = rows.sort((a, b) => (a.editing_eta || '9') < (b.editing_eta || '9') ? -1 : 1);
    const opts = Object.entries(LBL).map(([k, n]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${n}</option>`).join('');
    const head = S.role === 'editor' ? '<th>Guest</th><th>Company</th><th>Recorded</th><th>Expected ready</th><th>Status</th><th>Actions</th>' : '<th>When (ET)</th><th>Guest</th><th>Company</th><th>Where</th><th>Booked by</th><th>Status</th><th>Actions</th>';
    const tr = (r) => S.role === 'editor'
      ? `<tr data-open="${r.id}"><td class="nm">${esc(guest(r))}${r.is_demo ? ' <span class="cs-pill pr-medium" style="font-size:9px">DEMO</span>' : ''}</td><td>${esc(r.business_name || '')}<span class="intel" style="color:#5B7088">${esc(r.brand)}</span></td><td class="sm">${esc(fmtD(r.recording_at && new Date(r.recording_at)))}<br><span class="mute">${esc(MODES[r.mode] || '')}</span></td><td class="sm">${r.editing_eta ? `<span class="due ${lateEdit(r) ? 'over' : 'soon'}">${esc(fmtD(dOnly(r.editing_eta)))}${lateEdit(r) ? ' · late' : ''}</span>` : '<span class="mute">—</span>'}</td><td><span class="cs-pill ${CLS[E_ST(r)]}"><i></i>${E_LBL[E_ST(r)]}</span></td><td><button class="cs-btn dark sm" data-open="${r.id}">View →</button></td></tr>`
      : `<tr data-open="${r.id}"><td class="nm">${esc(et(r.recording_at))}</td><td>${esc(guest(r))}${r.is_demo ? ' <span class="cs-pill pr-medium" style="font-size:9px">DEMO</span>' : ''}</td><td>${esc(r.business_name || '')}</td><td class="sm">${esc(MODES[r.mode] || '')}</td><td class="sm">${esc(r.sales_owner || '')}</td><td><span class="cs-pill ${CLS[S_ST(r)]}"><i></i>${S_LBL[S_ST(r)]}</span></td><td><button class="cs-btn dark sm" data-open="${r.id}">View →</button></td></tr>`;
    return `<div class="cs-lhead"><h2>${doneOnly ? (S.role === 'editor' ? 'Approved episodes' : 'Recorded sessions') : ROLE[S.role].list}<span class="ct">${rows.length}</span></h2><span class="sp"></span>
      <span class="cs-search">${I('search')}<input class="cs-in" id="crQ" placeholder="Search guest or company..." value="${esc(S.q || '')}"></span>
      ${doneOnly ? '' : `<select class="cs-sel" id="crF"><option value="">All open</option>${opts}${S.role === 'editor' ? `<option value="late" ${f === 'late' ? 'selected' : ''}>⏰ Late</option>` : ''}</select>`}<button class="cs-btn" data-refresh aria-label="Refresh">${I('refresh')}</button></div>
      <div class="cs-card cs-tbl">${rows.length ? `<table><thead><tr>${head}</tr></thead><tbody>${rows.map(tr).join('')}</tbody></table>` : '<div class="cs-empty"><b>Nothing here</b>Try another filter.</div>'}</div>`;
  }

  // ---------- one job ----------
  const E_STEPS = [['recorded', 'Recorded'], ['editing', 'Editing'], ['in_review', 'With admin'], ['ready_for_client', 'Approved'], ['to_publish', 'Client told'], ['published', 'Published']];
  const S_STEPS = [['client_approved', 'Guest OK'], ['scheduled', 'Booked'], ['recorded', 'Recorded'], ['editing', 'In editing']];
  function steps(r) {
    const list = S.role === 'editor' ? E_STEPS : S_STEPS, at = list.findIndex(([k]) => k === (S.role === 'studio' && !['client_approved', 'scheduled', 'recorded'].includes(r.stage) ? 'editing' : r.stage));
    const dates = {}; (r.events || []).slice().reverse().forEach((e) => { if (!dates[e.stage]) dates[e.stage] = e.at; });
    return `<div class="cs-lane"><span class="cs-lanel">${S.role === 'editor' ? 'Edit' : 'Session'}</span><ol class="cs-steps">${list.map(([k, n], i) => `<li class="${i < at || r.stage === 'published' ? 'done' : i === at ? 'now' : ''}"><span>${n}</span><small>${i <= at && dates[k] ? new Date(dates[k]).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' }) : ''}</small></li>`).join('')}</ol></div>`;
  }
  function next(r) {
    const head = (t, who) => `<div class="lb">NEXT STEP <span class="who">Now with: ${esc(who)}</span></div><p><b>${t}</b></p>`;
    const minDate = new Date().toLocaleDateString('en-CA');
    if (S.role === 'editor') {
      if (r.stage === 'recorded') return `${head('Start editing', 'You')}${ago(r.updated_at) >= 2 ? `<div class="warn">Recorded ${ago(r.updated_at)} days ago and not started yet.</div>` : ''}<p>Open the recording and the raw document, then start. Give the date it will be ready — the salesperson tells the client this date.</p>
        <label>Expected ready date</label><div class="row"><input class="cs-in" type="date" id="crEta" min="${minDate}"><button class="cs-btn dark" data-do="start">${I('film')} Start editing</button></div>`;
      if (r.stage === 'editing') return `${head(r.review_notes ? 'Make the changes the admin asked for' : 'Finish the edit and send it', 'You')}
        ${r.review_notes ? `<div class="warn" style="background:#FFF7E6;border-color:#F5DDAE;color:#7A4A00"><b>Changes asked:</b> ${esc(r.review_notes)}</div>` : ''}
        ${lateEdit(r) ? `<div class="warn">The expected date (${esc(fmtD(dOnly(r.editing_eta)))}) has passed — send it now or set a new date.</div>` : `<p>Expected ready <b>${esc(fmtD(dOnly(r.editing_eta)))}</b>.</p>`}
        <label>Edited episode link (Drive)</label><input class="cs-in" id="crUrl" style="width:100%" placeholder="https://drive.google.com/…" value="${esc(r.edited_url || '')}">
        <div class="row" style="margin-top:8px"><button class="cs-btn dark" data-do="submit">${I('send')} Send for review</button></div>
        <label style="margin-top:12px">Need more time?</label><div class="row"><input class="cs-in" type="date" id="crEta" min="${minDate}" value="${esc(r.editing_eta || '')}"><button class="cs-btn" data-do="eta">Change expected date</button></div>`;
      if (r.stage === 'in_review') return `${head('Sent for review', 'Admin')}<p>The admin is checking your edit. If anything must change it comes back here with notes.</p>${safe(r.edited_url) ? `<a class="cs-btn sm" href="${esc(r.edited_url)}" target="_blank" rel="noopener">${I('film')} Your edit</a>` : ''}`;
      return `${head(r.stage === 'published' ? 'Published 🎉' : 'Approved', r.stage === 'published' ? 'Done' : 'Sales / admin')}<p>${r.stage === 'published' ? 'The episode is live.' : 'Approved by the admin and shared with the client as an unlisted YouTube link.'}</p>
        <div class="cs-doclinks">${safe(r.youtube_url) ? `<a class="cs-btn sm" href="${esc(r.youtube_url)}" target="_blank" rel="noopener">▶ YouTube</a>` : ''}${safe(r.published_url) ? `<a class="cs-btn sm" href="${esc(r.published_url)}" target="_blank" rel="noopener">Published episode</a>` : ''}</div>`;
    }
    if (r.stage === 'scheduled') {
      const passed = new Date(r.recording_at) < Date.now();
      return `${head(passed ? 'Add the recording link' : 'Recording booked', passed ? 'You' : 'Host + guest')}<p>${passed ? `The session (<b>${esc(et(r.recording_at))}</b>) has passed — paste the link to the recorded files so editing can start.` : `Booked for <b>${esc(et(r.recording_at))}</b> · ${esc(MODES[r.mode] || '')}. After the session, paste the recording link here.`}</p>
        <label>Recording link (Drive folder or file)</label><input class="cs-in" id="crUrl" style="width:100%" placeholder="https://drive.google.com/…">
        <div class="row" style="margin-top:8px"><button class="cs-btn dark" data-do="recorded">${I('check')} Mark recorded</button></div>`;
    }
    return `${head('Recorded', r.stage === 'recorded' ? 'Admin → editor' : 'Editor')}<p>${safe(r.recording_url) ? `<a style="text-decoration:underline" href="${esc(r.recording_url)}" target="_blank" rel="noopener">Recording link</a> saved.` : ''} ${r.stage === 'recorded' ? 'You can still correct the link:' : 'It is with the editors now.'}</p>
      ${r.stage === 'recorded' ? `<div class="row"><input class="cs-in" id="crUrl" style="flex:1" value="${esc(r.recording_url || '')}"><button class="cs-btn" data-do="recorded">Update link</button></div>` : ''}`;
  }
  function timeline(r) {
    const ev = r.events || []; if (!ev.length) return '<div class="cs-empty">No updates yet.</div>';
    let out = '', k0 = '';
    ev.forEach((e) => {
      const k = dayKey(e.at); if (k !== k0) { out += `<div class="cs-day">${fmtDay(e.at)}</div>`; k0 = k; }
      const ic = { scheduled: 'cal', recorded: 'mic', editing: 'film', in_review: 'send', ready_for_client: 'check', to_publish: 'check', published: 'check', client_approved: 'check' }[e.stage] || 'note';
      const t = { client_approved: 'Guest said OK', scheduled: 'Booked', recorded: 'Recorded', editing: /^Changes asked/.test(e.note) ? 'Changes asked' : /^Expected/.test(e.note) ? 'Date changed' : 'Editing', in_review: 'Sent for review', ready_for_client: 'Approved', to_publish: 'Client told', published: 'Published' }[e.stage] || 'Update';
      out += `<div class="cs-it"><span class="dot ${/Changes/.test(t) ? '' : 'pod'}" ${/Changes/.test(t) ? 'style="background:#DC2626"' : ''}>${I(ic)}</span><div><div class="t">${esc(t)}</div><div class="s">${esc(e.note)}</div><div class="w">${esc(fmtDT(e.at))}</div></div></div>`;
    });
    return out;
  }
  function page(r) {
    if (!r) return '<button class="cs-back" data-nav="list">← Back</button><p>Not found.</p>';
    const docs = r.docs || [], d = (k) => docs.find((x) => x.kind === k)?.url;
    const kv = (k, v) => `<div class="cs-kv"><span>${k}</span><span>${v || '—'}</span></div>`;
    const lnk = (u, t) => safe(u) ? `<a style="text-decoration:underline" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : '';
    const pillTxt = S.role === 'editor' ? `<span class="cs-pill ${E_CLS[E_ST(r)]}"><i></i>${E_LBL[E_ST(r)]}</span>` : `<span class="cs-pill ${S_CLS[S_ST(r)]}"><i></i>${S_LBL[S_ST(r)]}</span>`;
    return `<button class="cs-back" data-nav="list">${I('back')} Back</button>
    <div class="cs-lead"><div>
      <div class="cs-card cs-hcard"><div class="cs-hrow"><div><h1>${esc(guest(r))}${r.is_demo ? ' <span class="cs-pill pr-medium" style="font-size:9.5px;vertical-align:4px">DEMO</span>' : ''}</h1>
        <div class="cs-sub"><span class="co">${I('building')} ${esc(r.business_name || '')}</span><span class="ind">${esc(r.brand)} podcast</span></div></div>
        <div class="cs-cnts"><span>${esc(MODES[r.mode] || '')}</span><span>${esc(et(r.recording_at))}</span>${pillTxt}</div></div>
        <div class="cs-acts"><div>${safe(r.recording_url) ? `<a class="cs-btn dark" href="${esc(r.recording_url)}" target="_blank" rel="noopener">${I('mic')} Open recording</a>` : ''}${safe(r.raw_url) ? `<a class="cs-btn" href="${esc(r.raw_url)}" target="_blank" rel="noopener">${I('note')} Raw document</a>` : ''}${safe(d('host')) ? `<a class="cs-btn" href="${esc(d('host'))}" target="_blank" rel="noopener">${I('note')} Host questions</a>` : ''}${safe(d('guest')) ? `<a class="cs-btn" href="${esc(d('guest'))}" target="_blank" rel="noopener">${I('note')} Guest questions</a>` : ''}</div></div></div>
      <div class="cs-card"><div class="cs-tl-h">${I(S.role === 'editor' ? 'film' : 'mic')} ${S.role === 'editor' ? 'Edit journey' : 'Session'} <small>— updates from sales, studio, editors and admin</small></div>
        <div class="cs-tl"><div class="cs-pod">${steps(r)}<div class="cs-next">${next(r)}</div></div>${timeline(r)}
        ${S.role === 'editor' && r.raw ? `<div class="cs-day">Raw document</div><div class="cs-card" style="padding:12px 14px;font-size:12.5px;white-space:pre-wrap">${esc(r.raw)}</div>` : ''}</div></div>
    </div>
    <div class="cs-card cs-info"><div class="blk"><div class="hdr"><span class="cs-label">Episode</span></div>
        ${kv('Guests', (r.guests || []).map((g) => esc(g.name)).join('<br>'))}${kv('Company', esc(r.business_name))}${kv('Brand', esc(r.brand))}${r.website ? kv('Website', lnk(r.website, esc(r.website.replace(/^https?:\/\/(www\.)?/, '')))) : ''}
        ${S.role === 'studio' ? kv('Phone', esc(r.phone)) + kv('Booked by', esc(r.sales_owner)) : ''}</div>
      <div class="blk"><div class="hdr"><span class="cs-label">Recording</span></div>${kv('When', esc(et(r.recording_at)))}${kv('Where', esc(MODES[r.mode] || ''))}${kv('Files', lnk(r.recording_url, 'Recording'))}</div>
      ${S.role === 'editor' ? `<div class="blk"><div class="hdr"><span class="cs-label">Edit</span></div>${kv('Expected ready', r.editing_eta ? `<span class="${lateEdit(r) ? 'red' : ''}">${esc(fmtD(dOnly(r.editing_eta)))}</span>` : '')}${kv('Your edit', lnk(r.edited_url, 'Edited file'))}${kv('YouTube', lnk(r.youtube_url, 'Unlisted link'))}</div>` : ''}</div></div>`;
  }

  async function onClick(e) {
    if (!S) return;
    const c = (s) => e.target.closest(s);
    if (c('#crExit')) { e.preventDefault(); const f = S.onExit; close(); f && f(); return; }
    if (c('#crLogout')) return S.onLogout && S.onLogout();
    const nav = c('[data-nav]'); if (nav) { S.filter = ''; return go(nav.dataset.nav); }
    const fl = c('[data-filter]'); if (fl) { S.filter = fl.dataset.filter; return go(['done'].includes(S.filter) ? 'done' : 'list'); }
    const o = c('[data-open]'); if (o) return go('job', o.dataset.open);
    if (c('[data-refresh]')) { await load(); draw(); return toast('Up to date'); }
    const d = c('[data-do]'); if (d) {
      const r = job(S.jobId), k = d.dataset.do, v = (id) => (document.getElementById(id)?.value || '').trim(), args = { p_id: r.id, p_action: k };
      if (k === 'start' || k === 'eta') { if (!v('crEta')) return toast('Pick the expected ready date'); args.p_eta = v('crEta'); }
      if (k === 'submit' || k === 'recorded') { if (!safe(v('crUrl'))) return toast('Paste the link (starting with https://)'); args.p_url = v('crUrl'); }
      d.disabled = true; S.keepScroll = true;
      if (await update(args)) { draw(); toast({ start: 'Editing started — sales can see the expected date', eta: 'Expected date changed', submit: 'Sent to the admin for review', recorded: 'Recording link saved — editing can start' }[k]); } else d.disabled = false;
    }
  }
  function close() { if (S?.timer) clearInterval(S.timer); S = null; el()?.remove(); document.body.style.overflow = ''; }
  return {
    async mount(opts) {
      window.SalesApp?.close(); close();
      S = { page: 'overview', rows: [], filter: '', ...opts };
      const root = document.createElement('div'); root.id = 'csApp'; document.body.appendChild(root); document.body.style.overflow = 'hidden';
      root.innerHTML = '<div style="margin:auto;color:#8096AD">Loading…</div>';
      root.addEventListener('click', (e) => { e.stopPropagation(); onClick(e); });
      root.addEventListener('input', (e) => { e.stopPropagation(); if (e.target.id === 'crQ') { S.q = e.target.value; const p = e.target.selectionStart; draw(); const i = document.getElementById('crQ'); i.focus(); i.setSelectionRange(p, p); } });
      root.addEventListener('change', (e) => { e.stopPropagation(); if (e.target.id === 'crF') { S.filter = e.target.value; draw(); } });
      const me = S;
      try { await load(); } catch (er) { if (S === me) root.innerHTML = `<div style="margin:auto;color:#C2283D">Could not load: ${esc(er.message)}</div>`; return; }
      if (S !== me) return;
      draw();
      me.timer = setInterval(async () => { if (S !== me) return clearInterval(me.timer); if (document.activeElement?.matches('#csApp input,#csApp select')) return; try { await load(); S.keepScroll = true; draw(); } catch {} }, 60000);
    },
    close,
    showing(name) { return S?.as === name && !!el(); },
  };
})();
