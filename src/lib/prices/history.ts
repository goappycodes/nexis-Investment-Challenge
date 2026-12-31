import "server-only";
import { cacheLife } from "next/cache";
import type { ValuePoint } from "../data/types";
import type { Instrument } from "../instruments";
import { HISTORY_RANGES, type HistoryRange } from "../history-ranges";
import { BENCHMARKS, FX, yahooSymbol } from "./yahoo";

export { HISTORY_RANGES, type HistoryRange };

export type PriceHistory = {
  symbol: string;
  range: HistoryRange;
  points: ValuePoint[];
  source: string;
  /** Set when there is no history to show, with the reason. */
  note?: string;
};

/** Yahoo range + bar size for each tab. */
const YAHOO: Record<HistoryRange, [range: string, interval: string]> = {
  "1D": ["1d", "5m"],
  "1W": ["5d", "30m"],
  "1M": ["1mo", "1d"],
  "6M": ["6mo", "1d"],
  "1Y": ["1y", "1d"],
  "5Y": ["5y", "1wk"],
};
const DAYS: Record<HistoryRange, number> = { "1D": 1, "1W": 7, "1M": 31, "6M": 183, "1Y": 366, "5Y": 1827 };
const MAX_POINTS = 400;

/**
 * Closing prices from Yahoo's public chart API. Throws on HTTP failure so a bad response is
 * never cached; an empty list means Yahoo has no bars for that period (futures often lack intraday).
 */
async function yahooSeries(symbol: string, range: HistoryRange): Promise<ValuePoint[]> {
  "use cache";
  if (range === "1D" || range === "1W") cacheLife("minutes");
  else cacheLife("hours");
  const [r, i] = YAHOO[range];
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${r}&interval=${i}`, {
    headers: { "user-agent": "Mozilla/5.0 (compatible; OutclassChallenge/1.0)", accept: "application/json" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Yahoo chart ${symbol}: HTTP ${res.status}`);
  const body = (await res.json()) as {
    chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] };
  };
  const result = body.chart?.result?.[0];
  const ts = result?.timestamp ?? [];
  const close = result?.indicators?.quote?.[0]?.close ?? [];
  const points: ValuePoint[] = [];
  ts.forEach((t, k) => {
    const v = close[k];
    if (typeof v === "number" && v > 0) points.push({ t: t * 1000, v });
  });
  return points;
}

/** A Yahoo series, falling back to daily closes when a short range has no intraday bars. */
async function series(symbol: string, range: HistoryRange): Promise<ValuePoint[]> {
  const points = await yahooSeries(symbol, range);
  if (points.length >= 2 || range !== "1W") return points;
  const daily = await yahooSeries(symbol, "1M");
  const from = (daily.at(-1)?.t ?? 0) - DAYS["1W"] * 86_400_000;
  return daily.filter((p) => p.t >= from);
}

const NO_INTRADAY = "No intraday prices for this period yet. Try 1W or 1M.";

/** Every NAV a scheme has published, oldest first (mfapi.in mirrors AMFI). */
async function navSeries(code: string): Promise<ValuePoint[]> {
  "use cache";
  cacheLife("hours");
  const res = await fetch(`https://api.mfapi.in/mf/${code}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`mfapi ${code}: HTTP ${res.status}`);
  const body = (await res.json()) as { data?: { date: string; nav: string }[] };
  const points = (body.data ?? [])
    .map((d) => {
      const [dd, mm, yy] = d.date.split("-");
      // NAVs are struck at the end of the Indian trading day.
      return { t: Date.parse(`${yy}-${mm}-${dd}T15:30:00+05:30`), v: Number(d.nav) };
    })
    .filter((p) => Number.isFinite(p.t) && p.v > 0)
    .reverse();
  if (points.length < 2) throw new Error(`mfapi ${code}: no NAV history`);
  return points;
}

/** Keep roughly MAX_POINTS evenly spaced points, always including the last. */
function thin(points: ValuePoint[]) {
  if (points.length <= MAX_POINTS) return points;
  const step = points.length / MAX_POINTS;
  const out: ValuePoint[] = [];
  for (let i = 0; i < MAX_POINTS - 1; i++) out.push(points[Math.floor(i * step)]);
  out.push(points[points.length - 1]);
  return out;
}

/** Benchmark (USD) series in INR, using the USD/INR rate in force at each point. */
function convert(bench: ValuePoint[], fx: ValuePoint[], toInr: (usd: number, fx: number) => number) {
  let j = 0;
  return bench.map((p) => {
    while (j + 1 < fx.length && fx[j + 1].t <= p.t) j++;
    return { t: p.t, v: toInr(p.v, fx[j].v) };
  });
}

export async function getHistory(inst: Instrument, range: HistoryRange): Promise<PriceHistory> {
  const base = { symbol: inst.symbol, range };
  const simulated = { ...base, points: [], source: "", note: "This price is simulated, so it has no real price history." };
  // A class switched to the simulated feed (PRICE_PROVIDER_<CLASS>=mock) must not show real history.
  if (process.env[`PRICE_PROVIDER_${inst.assetClass}`] === "mock") return simulated;

  if (inst.amfiCode) {
    const all = await navSeries(inst.amfiCode);
    const last = all[all.length - 1].t;
    const from = last - DAYS[range] * 86_400_000;
    return { ...base, points: thin(all.filter((p) => p.t >= from)), source: "AMFI NAV" };
  }

  const sym = yahooSymbol(inst);
  if (!sym) return simulated;

  if (inst.exchange === "NSE" || inst.exchange === "BSE") {
    const points = await series(sym, range);
    return { ...base, points: thin(points), source: `${inst.exchange} · Yahoo`, note: points.length < 2 ? NO_INTRADAY : undefined };
  }

  const b = BENCHMARKS[inst.symbol];
  const [bench, fx] = await Promise.all([series(sym, range), series(FX, range === "1W" ? "1M" : range)]);
  if (bench.length < 2 || !fx.length) return { ...base, points: [], source: `${b.label} · Yahoo`, note: NO_INTRADAY };
  return { ...base, points: thin(convert(bench, fx, b.toInr)), source: `${b.label} × USD/INR · Yahoo` };
}
