import type { Instrument } from "../instruments";
import { makeQuote, type PriceProvider } from "./types";

/** Small deterministic hash so every server instance computes the same mock price. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

const DAY = 86_400_000;

/**
 * Synthetic price: slow two-week wave + intraday wave + per-minute jitter.
 * Deterministic in (symbol, minute), so leaderboards agree across instances.
 */
export function mockPrice(inst: Instrument, t: number) {
  const phase = hash(inst.symbol) * Math.PI * 2;
  const vol = inst.assetClass === "MUTUAL_FUND" ? 0.4 : inst.assetClass === "COMMODITY" ? 1.6 : 1;
  const minute = Math.floor(t / 60_000);
  const jitter = (hash(`${inst.symbol}:${minute}`) - 0.5) * 0.004;
  const slow = 0.05 * Math.sin((2 * Math.PI * t) / (14 * DAY) + phase);
  const intraday = 0.012 * Math.sin((2 * Math.PI * t) / DAY + phase * 2);
  return inst.mockBase * (1 + vol * (slow + intraday + jitter));
}

export const mockProvider: PriceProvider = {
  id: "mock",
  async getQuotes(instruments) {
    const now = Date.now();
    return instruments.map((inst) =>
      makeQuote(
        inst.symbol,
        mockPrice(inst, now),
        mockPrice(inst, now - DAY),
        new Date(now).toISOString(),
        "mock",
      ),
    );
  },
};
