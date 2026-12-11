# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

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

The portal routes use URL hashes (for example `/#/login`), so static hosting
does not need extra route rewrite rules. Uploading the Vite `dist/` output does
not apply database migrations or configure Supabase Auth.
