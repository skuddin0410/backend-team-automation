-- Full podcast journey shared by sales and admin:
-- converted → form link sent → form filled → docs ready → guest link sent → guest OK → booked → recorded
-- → editing (expected date) → admin check → ready for client (YouTube unlisted + social post) → client told → published

alter table public.podcast_episodes drop constraint podcast_episodes_stage_check;
alter table public.podcast_episodes add constraint podcast_episodes_stage_check check (stage in
  ('new','docs_ready','with_sales','guest_link_sent','client_approved','scheduled','recorded','editing','in_review',
   'ready_for_client','to_publish','published','declined'));
alter table public.podcast_episodes add column editing_eta date, add column youtube_url text;

-- What a salesperson may read from a history line: production steps are shown without names, files or internal notes
create or replace function private.sales_note(p_stage text, p_note text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_stage in ('recorded','editing','in_review') and p_note ilike 'Note:%' then null
    when p_stage = 'recorded' then 'Podcast recorded'
    when p_stage = 'editing' and p_note ilike 'Changes asked%' then 'Admin asked the editor for small changes'
    when p_stage = 'editing' and p_note ilike 'Expected ready%' then regexp_replace(p_note, '\s*\(by [^)]*\)', '')
    when p_stage = 'editing' then 'Editing started' || coalesce(substring(p_note from ' — expected ready [^(]+'), '')
    when p_stage = 'in_review' then 'Edit finished — admin is checking it'
    else p_note end
$$;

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
      'editing_eta', e.editing_eta,
      'youtube_url', case when e.stage in ('ready_for_client','to_publish','published') then e.youtube_url end,
      'social_url', case when e.stage in ('ready_for_client','to_publish','published') then e.social_url end,
      'published_url', e.published_url, 'notes', e.notes, 'updated_at', e.updated_at,
      'docs', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'url', d.url, 'body', d.body, 'source', d.source)
                 order by d.kind), '[]'::jsonb)
               from public.podcast_docs d where d.submission_id = s.id and d.kind in ('guest','host')),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', x.stage, 'note', x.n, 'at', x.created_at)
                 order by x.created_at desc), '[]'::jsonb)
               from (select ev.stage, ev.created_at, private.sales_note(ev.stage, ev.note) n
                     from public.podcast_events ev where ev.submission_id = s.id) x where x.n is not null)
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
  if p_action = 'link_sent' and v_stage = 'with_sales' then
    v_new := 'guest_link_sent'; v_msg := 'Guest link sent to the guest';
  elsif p_action = 'approved' and v_stage in ('with_sales','guest_link_sent') then
    v_new := 'client_approved'; v_msg := 'Guest said OK — ready to book the podcast';
  elsif p_action = 'declined' and v_stage in ('with_sales','guest_link_sent','client_approved') then
    v_new := 'declined'; v_msg := 'Client declined';
  elsif p_action = 'schedule' and v_stage in ('client_approved','scheduled') then
    if p_mode not in ('zoom','studio','in_person') or p_at is null then raise exception 'mode and date needed'; end if;
    update public.podcast_episodes set mode = p_mode, recording_at = p_at, zoom_link = nullif(p_link,'') where submission_id = p_id;
    v_new := 'scheduled';
    v_msg := case when v_stage = 'scheduled' then 'Podcast moved: ' else 'Podcast booked: ' end
             || case p_mode when 'zoom' then 'Zoom' when 'studio' then 'in studio' else 'in person' end
             || ', ' || to_char(p_at at time zone 'America/Toronto', 'Dy Mon DD, HH12:MI AM') || ' ET';
  elsif p_action = 'told' and v_stage = 'ready_for_client' then
    v_new := 'to_publish'; v_msg := 'Client told: the podcast is ready to publish';
  elsif p_action = 'note' and coalesce(p_note,'') <> '' then
    v_new := v_stage; v_msg := 'Note: ' || p_note;
  else
    raise exception 'that step is not possible now';
  end if;
  update public.podcast_episodes set stage = v_new, updated_at = now() where submission_id = p_id;
  insert into public.podcast_events(submission_id, stage, note) values (p_id, v_new, v_msg || ' (by ' || v_name || ')');
  return jsonb_build_object('stage', v_new);
