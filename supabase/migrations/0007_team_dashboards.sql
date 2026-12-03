-- Team members (sales, editors) with their own logins. Admins stay in public.admins.
create table public.team_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text not null unique,           -- matches podcast_episodes.sales_owner / editor
  role text not null check (role in ('sales','editor')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.team_members enable row level security;
create policy "admins all team" on public.team_members for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "member reads self" on public.team_members for select to authenticated
  using (user_id = (select auth.uid()));

-- Demo rows, so they can be shown with a DEMO tag and removed in one go later
alter table public.submissions add column is_demo boolean not null default false;

-- Who is calling: admin / sales / editor. Admins may "view as" a team member by name.
create or replace function private.caller(p_as text default null)
returns table(role text, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.is_admin() then
    if p_as is not null then
      return query select t.role, t.name from public.team_members t where t.name = p_as;
    else
      return query select 'admin'::text, 'Admin'::text;
    end if;
    return;
  end if;
  return query select t.role, t.name from public.team_members t
    where t.user_id = auth.uid() and t.active;
end $$;
revoke execute on function private.caller(text) from anon, public;
grant execute on function private.caller(text) to authenticated;

create or replace function public.whoami()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('role', c.role, 'name', c.name) from private.caller() c limit 1),
                  jsonb_build_object('role', 'none'));
$$;

-- SALES: only their own leads; no recording file, no editor details
create or replace function public.sales_leads(p_as text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'brand', s.brand, 'submitted_at', s.submitted_at, 'is_demo', s.is_demo,
      'business_name', s.business_name, 'founder_name', s.founder_name, 'email', s.email,
      'phone', s.phone, 'website', s.website, 'guests', s.guests,
      'stage', e.stage, 'mode', e.mode, 'recording_at', e.recording_at, 'zoom_link', e.zoom_link,
      'published_url', e.published_url, 'notes', e.notes, 'updated_at', e.updated_at,
      'docs', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'url', d.url, 'body', d.body, 'source', d.source)
                 order by d.kind), '[]'::jsonb)
               from public.podcast_docs d where d.submission_id = s.id and d.kind in ('guest','host')),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', ev.stage, 'note', ev.note, 'at', ev.created_at)
                 order by ev.created_at desc), '[]'::jsonb)
               from public.podcast_events ev where ev.submission_id = s.id
                 and coalesce(ev.stage,'') not in ('recorded','editing','in_review'))
    ) order by e.updated_at desc)
    from public.podcast_episodes e join public.submissions s on s.id = e.submission_id
    where e.sales_owner = v_name), '[]'::jsonb);
end $$;

create or replace function public.sales_update(p_id text, p_action text, p_mode text default null,
  p_at timestamptz default null, p_link text default null, p_note text default null, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; v_stage text; v_new text; v_msg text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'sales' then raise exception 'not allowed'; end if;
  select stage into v_stage from public.podcast_episodes where submission_id = p_id and sales_owner = v_name for update;
  if v_stage is null then raise exception 'not your lead'; end if;
  if p_action = 'approved' and v_stage = 'with_sales' then
    v_new := 'client_approved'; v_msg := 'Client approved — ready for podcast';
  elsif p_action = 'declined' and v_stage in ('with_sales','client_approved') then
    v_new := 'declined'; v_msg := 'Client declined';
  elsif p_action = 'schedule' and v_stage in ('client_approved','scheduled') then
    if p_mode not in ('zoom','studio','in_person') or p_at is null then raise exception 'mode and date needed'; end if;
    update public.podcast_episodes set mode = p_mode, recording_at = p_at, zoom_link = nullif(p_link,'') where submission_id = p_id;
    v_new := 'scheduled';
    v_msg := 'Podcast confirmed: ' || case p_mode when 'zoom' then 'Zoom' when 'studio' then 'in studio' else 'in person' end
             || ', ' || to_char(p_at at time zone 'America/Toronto', 'Dy Mon DD, HH12:MI AM') || ' ET';
  elsif p_action = 'note' and coalesce(p_note,'') <> '' then
    v_new := v_stage; v_msg := 'Note: ' || p_note;
  else
    raise exception 'that step is not possible now';
  end if;
  update public.podcast_episodes set stage = v_new, updated_at = now() where submission_id = p_id;
  insert into public.podcast_events(submission_id, stage, note) values (p_id, v_new, v_msg || ' (by ' || v_name || ')');
  return jsonb_build_object('stage', v_new);
end $$;

-- EDITORS: only episodes assigned to them, from recording onward
create or replace function public.editor_jobs(p_as text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'editor' then raise exception 'not allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'brand', s.brand, 'is_demo', s.is_demo, 'business_name', s.business_name,
      'founder_name', s.founder_name, 'guests', s.guests,
      'stage', e.stage, 'mode', e.mode, 'recording_at', e.recording_at, 'recording_url', e.recording_url,
      'edited_url', e.edited_url, 'review_notes', e.review_notes, 'published_url', e.published_url, 'updated_at', e.updated_at,
      'raw', (select d.body from public.podcast_docs d where d.submission_id = s.id and d.kind = 'sk_main' order by d.updated_at desc limit 1),
      'raw_url', (select d.url from public.podcast_docs d where d.submission_id = s.id and d.kind = 'sk_main' order by d.updated_at desc limit 1),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', ev.stage, 'note', ev.note, 'at', ev.created_at)
                 order by ev.created_at desc), '[]'::jsonb)
               from public.podcast_events ev where ev.submission_id = s.id and ev.stage in ('recorded','editing','in_review','published'))
    ) order by e.updated_at desc)
    from public.podcast_episodes e join public.submissions s on s.id = e.submission_id
    where e.editor = v_name and e.stage in ('recorded','editing','in_review','published')), '[]'::jsonb);
end $$;

create or replace function public.editor_update(p_id text, p_action text, p_url text default null, p_note text default null, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; v_stage text; v_new text; v_msg text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'editor' then raise exception 'not allowed'; end if;
  select stage into v_stage from public.podcast_episodes where submission_id = p_id and editor = v_name for update;
  if v_stage is null then raise exception 'not your episode'; end if;
  if p_action = 'start' and v_stage = 'recorded' then
    v_new := 'editing'; v_msg := 'Editing started';
  elsif p_action = 'submit' and v_stage = 'editing' then
    if coalesce(p_url,'') !~ '^https?://' then raise exception 'add the edited file link'; end if;
    update public.podcast_episodes set edited_url = p_url where submission_id = p_id;
    v_new := 'in_review'; v_msg := 'Edited episode uploaded for review';
  elsif p_action = 'note' and coalesce(p_note,'') <> '' then
    v_new := v_stage; v_msg := 'Note: ' || p_note;
  else
    raise exception 'that step is not possible now';
  end if;
  update public.podcast_episodes set stage = v_new, updated_at = now() where submission_id = p_id;
  insert into public.podcast_events(submission_id, stage, note) values (p_id, v_new, v_msg || ' (by ' || v_name || ')');
  return jsonb_build_object('stage', v_new);
end $$;

revoke execute on function public.whoami(), public.sales_leads(text), public.sales_update(text,text,text,timestamptz,text,text,text),
  public.editor_jobs(text), public.editor_update(text,text,text,text,text) from anon, public;
grant execute on function public.whoami(), public.sales_leads(text), public.sales_update(text,text,text,timestamptz,text,text,text),
  public.editor_jobs(text), public.editor_update(text,text,text,text,text) to authenticated;
