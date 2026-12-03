-- Step 1: Fillout podcast submissions → CRM (admins only)

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function public.is_admin() from anon, public;
grant execute on function public.is_admin() to authenticated;

-- One row per Fillout form (one podcast form per brand)
create table public.forms (
  id text primary key,                -- Fillout form id
  brand text not null,
  name text not null,
  active boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

-- One row per Fillout submission
create table public.submissions (
  id text primary key,                -- Fillout submission id
  form_id text not null references public.forms(id),
  brand text not null,
  submitted_at timestamptz not null,
  business_name text,
  founder_name text,
  email text,
  phone text,
  website text,
  province text,
  employees text,
  guests jsonb not null default '[]',  -- [{name,title,phone,bio:[{url,filename}],headshot:[{url,filename}]}]
  answers jsonb not null default '[]', -- every question in form order: [{q,type,value}]
  status text not null default 'new' check (status in ('new','reviewed','not_fit')),
  notes text,
  synced_at timestamptz not null default now()
);
create index submissions_form_idx on public.submissions(form_id);
create index submissions_submitted_idx on public.submissions(submitted_at desc);
create index submissions_status_idx on public.submissions(status);

create table public.sync_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  result jsonb
);

alter table public.admins enable row level security;
alter table public.forms enable row level security;
alter table public.submissions enable row level security;
alter table public.sync_runs enable row level security;

create policy "admins read admins" on public.admins for select to authenticated using ((select public.is_admin()));
create policy "admins read forms" on public.forms for select to authenticated using ((select public.is_admin()));
create policy "admins edit forms" on public.forms for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins read submissions" on public.submissions for select to authenticated using ((select public.is_admin()));
create policy "admins edit submissions" on public.submissions for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins read sync runs" on public.sync_runs for select to authenticated using ((select public.is_admin()));

insert into public.forms (id, brand, name) values
  ('vYKtcqmkiUus', 'CanadianSME',    'Podcast Submission'),
  ('qGSSGe3b5Cus', 'She & Success',  'She & Success Podcast Submission'),
  ('bJXfUQtDH3us', 'Black Business', 'Black Business Podcast Submission'),
  ('7N5DxhxiK3us', 'AI Business',    'AI Business Podcast Submission'),
  ('c6ZnSrrCwNus', 'Startup Growth', 'Startup Growth Podcast Submission');
