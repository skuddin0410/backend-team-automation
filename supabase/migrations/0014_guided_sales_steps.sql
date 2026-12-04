-- Guided sales steps: what an email was for, reply outcomes and meetings move the lead on by themselves,
-- and the podcast emails (form link, guest doc link) tick the podcast step at the same time.
alter table public.crm_activities add column purpose text, add column meeting_at timestamptz;

create or replace function public.crm_act(p_lead uuid, p_action text, p jsonb default '{}'::jsonb, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; l public.crm_leads; v_kind text; v_num int; v_fu date; v_close boolean; v_new text;
  v_out text; v_purpose text; v_touch text; v_stage text;
  v_lbl jsonb := '{"new":"New","attempted":"Attempted","contacted":"Contacted","follow_up":"Follow Up","qualified":"Qualified","converted":"Converted","lost":"Lost"}';
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  select * into l from public.crm_leads where id = p_lead and owner = v_name for update;
  if not found then raise exception 'not your lead'; end if;
  v_new := l.status;

  if p_action = 'log' then
    v_kind := p->>'kind'; v_out := nullif(p->>'outcome',''); v_purpose := nullif(p->>'purpose','');
    if v_kind not in ('call','email','meeting','response') then raise exception 'pick call, email, meeting or response'; end if;
    v_fu := nullif(p->>'follow_up_at','')::date;
    v_close := coalesce((p->>'closing')::boolean, false)
      or v_out in ('Said yes — let''s do it', 'Not interested')
      or v_purpose in ('form_link', 'guest_link');
    if v_fu is null and not v_close then raise exception 'commit to a follow-up date before saving'; end if;
    -- podcast emails only make sense at their step
    if v_purpose = 'form_link' and l.status <> 'converted' then raise exception 'mark the lead Converted first (or log their “yes” reply)'; end if;
    if v_purpose = 'guest_link' then
      select stage into v_stage from public.podcast_episodes where submission_id = l.submission_id;
      if v_stage is distinct from 'with_sales' then raise exception 'the guest documents are not ready for this lead yet'; end if;
    end if;
    if coalesce((p->>'is_followup')::boolean, false) then
      update public.crm_activities set follow_up_done = true where lead_id = l.id and follow_up_at is not null and not follow_up_done;
    end if;
    select count(*) + 1 into v_num from public.crm_activities where lead_id = l.id and kind = v_kind;
    v_touch := case
      when v_purpose = 'form_link' then 'Podcast form link'
      when v_purpose = 'guest_link' then 'Guest doc link'
      when v_kind in ('email','call') then case when v_num = 1 then 'First Touch' else 'Follow-up' end end;
    insert into public.crm_activities (lead_id, kind, num, touch, subject, outcome, note, follow_up_at, closing, by_name, purpose, meeting_at)
    values (l.id, v_kind, v_num, v_touch, nullif(p->>'subject',''), v_out, nullif(p->>'note',''), case when v_close and v_fu is null then null else v_fu end,
            coalesce((p->>'closing')::boolean, false), v_name, v_purpose, nullif(p->>'meeting_at','')::timestamptz);

    -- status moves by itself (never backwards, except to Lost)
    if l.status = 'new' and v_kind in ('call','email') then v_new := 'attempted'; end if;
    if v_new in ('new','attempted','follow_up') and (v_kind in ('response','meeting') or v_out in ('Reached — spoke with them','Meeting booked')) then v_new := 'contacted'; end if;
    if v_out = 'Meeting held' and v_new in ('new','attempted','follow_up','contacted') then v_new := 'qualified'; end if;
    if v_out = 'Asked to talk later' and v_new not in ('converted','qualified') then v_new := 'follow_up'; end if;
    if v_out = 'Said yes — let''s do it' then v_new := 'converted'; end if;
    if v_out = 'Not interested' then v_new := 'lost'; end if;
    update public.crm_leads set
      follow_up_at = case when v_new in ('lost') then null when v_fu is not null then v_fu when v_purpose = 'form_link' then current_date + 3 when v_close then null else follow_up_at end,
      status = v_new, goal = case when v_new = 'converted' then coalesce(goal, 'Podcast / Interview Guest') else goal end, updated_at = now()
    where id = l.id;
    if v_purpose = 'guest_link' then perform public.sales_update(l.submission_id, 'link_sent', null, null, null, null, p_as); end if;
  elsif p_action = 'status' then
    v_new := p->>'status';
    if v_new not in ('new','attempted','contacted','follow_up','qualified','converted','lost') then raise exception 'unknown status'; end if;
    update public.crm_leads set status = v_new,
      goal = case when v_new = 'converted' then coalesce(nullif(p->>'goal',''), goal, 'Podcast / Interview Guest') else goal end,
      follow_up_at = case when v_new = 'lost' then null else coalesce(nullif(p->>'follow_up_at','')::date, follow_up_at) end,
      updated_at = now() where id = l.id;
    if coalesce(p->>'note','') <> '' then insert into public.crm_notes (lead_id, body, by_name) values (l.id, p->>'note', v_name); end if;
  elsif p_action = 'note' then
    if coalesce(trim(p->>'body'),'') = '' then raise exception 'write the note first'; end if;
    insert into public.crm_notes (lead_id, body, by_name) values (l.id, trim(p->>'body'), v_name);
  elsif p_action = 'goal' then
    update public.crm_leads set goal = nullif(p->>'goal',''), updated_at = now() where id = l.id;
  elsif p_action = 'priority' then
    if p->>'priority' not in ('low','medium','high') then raise exception 'unknown priority'; end if;
    update public.crm_leads set priority = p->>'priority', updated_at = now() where id = l.id;
  elsif p_action = 'clear_followup' then
    update public.crm_leads set follow_up_at = null, updated_at = now() where id = l.id;
  elsif p_action = 'flag' then
    update public.crm_leads set flagged = not flagged, updated_at = now() where id = l.id;
  elsif p_action = 'blacklist' then
    insert into public.crm_blacklist (company, website, reason, added_by, is_demo)
    values (coalesce(l.company, l.name), l.website, nullif(p->>'reason',''), v_name, l.is_demo);
    v_new := 'lost';
    update public.crm_leads set status = 'lost', follow_up_at = null, updated_at = now() where id = l.id;
  elsif p_action = 'form_sent' then
    if l.status <> 'converted' then raise exception 'mark the lead Converted first'; end if;
    insert into public.crm_activities (lead_id, kind, num, touch, subject, by_name, purpose)
    values (l.id, 'email', (select count(*) + 1 from public.crm_activities where lead_id = l.id and kind = 'email'), 'Podcast form link',
            'Podcast form link sent', v_name, 'form_link');
    update public.crm_leads set follow_up_at = coalesce(nullif(p->>'follow_up_at','')::date, current_date + 3), updated_at = now() where id = l.id;
  elsif p_action in ('link_sent','approved','declined','schedule','told') then
    if l.submission_id is null then raise exception 'the guest has not filled the podcast form yet'; end if;
    perform public.sales_update(l.submission_id, p_action, p->>'mode', nullif(p->>'at','')::timestamptz, p->>'link', null, p_as);
    update public.crm_leads set updated_at = now() where id = l.id;
  else
    raise exception 'unknown action';
  end if;

  if v_new is distinct from l.status then
    insert into public.crm_activities (lead_id, kind, subject, outcome, by_name)
    values (l.id, 'status', 'Status changed', (v_lbl->>l.status) || ' → ' || (v_lbl->>v_new), v_name);
  end if;
  return jsonb_build_object('ok', true, 'status', v_new);
end $$;

-- the "form link sent" entries seeded as podcast notes become emails, like the ones logged from now on
update public.crm_activities set kind = 'email', touch = 'Podcast form link', purpose = 'form_link'
 where kind = 'podcast' and subject = 'Podcast form link sent';
