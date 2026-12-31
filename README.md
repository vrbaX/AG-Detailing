# AG DETAILING

This is a Czech **demo**. It uses a real Supabase project. Use a dedicated test inbox you control, a unique password and fictitious names, vehicle and booking details. A submission creates a database row. There is no actual appointment, payment or callback. Do not use the example contacts to communicate with testers.

## Local development

Install dependencies with `npm install`, copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then run `npm run dev`.

The publishable key is intended for browser use; Row Level Security protects database access. Never expose a Supabase secret/service-role key in frontend code or Git.

## Database

For a new project run the following files **in order** before exposing the app. Each step runs once. The historical admin workflow and status alignment are already part of the bootstrap. This repository’s older migrations share version prefixes, so do not simply replay the directory.

1. `supabase/schema.sql`
2. `supabase/migrations/20261114_admin_reschedule_booking.sql`
3. `supabase/migrations/20261226_guest_bookings.sql`
4. `supabase/migrations/20261227_staff_reservation_calendar.sql`
5. `supabase/migrations/20261227132343_employee_role_handover.sql`
6. `supabase/migrations/20261229114929_secure_account_access.sql`
7. `supabase/migrations/20261230180000_company_inquiries.sql`
8. `supabase/migrations/20261231170000_booking_requests.sql`

For an existing installation with the calendar and role handover, apply only steps 6, 7 and 8, in this order, if absent. The site works without step 8, but hides customer requests, staff messages and returning a job until it is applied. Commit the frontend with its explicit booking column lists alongside this update. Do not rerun the bootstrap or older migrations against a migrated project. Keep `ag_staff_private`, `ag_calendar_private` and `ag_guest_private` outside the Data API's exposed schemas.

Run `node --test` and `npm run build`. Run each SQL file in `supabase/tests` with `psql -v ON_ERROR_STOP=1 -f <path>` only on a disposable migrated Supabase database. The test transactions roll back.

### Guest reservations

All public booking links lead to `/rezervace`. The web form submits the name, phone, requested local date and time, and selected work to `request_guest_booking`. Email, vehicle details and notes are optional. No login, new profile or saved vehicle is required. The server interprets time in Europe/Prague and applies the service duration, buffer and calendar conflict check. Staff receive a pending test request. Do not contact the numbers entered into the demo. Customers manage their garage and filter jobs at `/ucet`.

Account links open the same reservation page with `ucet=1`. The current tab carries the selected garage vehicle in history state. Rebooking also selects the matching catalog service. The page loads the signed-in user's vehicles, then calls `request_booking` with the vehicle and service IDs, Prague start time, and an itemized note including the callback number. The database verifies ownership. If the session expires, the customer must sign back in or explicitly choose guest booking. Guest bookings do not appear in account history.

Keep the catalog names in sync with the service titles in `src/lib/calculator.js`. All services use the same base estimate from the calculator. Each condition sets the small-car price, the increase per size through SUV, and a separate van price. Each selected item in `src/lib/reservation.js` adds its example flat fee in Kč once, including when selected via a package. Zero means included. Verify these amounts with the shop before quoting customers. The total is an estimate in the request note. Catalog durations and final price confirmation stay unchanged. Replace the labeled examples in `src/contact.js` with verified contact details before accepting live calls.

### Shared reservation calendar

The calendar exposes only appointment times, status and catalog service names to verified employees and administrators. It uses Europe/Prague civil dates and does not change the existing booking access policies or grant access to customers’ contact details. Existing job controls remain separate from the calendar.

## Security settings

Use only an `sb_publishable_` browser key. Keep Confirm Email enabled and anonymous sign-ins disabled. Configure the provider's password minimum to match the 15-character signup/reset form. Review [password protection](https://supabase.com/docs/guides/auth/password-security), [rate limits](https://supabase.com/docs/guides/auth/rate-limits) and secure password changes in the dashboard. Require MFA for staff before handling customer records. Grant staff roles only after independently checking the person and their verified address.

Sessions use per-tab storage. The UI signs out after 30 minutes idle. Private app queries require an active Supabase session for the same verified, non-banned user, less than 12 hours old. This database limit does not change Supabase Auth's own token lifetimes. The reset form has a separate session lasting up to 10 minutes in the tab. After a password change the app requests global sign-out. Signup confirmation requires a separate password login.

Deploy the complete Vite `dist` directory, including `_headers` and `third-party-notices.txt`. Verify that the host serves the CSP, frame and referrer headers on all three routes. Update the notices from the exact installed license files when dependencies change. The local artwork is documented in [ASSETS.md](ASSETS.md).

## Branch previews

Cloudflare builds every pushed branch. `main` deploys to the live site with `wrangler deploy`. Other branches get their own public address with `wrangler preview`, linked from the Cloudflare check on the commit or pull request. Both use `wrangler.jsonc`.

A preview with Supabase variables uses the **same database as the live demo**. Use test data only. Links in emails still open the live site.

## Supabase Auth callback URLs

Under **Authentication → URL Configuration** in the Supabase dashboard, use these values for AG Detailing.

| Setting | Value |
| --- | --- |
| Site URL | `https://ag-detailing.vrba0009.workers.dev` |
| Redirect URLs | `https://ag-detailing.vrba0009.workers.dev/ucet` |

Keep the exact account URL on the allow list. Supabase can fall back to the Site URL if the requested redirect is missing. In **Authentication → Email Templates**, both **Reset password** and **Confirm signup** should link to `{{ .ConfirmationURL }}` so Supabase verifies the token before returning the visitor to the site.

The app uses this public origin for email links even when the request starts on a development or preview host. To deploy to a new domain, set `VITE_SITE_URL` to its public HTTPS origin at build time and update both dashboard settings. Keep the Supabase project and callback site paired.

After changing settings, request a **new** link from **Zapomenuté heslo?**. Open it in a signed-out browser and check that **Nové heslo** appears. A valid link should survive a refresh of the form. After saving, verify sign-in with the new password. Reusing the email link should offer another request.

See [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and [email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
