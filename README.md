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

## Step 1 (live): Fillout → CRM

- Supabase project `podcast-pipeline` (ref `zuyqpbvfjrzgiqhngbpm`, Canada).
- `supabase/migrations/0001_fillout_submissions.sql` — `forms` (one Fillout form per brand), `submissions`, `sync_runs`, `admins`; admin-only RLS.
- `supabase/functions/fillout-sync` — copies every submission (full history on first run), keeps status/notes on re-sync. Runs daily 03:30 UTC = 9:00 IST (pg_cron) and from "Sync now".
- `app/` — the CRM screen (plain HTML/JS). Empty `config.js` = demo mode.

Forms: CanadianSME `vYKtcqmkiUus`, She & Success `qGSSGe3b5Cus`, Black Business `bJXfUQtDH3us`, AI Business `7N5DxhxiK3us`, Startup Growth `c6ZnSrrCwNus`.

Setup still needed (done by the owner, never in git):
1. Supabase → Edge Functions → Secrets → `FILLOUT_API_KEY`.
2. Supabase → Authentication → Users → add the admin user; then add them to `public.admins`.

## Next

- Phase 1b: Claude writes the 4 docs in your exact format (after studying 10–15 past docs).
- Canva: teleprompter presentation (script in speaker notes) + social posts from one brand template per brand.
- Auto-pull Zoom cloud recordings; read guest replies from email.
- Per-team logins and dashboards (Sales, Backend, Studio, Editors).
- More brands: She & Success, Black Business, Startup Growth.
