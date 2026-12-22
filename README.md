# RPSL website

The public website and portals for RPSL, a maritime recruitment company:

- **Public site:** services, vessel vacancies (live from Supabase), fleet and
  the Bhavna assistant chatbot.
- **Candidate portal** (`#/login`): registration, applications and documents.
- **Recruitment admin dashboard** (`#/login`, staff roles).
- **Employee portal** (`#/employee/login`): punch in/out, attendance, leave and
  correction requests.
- **HR workspace** (`#/admin/hr`): employees, attendance, leave, payroll export,
  announcements and office settings.

Built with React 19 and Vite; Supabase provides authentication, the database
(with row-level security), file storage and Edge Functions.

## Production checklist

- [ ] All Supabase migrations in `supabase/migrations` applied in order.
- [ ] Edge Functions deployed (`invite-employee`, `rpsl-chat`) and their
      secrets set (`ALLOWED_ORIGINS` = the live domain).
- [ ] Supabase Auth → URL Configuration: site URL and redirect URLs set to the
      live domain (including `?invite=1` and `?reset=1`).
- [ ] `VITE_SITE_URL` set for the production build (canonical URL, sitemap).
- [ ] HTTPS enabled on the domain.
- [ ] First admin and HR users provisioned.

## Run locally

```sh
npm ci
npm run dev
```

## Recruitment portal backend

The admin portal uses Supabase Auth, Postgres, and a private Storage bucket.
Without project configuration, secure sign-in is disabled and the admin preview
uses sample records only. Do not enter real candidate information in preview
mode.

1. Create a Supabase project and open its SQL Editor.
2. Run [`supabase/migrations/20261211000000_initial_rms.sql`](./supabase/migrations/20261211000000_initial_rms.sql).
   It creates the RMS tables, database role checks, row-level security policies,
   and a private, file-type/size-limited candidate storage bucket.
3. Run [`supabase/migrations/20261211010000_candidate_workspace.sql`](./supabase/migrations/20261211010000_candidate_workspace.sql).
   It enables candidates to update only their own profile through a restricted
   database function and read their own application status without exposing
   internal remarks or staff assignments.
4. In Supabase Authentication settings, set the site URL to the primary
   production frontend URL. Add the deployed domain and
   `http://localhost:5173/**` to the allowed redirect URLs. If you also use
   GitHub Pages, add `https://prajwalpawshe.github.io/RPSL/**`.
5. Create or invite an administrator account in Supabase Auth, then promote it using the
   SQL Editor (replace the email):

   ```sql
   update public.profiles
   set role = 'super_admin'
   where email = 'admin@your-company.example';

   delete from public.candidates
   where profile_id = (
     select id from auth.users where email = 'admin@your-company.example'
   );
   ```

   Admin accounts must be provisioned by a trusted administrator; public
   candidate registration cannot select or assign an administrative role.
   There is no built-in/default admin password. Let Supabase send an invite or
   password-reset link; never hard-code or share an administrator password.
6. Copy `.env.example` to `.env.local` and set the project URL and publishable
   (anon) key for local development. Never put a Supabase service-role key in
   frontend code or a `VITE_` variable.
7. Add the repository Actions secrets `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` so GitHub Pages builds the connected frontend.

After candidate sign-in, the portal shows their profile, profile completion,
and application statuses. Candidate profile edits and application lookup are
restricted to the signed-in candidate by the second migration.

The frontend publishable key is not an authorization boundary: all access to
candidate data and private files must continue to be enforced by database and
Storage policies. The migration deliberately prevents candidate accounts from
assigning themselves staff roles, writing verification decisions, or accessing
other candidates' private files.

### Employee attendance and HR portal

Office employees punch in/out, view their attendance calendar and apply for
leave at `#/employee/login` (the **Employee login** button in the site header).
HR and company admins use the **HR** tab on the same page, which opens the HR
workspace at `#/admin/hr`. The same HR screens also appear as an **HR** group in
the recruitment admin dashboard for HR/admin roles.

Setup, after steps 1–3 above:

