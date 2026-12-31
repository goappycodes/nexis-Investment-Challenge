import type { Instrument } from "../instruments";
import { makeQuote, type PriceProvider, type Quote } from "./types";

/**
 * Free live prices from Yahoo Finance's public chart API (no key).
 *
 * - NSE equities and ETFs: quoted directly in INR (SYMBOL.NS).
 * - BSE equities: quoted directly in INR (SYMBOL.BO).
 * - Gold, silver, crude, natural gas, copper, aluminium: the global benchmark
 *   future (COMEX / NYMEX, in USD) converted at the live USD/INR rate into
 *   MCX units. Bullion adds India's import duty (BULLION_IMPORT_DUTY, default
 *   6%) so it tracks MCX/domestic prices rather than the international price.
 *
 * Instruments with no reliable free benchmark (e.g. zinc) are left out and
 * stay on the clearly-labelled simulated feed.
 *
 * Only the instruments actually asked for are fetched (what someone holds or
 * is looking at, out of ~7,500 listed shares), in batched calls of up to 20
 * symbols. Each price is shared for 15 s, so any number of students polling
 * costs Yahoo only a few requests a minute. Yahoo data can be delayed by up
 * to ~15 minutes.
 */

const TROY_OZ_G = 31.1034768;
const LB_PER_KG = 2.20462262;
export const FX = "USDINR=X";
const FRESH_MS = 15_000;
/** A benchmark that hasn't traded for a week is treated as unavailable. */
const MAX_AGE_MS = 7 * 24 * 3600_000;

function duty() {
  const d = Number(process.env.BULLION_IMPORT_DUTY ?? "0.06");
  return Number.isFinite(d) && d >= 0 && d < 1 ? d : 0.06;
}

export type Benchmark = { yahoo: string; label: string; toInr: (usd: number, fx: number) => number };

export const BENCHMARKS: Record<string, Benchmark> = {
  GOLD: { yahoo: "GC=F", label: "COMEX gold", toInr: (p, fx) => ((p * fx) / TROY_OZ_G) * (1 + duty()) },
  SILVER: { yahoo: "SI=F", label: "COMEX silver", toInr: (p, fx) => ((p * fx * 1000) / TROY_OZ_G) * (1 + duty()) },
  CRUDEOIL: { yahoo: "CL=F", label: "NYMEX WTI crude", toInr: (p, fx) => p * fx },
  NATURALGAS: { yahoo: "NG=F", label: "NYMEX natural gas", toInr: (p, fx) => p * fx },
  COPPER: { yahoo: "HG=F", label: "COMEX copper", toInr: (p, fx) => p * fx * LB_PER_KG },
  ALUMINIUM: { yahoo: "ALI=F", label: "COMEX aluminium", toInr: (p, fx) => (p * fx) / 1000 },
};

export function yahooSymbol(inst: Instrument) {
  // The exchange ticker, not the internal key (BSE:ABB -> ABB.BO, NSE:TITAN -> TITAN.NS).
  if (inst.exchange === "NSE") return `${inst.ticker ?? inst.symbol}.NS`;
  if (inst.exchange === "BSE") return `${inst.ticker ?? inst.symbol}.BO`;
  return BENCHMARKS[inst.symbol]?.yahoo ?? null;
}

/** Can this provider price the instrument at all? */
export function yahooSupports(inst: Instrument) {
  return yahooSymbol(inst) !== null;
}

type Raw = { price: number; prev: number; at: number };

async function fetchBatch(symbols: string[]): Promise<Map<string, Raw>> {
  const url = `https://query1.finance.yahoo.com/v7/finance/spark?symbols=${encodeURIComponent(symbols.join(","))}&range=1d&interval=1d`;
  const res = await fetch(url, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; OutclassChallenge/1.0)", accept: "application/json" },
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
  const body = (await res.json()) as {
    spark?: { result?: { symbol: string; response?: { meta?: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; regularMarketTime?: number } }[] }[] };
  };
  const out = new Map<string, Raw>();
  for (const r of body.spark?.result ?? []) {
    const m = r.response?.[0]?.meta;
    const price = m?.regularMarketPrice;
    const prev = m?.chartPreviousClose ?? m?.previousClose ?? price;
    const at = (m?.regularMarketTime ?? 0) * 1000;
    if (!price || !prev || price <= 0 || Date.now() - at > MAX_AGE_MS) continue;
    out.set(r.symbol, { price, prev, at });
  }
  return out;
}

/** Per-symbol cache, shared across requests on this server instance. null = Yahoo has no price. */
const cache = new Map<string, { at: number; raw: Raw | null }>();
const inflight = new Map<string, Promise<void>>();

/** Fetch whatever isn't fresh, 20 symbols a call, joining calls already in flight. */
async function ensureFresh(symbols: string[]) {
  const now = Date.now();
  const need = symbols.filter((s) => !inflight.has(s) && !(now - (cache.get(s)?.at ?? 0) < FRESH_MS));
  for (let i = 0; i < need.length; i += 20) {
    const chunk = need.slice(i, i + 20);
    const p = fetchBatch(chunk)
      .then((data) => {
        const at = Date.now();
        for (const s of chunk) cache.set(s, { at, raw: data.get(s) ?? null });
      })
      .catch((err) => console.error("Yahoo batch failed", chunk.length, err instanceof Error ? err.message : err))
      .finally(() => chunk.forEach((s) => inflight.delete(s)));
    for (const s of chunk) inflight.set(s, p);
  }
  await Promise.all([...new Set(symbols.map((s) => inflight.get(s)).filter(Boolean))]);
}

export function makeYahooProvider(): PriceProvider {
  return {
    id: "yahoo",
    async getQuotes(instruments) {
      const wanted = instruments.map(yahooSymbol).filter((s): s is string => !!s);
      if (instruments.some((i) => BENCHMARKS[i.symbol])) wanted.push(FX);
      await ensureFresh([...new Set(wanted)]);
      const data = { get: (s: string) => cache.get(s)?.raw ?? undefined };
      const fx = data.get(FX);
      const quotes: Quote[] = [];
      for (const inst of instruments) {
        const sym = yahooSymbol(inst);
        const raw = sym && data.get(sym);
        if (!raw) continue;
        const asOf = new Date(raw.at).toISOString();
        if (inst.exchange === "NSE" || inst.exchange === "BSE") {
          quotes.push(makeQuote(inst.symbol, raw.price, raw.prev, asOf, `${inst.exchange} · Yahoo`));
          continue;
        }
        const b = BENCHMARKS[inst.symbol];
        if (!b || !fx) continue; // no FX rate: can't convert honestly
        quotes.push(makeQuote(inst.symbol, b.toInr(raw.price, fx.price), b.toInr(raw.prev, fx.prev), asOf, `${b.label} × USD/INR · Yahoo`));
      }
      return quotes;
    },
  };
}