end $$;

-- Editors give an expected ready date when they start, and can move it
drop function public.editor_update(text,text,text,text,text);
create function public.editor_update(p_id text, p_action text, p_url text default null, p_note text default null,
  p_as text default null, p_eta date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; v_stage text; v_new text; v_msg text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'editor' then raise exception 'not allowed'; end if;
  select stage into v_stage from public.podcast_episodes where submission_id = p_id and editor = v_name for update;
  if v_stage is null then raise exception 'not your episode'; end if;
  if p_action = 'start' and v_stage = 'recorded' then
    if p_eta is null then raise exception 'give the expected ready date'; end if;
    update public.podcast_episodes set editing_eta = p_eta where submission_id = p_id;
    v_new := 'editing'; v_msg := 'Editing started — expected ready ' || to_char(p_eta, 'Dy Mon DD');
  elsif p_action = 'eta' and v_stage = 'editing' then
    if p_eta is null then raise exception 'give the expected ready date'; end if;
    update public.podcast_episodes set editing_eta = p_eta where submission_id = p_id;
    v_new := v_stage; v_msg := 'Expected ready date moved to ' || to_char(p_eta, 'Dy Mon DD');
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
revoke execute on function public.editor_update(text,text,text,text,text,date) from anon, public;
grant execute on function public.editor_update(text,text,text,text,text,date) to authenticated;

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
      'edited_url', e.edited_url, 'review_notes', e.review_notes, 'published_url', e.published_url,
      'editing_eta', e.editing_eta, 'updated_at', e.updated_at,
      'raw', (select d.body from public.podcast_docs d where d.submission_id = s.id and d.kind = 'sk_main' order by d.updated_at desc limit 1),
      'raw_url', (select d.url from public.podcast_docs d where d.submission_id = s.id and d.kind = 'sk_main' order by d.updated_at desc limit 1),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', ev.stage, 'note', ev.note, 'at', ev.created_at)
                 order by ev.created_at desc), '[]'::jsonb)
               from public.podcast_events ev where ev.submission_id = s.id
                 and ev.stage in ('recorded','editing','in_review','ready_for_client','to_publish','published'))
    ) order by e.updated_at desc)
    from public.podcast_episodes e join public.submissions s on s.id = e.submission_id
    where e.editor = v_name and e.stage in ('recorded','editing','in_review','ready_for_client','to_publish','published')), '[]'::jsonb);
end $$;

create or replace function public.studio_jobs(p_as text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'studio' then raise exception 'not allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'brand', s.brand, 'is_demo', s.is_demo, 'business_name', s.business_name,
      'founder_name', s.founder_name, 'guests', s.guests, 'phone', s.phone,
      'stage', e.stage, 'mode', e.mode, 'recording_at', e.recording_at, 'recording_url', e.recording_url,
      'sales_owner', e.sales_owner, 'updated_at', e.updated_at,
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', ev.stage, 'note', ev.note, 'at', ev.created_at)
                 order by ev.created_at desc), '[]'::jsonb)
               from public.podcast_events ev where ev.submission_id = s.id and ev.stage in ('scheduled','recorded'))
    ) order by e.recording_at)
    from public.podcast_episodes e join public.submissions s on s.id = e.submission_id
    where e.mode in ('studio','in_person')
      and e.stage in ('scheduled','recorded','editing','in_review','ready_for_client','to_publish','published')
      and e.recording_at > now() - interval '60 days'), '[]'::jsonb);
end $$;

-- (0011) tidy spacing in what sales sees
create or replace function private.sales_note(p_stage text, p_note text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_stage in ('recorded','editing','in_review') and p_note ilike 'Note:%' then null
    when p_stage = 'recorded' then 'Podcast recorded'
    when p_stage = 'editing' and p_note ilike 'Changes asked%' then 'Admin asked the editor for small changes'
    when p_stage = 'editing' and p_note ilike 'Expected ready%' then trim(regexp_replace(p_note, '\s*\(by [^)]*\)', ''))
    when p_stage = 'editing' then 'Editing started' || coalesce(' ' || trim(substring(p_note from '— expected ready [^(]+')), '')
    when p_stage = 'in_review' then 'Edit finished — admin is checking it'
    else p_note end
$$;