1. Run, in order,
   [`20261211020000_employee_portal.sql`](./supabase/migrations/20261211020000_employee_portal.sql) and
   [`20261222000000_employee_attendance_hr.sql`](./supabase/migrations/20261222000000_employee_attendance_hr.sql),
   [`20261223000000_employee_portal_phase2.sql`](./supabase/migrations/20261223000000_employee_portal_phase2.sql), then
   [`20261224000000_hr_access_and_sms.sql`](./supabase/migrations/20261224000000_hr_access_and_sms.sql).
   The second migration also stops the `employee` role from reading candidate
   records, and removes HR's direct write access to attendance and leave tables
   so every change goes through audited database functions. The third adds
   attendance correction requests, in-app notifications, leave documents (a
   private `employee-private` storage bucket) and the world clock setting. The
   fourth lets administrators (`super_admin`, `admin`, `company_admin`) grant
   or remove HR access, and adds an `employee_messages` log for SMS/WhatsApp.
2. Deploy the invitation function. It is the only code that uses the
   service-role key, and it runs on Supabase, never in the browser:

   ```sh
   supabase secrets set ALLOWED_ORIGINS=https://your-production-domain --project-ref your-project-ref
   supabase functions deploy invite-employee --project-ref your-project-ref
   ```

   `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are
   provided to Edge Functions by Supabase automatically.

   **Optional: SMS / WhatsApp with Twilio.** Add these as Edge Function secrets
   (Supabase Dashboard → Edge Functions → Secrets, or `supabase secrets set`).
   Never put them in `.env`, the frontend or Git:

   | Secret | Value |
   | --- | --- |
   | `TWILIO_ACCOUNT_SID` | Account SID from the Twilio console |
   | `TWILIO_AUTH_TOKEN` | Auth token from the Twilio console |
   | `TWILIO_SMS_FROM` *or* `TWILIO_MESSAGING_SERVICE_SID` | A Twilio SMS number (`+1…`) or a Messaging Service SID (`MG…`) |
   | `TWILIO_WHATSAPP_FROM` | Optional. Your WhatsApp sender, e.g. `+14155238886` for the sandbox |

   With these set, **Add employee** can send a welcome SMS/WhatsApp with the
   sign-in steps, and each employee row gets a **Message** button for a sign-in
   reminder. Messages never contain passwords, are limited to 3 per employee per
   hour, and are logged in `employee_messages`. Indian numbers need DLT
   registration for SMS; WhatsApp outside a 24-hour reply window needs an
   approved template (or the Twilio sandbox for testing). Without the secrets,
   invitations still work by email and the SMS options are hidden.
3. Make sure the allowed redirect URLs from step 4 cover `?invite=1` and
   `?reset=1` on every deployed domain.
4. Give the first HR user access (replace the email). Use an existing staff
   account, or invite one in Supabase Auth first:

   ```sql
   update public.profiles set role = 'hr_admin'
   where email = 'hr@your-company.example';
   ```

   HR roles are `super_admin`, `admin`, `company_admin`, `hr_admin` and
   `hr_manager`. To let an HR user punch attendance too, add them as an employee
   from **HR → Employees**; their HR role is kept.
5. In **HR → Office Settings**, confirm the timezone, office hours, late grace,
   break deduction, half-day threshold and weekly offs, and add departments,
   leave types and holidays.

Employees are added only from **HR → Employees → Add employee**, which emails
an invitation. Administrators can choose **HR** access in the same dialog to
add an HR manager or HR admin, or change it later in **Edit**. There is no employee self-registration. Punch times are taken
from the database clock, not the employee's device. A missing punch-out is
flagged for HR, and corrections require a reason and keep the original values.

Employees can also request an attendance correction (for a missed or wrong
punch), attach a supporting document to a leave request, and see HR
announcements and a world clock on their dashboard. A bell in the top bar
shows notifications for leave decisions, correction decisions, new
announcements and, for HR, new requests. Notifications are in-app only; email
delivery is not set up yet.

The **Payroll** screen exports monthly attendance totals (present, late, half
days, leave, absent, missing punch-outs, worked time). It does not calculate
salary. Leave balances are not shown until an accrual policy is configured.

To check the database rules on a **staging** project, run
[`supabase/tests/employee_portal_rls.sql`](./supabase/tests/employee_portal_rls.sql)
, [`supabase/tests/employee_portal_phase2_rls.sql`](./supabase/tests/employee_portal_phase2_rls.sql)
and [`supabase/tests/hr_access_rls.sql`](./supabase/tests/hr_access_rls.sql)
in the SQL Editor. Each creates test users inside a transaction, rolls
everything back, and ends with a `... TESTS PASSED` line. Do not run it on
production.

### Bhavna chatbot

The public website includes Bhavna, an AI recruitment assistant. To enable chat,
set `OPENAI_API_KEY` as a Supabase Edge Function secret and deploy the function:

```sh
supabase secrets set OPENAI_API_KEY=your-openai-api-key --project-ref your-project-ref
supabase functions deploy rpsl-chat --project-ref your-project-ref
```

The function reads public openings from the existing `vacancies` table. Its
default OpenAI model is `gpt-4o-mini`; set the optional `OPENAI_MODEL` secret to
use another supported model. The OpenAI key must remain a server-side secret.
The function CORS allowlist includes the GitHub Pages site and local Vite
development origins. Add the exact production origin to
`supabase/functions/rpsl-chat/index.ts` before deploying to another domain.

Bhavna's **Listen** buttons use the browser's built-in speech synthesis. The
available voice depends on the visitor's device and browser.

### Before using real candidate data

- Apply the migration to a non-production project first and test each role with
  separate accounts, including attempts to read or change records and files
  outside that role's scope.
- Confirm Auth email confirmation, password recovery redirects, backup,
  retention, and access-removal procedures for your organization.
- File type and size restrictions are not malware scanning. Add an appropriate
  scanning and incident-response process before accepting real uploads.
- The sample admin preview is fictional and unsaved. Never use it to collect or
  store personal information.

## GitHub Pages

Every push to `main` runs lint and unit tests, then builds and deploys. For a
custom domain on GitHub Pages, set these repository **variables** (Settings →
Secrets and variables → Actions → Variables): `VITE_BASE_PATH` = `/`,
`VITE_SITE_URL` = `https://your-domain`, `VITE_CUSTOM_DOMAIN` =
`your-domain`. Then add the domain under Settings → Pages and create the DNS
records GitHub shows there. Without them the site builds for
`https://<user>.github.io/RPSL/`.

