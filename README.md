# Podcast Pipeline

One place to run every podcast episode from **lead → published**, starting with CanadianSME.
Editing itself stays manual; everything around it is tracked and, step by step, automated.

## The flow (12 stages)

| # | Stage | Held by | Moves on when |
|---|-------|---------|---------------|
| 1 | Lead | Sales | Lead converted |
| 2 | Converted | Sales | Meeting set, Fillout form sent |
| 3 | Form sent to guest | Sales | Fillout sync finds the form (daily 9:00 IST) |
| 4 | Form received | Backend | SK Sir raw doc, host + guest questions, Canva teleprompter made |
| 5 | Docs ready | Backend | Guest doc sent to sales |
| 6 | Guest doc with sales | Sales | Shared with the guest |
| 7 | Waiting for guest | Sales | Guest confirmed: Zoom / Studio / In-person + date |
| 8 | Recording booked | Studio | Recording link added (Drive for studio, Zoom cloud) + editor assigned |
| 9 | Editing + social posts | Editor | Version v1, v2… uploaded; Canva posts linked |
| 10 | Sales review | Sales | Approved → 11, or change notes → back to 9 |
| 11 | Ready to publish | Backend | Every platform link pasted |
| 12 | Published | — | — |

Episodes waiting 2+ days in one stage are flagged on the Overview.

## What's here

- `app/` — the admin panel (plain HTML/JS, no build step). With `app/config.js` empty it runs in **demo mode** with sample data.
- `supabase/migrations/0001_podcast_pipeline.sql` — tables, RLS (admins only for now), seed for CanadianSME.
- `supabase/functions/fillout-sync/` — pulls new Fillout submissions per brand and creates episodes (1–4 guests).

## Setup

1. Create the Supabase project `podcast-pipeline` (sk@canadiansme.ca org).
2. Run the migration (SQL editor or `supabase db push`).
3. Authentication → Users → add the admin user, then:
   `insert into public.admins (user_id) select id from auth.users where email = '<admin email>';`
4. Edge Functions → Secrets → add `FILLOUT_API_KEY`. Deploy `fillout-sync`.
5. In the panel: Settings → CanadianSME → paste the Fillout form id.
6. Daily 9:00 IST sync: enable `pg_cron` + `pg_net`, schedule `30 3 * * *` (UTC) to POST the function URL with the service key from Vault.
7. Put the project URL and publishable key in `app/config.js` and host `app/` (Netlify / Vercel / GitHub Pages).

Never commit the service role key or the Fillout key.

## Next

- Phase 1b: Claude writes the 4 docs in your exact format (after studying 10–15 past docs).
- Canva: teleprompter presentation (script in speaker notes) + social posts from one brand template per brand.
- Auto-pull Zoom cloud recordings; read guest replies from email.
- Per-team logins and dashboards (Sales, Backend, Studio, Editors).
- More brands: She & Success, Black Business, Startup Growth.
