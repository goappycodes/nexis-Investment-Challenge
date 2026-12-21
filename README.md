# OUTCLASS · ₹1 Crore Challenge

A NEXIS Semester 4 OUTCLASS project. Every student starts with **₹1,00,00,000** in virtual cash and builds a portfolio across Indian equities, ETFs, mutual funds, gold & silver and MCX commodities over a 4-month window. A live leaderboard, XP, levels, leagues, daily quests and badges keep it competitive; faculty run everything from a separate console.

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · motion · deployed on Vercel.

> **Prices:** live from free sources (see [Prices](#prices)); only zinc is simulated. A licensed feed can replace them later: see [docs/RESEARCH.md](docs/RESEARCH.md).
>
> **Storage:** Supabase (shared Postgres) when `NEXT_PUBLIC_BACKEND=supabase`; otherwise local mode in the browser. In Supabase mode every action runs on the server against the same game engine, each browser keeps an offline copy, and a full backup is stored in the database before any reset, removal, restore or settings change. See [docs/SUPABASE.md](docs/SUPABASE.md).

## Prices

All free, no API keys. Each quote shows its source in the app (**Live**, **NAV**, **Sim** or **Paused**).

| Asset class | Source |
|---|---|
| NSE equities (main board + SME) and ETFs | Yahoo Finance (`SYMBOL.NS`), may be delayed up to 15 min |
| BSE equities (all equity groups + SME) | Yahoo Finance (`SYMBOL.BO`), may be delayed up to 15 min |
| Mutual funds | AMFI daily NAV via mfapi.in |
| Gold, silver | COMEX futures × live USD/INR, per gram / kg, plus 6% import duty |
| Crude, natural gas | NYMEX futures × USD/INR, per barrel / mmBtu |
| Copper, aluminium | COMEX futures × USD/INR, per kg |
| Zinc | Simulated (no free live benchmark) |

Only what is needed is priced: the featured board, everything anyone in the class holds, and the search results on a student's screen, in batched calls of 20, each price shared for 15 s. If a live feed drops, the last good price (kept in Supabase) is shown as **Paused** and trading on that instrument waits until the feed returns, so nobody can trade on a stale price.

## Sign in

| Who | Where | Demo credentials |
|---|---|---|
| Students | `/login` | Tap a demo student, or roll number `OC26-01` … `OC26-10` with PIN `1234` |
| Faculty | `/faculty/login` | `faculty@nexisschool.com` / `outclass2027` until `FACULTY_EMAIL` + `FACULTY_PASSWORD` are set |

Faculty sessions are an HMAC-signed, httpOnly cookie checked by `src/proxy.ts`; login is throttled after 5 failures.

## Features

**Students**
- Home: live portfolio value, overall and 24h return, value chart vs the ₹1 Cr line, rank, league, level and streak, daily quests, allocation, holdings with live price flashes.
- Portfolio locks on every buy (`src/lib/locks.ts`, faculty-editable): one instrument ≤ 15% of portfolio value, equities (stocks + equity ETFs + equity funds) ≤ 50%, crude/gas/base metals ≤ 20%, gold and silver (incl. Gold BeES) ≤ 25%, and in the first month at most 75% of starting capital deployed (cost basis). Sells are never blocked, nothing is force-sold, holdings already over a cap are kept; Max fills only up to the tightest limit. Soft warnings at 10% in one holding, under 5 holdings or one asset class, and after 5 trades a day.
- Learning text: the 12 student rules (Rewards tab, rule of the day on the order ticket, and inside every lock message), a daily investing quote, and a caveat strip on the Trade screen (`src/lib/learn.ts`).
- Trade: every share listed on NSE and BSE (about 7,300, searchable by name or ticker; a featured board of 36 instruments before you search), order ticket (bottom sheet on mobile) with quick-amount chips, estimated fill, brokerage and slippage, review → confirm, fresh-quote execution. Enforces cash, no shorting, lots, fractional rules, NSE/BSE/MCX hours (IST), challenge dates and faculty freeze.
- Ranks: podium, sort by value / % return / last 24h / XP, rank-move arrows, leagues, live trading-floor feed.
- Rewards: 10 levels, 17 badges (bronze/silver/gold), 3 daily quests, streak calendar, XP log.
- History: holdings, filterable trades, own CSV export.

**Faculty console** (dark NEXIS admin)
- Overview: students, AUM, average return, trades today, badges, one-tap freeze, top 5, live activity.
- Students: searchable roster, drill-down drawer (holdings, trades), award bonus XP, set PIN, reset or remove, add students.
- Settings: dates, freeze, market hours, short selling, costs, position cap, announcement banner.
- Data: results CSV and all-trades CSV for grading, JSON backup download/import, restore automatic snapshots, storage usage, reset all.

**UX**: skeletons on every screen, a top "snake" progress bar for navigation and network work, snackbars for every outcome, confetti on badges and level-ups, reduced-motion support, Indian number formatting (₹1,00,00,000 · ₹45.20 L · ₹1.02 Cr), IST timestamps.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

Environment variables: see [`.env.example`](.env.example). On Vercel set at least `FACULTY_EMAIL`, `FACULTY_PASSWORD` and `AUTH_SECRET`.

## Code map

```
src/lib/data/engine.ts      pure state transitions: trades, XP, badges, quests, snapshots, admin ops
src/lib/data/local-store.ts localStorage persistence (local mode) and offline cache (Supabase mode)
src/lib/data/ops.ts         every challenge action, shared by browser and server
src/lib/db/store.ts         Supabase load → engine → diff → atomic write, with optimistic locking
src/lib/data/seed.ts        demo roster and history
src/lib/game/               levels & leagues, achievements, daily quests
src/lib/portfolio.ts        positions (average cost), valuation, trade rules, costs
src/lib/prices/             price adapters (mock, mfapi) + per-class routing
src/lib/auth/faculty.ts     faculty credentials + signed session cookie
src/proxy.ts                guards /faculty
src/components/providers/   app state, quotes polling, snackbars
src/app/(student)/          home, trade, leaderboard, rewards, history
src/app/faculty/            console + login
supabase/migrations/        Postgres schema, RLS lockdown, get_state() and apply_changes()
```

## Roadmap

1. **Price source**: pick a licensed feed (see research doc), add an adapter in `src/lib/prices/`, switch with `PRICE_PROVIDER_*`.
2. **Supabase**: connected. Run the migration on a new project and set the env vars ([guide](docs/SUPABASE.md)).
3. Update the 2027 NSE/MCX holiday lists from the official circulars.
4. Refresh the share list every few weeks for new listings: `node scripts/update-universe.mjs`, then commit `src/lib/universe.json`. It reads NSE's and BSE's own listing files and bhavcopies, and leaves out any share the free price feed can't price live (mostly thinly traded SME stocks).
