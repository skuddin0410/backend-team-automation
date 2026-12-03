-- New podcast forms run on their own: documents by Claude, salesperson found from the info@ mailbox,
-- lead lands on that salesperson's dashboard. Plus a Studio login for in-studio recordings.

-- 1. Studio is a team role too
alter table public.team_members drop constraint team_members_role_check;
alter table public.team_members add constraint team_members_role_check check (role in ('sales','editor','studio'));

-- 2. Which mailbox belongs to which salesperson (sender of the invitation thread, cc info@)
create table public.sales_mailboxes (email text primary key, name text not null);
alter table public.sales_mailboxes enable row level security;
create policy "admins all mailboxes" on public.sales_mailboxes for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
insert into public.sales_mailboxes (email, name) values
  ('sag@canadiansme.ca','Sagarika'), ('sagarika@canadiansme.ca','Sagarika'), ('sadiya@canadiansme.ca','Sadiya'),
  ('rubeena@canadiansme.ca','Rubeena'), ('nina@canadiansme.ca','Nina'), ('raoof@canadiansme.ca','Raoof'),
  ('amanda@canadiansme.ca','Amanda'), ('nishat@canadiansme.ca','Nishat'), ('ashraf@canadiansme.ca','Ashraf'), ('varma@canadiansme.ca','Varma');

-- 3. Episode: started automatically? where the owner came from, the client's thread
alter table public.podcast_episodes
  add column auto boolean not null default false,
  add column owner_source text,            -- 'gmail' | 'admin'
  add column thread_id text,               -- Gmail thread in info@ (client's invitation thread)
  add column owner_checked_at timestamptz; -- last time the mailbox was searched

-- 4. Settings (switches the admin can flip)
create table public.app_settings (key text primary key, value jsonb not null);
alter table public.app_settings enable row level security;
create policy "admins all settings" on public.app_settings for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
insert into public.app_settings values ('auto_docs', 'true'::jsonb);

-- 5. A new (real) podcast form starts its journey by itself
create or replace function private.podcast_autostart() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- only forms submitted in the last 3 days (a catch-up import of an old form must not start journeys)
  if new.category = 'podcast' and not new.is_demo and new.submitted_at > now() - interval '3 days' then
    insert into public.podcast_episodes (submission_id, stage, auto) values (new.id, 'new', true)
    on conflict (submission_id) do nothing;
    insert into public.podcast_events (submission_id, stage, note) values (new.id, 'new', 'Podcast form received');
  end if;
  return new;
end $$;
create trigger submissions_podcast_autostart after insert on public.submissions
  for each row execute function private.podcast_autostart();

-- 6. STUDIO: in-studio / in-person recordings only; adds the recording link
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
    where e.mode in ('studio','in_person') and e.stage in ('scheduled','recorded','editing','in_review','published')
      and e.recording_at > now() - interval '60 days'), '[]'::jsonb);
end $$;

create or replace function public.studio_update(p_id text, p_action text, p_url text default null, p_note text default null, p_as text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text; v_name text; v_stage text; v_mode text; v_new text; v_msg text;
begin
  select c.role, c.name into v_role, v_name from private.caller(p_as) c;
  if v_role is distinct from 'studio' then raise exception 'not allowed'; end if;
  select stage, mode into v_stage, v_mode from public.podcast_episodes where submission_id = p_id for update;
  if v_stage is null or v_mode not in ('studio','in_person') then raise exception 'not a studio recording'; end if;
  if p_action = 'recorded' and v_stage in ('scheduled','recorded') then
    if coalesce(p_url,'') !~ '^https?://' then raise exception 'add the recording link'; end if;
    update public.podcast_episodes set recording_url = p_url where submission_id = p_id;
    v_new := 'recorded'; v_msg := case when v_stage = 'recorded' then 'Recording link updated' else 'Recorded in studio — file added' end;
  elsif p_action = 'note' and coalesce(p_note,'') <> '' then
    v_new := v_stage; v_msg := 'Note: ' || p_note;
  else
    raise exception 'that step is not possible now';
  end if;
  update public.podcast_episodes set stage = v_new, updated_at = now() where submission_id = p_id;
  insert into public.podcast_events(submission_id, stage, note) values (p_id, v_new, v_msg || ' (by ' || v_name || ')');
  return jsonb_build_object('stage', v_new);
end $$;

revoke execute on function public.studio_jobs(text), public.studio_update(text,text,text,text,text) from anon, public;
grant execute on function public.studio_jobs(text), public.studio_update(text,text,text,text,text) to authenticated;

-- 7. Apps Script in info@ talks to the CRM with its own token
insert into public.app_secrets (key, value) values ('info_mailbox_token', encode(extensions.gen_random_bytes(32), 'hex'))
  on conflict (key) do nothing;
