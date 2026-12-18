# 1 Crore Investment Challenge

A web app for a college investing challenge. Every student starts with **₹1,00,00,000** in virtual cash and builds a portfolio across Indian equities, ETFs, mutual funds, gold & silver and MCX commodities over a 4-month window. A live leaderboard ranks everyone, and faculty manage the challenge from an admin console.

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · deployed on Vercel.

> **Status: working scaffold / demo.** Mutual fund NAVs are real (AMFI via mfapi.in). Equities, ETFs, bullion and commodities use a **simulated** price feed (tagged `SIM` in the UI) until a licensed data feed is chosen. See [docs/RESEARCH.md](docs/RESEARCH.md). Data is held **in memory** and resets on every deploy.

## What works today

- **Portfolio**: total value, cash, invested, current value, absolute & % return, today's change, realised P&L, allocation by asset class, holdings with average cost, transaction history.
- **Trade**: searchable instrument list with live-polling prices, buy/sell ticket with estimated fill, brokerage and slippage. Enforces cash, no short selling, lot sizes, fractional rules, NSE/MCX hours (IST) and the challenge dates. Faculty freeze is also enforced.
- **Leaderboard**: podium, rank by value / % return / today, badges, days-left countdown, refreshes every 15 s.
- **Faculty console**: start/end dates, freeze trading, cost and market-hour toggles, short-selling toggle, per-instrument cap, reset one or all students, CSV export.
- Indian number formatting (₹1,00,00,000 · ₹45.20 L · ₹1.02 Cr) and IST timestamps throughout. Mobile layout with a bottom tab bar.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build check
```

Optional environment variables (see `.env.example`):

| Variable | Purpose |
|---|---|
| `ADMIN_KEY` | Locks the faculty console and CSV export behind a key. **Set this on Vercel.** |
| `CHALLENGE_START_DATE` / `CHALLENGE_END_DATE` | Default challenge window (YYYY-MM-DD, IST). |
| `ENFORCE_MARKET_HOURS` | `false` to allow trading outside NSE/MCX hours (handy for demos). |
| `PRICE_PROVIDER_<CLASS>` | Pick the price adapter per class: `EQUITY`, `ETF`, `MUTUAL_FUND`, `BULLION`, `COMMODITY`. Today: `mock` or `mfapi`. |

## Code map

```
src/lib/config.ts          challenge rules + exchange holiday lists
src/lib/instruments.ts     tradable universe (real AMFI scheme codes for funds)
src/lib/market-hours.ts    NSE / MCX / AMFI open-close logic in IST
src/lib/prices/            PriceProvider adapters (mock, mfapi) + per-class routing
src/lib/portfolio.ts       positions (average cost), valuation, trade rules
src/lib/store.ts           DEMO in-memory store with seeded students
src/app/api/*              quotes, portfolio, trade, leaderboard, admin, CSV export
src/app/{page,trade,leaderboard,admin}   UI
```

## Roadmap to a real challenge

1. **Decide the price source** (biggest decision; licensing, not code). Options and trade-offs are in [docs/RESEARCH.md](docs/RESEARCH.md). Then add an adapter in `src/lib/prices/` and switch it on with `PRICE_PROVIDER_*`.
2. **Database**: Postgres (Neon via the Vercel Marketplace) with Drizzle or Prisma. Tables: `students`, `transactions`, `challenge_config`, `price_snapshots`. Replace `src/lib/store.ts`. Do trades in a transaction with a row lock on the student so two quick orders can't overspend.
3. **Auth**: college Google sign-in (Auth.js), restricted to the college email domain, with a `faculty` role for `/admin`. Remove the demo student picker and take `studentId` from the session in `/api/trade`.
4. **Price caching**: one cron (Vercel Cron) or a worker pulls quotes every N seconds into a cache, so 100 students polling never hit the data provider directly.
5. **Daily snapshots** of each portfolio's value (cron at 15:35 IST and 23:59 IST) for rank-change arrows, return charts and fair end-of-challenge scoring.
6. Update the 2027 NSE/MCX holiday lists from the official circulars.
