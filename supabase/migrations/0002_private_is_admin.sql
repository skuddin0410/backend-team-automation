-- Move the admin check out of the public API (Supabase security advisor 0029)
create schema if not exists private;
revoke all on schema private from anon, public;
grant usage on schema private to authenticated;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke execute on function private.is_admin() from anon, public;
grant execute on function private.is_admin() to authenticated;

drop policy "admins read admins" on public.admins;
drop policy "admins read forms" on public.forms;
drop policy "admins edit forms" on public.forms;
drop policy "admins read submissions" on public.submissions;
drop policy "admins edit submissions" on public.submissions;
drop policy "admins read sync runs" on public.sync_runs;
create policy "admins read admins" on public.admins for select to authenticated using ((select private.is_admin()));
create policy "admins read forms" on public.forms for select to authenticated using ((select private.is_admin()));
create policy "admins edit forms" on public.forms for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins read submissions" on public.submissions for select to authenticated using ((select private.is_admin()));
create policy "admins edit submissions" on public.submissions for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admins read sync runs" on public.sync_runs for select to authenticated using ((select private.is_admin()));
drop function public.is_admin();
