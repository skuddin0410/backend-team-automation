-- Demo CRM for Sagarika: leads copied from her CSME Sales list (name + company only, no phone/email),
-- one or more at every status, and the 5 podcast demo leads continuing after "Converted".
delete from public.crm_leads where is_demo;
delete from public.crm_blacklist where is_demo;
delete from public.podcast_events where submission_id like 'demo-sag-%' and stage in ('converted','form_sent');

create or replace function pg_temp.lead(p_name text, p_company text, p_status text, p_assigned timestamptz, p_fu date,
  p_title text default null, p_industry text default null, p_web text default null, p_src text default null,
  p_goal text default null, p_sub text default null, p_prio text default 'medium')
returns uuid language sql as $$
  insert into public.crm_leads (owner, name, company, status, assigned_at, follow_up_at, title, industry, website, source, goal, submission_id, priority, is_demo, updated_at)
  values ('Sagarika', p_name, p_company, p_status, p_assigned, p_fu, p_title, p_industry, p_web, p_src, p_goal, p_sub, p_prio, true, p_assigned)
  returning id $$;
create or replace function pg_temp.act(p_lead uuid, p_kind text, p_num int, p_touch text, p_subject text, p_outcome text,
  p_fu date, p_done boolean, p_at timestamptz)
returns void language sql as $$
  insert into public.crm_activities (lead_id, kind, num, touch, subject, outcome, follow_up_at, follow_up_done, by_name, created_at)
  values (p_lead, p_kind, p_num, p_touch, p_subject, p_outcome, p_fu, p_done, 'Sagarika', p_at) $$;

