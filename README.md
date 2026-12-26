# AG DETAILING

## Local development

Install dependencies with `npm install`, copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then run `npm run dev`.

The publishable key is intended for browser use; Row Level Security protects database access. Never expose a Supabase secret/service-role key in frontend code or Git.

## Database

Run `supabase/schema.sql` in the Supabase SQL Editor. It creates customer profiles, vehicles, services, bookings, job updates, RLS policies and an atomic booking-request function. Public registrations default to the customer role. Employee/admin roles must be assigned by a trusted administrator.


## Supabase Auth production URLs

Under **Authentication → URL Configuration** in the Supabase dashboard, use these values for AG Detailing.

| Setting | Value |
| --- | --- |
| Site URL | `https://ag-detailing.vrba0009.workers.dev` |
| Redirect URLs | `https://ag-detailing.vrba0009.workers.dev/ucet` |

Keep the exact account URL on the allow list. Supabase can fall back to the Site URL if the requested redirect is missing. In **Authentication → Email Templates**, both **Reset password** and **Confirm signup** should link to `{{ .ConfirmationURL }}` so Supabase verifies the token before returning the visitor to the site.

The app uses this public origin for email links even when the request starts on a development or preview host. To deploy to a new domain, set `VITE_SITE_URL` to its public HTTPS origin at build time and update both dashboard settings. Keep the Supabase project and callback site paired.

After changing settings, request a **new** link from **Zapomenuté heslo?**. Open it in a signed-out browser and check that **Nové heslo** appears. A valid link should survive a refresh of the form. After saving, verify sign-in with the new password. Reusing the email link should offer another request.

See [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and [email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
