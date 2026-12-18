import type { Instrument } from "../instruments";

export type Quote = {
  symbol: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  /** ISO timestamp (or NAV date) the price refers to. */
  asOf: string;
  /** Which provider produced the quote. Shown in the UI so nobody mistakes mock data for live data. */
  source: string;
  /** Live feed briefly unavailable: this is the last good (or a simulated) price. Trading is paused on it. */
  stale?: boolean;
};

/**
 * One adapter per data source. Add a broker or vendor feed (Upstox, Kite,
 * TrueData...) by implementing this and registering it in ./index.ts.
 */
export interface PriceProvider {
  id: string;
  /** Return quotes for the instruments this provider can price; omit the rest. */
  getQuotes(instruments: Instrument[]): Promise<Quote[]>;
}

export function makeQuote(
  symbol: string,
  price: number,
  prevClose: number,
  asOf: string,
  source: string,
): Quote {
  const change = price - prevClose;
  return {
    symbol,
    price: round2(price),
    prevClose: round2(prevClose),
    change: round2(change),
    changePct: prevClose ? (change / prevClose) * 100 : 0,
    asOf,
    source,
  };
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}