do $$
declare id uuid; inv text := 'Exclusive Podcast Guest Invite: Earned Media Opportunity';
begin
  -- NEW (from intel, nothing done yet)
  perform pg_temp.lead('Helio Pereira', 'Regroove - Cloud Migration and IT Solutions', 'new', '2026-11-04 15:00Z', null, null, 'IT Services', null, 'intel');
  perform pg_temp.lead('Scott Hayward', 'Sovereign Lynk Inc.', 'new', '2026-11-04 15:00Z', null, null, 'Technology', null, 'intel');
  perform pg_temp.lead('Ihab El-Waly', 'EagleWebz', 'new', '2026-11-04 15:00Z', null, null, 'Web Design', null, 'intel');
  perform pg_temp.lead('Sathish Surendran', 'SolveXera', 'new', '2026-11-04 15:00Z', null, null, 'Software Development', null, 'intel');

  -- ATTEMPTED (first email sent, follow-up overdue)
  id := pg_temp.lead('Grant Caldwell', 'Macro', 'attempted', '2026-09-04 14:00Z', '2026-09-14', null, 'Marketing Services');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-14', false, '2026-09-10 16:10Z');
  id := pg_temp.lead('Ella Cummings', 'Grand Touring Automobiles', 'attempted', '2026-09-04 14:00Z', '2026-09-14', null, 'Automotive');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-14', false, '2026-09-10 16:20Z');
  id := pg_temp.lead('Hassan Farasat, MBA', 'Greystone College', 'attempted', '2026-09-04 14:00Z', '2026-09-21', null, 'Education');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-14', true, '2026-09-10 16:30Z');
  perform pg_temp.act(id, 'call', 1, 'First Touch', null, 'No answer', '2026-09-21', false, '2026-09-14 18:05Z');
  id := pg_temp.lead('Kristen White', 'm5 the agency', 'attempted', '2026-09-04 14:00Z', '2026-09-14', null, 'Advertising');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-14', false, '2026-09-10 16:40Z');
  id := pg_temp.lead('Alyssa Arone', 'Devry Smith Frank LLP', 'attempted', '2026-09-11 14:00Z', '2026-09-22', null, 'Law Practice');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-22', false, '2026-09-15 15:00Z');
  perform pg_temp.act(id, 'call', 1, 'First Touch', null, 'Left voicemail', '2026-09-22', false, '2026-09-15 15:30Z');

  -- CONTACTED (they replied)
  id := pg_temp.lead('Sanoja Weesinghe', 'MediaNV', 'contacted', '2026-10-20 14:00Z', '2026-11-02', null, 'Media Production', null, 'intel');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-10-27', true, '2026-10-22 15:00Z');
  perform pg_temp.act(id, 'response', 1, null, 'Interested — asked for dates', null, '2026-11-02', false, '2026-10-27 17:40Z');

  -- FOLLOW UP
  id := pg_temp.lead('Julie Yu', 'Sailun Tire Americas', 'follow_up', '2026-09-11 14:00Z', '2026-12-07', null, 'Manufacturing');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-22', true, '2026-09-15 15:10Z');
  perform pg_temp.act(id, 'email', 2, 'Follow-up', 'Following up on the podcast invite', null, '2026-12-07', false, '2026-09-22 15:10Z');

  -- QUALIFIED
  id := pg_temp.lead('Jaren Scott', 'Vanguard Canada', 'qualified', '2026-10-06 14:00Z', '2026-10-14', null, 'Financial Services', null, null, 'Podcast / Interview Guest', null, 'high');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-10-10', true, '2026-10-07 15:00Z');
  perform pg_temp.act(id, 'call', 1, 'First Touch', null, 'Reached — spoke with them', '2026-10-14', false, '2026-10-10 17:00Z');
  id := pg_temp.lead('Julia Clements', 'Wealth One Bank of Canada', 'qualified', '2026-10-06 14:00Z', '2026-10-14', null, 'Banking', null, null, 'Podcast / Interview Guest');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-10-14', false, '2026-10-07 15:20Z');
  perform pg_temp.act(id, 'response', 1, null, 'Checking with their PR team', null, '2026-10-14', false, '2026-10-09 13:00Z');
  id := pg_temp.lead('Silvia Bitchkei', 'Stratos Cyber Inc.', 'qualified', '2026-10-08 14:00Z', '2026-10-15', null, 'Cybersecurity');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-10-15', false, '2026-10-09 15:00Z');
  perform pg_temp.act(id, 'meeting', 1, null, 'Intro call booked', 'Meeting booked', '2026-10-15', false, '2026-10-12 16:00Z');

  -- LOST
  id := pg_temp.lead('Geoff Evans', 'PPI', 'lost', '2026-09-28 14:00Z', null, null, 'Insurance');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-10-05', true, '2026-09-29 15:00Z');
  perform pg_temp.act(id, 'call', 1, 'First Touch', null, 'Not interested', null, false, '2026-10-05 16:00Z');
  id := pg_temp.lead('Lesley Parrott', 'Avalon Holographics', 'lost', '2026-10-14 14:00Z', null, null, 'Technology');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-10-24', true, '2026-10-15 15:00Z');
  perform pg_temp.act(id, 'response', 1, null, 'Not a fit this year', null, null, false, '2026-10-24 14:00Z');

  -- CONVERTED, podcast form link still to send
  id := pg_temp.lead('Hannah Claire Smith', 'Trampoline', 'converted', '2026-11-20 14:00Z', '2026-12-05', null, 'Branding', null, null, 'Podcast / Interview Guest');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-11-27', true, '2026-11-21 15:00Z');
  perform pg_temp.act(id, 'response', 1, null, 'Yes — happy to join the podcast', null, '2026-12-05', false, '2026-12-03 16:00Z');
  -- CONVERTED, form link sent, waiting for the guest to fill it
  id := pg_temp.lead('Annette Chimera', 'Starshot Ventures', 'converted', '2026-11-10 14:00Z', '2026-12-04', null, 'Venture Capital', null, null, 'Podcast / Interview Guest');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-11-17', true, '2026-11-11 15:00Z');
  perform pg_temp.act(id, 'call', 1, 'First Touch', null, 'Reached — spoke with them', '2026-12-04', false, '2026-11-17 17:00Z');
  insert into public.crm_activities (lead_id, kind, subject, by_name, created_at) values (id, 'podcast', 'Podcast form link sent', 'Sagarika', '2026-11-27 15:30Z');

  -- CONVERTED + podcast journey (the 5 podcast demo leads)
  id := pg_temp.lead('Marc-André Bergevin', 'Solutions Intelligentes Connect it', 'converted', '2026-10-28 14:00Z', null, null, 'IT Services', null, 'intel', 'Podcast / Interview Guest', 'demo-sag-1');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-11-03', true, '2026-10-30 15:00Z');
  perform pg_temp.act(id, 'response', 1, null, 'Yes — send the form', null, null, false, '2026-11-03 18:00Z');
  insert into public.crm_activities (lead_id, kind, subject, outcome, by_name, created_at) values (id, 'status', 'Status changed', 'Contacted → Converted', 'Sagarika', '2026-11-04 15:00Z'),
    (id, 'podcast', 'Podcast form link sent', null, 'Sagarika', '2026-11-04 15:10Z');

  id := pg_temp.lead('Jamie David', 'Ratehub.ca', 'converted', '2026-09-10 14:00Z', null, 'Senior Director of Marketing & Senior Director of Mortgages', 'Financial Services', 'https://www.ratehub.ca/', null, 'Podcast / Interview Guest', 'demo-sag-2');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-14', true, '2026-09-10 18:48Z');
  perform pg_temp.act(id, 'email', 2, 'Follow-up', null, null, '2026-09-21', true, '2026-09-14 20:56Z');
  insert into public.crm_activities (lead_id, kind, subject, outcome, by_name, created_at) values (id, 'status', 'Status changed', 'Attempted → Converted', 'Sagarika', '2026-09-22 14:00Z'),
    (id, 'podcast', 'Podcast form link sent', null, 'Sagarika', '2026-09-22 14:15Z');

  id := pg_temp.lead('Natalie de Jesus', 'VersaFile (An RKO Company)', 'converted', '2026-09-08 14:00Z', null, null, 'Information Services', null, null, 'Podcast / Interview Guest', 'demo-sag-3');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-15', true, '2026-09-09 15:00Z');
  perform pg_temp.act(id, 'call', 1, 'First Touch', null, 'Reached — spoke with them', null, true, '2026-09-15 14:30Z');
  insert into public.crm_activities (lead_id, kind, subject, outcome, by_name, created_at) values (id, 'status', 'Status changed', 'Contacted → Converted', 'Sagarika', '2026-09-15 15:00Z'),
    (id, 'podcast', 'Podcast form link sent', null, 'Sagarika', '2026-09-16 13:00Z');

  id := pg_temp.lead('Jennifer Bath-Yofonoff', 'Great West Media L.P.', 'converted', '2026-09-08 14:00Z', null, null, 'Newspaper Publishing', null, null, 'Podcast / Interview Guest', 'demo-sag-4');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-15', true, '2026-09-09 15:30Z');
  perform pg_temp.act(id, 'response', 1, null, 'Interested — would love to join', null, null, true, '2026-09-15 15:40Z');
  insert into public.crm_activities (lead_id, kind, subject, outcome, by_name, created_at) values (id, 'status', 'Status changed', 'Contacted → Converted', 'Sagarika', '2026-09-15 16:00Z'),
    (id, 'podcast', 'Podcast form link sent', null, 'Sagarika', '2026-09-15 16:20Z');

  id := pg_temp.lead('Michael Shainski', 'Wisdek Corp.', 'converted', '2026-09-04 14:00Z', null, 'Google Marketing Strategist', 'Software Development', 'https://wisdek.com/', null, 'Podcast / Interview Guest', 'demo-sag-5');
  perform pg_temp.act(id, 'email', 1, 'First Touch', inv, null, '2026-09-14', true, '2026-09-09 21:02Z');
  insert into public.crm_activities (lead_id, kind, subject, outcome, by_name, created_at) values (id, 'status', 'Status changed', 'Attempted → Converted', 'Sagarika', '2026-09-10 16:00Z'),
    (id, 'podcast', 'Podcast form link sent', null, 'Sagarika', '2026-09-10 16:30Z');
end $$;

-- Blacklisted companies (first rows of the CSME Sales list)
insert into public.crm_blacklist (company, website, added_by, is_demo, created_at)
select c, w, 'Manager', true, '2026-10-12 14:00Z' from (values
  ('Adxg','https://adxg.com/'),('Airdberlis','https://airdberlis.com/'),('Alignedhq','https://alignedhq.ai/'),('Amcgroup','https://amcgroup.ca/'),
  ('Aspiration','https://aspiration.marketing/'),('Bcib','https://bcib.ca/'),('Bdc','https://bdc.ca/'),('Binatech','https://binatech.com/'),
  ('Bridgerecruiters','https://bridgerecruiters.com/'),('Britec','https://britec.com/'),('Canadian Centre for Diversity and Inclusion','http://www.ccdi.ca/'),
  ('Casacom','https://casacom.ca/')) v(c, w);

-- Real podcast leads already with a salesperson get their CRM lead too (fires the link trigger)
update public.podcast_episodes e set sales_owner = sales_owner
 where sales_owner is not null and not exists (select 1 from public.crm_leads l where l.submission_id = e.submission_id);
