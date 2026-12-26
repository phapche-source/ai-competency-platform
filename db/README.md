# Database migrations

The live database is changed only by running a bundle in the Supabase SQL editor. Features add files here; the integration branch builds the bundle.

- `migrations/app_NNN_name.sql` with its undo `migrations/app_NNN_name_quay_lai.sql`. Number ranges per area are in the project conventions.
- Additive and safe to run twice: `create table if not exists`, `add column if not exists`, `create or replace`, `drop policy if exists` before `create policy`.
- No `begin`/`commit` in the file: the bundle wraps everything in one transaction, so a failure leaves the database unchanged.
- Never delete or rewrite candidate data.
- New tables: enable RLS in the same file. New `security definer` functions: `set search_path to 'public'`, check the caller's role inside, then `revoke execute ... from public, anon` and grant only what the web needs.
- The web role loads `safeupdate`: every `update`/`delete` inside a function needs a `where`.
- If you replace an existing function, start from its current definition and name it in the PR, since another area may replace it too.
- The undo file restores the previous definitions and drops only what the migration created. If it would lose data entered after go-live, say so in its first line.

Build a bundle: `node scripts/bundle-migrations.mjs 120-139 out/dot-1` writes `dot-1.sql` and `dot-1_quay_lai.sql`.
