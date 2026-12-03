-- Podcast Pipeline: schema v1 (admin panel first; per-team dashboards later)

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  fillout_form_id text,
  doc_format_notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text,
  team text not null check (team in ('admin','sales','backend','studio','editor')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Stages, in order:
-- lead, converted, form_sent, form_received, docs_ready, with_sales,
-- awaiting_guest, booked, editing, review, ready, published
create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id),
  title text,
  company text,
  sales_rep_id uuid references public.team_members(id),
  editor_id uuid references public.team_members(id),
  stage text not null default 'lead' check (stage in ('lead','converted','form_sent','form_received','docs_ready','with_sales','awaiting_guest','booked','editing','review','ready','published')),
  recording_mode text check (recording_mode in ('zoom','studio','in_person')),
  recording_at timestamptz,
  notes text,
  fillout_submission_id text unique,
  stage_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  position int not null default 1 check (position between 1 and 4),
  name text not null,
  email text,
  job_title text,
  linkedin text,
  photo_url text
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  kind text not null check (kind in ('sk_raw','host','guest','teleprompter')),
  url text,
  body text,
  created_at timestamptz not null default now()
);

create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  source text not null check (source in ('drive','zoom','other')),
  url text,
  created_at timestamptz not null default now()
);

create table public.versions (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  number int not null,
  video_url text,
  note text,
  created_at timestamptz not null default now()
);

create table public.change_notes (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  version_number int,
  note text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  platform text not null,
  canva_url text,
  status text not null default 'draft' check (status in ('draft','approved','posted')),
  created_at timestamptz not null default now()
);

create table public.publish_targets (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  platform text not null,
  url text,
  published_at timestamptz,
  unique (episode_id, platform)
);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid references public.episodes(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create table public.fillout_submissions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id),
  submission_id text not null unique,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  episode_id uuid references public.episodes(id) on delete set null
);

create table public.settings (
  key text primary key,
  value jsonb not null
);

create index on public.guests(episode_id);
create index on public.documents(episode_id);
create index on public.recordings(episode_id);
create index on public.versions(episode_id);
create index on public.change_notes(episode_id);
create index on public.social_posts(episode_id);
create index on public.publish_targets(episode_id);
create index on public.activity(episode_id);
create index on public.episodes(stage);
create index on public.episodes(brand_id);
create index on public.episodes(sales_rep_id);
create index on public.episodes(editor_id);
create index on public.fillout_submissions(brand_id);
create index on public.fillout_submissions(episode_id);

-- Bump stage_changed_at when the stage moves (drives the "waiting 2+ days" flag)
create or replace function public.touch_stage() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.stage is distinct from old.stage then new.stage_changed_at := now(); end if;
  return new;
end $$;
create trigger episodes_touch_stage before update on public.episodes
for each row execute function public.touch_stage();

-- Row level security: admins only for now (team dashboards come later)
do $$
declare t text;
begin
  foreach t in array array['admins','brands','team_members','episodes','guests','documents','recordings','versions','change_notes','social_posts','publish_targets','activity','fillout_submissions','settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "admin all" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

revoke execute on function public.is_admin() from anon;

-- Seed: CanadianSME first
insert into public.brands (name, doc_format_notes) values
  ('CanadianSME', 'Format to be learned from 10-15 past SK Sir raw / host / guest docs');

insert into public.settings (key, value) values
  ('fillout_sync_time_ist', '"09:00"'),
  ('publish_platforms', '["YouTube","Spotify","Apple Podcasts","LinkedIn","Instagram","Facebook","X","Website article"]'),
  ('social_formats', '["Instagram post","Instagram story","LinkedIn post","YouTube Shorts cover"]'),
  ('stale_after_days', '2');
