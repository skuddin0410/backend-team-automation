-- Every Fillout form, grouped by brand and type of form (+ hidden industry tagging)
alter table public.forms add column category text not null default 'other'
  check (category in ('podcast','email_interview','article','awards','events','contact','other'));
alter table public.forms add column responses int;
update public.forms set category = 'podcast';

alter table public.submissions add column category text not null default 'other';
update public.submissions s set category = f.category from public.forms f where f.id = s.form_id;
create index submissions_brand_cat_idx on public.submissions(brand, category, submitted_at desc);

alter table public.submissions add column industry text;
alter table public.submissions add column employee_band text;
alter table public.submissions add column tagged_at timestamptz;

create or replace function public.submission_category() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select category into new.category from public.forms where id = new.form_id;
  new.category := coalesce(new.category, 'other');
  return new;
end $$;
revoke execute on function public.submission_category() from public, anon, authenticated;
create trigger submissions_category before insert on public.submissions
for each row execute function public.submission_category();

create or replace function public.forms_refile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.brand is distinct from old.brand or new.category is distinct from old.category then
    update public.submissions set brand = new.brand, category = new.category where form_id = new.id;
  end if;
  return new;
end $$;
revoke execute on function public.forms_refile() from public, anon, authenticated;
create trigger forms_refile after update on public.forms
for each row execute function public.forms_refile();

-- Background industry tagging every 15 minutes (no-op when everything is tagged)
-- select cron.schedule('tag-industry-every-15-min', '*/15 * * * *', $$ select net.http_post(url := '<project>/functions/v1/tag-industry', headers := '{"Authorization":"Bearer <anon key>"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 150000) $$);
