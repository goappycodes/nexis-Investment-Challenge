# Research notes: data sources, rules and constraints

Researched 18 Dec 2026 for the Semester 4 "1 Crore Investment Challenge". Re-check prices and terms before launch: broker API terms change often.

## TL;DR

| Asset class | Best free / cheap source | Live? | Catch |
|---|---|---|---|
| NSE equities & ETFs | Upstox API v3 market-data WebSocket (free with an Upstox account) | Yes | Tied to one person's Upstox login; data is for that user, not for redistribution |
| | Kite Connect "Connect" plan, ₹500/month per key | Yes | Single-user by default; Zerodha says displaying its data to others breaks exchange data-vending rules |
| | Angel One SmartAPI (free, covers NSE/BSE/MCX) | Yes | Same personal-use limits; forum reports of LTP glitches (June 2026) |
| | Unofficial scrapers / Yahoo `.NS` | Mostly | Break without notice, rate-limited, against NSE/Yahoo terms |
| Mutual funds | AMFI `NAVAll.txt` (official), or mfapi.in (free JSON mirror) | Daily NAV | NAV publishes once a day (evening). That is how MFs work anyway |
| Gold & silver | MCX gold/silver via a broker feed (same as equities) | Yes | MCX quotes are futures, not spot; IBJA spot rates are published twice a day with no free official API |
| MCX commodities | Broker feed (Upstox / Kite / SmartAPI / Dhan) or licensed vendor (TrueData) | Yes | Same licensing caveats as equities |

**Licensing is the real constraint, not the tech.** Showing live NSE prices to a group of people is "redistribution" under NSE's Data Sharing & Usage Policy, and a licensed website display costs lakhs per year (NSE's 2026 domestic price list shows ₹29.2 L/yr per website for Capital Market data). Every free broker API is licensed for the account holder's own use.

What that means for a college challenge:

1. **Ask the faculty / college** whether the institution already has a data subscription (many B-schools have Bloomberg, CMIE Prowess or an NSE academic arrangement), or whether NSE Academy can help. This is the clean path to "live".
2. **Practical fallback:** price trades on a 15-minute-delayed or end-of-day feed. The challenge runs for 4 months, so the ranking hardly changes, while the licensing risk drops a lot. Say "delayed" honestly in the UI.
3. **Private class tool, small group, behind login:** using one broker API key server-side is a grey zone. Keep the app behind student login (not public), never expose raw tick data, and ask the broker before relying on it.

The app is built so this decision does not block development: every asset class is priced through a `PriceProvider` adapter (`src/lib/prices`), selected by env var.

## Market hours (IST)

- **NSE / BSE equities & ETFs:** 09:15–15:30, Mon–Fri, excluding exchange holidays. The official 2027 holiday circular wasn't out yet; tentative lists give about 10 weekday holidays, starting with Republic Day (26 Jan) and including Diwali (29 Oct). Update `NSE_HOLIDAYS` in `src/lib/config.ts` from the NSE circular.
- **MCX non-agri (bullion, energy, base metals):** 09:00 to 23:30 while US daylight saving is on (about mid-March to early November), and 09:00 to 23:55 otherwise. Implemented in `src/lib/market-hours.ts`. Some holidays close only the evening session, so check MCX circulars.
- **Mutual funds:** orders accepted any time. In real life the 3 pm cut-off decides same-day vs next-day NAV. The app simplifies to "fills at the latest published NAV"; tighten that if the faculty wants it realistic.

## Design decisions baked into the scaffold

- **No leverage on commodities.** MCX contracts are margined futures; in this challenge a commodity buy debits full contract value. Lot sizes are kept small (e.g. crude 10 bbl) so ₹1 Cr can still diversify. Faculty may prefer real MCX lot sizes.
- **No short selling** by default (toggle in admin).
- **Costs:** brokerage 3 bps capped at ₹20/order + 5 bps slippage on exchange-traded instruments; none on direct mutual fund plans. All toggles live in the faculty console.
- **Leaderboard:** everyone starts at ₹1 Cr, so "by value" and "by % return" give the same order unless a student is reset mid-way. Both views are offered anyway, plus a "today" ranking to keep it lively.
- **Gold/silver unit:** priced per gram (gold) and per kg (silver), fractional quantities allowed.

## Sources

- NSE data policy & pricing: [NSE Data Sharing & Usage Policy](https://nsearchives.nseindia.com/web/sites/default/files/inline-files/NSE_Data_Sharing%26Usage_Policy.pdf), [NSE data policy page](https://www.nseindia.com/market-data/nse-data-policy), [NSE domestic pricing file (Mar 2026)](https://nsearchives.nseindia.com//web/mediaattachment/2026-03/NSE_Pricing_file_-_Domestic_clients_20260309171343.pdf)
- Zerodha Kite Connect: [charges](https://support.zerodha.com/category/trading-and-markets/kite-api/articles/what-are-the-charges-for-kite-apis), [FAQs (redistribution)](https://support.zerodha.com/category/trading-and-markets/general-kite/kite-api/articles/kite-connect-api-faqs), [terms](https://kite.trade/terms), [multi-user websockets thread](https://kite.trade/forum/discussion/9281/websockets-for-an-app-with-multiple-users)
- Upstox: [market data feed v3](https://upstox.com/developer/api-documentation/v3/get-market-data-feed), [trading API (free)](https://upstox.com/trading-api/), [community: websocket is free](https://community.upstox.com/t/i-just-wanted-to-clarify-websocket-is-free-of-cost-or-do-i-need-to-pay-for-it-for-real-time-data-if-any-charges-for-this-then-where-i-can-get-that-information-please-respond/8213)
- Angel One SmartAPI: [review (free, NSE/BSE/MCX)](https://www.chittorgarh.com/broker/angel-broking/api-for-algo-trading-review/14/), [SmartAPI forum](https://smartapi.angelone.in/smartapi/forum/post/19159)
- Dhan data API: [live market data](https://dhan.co/support/platforms/dhanhq-api/how-can-i-access-live-market-data-through-dhan/)
- TrueData (licensed vendor): [market data APIs](https://truedata.in/market-data-apis)
- Mutual funds: [AMFI NAVAll.txt](https://www.amfiindia.com/spages/NAVAll.txt), [AMFI NAV download](https://www.amfiindia.com/net-asset-value/nav-download), [mfapi.in](https://www.mfapi.in/) via [publicapi.dev listing](https://publicapi.dev/indian-mutual-fund-api)
- Gold/silver: [IBJA rates](https://www.ibjarates.com/), [MCX spot scraper notes (mcx-data)](https://pypi.org/project/mcx-data/), [Kite forum: commodity spot not available](https://kite.trade/forum/discussion/8431/how-to-getcommordity-market-price-using-api)
- Hours & holidays: [MCX hours revision 2026](https://www.icicidirect.com/ilearn/currency-commodity/articles/mcx-revision-in-trading-hours-from-march-09-2026), [MCX hours guide 2026](https://www.sahi.com/blogs/your-complete-guide-to-mcx-trading-hours-in-2026), [tentative 2027 holidays](https://www.pocketful.in/blog/personal-finance/stock-market-holidays-2027/)
- Unofficial options (not recommended for production): [yfinance rate-limit issue](https://github.com/ranaroussi/yfinance/issues/2128), [stock-nse-india](https://github.com/hi-imcodeman/stock-nse-india)