The `Deploy to GitHub Pages` workflow builds the Vite app and publishes `dist`
whenever code is pushed to `main`. In the repository settings, enable Pages and
select **GitHub Actions** as the build and deployment source.

The workflow sets the Vite base path for the `prajwalpawshe/RPSL` project site.
Local development continues to use the root path.

## Hostinger shared hosting

The frontend is a static Vite site; Supabase remains the hosted backend.
GitHub Actions secrets are only used by the GitHub Pages workflow. To deploy
to a Hostinger domain:

1. In the project folder, ensure `.env.local` contains `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` (the Supabase publishable/anon key). Never use a
   service-role or secret key in this frontend.
2. Build locally with `npm ci` followed by `npm run build`. The production
   files will be in `dist/`; Vite uses `/` as the base path for this build.
3. In Hostinger hPanel File Manager, upload the **contents** of `dist/` into
   the domain's `public_html` directory, then enable SSL for the domain. Do not
   upload `.env.local`, `node_modules`, or the project source.
4. Update Supabase Auth's site URL and allowed redirect URLs for the exact
   Hostinger domain as described above.
5. Apply the RMS SQL migration in the Supabase SQL Editor and provision the
   initial admin before accepting candidate registrations or documents.

Before building for the domain, add `VITE_SITE_URL=https://your-domain` to
`.env.local` so the build writes the canonical URL, `sitemap.xml` and
`robots.txt`. The build also includes an `.htaccess` file (it starts with a
dot, so turn on "show hidden files" in File Manager) that forces HTTPS, adds
security headers (including a Content Security Policy that allows only this
site, Google Fonts and Supabase), enables compression and sets caching.

The portal routes use URL hashes (for example `/#/login`), so static hosting
does not need extra route rewrite rules. Uploading the Vite `dist/` output does
not apply database migrations or configure Supabase Auth.
