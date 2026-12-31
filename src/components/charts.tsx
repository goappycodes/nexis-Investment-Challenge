"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { ValuePoint } from "@/lib/data/types";
import { formatCompactINR, formatINR, formatIST } from "@/lib/format";
import { ASSET_CLASS_COLOR, type AssetClass } from "@/lib/instruments";
import type { Summary } from "@/lib/portfolio";

const CASH_COLOR = "#cfc8bb";

/**
 * Portfolio value over time. One series, so no legend; hover/touch shows a
 * crosshair and the exact value. A dashed line marks the ₹1 Cr start.
 */
export function ValueChart({
  points,
  baseline,
  height = 140,
  dark = false,
  startLabel,
  formatValue = (v) => formatINR(v, { whole: true }),
  formatTime = (t) => formatIST(t).replace(/:\d\d (am|pm) IST/, " $1"),
  emptyText = "Your chart fills in as the market moves.",
}: {
  points: ValuePoint[];
  baseline: number;
  height?: number;
  dark?: boolean;
  /** Label on the dashed baseline; defaults to "Start ₹x". Pass null to hide it. */
  startLabel?: string | null;
  formatValue?: (v: number) => string;
  formatTime?: (t: number) => string;
  emptyText?: string;
}) {
  const gid = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = height;
  const pad = { t: 10, b: 6 };

  const geo = useMemo(() => {
    if (points.length < 2) return null;
    const t0 = points[0].t;
    const t1 = points[points.length - 1].t;
    let lo = Math.min(baseline, ...points.map((p) => p.v));
    let hi = Math.max(baseline, ...points.map((p) => p.v));
    const span = hi - lo || hi * 0.01;
    lo -= span * 0.12;
    hi += span * 0.12;
    const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W;
    const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
    const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
    const area = `${line}L${W},${H}L0,${H}Z`;
    return { x, y, line, area, baseY: y(baseline) };
  }, [points, baseline, H, pad.t, pad.b]);

  if (!geo) {
    return (
      <div className={`grid place-items-center text-xs ${dark ? "text-white/50" : "text-muted"}`} style={{ height }}>
        {emptyText}
      </div>
    );
  }

  const last = points[points.length - 1];
  const up = last.v >= baseline;
  const stroke = dark ? (up ? "#d5fe00" : "#ff6b86") : up ? "var(--color-gain)" : "var(--color-loss)";
  const hp = hover !== null ? points[hover] : null;

  const onMove = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const fx = ((clientX - r.left) / r.width) * W;
    let best = 0;
    let bd = Infinity;
    points.forEach((p, i) => {
      const d = Math.abs(geo.x(p.t) - fx);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setHover(best);
  };

  return (
    <div className="relative select-none">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block w-full touch-pan-y"
        style={{ height }}
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchMove={(e) => onMove(e.touches[0].clientX)}
        onTouchEnd={() => setHover(null)}
        role="img"
        aria-label={`Portfolio value chart, now ${formatINR(last.v)}`}
      >
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity={dark ? 0.28 : 0.16} />
            <stop offset="100%" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        <line x1={0} x2={W} y1={geo.baseY} y2={geo.baseY} stroke={dark ? "rgba(255,255,255,0.25)" : "var(--color-line)"} strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
        <path d={geo.area} fill={`url(#${gid})`} />
        <path d={geo.line} fill="none" stroke={stroke} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        {hp ? (
          <line x1={geo.x(hp.t)} x2={geo.x(hp.t)} y1={0} y2={H} stroke={dark ? "rgba(255,255,255,0.4)" : "var(--color-muted)"} vectorEffect="non-scaling-stroke" />
        ) : null}
      </svg>
      {/* end-point dot as HTML so it stays round under preserveAspectRatio="none" */}
      <span
        className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2"
        style={{
          left: `${((hp ? geo.x(hp.t) : W) / W) * 100}%`,
          top: `${((hp ? geo.y(hp.v) : geo.y(last.v)) / H) * 100}%`,
          background: stroke,
          ["--tw-ring-color" as string]: dark ? "var(--color-night)" : "var(--color-surface)",
        }}
      />
      {startLabel !== null ? (
        <span className={`pointer-events-none absolute right-0 text-[10px] ${dark ? "text-white/45" : "text-muted"}`} style={{ top: `calc(${(geo.baseY / H) * 100}% - 14px)` }}>
          {startLabel ?? `Start ${formatCompactINR(baseline)}`}
        </span>
      ) : null}
      {hp ? (
        <div
          className={`pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs shadow-xl ${dark ? "bg-white text-night" : "bg-night text-white"}`}
          style={{ left: `clamp(70px, ${(geo.x(hp.t) / W) * 100}%, calc(100% - 70px))` }}
        >
          <div className="num font-semibold">{formatValue(hp.v)}</div>
          <div className="opacity-60">{formatTime(hp.t)}</div>
        </div>
      ) : null}
    </div>
  );
}

const ORDER: (AssetClass | "CASH")[] = ["EQUITY", "MUTUAL_FUND", "ETF", "BULLION", "COMMODITY", "CASH"];

/** Allocation as one segmented bar in a fixed class order, with a labelled legend. */
export function AllocationBar({ allocation }: { allocation: Summary["allocation"] }) {
  const byClass = new Map(allocation.map((a) => [a.assetClass, a]));
  const rows = ORDER.map((k) => byClass.get(k)).filter((a): a is Summary["allocation"][number] => Boolean(a && a.pct > 0.05));
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div>
      <div className="flex h-3.5 gap-[2px] overflow-hidden rounded-full">
        {rows.map((a) => (
          <div
            key={a.assetClass}
            onMouseEnter={() => setHover(a.assetClass)}
            onMouseLeave={() => setHover(null)}
            title={`${a.label}: ${a.pct.toFixed(1)}% · ${formatINR(a.value, { whole: true })}`}
            className="h-full transition-[width,opacity] duration-700 ease-[var(--ease-premium)] first:rounded-l-full last:rounded-r-full"
            style={{
              width: `${a.pct}%`,
              background: a.assetClass === "CASH" ? CASH_COLOR : ASSET_CLASS_COLOR[a.assetClass],
              opacity: hover && hover !== a.assetClass ? 0.35 : 1,
            }}
          />
        ))}
      </div>
      <ul className="mt-4 space-y-1 text-sm">
        {rows.map((a) => (
          <li
            key={a.assetClass}
            onMouseEnter={() => setHover(a.assetClass)}
            onMouseLeave={() => setHover(null)}
            className={`flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition ${hover === a.assetClass ? "bg-paper-2" : ""}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: a.assetClass === "CASH" ? CASH_COLOR : ASSET_CLASS_COLOR[a.assetClass] }} />
            <span className="min-w-0 flex-1 truncate text-ink-2">{a.label}</span>
            <span className="num text-muted">{formatCompactINR(a.value)}</span>
            <span className="num w-14 text-right font-semibold text-ink">{a.pct.toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
