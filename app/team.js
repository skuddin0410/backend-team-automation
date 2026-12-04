// Team dashboards — what a salesperson or an editor sees after signing in.
// Data comes only through the role-checked database functions (sales_leads / editor_jobs and their *_update),
// so each person sees just their own leads, and sales never sees recording files.
// Admins can preview any team member's dashboard with #as-<Name>.
window.TeamDash = (() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = (u) => /^https?:\/\//i.test(String(u || '')) ? String(u) : '';
  const day = (t) => t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const when = (t) => t ? new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const et = (t) => t ? new Date(t).toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET' : '';
  const MODES = { zoom: 'Zoom', studio: 'In studio', in_person: 'In person / event' };
  const guestOf = (r) => (r.guests || []).map((g) => g.name).join(', ') || r.founder_name || r.business_name || '';
  const demo = (r) => r.is_demo ? '<span class="demotag">DEMO</span>' : '';
  const toast = (t) => { const e = $('toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (e.style.display = 'none'), 3200); };

  // The whole podcast journey, the same for sales and admin. The first two steps happen in CSME Sales.
  const JOURNEY = [['converted', 'Converted'], ['form_sent', 'Form link sent'], ['new', 'Form filled'], ['docs_ready', 'Docs ready'],
    ['with_sales', 'Docs with sales'], ['guest_link_sent', 'Guest link sent'], ['client_approved', 'Guest OK'], ['scheduled', 'Booked'],
    ['recorded', 'Recorded'], ['editing', 'Editing started'], ['in_review', 'Sent for review'], ['ready_for_client', 'Approved for client'],
    ['to_publish', 'Client told'], ['published', 'Published']];
  // a step is done once it has happened; the next one is "now" (same as the sales and editor screens)
  const stepper = (stage) => {
    const at = JOURNEY.findIndex(([k]) => k === stage);
    return `<ol class="journey">${JOURNEY.map(([, n], i) => `<li class="${i <= at ? 'done' : i === at + 1 ? 'now' : ''}"><span>${n}</span></li>`).join('')}</ol>`;
  };
  const daysAt = (r) => Math.floor((Date.now() - new Date(r.updated_at)) / 864e5);
  // steps where a salesperson must act, and how many days before it counts as late
  const SALES_WAIT = { with_sales: 1, guest_link_sent: 3, client_approved: 3, ready_for_client: 1 };
  const late = (r) => st.role === 'sales' && SALES_WAIT[r.stage] != null && daysAt(r) >= SALES_WAIT[r.stage];
  const etaLate = (r) => r.stage === 'editing' && r.editing_eta && new Date(r.editing_eta + 'T23:59') < Date.now();
  const dayOnly = (d) => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '';

  const SALES_GROUPS = [
    ['todo', 'To do', (r) => ['with_sales', 'guest_link_sent', 'client_approved', 'ready_for_client'].includes(r.stage)],
    ['confirmed', 'Booked', (r) => r.stage === 'scheduled'],
    ['production', 'In production', (r) => ['recorded', 'editing', 'in_review', 'to_publish'].includes(r.stage)],
    ['done', 'Done', (r) => ['published', 'declined'].includes(r.stage)]];
  const EDIT_GROUPS = [
    ['todo', 'To start', (r) => r.stage === 'recorded'],
    ['editing', 'Editing', (r) => r.stage === 'editing'],
    ['review', 'In review', (r) => r.stage === 'in_review'],
    ['done', 'Done', (r) => ['ready_for_client', 'to_publish', 'published'].includes(r.stage)]];
  const STUDIO_GROUPS = [
    ['todo', 'Upcoming', (r) => r.stage === 'scheduled'],
    ['done', 'Recorded', (r) => r.stage !== 'scheduled']];
  // what each step means for the salesperson (no recording links, no editor names)
  const SALES_LABEL = { with_sales: 'Send the guest link to the guest', guest_link_sent: 'Guest link sent — waiting for their OK', client_approved: 'Guest said OK — book the podcast', scheduled: 'Podcast booked', recorded: 'Recorded — editing starts soon', editing: 'Editing', in_review: 'Edited — admin is checking it', ready_for_client: 'Ready — tell the client', to_publish: 'Client told — publishing soon', published: 'Published', declined: 'Client declined' };
  const EDIT_LABEL = { recorded: 'Ready to edit', editing: 'Editing', in_review: 'With admin for review', ready_for_client: 'Approved', to_publish: 'Approved', published: 'Published' };
  const STUDIO_LABEL = { scheduled: 'Recording booked', recorded: 'Recorded — link added', editing: 'Recorded — in editing', in_review: 'Recorded — in editing', ready_for_client: 'Recorded — edited', to_publish: 'Recorded — edited', published: 'Published' };
  const FN = { sales: ['sales_leads', 'sales_update'], editor: ['editor_jobs', 'editor_update'], studio: ['studio_jobs', 'studio_update'] };
  const TITLE = { sales: 'My podcast leads', editor: 'My editing', studio: 'Studio recordings' };
  const ROLE = { sales: 'Sales', editor: 'Editor', studio: 'Studio' };
  const labels = () => ({ sales: SALES_LABEL, editor: EDIT_LABEL, studio: STUDIO_LABEL })[st.role];

  let st = null; // { el, sb, role, name, as, rows, tab, open, timer, seen }

  // s = the dashboard this call belongs to; if another dashboard was opened meanwhile, the answer is dropped
  async function load(quiet, s = st) {
    const { data, error } = await s.sb.rpc(FN[s.role][0], s.as ? { p_as: s.as } : {});
    if (s !== st) return false;
    if (error) { if (!quiet) st.el.innerHTML = `<p class="err">Could not load: ${esc(error.message)}</p>`; return false; }
    const fresh = (data || []).filter((r) => st.seen && !st.seen.has(r.id));
    if (fresh.length && quiet) toast(fresh.length === 1 ? `New for you: ${guestOf(fresh[0])}` : `${fresh.length} new items for you`);
    st.seen = new Set((data || []).map((r) => r.id));
    st.rows = data || [];
    return true;
  }
  const groups = () => ({ sales: SALES_GROUPS, editor: EDIT_GROUPS, studio: STUDIO_GROUPS })[st.role];
  const todoCount = () => st.rows.filter(groups()[0][2]).length + (st.role === 'editor' ? st.rows.filter((r) => r.stage === 'editing' && r.review_notes).length : 0);

  function banner() {
    return st.as ? `<div class="note previewbar">Previewing <b>${esc(st.name)}</b>’s ${ROLE[st.role].toLowerCase()} dashboard — this is exactly what they see. Anything you click here is saved as ${esc(st.name)}. <a href="#settings">Back to Settings</a></div>` : '';
  }

  function list() {
    const g = groups(), cur = g.find((x) => x[0] === st.tab) || g[0];
    const rows = st.rows.filter(cur[2]);
    const label = labels();
    st.el.innerHTML = `${banner()}<div class="top"><div><h1>${TITLE[st.role]}</h1><p class="sub">${esc(st.name)} · ${ROLE[st.role]}</p></div>
      <button class="refresh" id="tRefresh">↻ Refresh</button></div>
    <div class="kpis k${g.length}">${g.map(([k, n, f]) => `<button class="kpi" data-ttab="${k}" aria-pressed="${cur[0] === k}"><b>${st.rows.filter(f).length}</b><span>${n}</span></button>`).join('')}</div>
    ${rows.length ? `<div class="cards">${rows.map((r) => `<button class="lead" data-topen="${esc(r.id)}">
        <span class="lhead"><b>${esc(guestOf(r))}</b>${demo(r)}</span>
        <span class="mute">${esc(r.business_name || '')} · ${esc(r.brand)} podcast</span>
        <span class="spill s-${esc(r.stage)}">${esc(label[r.stage] || r.stage)}</span>
        ${r.stage === 'scheduled' && r.recording_at ? `<span class="small">${esc(MODES[r.mode] || '')} · ${esc(et(r.recording_at))}</span>` : ''}
        ${r.stage === 'editing' && r.editing_eta ? `<span class="small ${etaLate(r) ? 'warnline' : ''}">Expected ready ${esc(dayOnly(r.editing_eta))}${etaLate(r) ? ' — late' : ''}</span>` : ''}
        ${late(r) ? `<span class="small warnline">Waiting ${daysAt(r)} day${daysAt(r) === 1 ? '' : 's'} on this step</span>` : ''}
        ${st.role === 'editor' && r.stage === 'editing' && r.review_notes ? '<span class="small warnline">Changes asked by admin</span>' : ''}
        ${st.role === 'studio' && r.stage === 'scheduled' && new Date(r.recording_at) < Date.now() ? '<span class="small warnline">Recording time passed — add the link</span>' : ''}
        ${st.role === 'sales' && r.stage === 'with_sales' && !(r.docs || []).some((d) => d.kind === 'guest' && d.url) ? '<span class="small mute">Google Doc being created in info@…</span>' : ''}
      </button>`).join('')}</div>`
      : `<div class="empty">${cur[0] === 'todo' ? 'Nothing waiting for you right now.' : 'Nothing here yet.'}</div>`}`;
  }

  function detail(id) {
    const r = st.rows.find((x) => x.id === id); if (!r) { st.open = null; return list(); }
    const ev = `<div class="card"><h3>History</h3>${r.events?.length ? `<ul class="timeline">${r.events.map((v) => `<li><span>${esc(v.note)}</span><small>${esc(when(v.at))}</small></li>`).join('')}</ul>` : '<p class="mute">Nothing yet.</p>'}</div>`;
    const note = `<div class="card"><h3>Add a note</h3><textarea id="tNote" rows="2" placeholder="e.g. Client asked to move to next week"></textarea><button style="margin-top:6px" data-tact="note">Save note</button></div>`;
    let next = '', main = '', side = '';
    if (st.role === 'sales') {
      const gdoc = (r.docs || []).find((d) => d.kind === 'guest'), hdoc = (r.docs || []).find((d) => d.kind === 'host');
      const dtLocal = (t) => t ? new Date(new Date(t).getTime() - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
      const wait = late(r) ? `<div class="note warnbox">Waiting <b>${daysAt(r)} days</b> on this step — follow up with the client today.</div>` : '';
      const links = `<div class="row2 doclinks">${gdoc?.url ? `<a class="btnlink" href="${esc(safe(gdoc.url))}" target="_blank" rel="noopener">Guest doc (info@)</a><button id="tCopyLink" data-link="${esc(safe(gdoc.url))}">Copy guest link</button>` : '<span class="mute">Guest doc link from info@ arrives here within 5 minutes…</span>'}${hdoc?.url ? `<a class="btnlink" href="${esc(safe(hdoc.url))}" target="_blank" rel="noopener">Host doc</a>` : ''}</div>`;
      if (r.stage === 'with_sales') next = `${wait}<p>The documents are ready. Send the <b>guest link</b> to the guest from your own email thread, then tick it here.</p>${links}
        <div class="row2"><button class="pri" data-tact="link_sent">I sent the guest link</button><button data-tact="declined">Client declined</button></div>`;
      else if (r.stage === 'guest_link_sent') next = `${wait}<p>Guest link sent. When the guest says OK, mark it here — then book the podcast.</p>${links}
        <div class="row2"><button class="pri" data-tact="approved">Guest said OK</button><button data-tact="declined">Client declined</button></div>`;
      else if (r.stage === 'ready_for_client') next = `${wait}<p>The podcast is edited and approved. Share these with the client and tell them <b>“your podcast is ready to publish”</b>.</p>
        <div class="row2 doclinks">${safe(r.youtube_url) ? `<a class="btnlink" href="${esc(r.youtube_url)}" target="_blank" rel="noopener">YouTube (unlisted)</a><button id="tCopyLink" data-link="${esc(r.youtube_url)}">Copy YouTube link</button>` : ''}${safe(r.social_url) ? `<a class="btnlink" href="${esc(r.social_url)}" target="_blank" rel="noopener">Social post</a>` : ''}</div>
        <button class="pri" data-tact="told">I told the client</button>`;
      else if (['recorded', 'editing', 'in_review', 'to_publish'].includes(r.stage)) next = `<p>${esc(SALES_LABEL[r.stage])}${r.stage === 'editing' && r.editing_eta ? ` — expected ready <b>${esc(dayOnly(r.editing_eta))}</b>${etaLate(r) ? ' <span class="warnline">(late — admin is following up)</span>' : ''}` : ''}.</p>
        <p class="mute">Nothing to do now. You can tell the client where it stands; the next step shows up here.</p>`;
      else if (['client_approved', 'scheduled'].includes(r.stage)) next = `${wait}<p>${r.stage === 'scheduled' ? `Booked for <b>${esc(et(r.recording_at))}</b> (${esc(MODES[r.mode] || '')}). Change it here if the client moves it.` : 'The guest said OK. Book how and when the podcast is recorded.'}</p>
        <div class="seg">${Object.entries(MODES).map(([k, n]) => `<label><input type="radio" name="tmode" value="${k}" ${(r.mode || 'zoom') === k ? 'checked' : ''}> ${n}</label>`).join('')}</div>
        <label>Date and time <span class="mute">(your local time — saved and shown in Eastern Time)</span><input type="datetime-local" id="tAt" value="${esc(dtLocal(r.recording_at))}"></label>
        <label id="tZoomRow">Zoom link<input id="tZoom" placeholder="https://zoom.us/j/…" value="${esc(r.zoom_link || '')}"></label>
        <div class="row2"><button class="pri" data-tact="schedule">${r.stage === 'scheduled' ? 'Save changes' : 'Confirm podcast'}</button>${r.stage === 'client_approved' ? '<button data-tact="declined">Client declined</button>' : ''}</div>`;
      else next = `<p>${esc(SALES_LABEL[r.stage] || '')}.${r.published_url ? ` <a href="${esc(safe(r.published_url))}" target="_blank" rel="noopener">Open the episode</a>` : ''} Nothing to do here — the studio and editors take it from here.</p>`;
      main = gdoc ? `<div class="tabrow"><h3 style="margin:0">Guest document</h3><span class="topr">${gdoc.url ? `<button id="tCopyLink" data-link="${esc(safe(gdoc.url))}">Copy link</button><a class="btnlink" href="${esc(safe(gdoc.url))}" target="_blank" rel="noopener">Open Google Doc (info@)</a>` : '<span class="stats">Google Doc from info@ on its way</span><button id="tCopy">Copy text</button>'}</span></div>
        <article class="card doc" id="tDoc">${esc(gdoc.body || '').replace(/\n/g, '<br>')}</article>` : '<div class="empty">The guest document is not ready yet.</div>';
      side = `<div class="card"><h3>Client</h3><dl><dt>Guests</dt><dd>${(r.guests || []).map((g) => `${esc(g.name)}${g.title ? `<small class="mute"> · ${esc(g.title)}</small>` : ''}`).join('<br>') || '—'}</dd><dt>Company</dt><dd>${esc(r.business_name || '—')}</dd><dt>Email</dt><dd>${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : '—'}</dd><dt>Phone</dt><dd>${esc(r.phone || '—')}</dd><dt>Website</dt><dd>${safe(r.website) ? `<a href="${esc(r.website)}" target="_blank" rel="noopener">${esc(r.website.replace(/^https?:\/\//, ''))}</a>` : esc(r.website || '—')}</dd><dt>Brand</dt><dd>${esc(r.brand)}</dd></dl></div>`;
    } else if (st.role === 'studio') {
      const g = (r.guests || []).map((x) => `${esc(x.name)}${x.title ? `<small class="mute"> · ${esc(x.title)}</small>` : ''}`).join('<br>') || esc(r.founder_name || '—');
      if (r.stage === 'scheduled') next = `<p>Booked for <b>${esc(et(r.recording_at))}</b> (${esc(MODES[r.mode] || '')}). After the recording, paste the link to the recorded files (Drive folder or file).</p>
        <label>Recording link<input id="tUrl" placeholder="https://drive.google.com/…"></label><button class="pri" data-tact="recorded">Mark recorded</button>`;
      else next = `<p>Recorded${safe(r.recording_url) ? ` — <a href="${esc(r.recording_url)}" target="_blank" rel="noopener">open the recording</a>` : ''}. ${r.stage === 'recorded' ? 'You can still correct the link:' : 'It is with the editors now.'}</p>
        ${r.stage === 'recorded' ? `<label>Recording link<input id="tUrl" value="${esc(r.recording_url || '')}"></label><button data-tact="recorded">Update link</button>` : ''}`;
      main = '';
      side = `<div class="card"><h3>Guest</h3><dl><dt>Guests</dt><dd>${g}</dd><dt>Company</dt><dd>${esc(r.business_name || '—')}</dd><dt>Phone</dt><dd>${esc(r.phone || '—')}</dd><dt>Brand</dt><dd>${esc(r.brand)} podcast</dd><dt>Booked by</dt><dd>${esc(r.sales_owner || '—')}</dd><dt>When</dt><dd>${esc(et(r.recording_at))}</dd></dl></div>`;
    } else {
      if (r.stage === 'recorded') next = `<p>The recording is ready. Start when you begin work and give the date it will be ready — the salesperson tells the client this date.</p>
        <label>Expected ready date<input type="date" id="tEta"></label><button class="pri" data-tact="start">Start editing</button>`;
      else if (r.stage === 'editing') next = `${r.review_notes ? `<div class="note warnbox"><b>Changes asked:</b> ${esc(r.review_notes)}</div>` : ''}${etaLate(r) ? '<div class="note warnbox">The expected date has passed — send it for review or set a new date.</div>' : ''}<p>When the edit is ready, paste the link to the edited file (Drive) and send it for review.</p>
        <label>Edited episode link<input id="tUrl" placeholder="https://drive.google.com/…" value="${esc(r.edited_url || '')}"></label><button class="pri" data-tact="submit">Send for review</button>
        <hr><label>Expected ready date<input type="date" id="tEta" value="${esc(r.editing_eta || '')}"></label><button data-tact="eta">Change date</button>`;
      else if (r.stage === 'in_review') next = `<p>Sent for review${r.edited_url ? ` — <a href="${esc(safe(r.edited_url))}" target="_blank" rel="noopener">your edit</a>` : ''}. If changes are needed it comes back to you with notes.</p>`;
      else next = `<p>Published${r.published_url ? ` — <a href="${esc(safe(r.published_url))}" target="_blank" rel="noopener">open the episode</a>` : ''}.</p>`;
      main = `<div class="card"><h3>Files</h3><dl><dt>Raw recording</dt><dd>${safe(r.recording_url) ? `<a href="${esc(r.recording_url)}" target="_blank" rel="noopener">Open recording</a>` : '—'}</dd><dt>Your edit</dt><dd>${safe(r.edited_url) ? `<a href="${esc(r.edited_url)}" target="_blank" rel="noopener">Open edit</a>` : '—'}</dd><dt>Recorded</dt><dd>${esc(et(r.recording_at) || '—')} ${r.mode ? '· ' + esc(MODES[r.mode] || '') : ''}</dd></dl></div>
        <div class="tabrow"><h3 style="margin:0">Raw document (titles, thumbnail text, script flow)</h3>${r.raw_url ? `<a class="btnlink" href="${esc(safe(r.raw_url))}" target="_blank" rel="noopener">Open Google Doc</a>` : ''}</div>
        ${r.raw ? `<article class="card doc">${esc(r.raw).replace(/\n/g, '<br>')}</article>` : '<div class="empty">No raw document for this episode.</div>'}`;
      side = `<div class="card"><h3>Episode</h3><dl><dt>Guests</dt><dd>${(r.guests || []).map((g) => `${esc(g.name)}${g.title ? `<small class="mute"> · ${esc(g.title)}</small>` : ''}`).join('<br>') || '—'}</dd><dt>Company</dt><dd>${esc(r.business_name || '—')}</dd><dt>Brand</dt><dd>${esc(r.brand)} podcast</dd></dl></div>`;
    }
    st.el.innerHTML = `${banner()}<a class="back" href="#" id="tBack">← ${TITLE[st.role]}</a>
    <div class="top"><div><h1>${esc(guestOf(r))} ${demo(r)}</h1><p class="mute" style="margin:4px 0 0">${esc(r.business_name || '')} · ${esc(r.brand)} podcast</p></div><span class="spill s-${esc(r.stage)}">${esc(labels()[r.stage] || r.stage)}</span></div>
    ${st.role === 'sales' && r.stage !== 'declined' ? stepper(r.stage) : ''}
    <div class="rec"><div><div class="card nextstep"><h3>Your next step</h3>${next}</div>${main}</div>
    <div class="side-box">${side}${note}${ev}</div></div>`;
    const zr = $('tZoomRow'); if (zr) { const upd = () => (zr.hidden = (document.querySelector('input[name=tmode]:checked')?.value || 'zoom') !== 'zoom'); upd(); document.querySelectorAll('input[name=tmode]').forEach((x) => (x.onchange = upd)); }
  }

  function draw() { st.open ? detail(st.open) : list(); if (st.onCount) st.onCount(todoCount()); }

  async function act(kind, btn) {
    const r = st.rows.find((x) => x.id === st.open); if (!r) return;
    const v = (id) => ($(id)?.value || '').trim();
    const args = { p_id: r.id, p_action: kind };
    if (kind === 'note') { if (!v('tNote')) return toast('Write the note first'); args.p_note = v('tNote'); }
    if (kind === 'schedule') {
      if (!v('tAt')) return toast('Pick the date and time');
      args.p_mode = document.querySelector('input[name=tmode]:checked')?.value || 'zoom';
      args.p_at = new Date(v('tAt')).toISOString();
      args.p_link = args.p_mode === 'zoom' ? v('tZoom') : null;
    }
    if (kind === 'submit') { if (!safe(v('tUrl'))) return toast('Paste the link to the edited file'); args.p_url = v('tUrl'); }
    if (kind === 'start' || kind === 'eta') { if (!v('tEta')) return toast('Pick the expected ready date'); args.p_eta = v('tEta'); }
    if (kind === 'recorded') { if (!safe(v('tUrl'))) return toast('Paste the link to the recording'); args.p_url = v('tUrl'); }
    if (st.as) args.p_as = st.as;
    btn.disabled = true;
    const { error } = await st.sb.rpc(FN[st.role][1], args);
    if (error) { btn.disabled = false; return toast('Could not save: ' + error.message); }
    toast({ link_sent: 'Marked: guest link sent', approved: 'Marked: guest said OK', declined: 'Marked: client declined', schedule: 'Podcast booked', told: 'Marked: client told', note: 'Note saved', start: 'Editing started', eta: 'Date changed', submit: 'Sent for review', recorded: 'Recording link saved' }[kind] || 'Saved');
    await load(false); draw();
  }

  function onClick(e) {
    if (!st || !st.el.isConnected) return;
    const k = e.target.closest('[data-ttab]'); if (k) { st.tab = k.dataset.ttab; st.open = null; return draw(); }
    const o = e.target.closest('[data-topen]'); if (o) { st.open = o.dataset.topen; draw(); return scrollTo(0, 0); }
    if (e.target.closest('#tBack')) { e.preventDefault(); st.open = null; return draw(); }
    if (e.target.closest('#tRefresh')) return load(false).then(draw).then(() => toast('Up to date'));
    if (e.target.id === 'tCopyLink') { navigator.clipboard?.writeText(e.target.dataset.link).then(() => toast('Link copied — paste it into your email'), () => toast('Copy failed')); return; }
    if (e.target.id === 'tCopy') { navigator.clipboard?.writeText($('tDoc')?.innerText || '').then(() => toast('Copied — paste it into your email'), () => toast('Copy failed')); return; }
    const a = e.target.closest('[data-tact]'); if (a) return act(a.dataset.tact, a);
  }

  return {
    async mount(el, opts) {
      if (st?.timer) clearInterval(st.timer);
      const me = { el, rows: [], tab: 'todo', open: null, seen: null, ...opts };
      st = me;
      el.innerHTML = '<p class="mute">Loading…</p>';
      if (!(await load(false, me))) return;
      draw();
      // check for new work every minute (quietly) while this page is open
      me.timer = setInterval(async () => {
        if (st !== me || !me.el.isConnected) return clearInterval(me.timer);
        if (document.activeElement?.matches('input,textarea,select')) return;
        if (await load(true, me)) draw();
      }, 60000);
    },
    stop() { if (st?.timer) clearInterval(st.timer); st = null; },
    showing(name) { return st?.as === name && st.el.isConnected; },
    JOURNEY, stepper,
    _click: onClick,
  };
})();
document.addEventListener('click', (e) => window.TeamDash._click(e));
