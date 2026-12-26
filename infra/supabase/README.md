# Accounts and sync (B24, B25)

Off by default. Tested against a local PostgreSQL with Supabase's sign-in functions and default permissions imitated
(`npm run test:db`), **not** against a real Supabase project. Get a human engineer to review `migrations/` first.

## Set up a staging project
1. Create a new Supabase project used only for staging.
2. In the SQL editor run `migrations/001_foundation.sql`, then `migrations/002_accounts_sync.sql`.
   Do not run `tests/local_shim.sql`; Supabase already has what it imitates.
3. Authentication → Email: keep the email provider on, and change the "Magic Link" template to show the code
   `{{ .Token }}`. Configure your own SMTP sender before real students use it.
4. Put the project URL and the **anon (publishable)** key in `content/account/config.json`, then `npm run build`.
   Never put the service-role key in this repository or the site.
5. Optional, copy the released content: `node tools/release/to-sql.cjs > seed.sql`, then run `seed.sql` with `psql`
   using the connection string from the dashboard.
6. With two test accounts, confirm neither can see the other's rows, then sync two devices.

## Before real students
- Backups and a tested restore (paid plan), a privacy notice, and consent for under-18s.
- Institutions: add tenants, members and cohorts with the service role only. There is no admin or teacher screen yet.
- Account deletion: the app deletes synced progress; removing the sign-in itself is done in the dashboard.

## How sync works
Records are only added. A repeat is ignored, so retries are safe. Notes, collections and schedules keep every version;
the latest edit wins. Edit times come from each device's clock, so a badly wrong clock can win or lose unfairly.
Counters kept per card or module are not added together across devices: the latest copy wins.
