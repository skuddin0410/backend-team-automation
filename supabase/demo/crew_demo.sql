-- More demo podcast leads (Sagarika's, names from her CSME Sales list) so the editor and studio dashboards have every case:
-- 6 recorded, waiting for Faisal · 7 sent for review · 8 changes asked, late · 9 studio booking passed, link missing · 10 studio today
delete from public.podcast_docs where submission_id in ('demo-sag-6','demo-sag-7','demo-sag-8','demo-sag-9','demo-sag-10');
delete from public.submissions where id in ('demo-sag-6','demo-sag-7','demo-sag-8','demo-sag-9','demo-sag-10');

insert into public.submissions (id, form_id, brand, category, status, submitted_at, business_name, founder_name, guests, is_demo)
select id, 'vYKtcqmkiUus', 'CanadianSME', 'podcast', 'reviewed', at, company, name, jsonb_build_array(jsonb_build_object('name', name)), true
from (values ('demo-sag-6', 'Dianne Pulham', 'Harris & Company LLP', timestamptz '2026-11-10 15:00Z'),
             ('demo-sag-7', 'Jori Levy', 'Q Wealth Partners', timestamptz '2026-11-03 15:00Z'),
             ('demo-sag-8', 'Ariane Brosseau', 'BIXI Montréal', timestamptz '2026-10-29 15:00Z'),
             ('demo-sag-9', 'Diogenes Nicacio Mota', 'Lakeland Credit Union', timestamptz '2026-11-17 15:00Z'),
             ('demo-sag-10', 'Isabelle V.', 'Lafortune', timestamptz '2026-11-19 15:00Z')) v(id, name, company, at);

insert into public.podcast_episodes (submission_id, stage, sales_owner, mode, recording_at, recording_url, editor, editing_eta, edited_url, review_notes, auto, updated_at) values
  ('demo-sag-6', 'recorded', 'Sagarika', 'studio', '2026-12-02 19:00Z', 'https://drive.google.com/drive/folders/demo-recording-6', 'Faisal', null, null, null, false, '2026-12-02 21:00Z'),
  ('demo-sag-7', 'in_review', 'Sagarika', 'zoom', '2026-11-20 16:00Z', 'https://drive.google.com/drive/folders/demo-recording-7', 'Faisal', '2026-11-28', 'https://drive.google.com/file/d/demo-edit-7', null, false, '2026-11-27 12:00Z'),
  ('demo-sag-8', 'editing', 'Sagarika', 'zoom', '2026-11-18 16:00Z', 'https://drive.google.com/drive/folders/demo-recording-8', 'Faisal', '2026-12-03', 'https://drive.google.com/file/d/demo-edit-8', 'Cut the first 2 minutes of small talk and add the CanadianSME intro card.', false, '2026-11-30 12:00Z'),
  ('demo-sag-9', 'scheduled', 'Sagarika', 'studio', '2026-12-03 19:00Z', null, null, null, null, null, false, '2026-11-25 15:00Z'),
  ('demo-sag-10', 'scheduled', 'Sagarika', 'in_person', '2026-12-04 19:00Z', null, null, null, null, null, false, '2026-11-26 15:00Z');

insert into public.podcast_events (submission_id, stage, note, created_at)
select sid, st, note, at from (values
  ('demo-sag-6','new','Podcast form filled by the guest','2026-11-10 15:00Z'),('demo-sag-6','docs_ready','Host and guest documents created automatically','2026-11-10 15:04Z'),
  ('demo-sag-6','with_sales','Given to Sagarika — her invitation thread found in info@','2026-11-10 15:05Z'),('demo-sag-6','guest_link_sent','Guest link sent to the guest (by Sagarika)','2026-11-11 14:00Z'),
  ('demo-sag-6','client_approved','Guest said OK — ready to book the podcast (by Sagarika)','2026-11-14 14:00Z'),('demo-sag-6','scheduled','Podcast booked: in studio, Wed Dec 02, 02:00 PM ET (by Sagarika)','2026-11-14 14:10Z'),
  ('demo-sag-6','recorded','Recorded — studio link added (by Studio)','2026-12-02 21:00Z'),
  ('demo-sag-7','new','Podcast form filled by the guest','2026-11-03 15:00Z'),('demo-sag-7','docs_ready','Host and guest documents created automatically','2026-11-03 15:04Z'),
  ('demo-sag-7','with_sales','Given to Sagarika — her invitation thread found in info@','2026-11-03 15:05Z'),('demo-sag-7','guest_link_sent','Guest link sent to the guest (by Sagarika)','2026-11-04 14:00Z'),
  ('demo-sag-7','client_approved','Guest said OK — ready to book the podcast (by Sagarika)','2026-11-06 14:00Z'),('demo-sag-7','scheduled','Podcast booked: Zoom, Fri Nov 20, 11:00 AM ET (by Sagarika)','2026-11-06 14:10Z'),
  ('demo-sag-7','recorded','Recorded — file added','2026-11-20 18:00Z'),('demo-sag-7','editing','Editing started — expected ready Sat Nov 28 (by Faisal)','2026-11-22 10:00Z'),
  ('demo-sag-7','in_review','Edited episode uploaded for review (by Faisal)','2026-11-27 12:00Z'),
  ('demo-sag-8','new','Podcast form filled by the guest','2026-10-29 15:00Z'),('demo-sag-8','docs_ready','Host and guest documents created automatically','2026-10-29 15:04Z'),
  ('demo-sag-8','with_sales','Given to Sagarika — her invitation thread found in info@','2026-10-29 15:05Z'),('demo-sag-8','guest_link_sent','Guest link sent to the guest (by Sagarika)','2026-10-30 14:00Z'),
  ('demo-sag-8','client_approved','Guest said OK — ready to book the podcast (by Sagarika)','2026-11-03 14:00Z'),('demo-sag-8','scheduled','Podcast booked: Zoom, Wed Nov 18, 11:00 AM ET (by Sagarika)','2026-11-03 14:10Z'),
  ('demo-sag-8','recorded','Recorded — file added','2026-11-18 18:00Z'),('demo-sag-8','editing','Editing started — expected ready Thu Nov 26 (by Faisal)','2026-11-19 10:00Z'),
  ('demo-sag-8','in_review','Edited episode uploaded for review (by Faisal)','2026-11-26 12:00Z'),
  ('demo-sag-8','editing','Changes asked: Cut the first 2 minutes of small talk and add the CanadianSME intro card.','2026-11-27 10:00Z'),
  ('demo-sag-8','editing','Expected ready date moved to Thu Dec 03 (by Faisal)','2026-11-30 12:00Z'),
  ('demo-sag-9','new','Podcast form filled by the guest','2026-11-17 15:00Z'),('demo-sag-9','docs_ready','Host and guest documents created automatically','2026-11-17 15:04Z'),
  ('demo-sag-9','with_sales','Given to Sagarika — her invitation thread found in info@','2026-11-17 15:05Z'),('demo-sag-9','guest_link_sent','Guest link sent to the guest (by Sagarika)','2026-11-18 14:00Z'),
  ('demo-sag-9','client_approved','Guest said OK — ready to book the podcast (by Sagarika)','2026-11-25 14:50Z'),('demo-sag-9','scheduled','Podcast booked: in studio, Thu Dec 03, 02:00 PM ET (by Sagarika)','2026-11-25 15:00Z'),
  ('demo-sag-10','new','Podcast form filled by the guest','2026-11-19 15:00Z'),('demo-sag-10','docs_ready','Host and guest documents created automatically','2026-11-19 15:04Z'),
  ('demo-sag-10','with_sales','Given to Sagarika — her invitation thread found in info@','2026-11-19 15:05Z'),('demo-sag-10','guest_link_sent','Guest link sent to the guest (by Sagarika)','2026-11-20 14:00Z'),
  ('demo-sag-10','client_approved','Guest said OK — ready to book the podcast (by Sagarika)','2026-11-26 14:50Z'),('demo-sag-10','scheduled','Podcast booked: in person, Fri Dec 04, 02:00 PM ET (by Sagarika)','2026-11-26 15:00Z')
) v(sid, st, note, at);

-- documents (the info@ helper turns guest/host into [DEMO] Google Docs)
insert into public.podcast_docs (submission_id, guest_name, company, brand, kind, source, body)
select s.id, s.founder_name, s.business_name, 'CanadianSME', k.kind, 'claude',
  case when k.kind = 'sk_main' then format(E'Raw document — %s, %s (DEMO)\n\nSuggested Title 1\nHow %s grew in Canada\n\nYouTube thumbnail text\nBUILT IN CANADA\n\nFlow: intro, story, growth, advice, outro.', s.founder_name, s.business_name, s.business_name)
  else format(E'%s — %s, %s\n(Note: DEMO document for testing the CRM. It is not sent to anyone.)\n\nIntro\nWelcome to the CanadianSME Small Business Podcast. Today we are joined by %s from %s.\n\nSegment 1 — The story\n1. Tell us about %s and how it started.\n2. What problem were you solving for Canadian businesses?\n\nSegment 2 — Growth\n3. What has been the biggest turning point so far?\n4. How do you find and keep your customers?\n\nSegment 3 — Advice\n5. What would you tell a small business owner starting today?\n\nOutro\nThank you for joining us.',
    case k.kind when 'guest' then 'Guest questions' else 'Host questions' end, s.founder_name, s.business_name, s.founder_name, s.business_name, s.business_name) end
from public.submissions s cross join (values ('guest'), ('host'), ('sk_main')) k(kind)
where s.id in ('demo-sag-6','demo-sag-7','demo-sag-8','demo-sag-9','demo-sag-10');

-- their CRM leads were created by the link trigger; give them the outreach history
do $$ declare r record; begin
  for r in select l.id, l.submission_id, s.submitted_at from public.crm_leads l join public.submissions s on s.id = l.submission_id
           where l.submission_id in ('demo-sag-6','demo-sag-7','demo-sag-8','demo-sag-9','demo-sag-10') loop
    update public.crm_leads set is_demo = true, assigned_at = r.submitted_at - interval '20 days' where id = r.id;
    insert into public.crm_activities (lead_id, kind, num, touch, subject, follow_up_at, follow_up_done, by_name, created_at) values
      (r.id, 'email', 1, 'First Touch', 'Exclusive Podcast Guest Invite: Earned Media Opportunity', (r.submitted_at - interval '14 days')::date, true, 'Sagarika', r.submitted_at - interval '18 days');
    insert into public.crm_activities (lead_id, kind, num, outcome, subject, by_name, created_at) values
      (r.id, 'response', 1, 'Said yes — let''s do it', 'Happy to join', 'Sagarika', r.submitted_at - interval '6 days');
    insert into public.crm_activities (lead_id, kind, subject, outcome, by_name, created_at) values
      (r.id, 'status', 'Status changed', 'Attempted → Converted', 'Sagarika', r.submitted_at - interval '6 days');
    insert into public.crm_activities (lead_id, kind, num, touch, subject, by_name, purpose, created_at) values
      (r.id, 'email', 2, 'Podcast form link', 'Next step: your podcast guest form', 'Sagarika', 'form_link', r.submitted_at - interval '5 days');
  end loop;
end $$;
