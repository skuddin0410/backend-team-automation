-- Demo: 5 of Sagarika's converted leads from CSME Sales, each at a different step of the podcast journey.
-- Marked is_demo; no client email or phone is copied, so nothing can reach the real people.
delete from public.podcast_docs where submission_id in (select id from public.submissions where is_demo);
delete from public.submissions where is_demo;

with l(id, name, title, company, website, at) as (values
  ('demo-sag-1', 'Marc-André Bergevin', null, 'Solutions Intelligentes Connect it', null, timestamptz '2026-12-04 08:40Z'),
  ('demo-sag-2', 'Jamie David', 'Senior Director of Marketing & Mortgages', 'Ratehub.ca', 'https://www.ratehub.ca/', timestamptz '2026-11-24 15:20Z'),
  ('demo-sag-3', 'Natalie de Jesus', null, 'VersaFile (An RKO Company)', null, timestamptz '2026-11-18 17:05Z'),
  ('demo-sag-4', 'Jennifer Bath-Yofonoff', null, 'Great West Media L.P.', null, timestamptz '2026-11-06 16:30Z'),
  ('demo-sag-5', 'Michael Shainski', 'Google Marketing Strategist', 'Wisdek Corp.', 'https://wisdek.com/', timestamptz '2026-10-27 14:10Z'))
insert into public.submissions (id, form_id, brand, category, status, submitted_at, business_name, founder_name, website, guests, is_demo)
select id, 'vYKtcqmkiUus', 'CanadianSME', 'podcast', 'reviewed', at, company, name, website,
       jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('name', name, 'title', title))), true
from l;

insert into public.podcast_episodes (submission_id, stage, sales_owner, mode, recording_at, zoom_link, recording_url, editor,
  editing_eta, edited_url, youtube_url, social_status, social_url, auto, updated_at) values
  ('demo-sag-1', 'with_sales',       'Sagarika', null, null, null, null, null, null, null, null, 'not_started', null, false, '2026-12-04 08:45Z'),
  ('demo-sag-2', 'guest_link_sent',  'Sagarika', null, null, null, null, null, null, null, null, 'not_started', null, false, '2026-11-28 16:00Z'),
  ('demo-sag-3', 'scheduled',        'Sagarika', 'studio', '2026-12-09 19:00Z', null, null, null, null, null, null, 'not_started', null, false, '2026-11-21 18:30Z'),
  ('demo-sag-4', 'editing',          'Sagarika', 'zoom', '2026-11-26 16:00Z', 'https://zoom.us/j/demo', 'https://drive.google.com/drive/folders/demo-recording', 'Faisal',
                 '2026-12-08', null, null, 'in_progress', null, false, '2026-11-27 10:00Z'),
  ('demo-sag-5', 'ready_for_client', 'Sagarika', 'studio', '2026-11-12 18:00Z', null, 'https://drive.google.com/drive/folders/demo-recording', 'Faisal',
                 '2026-11-20', 'https://drive.google.com/file/d/demo-edit', 'https://youtu.be/demo-unlisted', 'ready', 'https://www.canva.com/design/demo-social-post', false, '2026-12-03 12:00Z');

