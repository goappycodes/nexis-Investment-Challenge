# Supabase

The app runs in one of two storage modes, chosen by `NEXT_PUBLIC_BACKEND`:

| Mode | Where data lives | Who sees it |
|---|---|---|
| `supabase` | Postgres on Supabase | Everyone, on every device |
| unset (local) | Each browser's localStorage | Only that browser |

## How Supabase mode works

- **The Next.js server is the only database client.** It uses `SUPABASE_SECRET_KEY`. Row Level Security is on for every table with no policies, and `anon` / `authenticated` hold no grants, so the publishable key cannot read or write anything.
- **One game engine.** Every action (trade, check-in, reset, award XP, …) is an op in `src/lib/data/ops.ts`. The server loads the challenge with `get_state()`, runs the same engine the browser uses, works out what changed, and writes it in one transaction with `apply_changes()`.
- **Trades use server prices.** The client sends symbol, side and quantity; the server fetches its own live quote.
- **No lost updates.** Each student row has a revision. A concurrent change makes the write fail with SQLSTATE `40001`, and the server retries on fresh data.
- **Sign-in.** Students use roll number + 4-digit PIN, checked on the server (PINs are stored as salted SHA-256 hashes and never sent to browsers). Faculty use `FACULTY_EMAIL` / `FACULTY_PASSWORD`. Both get signed httpOnly cookies (`AUTH_SECRET`).
- **Never lost.** A full backup is written to the `backups` table (last 30 kept) before every reset, removal, restore, import or settings change. Faculty → Data lists them with one-click restore, and *Download backup* exports the complete challenge as JSON.
- **Offline copy.** Each browser caches the latest state and keeps showing it if the network drops; actions are refused while offline rather than silently lost.
- **Sync.** Clients poll `/api/state?rev=N` every ~12 s while visible; an unchanged revision returns a tiny reply.

## Setting up a new project

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor (or with `psql` via the session pooler; the direct `db.<ref>.supabase.co` host is IPv6-only).
3. Set the env vars from `.env.example` locally (`.env.local`) and on Vercel (Production):
   `NEXT_PUBLIC_BACKEND=supabase`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `AUTH_SECRET`, `FACULTY_EMAIL`, `FACULTY_PASSWORD`, `FACULTY_NAME`.
4. Open the app. The first request seeds the demo class (10 students, PIN `1234`).

## Tables

`app_meta` (config, revision, last snapshot) · `students` (cash, PIN hash, game state, revision) · `transactions` · `student_history` (value chart points) · `activity` · `backups`.

Supabase Auth is not used, so no auth providers, email templates or redirect URLs need configuring.
