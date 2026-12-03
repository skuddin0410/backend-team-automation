-- Step 2: podcast documents (SK Sir main doc, host questions, guest questions) per podcast lead
create table public.podcast_docs (
  id uuid primary key default gen_random_uuid(),
  submission_id text references public.submissions(id) on delete set null,
  guest_name text not null,
  company text,
  brand text,
  kind text not null check (kind in ('sk_main','host','guest')),
  url text,
  body text,
  source text not null default 'sheet' check (source in ('sheet','claude','edited')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index podcast_docs_sub_idx on public.podcast_docs(submission_id);
alter table public.podcast_docs enable row level security;
create policy "admins read docs" on public.podcast_docs for select to authenticated using ((select private.is_admin()));
create policy "admins edit docs" on public.podcast_docs for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins add docs" on public.podcast_docs for insert to authenticated with check ((select private.is_admin()));
