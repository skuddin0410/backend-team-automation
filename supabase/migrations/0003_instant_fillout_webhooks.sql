-- Instant delivery: Fillout webhooks → fillout-webhook function, plus live updates in the CRM
create table public.app_secrets (key text primary key, value text not null);
alter table public.app_secrets enable row level security;  -- no policies: service role only
revoke all on public.app_secrets from anon, authenticated;
insert into public.app_secrets (key, value) values ('fillout_webhook_token', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

alter table public.forms add column webhook_id text;

alter publication supabase_realtime add table public.submissions;
