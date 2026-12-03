-- Faster admin loading: light list rows (guest names/titles only, no file links) and one row of doc flags per lead.
-- security_invoker = the reader's own access rules apply (admins only), exactly like the tables.
create or replace view public.submission_rows with (security_invoker = true) as
select id, form_id, brand, category, submitted_at, business_name, founder_name, email, phone, website, province, employees,
       status, industry, employee_band, is_demo,
       coalesce((select jsonb_agg(jsonb_build_object('name', g->>'name', 'title', g->>'title'))
                 from jsonb_array_elements(case when jsonb_typeof(s.guests) = 'array' then s.guests else '[]'::jsonb end) g), '[]'::jsonb) as guests
from public.submissions s;

create or replace view public.podcast_doc_flags with (security_invoker = true) as
select submission_id,
       bool_or(kind = 'sk_main') as raw, bool_or(kind = 'host') as host, bool_or(kind = 'guest') as guest,
       bool_or(source = 'sheet') as from_sheet
from public.podcast_docs where submission_id is not null group by submission_id;

grant select on public.submission_rows, public.podcast_doc_flags to authenticated;
revoke all on public.submission_rows, public.podcast_doc_flags from anon;
