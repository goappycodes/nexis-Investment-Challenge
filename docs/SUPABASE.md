# Connecting Supabase

The app runs today in **local mode**: every change is saved instantly to the browser's `localStorage` (with 6 rolling backups), so progress survives refreshes and redeploys **on that device**. That is ideal for demos and a single shared classroom machine. For a real batch where each student uses their own phone, connect Supabase so everyone shares one leaderboard.

## 1. Create the project

1. Create a project at supabase.com (region: **Mumbai, ap-south-1**, closest to students).
2. In **SQL Editor**, run [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql). It creates:

| Table | Holds |
|---|---|
| `challenge_config` | One row: dates, freeze, costs, market-hour rule, announcement |
| `profiles` | One per user: role (`student` / `faculty`), name, roll number, cash |
| `transactions` | Every fill, with fees, slippage reference price and price source |
| `game_state`, `achievements`, `xp_log` | XP, streaks, quests, badges |
| `value_history` | Portfolio value snapshots for charts and 24h rank movement |
| `activity` | The public "trading floor" feed |

Row-level security is on for every table. Students can read the leaderboard data but cannot write anything directly: trades go through the `place_trade()` function (row-locked, so two fast orders cannot overspend), and XP changes only on the server.

## 2. Auth

- **Authentication → Providers**: enable **Email** (magic link) and optionally **Google** restricted to the college domain.
- Students sign up with `name` and `roll_no` in user metadata; the `handle_new_user` trigger creates their profile with ₹1 crore cash.
- Promote faculty once in SQL:

```sql
update public.profiles set role = 'faculty', roll_no = null
where id = (select id from auth.users where email = 'faculty@yourcollege.edu');
```

## 3. Environment variables (Vercel → Project → Settings → Environment Variables)

| Variable | Where it's used |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser (RLS-protected reads) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only: `place_trade`, XP, snapshots. **Never expose to the browser.** |

## 4. Moving the local data across

Faculty console → **Data → Download backup (.json)** exports the full local state (students, trades, XP, badges, history). Its shape matches these tables one-to-one, so a one-off import script can load it after the schema is in place.

## 5. What changes in the code

The UI talks to a single store (`src/lib/data/local-store.ts`) through `useApp()`. The Supabase adapter keeps the same `commit / subscribe / getState` surface and swaps the storage underneath:

- reads: Supabase queries + Realtime subscriptions on `activity` and `transactions`;
- trades: a server route validates the order with `checkTrade()` against a fresh quote, then calls `place_trade()`;
- localStorage stays as an offline cache, so the app still paints instantly.
