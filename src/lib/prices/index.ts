import "server-only";
import { db, supabaseEnabled } from "../db/client";
import { FEATURED, getInstrument, type AssetClass, type Instrument } from "../instruments";
import { mfapiProvider } from "./mfapi";
import { mockProvider } from "./mock";
import type { PriceProvider, Quote } from "./types";
import { makeYahooProvider, yahooSupports } from "./yahoo";

export type { Quote } from "./types";

const yahooProvider = makeYahooProvider();

const PROVIDERS: Record<string, PriceProvider> = {
  mock: mockProvider,
  mfapi: mfapiProvider,
  yahoo: yahooProvider,
  // upstox: upstoxProvider,   <- add a licensed broker feed here
};

/**
 * Which provider prices each asset class. Override per class with env vars,
 * e.g. PRICE_PROVIDER_EQUITY=mock for an offline demo.
 */
function providerFor(inst: Instrument): PriceProvider {
  const defaults: Record<AssetClass, string> = {
    EQUITY: "yahoo",
    ETF: "yahoo",
    MUTUAL_FUND: "mfapi",
    BULLION: "yahoo",
    COMMODITY: "yahoo",
  };
  const p = PROVIDERS[process.env[`PRICE_PROVIDER_${inst.assetClass}`] ?? defaults[inst.assetClass]] ?? mockProvider;
  // Instruments the free feed can't price (e.g. zinc) stay on the labelled simulated feed.
  if (p === yahooProvider && !yahooSupports(inst)) return mockProvider;
  return p;
}

// ---- last good prices: memory first, then Supabase (survives cold starts) ----
const lastGood = new Map<string, Quote>();
let lastPersist = 0;

function remember(quotes: Quote[]) {
  for (const q of quotes) lastGood.set(q.symbol, q);
  if (!supabaseEnabled() || !quotes.length || Date.now() - lastPersist < 60_000) return;
  lastPersist = Date.now();
  const rows = [...lastGood.values()].map((q) => ({ symbol: q.symbol, quote: q, updated_at: new Date().toISOString() }));
  db()
    .from("price_cache")
    .upsert(rows)
    .then(({ error }) => error && console.error("price_cache write failed", error.message));
}

async function recall(symbols: string[]) {
  const found = new Map<string, Quote>();
  for (const s of symbols) {
    const q = lastGood.get(s);
    if (q) found.set(s, q);
  }
  const rest = symbols.filter((s) => !found.has(s));
  if (rest.length && supabaseEnabled()) {
    const { data } = await db().from("price_cache").select("symbol, quote").in("symbol", rest);
    for (const r of data ?? []) found.set(r.symbol, r.quote as Quote);
  }
  return found;
}

/** Known instruments for these keys (unknown keys are dropped), at most `max`. */
export function instrumentsFor(symbols: Iterable<string>, max = 600): Instrument[] {
  const out = new Map<string, Instrument>();
  for (const s of symbols) {
    const inst = getInstrument(s);
    if (inst) out.set(s, inst);
    if (out.size >= max) break;
  }
  return [...out.values()];
}

export async function getQuotes(instruments: Instrument[] = FEATURED): Promise<Map<string, Quote>> {
  const groups = new Map<PriceProvider, Instrument[]>();
  for (const inst of instruments) {
    const p = providerFor(inst);
    groups.set(p, [...(groups.get(p) ?? []), inst]);
  }

  const quotes = new Map<string, Quote>();
  await Promise.all(
    [...groups].map(async ([provider, insts]) => {
      try {
        const got = await provider.getQuotes(insts);
        for (const q of got) quotes.set(q.symbol, q);
        if (provider !== mockProvider) remember(got);
      } catch (err) {
        console.error(`price provider ${provider.id} failed`, err);
      }
    }),
  );

  // A live feed missed some instruments: last good price, else simulated. Both are marked stale (no trading).
  const missing = instruments.filter((i) => !quotes.has(i.symbol));
  if (missing.length) {
    const known = await recall(missing.map((i) => i.symbol)).catch(() => new Map<string, Quote>());
    const unknown = missing.filter((i) => !known.has(i.symbol));
    for (const [s, q] of known) quotes.set(s, { ...q, stale: true });
    for (const q of await mockProvider.getQuotes(unknown)) quotes.set(q.symbol, { ...q, source: "mock-fallback", stale: true });
  }
  return quotes;
}