insert into public.podcast_events (submission_id, stage, note, created_at) values
  -- 1. Form filled this morning — documents made automatically, now with Sagarika
  ('demo-sag-1', 'converted', 'Converted in CSME Sales — agreed to be a podcast guest (by Sagarika)', '2026-11-04 15:00Z'),
  ('demo-sag-1', 'form_sent', 'Podcast form link sent to the guest (by Sagarika)', '2026-11-04 15:10Z'),
  ('demo-sag-1', 'new', 'Podcast form filled by the guest', '2026-12-04 08:40Z'),
  ('demo-sag-1', 'docs_ready', 'Host and guest documents created automatically', '2026-12-04 08:44Z'),
  ('demo-sag-1', 'with_sales', 'Given to Sagarika — her invitation thread found in info@', '2026-12-04 08:45Z'),
  -- 2. Guest link sent 6 days ago, no answer yet
  ('demo-sag-2', 'converted', 'Converted in CSME Sales — agreed to be a podcast guest (by Sagarika)', '2026-09-22 14:00Z'),
  ('demo-sag-2', 'form_sent', 'Podcast form link sent to the guest (by Sagarika)', '2026-09-22 14:15Z'),
  ('demo-sag-2', 'new', 'Podcast form filled by the guest', '2026-11-24 15:20Z'),
  ('demo-sag-2', 'docs_ready', 'Host and guest documents created automatically', '2026-11-24 15:24Z'),
  ('demo-sag-2', 'with_sales', 'Given to Sagarika — her invitation thread found in info@', '2026-11-24 15:25Z'),
  ('demo-sag-2', 'guest_link_sent', 'Guest link sent to the guest (by Sagarika)', '2026-11-28 16:00Z'),
  -- 3. Booked in the studio for next Wednesday
  ('demo-sag-3', 'converted', 'Converted in CSME Sales — agreed to be a podcast guest (by Sagarika)', '2026-09-15 15:00Z'),
  ('demo-sag-3', 'form_sent', 'Podcast form link sent to the guest (by Sagarika)', '2026-09-16 13:00Z'),
  ('demo-sag-3', 'new', 'Podcast form filled by the guest', '2026-11-18 17:05Z'),
  ('demo-sag-3', 'docs_ready', 'Host and guest documents created automatically', '2026-11-18 17:09Z'),
  ('demo-sag-3', 'with_sales', 'Given to Sagarika — her invitation thread found in info@', '2026-11-18 17:10Z'),
  ('demo-sag-3', 'guest_link_sent', 'Guest link sent to the guest (by Sagarika)', '2026-11-19 14:30Z'),
  ('demo-sag-3', 'client_approved', 'Guest said OK — ready to book the podcast (by Sagarika)', '2026-11-21 18:20Z'),
  ('demo-sag-3', 'scheduled', 'Podcast booked: in studio, Wed Dec 09, 02:00 PM ET (by Sagarika)', '2026-11-21 18:30Z'),
  -- 4. Recorded on Zoom, now in editing with an expected date
  ('demo-sag-4', 'converted', 'Converted in CSME Sales — agreed to be a podcast guest (by Sagarika)', '2026-09-15 16:00Z'),
  ('demo-sag-4', 'form_sent', 'Podcast form link sent to the guest (by Sagarika)', '2026-09-15 16:20Z'),
  ('demo-sag-4', 'new', 'Podcast form filled by the guest', '2026-11-06 16:30Z'),
  ('demo-sag-4', 'docs_ready', 'Host and guest documents created automatically', '2026-11-06 16:34Z'),
  ('demo-sag-4', 'with_sales', 'Given to Sagarika — her invitation thread found in info@', '2026-11-06 16:35Z'),
  ('demo-sag-4', 'guest_link_sent', 'Guest link sent to the guest (by Sagarika)', '2026-11-07 15:00Z'),
  ('demo-sag-4', 'client_approved', 'Guest said OK — ready to book the podcast (by Sagarika)', '2026-11-12 14:00Z'),
  ('demo-sag-4', 'scheduled', 'Podcast booked: Zoom, Thu Nov 26, 11:00 AM ET (by Sagarika)', '2026-11-12 14:10Z'),
  ('demo-sag-4', 'recorded', 'Recorded — file added', '2026-11-26 18:00Z'),
  ('demo-sag-4', 'editing', 'Editing started — expected ready Tue Dec 08 (by Faisal)', '2026-11-27 10:00Z'),
  -- 5. Edited, checked by admin; YouTube unlisted + social post ready — Sagarika tells the client
  ('demo-sag-5', 'converted', 'Converted in CSME Sales — agreed to be a podcast guest (by Sagarika)', '2026-09-10 16:00Z'),
  ('demo-sag-5', 'form_sent', 'Podcast form link sent to the guest (by Sagarika)', '2026-09-10 16:30Z'),
  ('demo-sag-5', 'new', 'Podcast form filled by the guest', '2026-10-27 14:10Z'),
  ('demo-sag-5', 'docs_ready', 'Host and guest documents created automatically', '2026-10-27 14:14Z'),
  ('demo-sag-5', 'with_sales', 'Given to Sagarika — her invitation thread found in info@', '2026-10-27 14:15Z'),
  ('demo-sag-5', 'guest_link_sent', 'Guest link sent to the guest (by Sagarika)', '2026-10-28 15:00Z'),
  ('demo-sag-5', 'client_approved', 'Guest said OK — ready to book the podcast (by Sagarika)', '2026-11-02 15:00Z'),
  ('demo-sag-5', 'scheduled', 'Podcast booked: in studio, Thu Nov 12, 01:00 PM ET (by Sagarika)', '2026-11-02 15:10Z'),
  ('demo-sag-5', 'recorded', 'Recorded — studio link added (by Studio)', '2026-11-12 20:00Z'),
  ('demo-sag-5', 'editing', 'Editing started — expected ready Fri Nov 20 (by Faisal)', '2026-11-13 09:00Z'),
  ('demo-sag-5', 'in_review', 'Edited episode uploaded for review (by Faisal)', '2026-11-19 12:00Z'),
  ('demo-sag-5', 'ready_for_client', 'Approved by admin — YouTube unlisted link and social post ready for the client', '2026-12-03 12:00Z');

-- Guest and host documents (no Google Doc yet: the info@ helper makes [DEMO] Google Docs within 5 minutes)
insert into public.podcast_docs (submission_id, guest_name, company, brand, kind, source, body)
select s.id, s.founder_name, s.business_name, 'CanadianSME', k.kind, 'claude',
  format(E'%s — %s, %s\n(Note: DEMO document for testing the CRM. It is not sent to anyone.)\n\nIntro\nWelcome to the CanadianSME Small Business Podcast. Today we are joined by %s from %s.\n\nSegment 1 — The story\n1. Tell us about %s and how it started.\n2. What problem were you solving for Canadian businesses?\n\nSegment 2 — Growth\n3. What has been the biggest turning point so far?\n4. How do you find and keep your customers?\n\nSegment 3 — Advice\n5. What would you tell a small business owner starting today?\n\nOutro\nThank you for joining us. Follow CanadianSME for more stories from Canadian entrepreneurs.',
    k.title, s.founder_name, s.business_name, s.founder_name, s.business_name, s.business_name)
from public.submissions s cross join (values ('guest', 'Guest questions'), ('host', 'Host questions')) k(kind, title)
where s.id like 'demo-sag-%';

-- Raw document for the editor on the episodes in editing
insert into public.podcast_docs (submission_id, guest_name, company, brand, kind, source, body)
select s.id, s.founder_name, s.business_name, 'CanadianSME', 'sk_main', 'claude',
  format(E'Raw document — %s, %s (DEMO)\n\nSuggested Title 1\nHow %s grew in Canada\n\nYouTube thumbnail text\nBUILT IN CANADA\n\nFlow: intro, story, growth, advice, outro.', s.founder_name, s.business_name, s.business_name)
from public.submissions s where s.id in ('demo-sag-4', 'demo-sag-5');
