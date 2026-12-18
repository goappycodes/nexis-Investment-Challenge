import { INSTRUMENTS, type AssetClass, type Instrument } from "../instruments";
import { mfapiProvider } from "./mfapi";
import { mockProvider } from "./mock";
import type { PriceProvider, Quote } from "./types";

export type { Quote } from "./types";

const PROVIDERS: Record<string, PriceProvider> = {
  mock: mockProvider,
  mfapi: mfapiProvider,
  // upstox: upstoxProvider,   <- add real feeds here
};

/**
 * Which provider prices each asset class. Override per class with env vars,
 * e.g. PRICE_PROVIDER_EQUITY=upstox. Anything a provider fails to price
 * falls back to the mock provider, tagged "mock" in the UI.
 */
function providerFor(assetClass: AssetClass): PriceProvider {
  const defaults: Record<AssetClass, string> = {
    EQUITY: "mock",
    ETF: "mock",
    MUTUAL_FUND: "mfapi",
    BULLION: "mock",
    COMMODITY: "mock",
  };
  const id = process.env[`PRICE_PROVIDER_${assetClass}`] ?? defaults[assetClass];
  return PROVIDERS[id] ?? mockProvider;
}

export async function getQuotes(instruments: Instrument[] = INSTRUMENTS): Promise<Map<string, Quote>> {
  const groups = new Map<PriceProvider, Instrument[]>();
  for (const inst of instruments) {
    const p = providerFor(inst.assetClass);
    groups.set(p, [...(groups.get(p) ?? []), inst]);
  }

  const quotes = new Map<string, Quote>();
  await Promise.all(
    [...groups].map(async ([provider, insts]) => {
      try {
        for (const q of await provider.getQuotes(insts)) quotes.set(q.symbol, q);
      } catch (err) {
        console.error(`price provider ${provider.id} failed`, err);
      }
    }),
  );

  const missing = instruments.filter((i) => !quotes.has(i.symbol));
  if (missing.length) {
    for (const q of await mockProvider.getQuotes(missing)) quotes.set(q.symbol, q);
  }
  return quotes;
}
