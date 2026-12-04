-- Editor and studio dashboards (same layout as the sales CRM): editors also see the guest/host docs and the
-- YouTube unlisted link once approved; the studio sees the host/guest docs for the recording.
create or replace function public.editor_jobs(p_as text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_role text; v_name text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'editor' then raise exception 'not allowed'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'brand', s.brand, 'is_demo', s.is_demo, 'business_name', s.business_name,
      'founder_name', s.founder_name, 'guests', s.guests, 'website', s.website,
      'stage', e.stage, 'mode', e.mode, 'recording_at', e.recording_at, 'recording_url', e.recording_url,
      'edited_url', e.edited_url, 'review_notes', e.review_notes, 'published_url', e.published_url,
      'youtube_url', e.youtube_url, 'social_url', e.social_url,
      'editing_eta', e.editing_eta, 'updated_at', e.updated_at,
      'raw', (select d.body from public.podcast_docs d where d.submission_id = s.id and d.kind = 'sk_main' order by d.updated_at desc limit 1),
      'raw_url', (select d.url from public.podcast_docs d where d.submission_id = s.id and d.kind = 'sk_main' order by d.updated_at desc limit 1),
      'docs', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'url', d.url) order by d.kind), '[]'::jsonb)
               from public.podcast_docs d where d.submission_id = s.id and d.kind in ('guest','host') and d.url is not null),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', ev.stage, 'note', ev.note, 'at', ev.created_at)
                 order by ev.created_at desc), '[]'::jsonb)
               from public.podcast_events ev where ev.submission_id = s.id
                 and ev.stage in ('scheduled','recorded','editing','in_review','ready_for_client','to_publish','published'))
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
      'founder_name', s.founder_name, 'guests', s.guests, 'phone', s.phone, 'website', s.website,
      'stage', e.stage, 'mode', e.mode, 'recording_at', e.recording_at, 'recording_url', e.recording_url,
      'sales_owner', e.sales_owner, 'updated_at', e.updated_at,
      'docs', (select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'url', d.url) order by d.kind), '[]'::jsonb)
               from public.podcast_docs d where d.submission_id = s.id and d.kind in ('guest','host') and d.url is not null),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('stage', ev.stage, 'note', ev.note, 'at', ev.created_at)
                 order by ev.created_at desc), '[]'::jsonb)
               from public.podcast_events ev where ev.submission_id = s.id and ev.stage in ('client_approved','scheduled','recorded','editing'))
    ) order by e.recording_at)
    from public.podcast_episodes e join public.submissions s on s.id = e.submission_id
    where e.mode in ('studio','in_person')
      and e.stage in ('scheduled','recorded','editing','in_review','ready_for_client','to_publish','published')
      and e.recording_at > now() - interval '60 days'), '[]'::jsonb);
end $$;

-- admin "Assign editor" shows to sales without the editor's name
create or replace function private.sales_note(p_stage text, p_note text)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_stage in ('recorded','editing','in_review') and p_note ilike 'Note:%' then null
    when p_stage = 'recorded' and p_note ilike 'Assigned to%' then 'Editor assigned'
    when p_stage = 'recorded' then 'Podcast recorded'
    when p_stage = 'editing' and p_note ilike 'Changes asked%' then 'Admin asked the editor for small changes'
    when p_stage = 'editing' and p_note ilike 'Expected ready%' then trim(regexp_replace(p_note, '\s*\(by [^)]*\)', ''))
    when p_stage = 'editing' then 'Editing started' || coalesce(' ' || trim(substring(p_note from '— expected ready [^(]+')), '')
    when p_stage = 'in_review' then 'Edit finished — admin is checking it'
    else p_note end
$$;
