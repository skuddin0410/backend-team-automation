-- Sales CRM inside this project, laid out like CSME Sales (leads → emails/calls → converted),
-- with the podcast journey continuing on the same lead after "Converted".
-- Later the CSME Sales tables are merged into these.

create table public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  owner text not null,                                   -- salesperson name (team_members.name)
  name text not null, title text, company text, industry text,
  phone1 text, phone2 text, email1 text, email2 text, website text, linkedin text, company_linkedin text,
  status text not null default 'new' check (status in ('new','attempted','contacted','follow_up','qualified','converted','lost')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  goal text, source text check (source in ('self','intel')),
  flagged boolean not null default false,
  assigned_at timestamptz not null default now(),
  follow_up_at date,
  submission_id text unique references public.submissions(id) on delete set null,   -- the podcast form, once filled
  is_demo boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index crm_leads_owner_idx on public.crm_leads(owner);

create table public.crm_activities (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.crm_leads(id) on delete cascade,
  kind text not null check (kind in ('call','email','meeting','response','status','podcast')),
  num int, touch text, subject text, outcome text, note text,
  follow_up_at date, follow_up_done boolean not null default false, closing boolean not null default false,
  by_name text, created_at timestamptz not null default now()
);
create index crm_activities_lead_idx on public.crm_activities(lead_id, created_at);

create table public.crm_notes (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.crm_leads(id) on delete cascade,
  body text not null, by_name text, created_at timestamptz not null default now()
);
create index crm_notes_lead_idx on public.crm_notes(lead_id);

create table public.crm_blacklist (
  id bigint generated always as identity primary key,
  company text not null, website text, reason text, added_by text not null default 'Manager',
  is_demo boolean not null default false, created_at timestamptz not null default now()
);

create table public.crm_daily_sheets (
  owner text not null, day date not null, metrics jsonb not null default '{}'::jsonb, saved_at timestamptz not null default now(),
  primary key (owner, day)
);

do $$ declare t text; begin
  foreach t in array array['crm_leads','crm_activities','crm_notes','crm_blacklist','crm_daily_sheets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "admins all %s" on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t, t);
  end loop;
end $$;

-- Everything a salesperson sees, in one call (own leads only; podcast production without names/files)
create or replace function public.crm_data(p_as text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  return jsonb_build_object('me', v_name,
    'leads', coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object(
        'acts', (select coalesce(jsonb_agg(to_jsonb(a) - 'lead_id' order by a.created_at desc), '[]'::jsonb) from public.crm_activities a where a.lead_id = l.id),
        'notes', (select coalesce(jsonb_agg(to_jsonb(n) - 'lead_id' order by n.created_at desc), '[]'::jsonb) from public.crm_notes n where n.lead_id = l.id),
        'pod', (select jsonb_build_object(
            'stage', e.stage, 'mode', e.mode, 'recording_at', e.recording_at, 'zoom_link', e.zoom_link,
            'editing_eta', e.editing_eta, 'updated_at', e.updated_at, 'published_url', e.published_url,
            'youtube_url', case when e.stage in ('ready_for_client','to_publish','published') then e.youtube_url end,
            'social_url', case when e.stage in ('ready_for_client','to_publish','published') then e.social_url end,
            'docs', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'url', d.url) order by d.kind), '[]'::jsonb)
                     from public.podcast_docs d where d.submission_id = e.submission_id and d.kind in ('guest','host')),
            'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', x.stage, 'note', x.n, 'at', x.created_at) order by x.created_at desc), '[]'::jsonb)
                       from (select ev.stage, ev.created_at, private.sales_note(ev.stage, ev.note) n from public.podcast_events ev
                             where ev.submission_id = e.submission_id and coalesce(ev.stage,'') not in ('converted','form_sent')) x
                       where x.n is not null and x.n not ilike 'Note:%'))
          from public.podcast_episodes e where e.submission_id = l.submission_id)
      ) order by l.follow_up_at nulls last, l.updated_at desc)
      from public.crm_leads l where l.owner = v_name), '[]'::jsonb),
    'blacklist', coalesce((select jsonb_agg(to_jsonb(b) order by lower(b.company)) from public.crm_blacklist b), '[]'::jsonb));
end $$;

