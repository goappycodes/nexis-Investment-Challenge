import type { ReactNode } from "react";
import { formatPct, formatSignedINR } from "@/lib/format";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      {children}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Card>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900 sm:text-2xl">{value}</div>
      {sub ? <div className="mt-1 text-sm tabular-nums">{sub}</div> : null}
    </Card>
  );
}

export function tone(v: number) {
  return v > 0 ? "text-emerald-600" : v < 0 ? "text-rose-600" : "text-slate-500";
}

export function Pnl({ value, pct }: { value: number; pct?: number }) {
  return (
    <span className={`tabular-nums ${tone(value)}`}>
      {formatSignedINR(value)}
      {pct !== undefined ? <span className="ml-1 text-xs">({formatPct(pct)})</span> : null}
    </span>
  );
}

export function Pct({ value }: { value: number }) {
  return <span className={`tabular-nums ${tone(value)}`}>{formatPct(value)}</span>;
}

export type MarketStatus = { market: string; open: boolean; label: string };

export function MarketPills({ markets }: { markets?: MarketStatus[] }) {
  if (!markets) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {markets.map((m) => (
        <span
          key={m.market}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            m.open ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${m.open ? "bg-emerald-500 animate-pulse" : "bg-slate-400"}`} />
          {m.market} · {m.label}
        </span>
      ))}
    </div>
  );
}

export function SourceTag({ source }: { source: string }) {
  const mock = source === "mock";
  return (
    <span
      title={mock ? "Simulated price until a live data feed is connected" : `Price source: ${source}`}
      className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
        mock ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"
      }`}
    >
      {mock ? "sim" : source}
    </span>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
      {children}
    </div>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>;
}
