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
3. In Supabase Authentication settings, set the site URL to
   `https://prajwalpawshe.github.io/RPSL/` and add that URL and
   `http://localhost:5173/` to the allowed redirect URLs.
4. Create an administrator account in Supabase Auth, then promote it using the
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
5. Copy `.env.example` to `.env.local` and set the project URL and publishable
   (anon) key for local development. Never put a Supabase service-role key in
   frontend code or a `VITE_` variable.
6. Add the repository Actions secrets `VITE_SUPABASE_URL` and
   `VITE_SUPABASE_ANON_KEY` so GitHub Pages builds the connected frontend.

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
