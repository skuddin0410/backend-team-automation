-- Where each doc came from in Rubeena's sheet
alter table public.podcast_docs add column sheet_row int, add column series text, add column lead_by text;
create index podcast_docs_row_idx on public.podcast_docs(sheet_row);

-- One podcast journey per podcast lead (form → docs → sales → client → schedule → record → edit → review → publish)
create table public.podcast_episodes (
  submission_id text primary key references public.submissions(id) on delete cascade,
  stage text not null default 'new' check (stage in ('new','docs_ready','with_sales','client_approved','scheduled','recorded','editing','in_review','published','declined')),
  sales_owner text, mode text check (mode in ('zoom','studio','in_person')), recording_at timestamptz, zoom_link text,
  recording_url text, editor text, edited_url text, review_notes text, published_url text,
  social_status text not null default 'not_started' check (social_status in ('not_started','in_progress','ready','posted')),
  social_url text, notes text, updated_at timestamptz not null default now()
);
create table public.podcast_events (
  id bigint generated always as identity primary key,
  submission_id text not null references public.submissions(id) on delete cascade,
  stage text, note text not null, created_at timestamptz not null default now()
);
create index podcast_events_sub_idx on public.podcast_events(submission_id, created_at);
alter table public.podcast_episodes enable row level security;
alter table public.podcast_events enable row level security;
create policy "admins all episodes" on public.podcast_episodes for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins read events" on public.podcast_events for select to authenticated using ((select private.is_admin()));
create policy "admins add events" on public.podcast_events for insert to authenticated with check ((select private.is_admin()));
create policy "admins delete docs" on public.podcast_docs for delete to authenticated using ((select private.is_admin()));
alter publication supabase_realtime add table public.podcast_episodes;