-- Every change a salesperson makes on a lead (log activity, status, notes, podcast steps)
create or replace function public.crm_act(p_lead uuid, p_action text, p jsonb default '{}'::jsonb, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; l public.crm_leads; v_kind text; v_num int; v_fu date; v_close boolean; v_new text;
  v_lbl jsonb := '{"new":"New","attempted":"Attempted","contacted":"Contacted","follow_up":"Follow Up","qualified":"Qualified","converted":"Converted","lost":"Lost"}';
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  select * into l from public.crm_leads where id = p_lead and owner = v_name for update;
  if not found then raise exception 'not your lead'; end if;
  v_new := l.status;

  if p_action = 'log' then
    v_kind := p->>'kind';
    if v_kind not in ('call','email','meeting','response') then raise exception 'pick call, email, meeting or response'; end if;
    v_fu := nullif(p->>'follow_up_at','')::date; v_close := coalesce((p->>'closing')::boolean, false);
    if v_fu is null and not v_close then raise exception 'commit to a follow-up date before saving'; end if;
    if coalesce((p->>'is_followup')::boolean, false) then
      update public.crm_activities set follow_up_done = true where lead_id = l.id and follow_up_at is not null and not follow_up_done;
    end if;
    select count(*) + 1 into v_num from public.crm_activities where lead_id = l.id and kind = v_kind;
    insert into public.crm_activities (lead_id, kind, num, touch, subject, outcome, note, follow_up_at, closing, by_name)
    values (l.id, v_kind, v_num, case when v_kind in ('email','call') then case when v_num = 1 then 'First Touch' else 'Follow-up' end end,
            nullif(p->>'subject',''), nullif(p->>'outcome',''), nullif(p->>'note',''), v_fu, v_close, v_name);
    if l.status = 'new' and v_kind in ('call','email') then v_new := 'attempted'; end if;
    if l.status in ('new','attempted') and (v_kind in ('response','meeting') or (v_kind = 'call' and p->>'outcome' in ('Reached — spoke with them','Meeting booked'))) then v_new := 'contacted'; end if;
    update public.crm_leads set follow_up_at = case when v_close then null else v_fu end, status = v_new, updated_at = now() where id = l.id;
  elsif p_action = 'status' then
    v_new := p->>'status';
    if v_new not in ('new','attempted','contacted','follow_up','qualified','converted','lost') then raise exception 'unknown status'; end if;
    update public.crm_leads set status = v_new, updated_at = now() where id = l.id;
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
    insert into public.crm_activities (lead_id, kind, subject, note, by_name) values (l.id, 'podcast', 'Podcast form link sent', nullif(p->>'note',''), v_name);
    update public.crm_leads set updated_at = now() where id = l.id;
  elsif p_action in ('link_sent','approved','declined','schedule','told') then
    if l.submission_id is null then raise exception 'the guest has not filled the podcast form yet'; end if;
    perform public.sales_update(l.submission_id, p_action, p->>'mode', nullif(p->>'at','')::timestamptz, p->>'link', null, p_as);
  else
    raise exception 'unknown action';
  end if;

  if v_new is distinct from l.status then
    insert into public.crm_activities (lead_id, kind, subject, outcome, by_name)
    values (l.id, 'status', 'Status changed', (v_lbl->>l.status) || ' → ' || (v_lbl->>v_new), v_name);
  end if;
  return jsonb_build_object('ok', true, 'status', v_new);
end $$;

create or replace function public.crm_sheet(p_day date, p_as text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_build_object('metrics', s.metrics, 'saved_at', s.saved_at) from public.crm_daily_sheets s where s.owner = v_name and s.day = p_day), '{}'::jsonb);
end $$;

create or replace function public.crm_sheet_save(p_day date, p_metrics jsonb, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  insert into public.crm_daily_sheets (owner, day, metrics, saved_at) values (v_name, p_day, p_metrics, now())
  on conflict (owner, day) do update set metrics = excluded.metrics, saved_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.crm_blacklist_add(p_company text, p_website text default null, p_reason text default null, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  if coalesce(trim(p_company),'') = '' then raise exception 'company name needed'; end if;
  insert into public.crm_blacklist (company, website, reason, added_by) values (trim(p_company), nullif(trim(p_website),''), nullif(trim(p_reason),''), v_name);
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.crm_data(text), public.crm_act(uuid,text,jsonb,text), public.crm_sheet(date,text),
  public.crm_sheet_save(date,jsonb,text), public.crm_blacklist_add(text,text,text,text) from anon, public;
grant execute on function public.crm_data(text), public.crm_act(uuid,text,jsonb,text), public.crm_sheet(date,text),
  public.crm_sheet_save(date,jsonb,text), public.crm_blacklist_add(text,text,text,text) to authenticated;

-- When a podcast lead reaches a salesperson, it lands on that person's CRM lead (matched by email) or a new one
create or replace function private.crm_link_episode()
returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.submissions; v_id uuid;
begin
  if new.sales_owner is null then return new; end if;
  if exists (select 1 from public.crm_leads where submission_id = new.submission_id) then
    update public.crm_leads set owner = new.sales_owner where submission_id = new.submission_id and owner <> new.sales_owner;
    return new;
  end if;
  select * into s from public.submissions where id = new.submission_id;
  if s.email is not null then
    select id into v_id from public.crm_leads
     where owner = new.sales_owner and submission_id is null and lower(s.email) in (lower(email1), lower(email2)) limit 1;
  end if;
  if v_id is not null then
    update public.crm_leads set submission_id = s.id, status = 'converted', goal = coalesce(goal, 'Podcast / Interview Guest'), updated_at = now() where id = v_id;
  else
    insert into public.crm_leads (owner, name, title, company, email1, phone1, website, status, goal, is_demo, submission_id)
    values (new.sales_owner, coalesce(s.guests->0->>'name', s.founder_name, s.business_name, 'Podcast guest'), s.guests->0->>'title',
            s.business_name, s.email, s.phone, s.website, 'converted', 'Podcast / Interview Guest', s.is_demo, s.id);
  end if;
  return new;
end $$;
create trigger podcast_episodes_crm_link after insert or update of sales_owner on public.podcast_episodes
  for each row execute function private.crm_link_episode();

-- (0013) Add Lead from My Leads
create or replace function public.crm_lead_add(p jsonb, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; v_id uuid;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  if coalesce(trim(p->>'name'),'') = '' then raise exception 'name needed'; end if;
  insert into public.crm_leads (owner, name, title, company, industry, phone1, email1, website, linkedin, source)
  values (v_name, trim(p->>'name'), nullif(trim(p->>'title'),''), nullif(trim(p->>'company'),''), nullif(trim(p->>'industry'),''),
          nullif(trim(p->>'phone'),''), nullif(lower(trim(p->>'email')),''), nullif(trim(p->>'website'),''), nullif(trim(p->>'linkedin'),''), 'self')
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;
revoke execute on function public.crm_lead_add(jsonb,text) from anon, public;
grant execute on function public.crm_lead_add(jsonb,text) to authenticated;
