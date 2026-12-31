"use client";

import { useEffect, useState } from "react";
import type { ValuePoint } from "@/lib/data/types";
import { formatINR } from "@/lib/format";
import { HISTORY_RANGES, NAV_RANGES, RANGE_LABEL, type HistoryRange } from "@/lib/history-ranges";
import type { Instrument } from "@/lib/instruments";
import { ValueChart } from "./charts";
import { Delta, Segmented, Skeleton } from "./ui";

type History = { points: ValuePoint[]; source: string; note?: string };
type Result = { key: string; data?: History; error?: string };

/** Responses kept for a minute, so flicking between tabs doesn't refetch. */
const cache = new Map<string, { at: number; data: History }>();
const FRESH_MS = 60_000;
const fresh = (key: string) => {
  const hit = cache.get(key);
  return hit && Date.now() - hit.at < FRESH_MS ? hit.data : undefined;
};

const intraday = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const daily = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/**
 * Price trend for one instrument, with 1D / 1W / 1M / 6M / 1Y / 5Y tabs. On 1D the change and the
 * dashed line are measured from the previous close, matching the live quote above the chart.
 */
export function PriceHistory({ inst, quote }: { inst: Instrument; quote?: { price: number; prevClose: number } }) {
  const ranges = inst.amfiCode ? NAV_RANGES : [...HISTORY_RANGES];
  // Commodity futures often have no intraday bars, so open them on a month.
  const [range, setRange] = useState<HistoryRange>(inst.exchange === "MCX" ? "1M" : ranges[0]);
  const key = `${inst.symbol}|${range}`;
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (fresh(key)) return;
    const ac = new AbortController();
    fetch(`/api/history?symbol=${encodeURIComponent(inst.symbol)}&range=${range}`, { signal: ac.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "Price history is unavailable right now.");
        return body as History;
      })
      .then((data) => {
        cache.set(key, { at: Date.now(), data });
        setResult({ key, data });
      })
      .catch((err: unknown) => {
        if (!ac.signal.aborted) setResult({ key, error: err instanceof Error ? err.message : "Price history is unavailable right now." });
      });
    return () => ac.abort();
  }, [key, inst.symbol, range]);

  const hit = fresh(key);
  const shown: Result | null = hit ? { key, data: hit } : result?.key === key ? result : null;
  const points = shown?.data?.points ?? [];
  const fromClose = range === "1D" && quote && quote.prevClose > 0;
  const first = fromClose ? quote.prevClose : points[0]?.v;
  const last = fromClose ? quote.price : points.at(-1)?.v;
  const change = first && last && points.length ? last - first : undefined;
  const isIntraday = range === "1D" || range === "1W";

  return (
    <div className="mt-4">
      <div className="mb-2 flex min-h-5 items-center justify-between gap-2 text-xs">
        {change !== undefined && first ? (
          <span>
            <Delta value={change} pct={(change / first) * 100} /> <span className="text-muted">{RANGE_LABEL[range]}</span>
          </span>
        ) : (
          <span className="text-muted">Price trend</span>
        )}
        {shown?.data?.source ? <span className="truncate text-[10px] text-muted">{shown.data.source}</span> : null}
      </div>

      {!shown ? (
        <Skeleton className="h-[150px]" />
      ) : shown.error || shown.data?.note ? (
        <div className="grid h-[150px] place-items-center rounded-2xl bg-paper-2 px-6 text-center text-xs text-muted">{shown.error ?? shown.data?.note}</div>
      ) : (
        <ValueChart
          points={points}
          baseline={first ?? 0}
          height={150}
          startLabel={null}
          formatValue={(v) => formatINR(v)}
          formatTime={(t) => (isIntraday ? intraday : daily).format(t)}
          emptyText="Not enough trading in this period to draw a chart."
        />
      )}

      <div className="mt-2 flex justify-center">
        <Segmented value={range} onChange={setRange} options={ranges.map((r) => ({ value: r, label: r }))} />
      </div>
    </div>
  );
}
