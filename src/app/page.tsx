"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useLive, useStudentId } from "@/components/hooks";
import { Card, ErrorNote, MarketPills, PageTitle, Pct, Pnl, SourceTag, Stat, tone } from "@/components/ui";
import type { PortfolioResponse } from "@/lib/api-types";
import { formatCompactINR, formatINR, formatIST, formatPct, formatQty } from "@/lib/format";
import { ASSET_CLASS_COLOR, getInstrument } from "@/lib/instruments";

export default function PortfolioPage() {
  const [studentId, setStudentId] = useStudentId();
  const { data, error } = useLive<PortfolioResponse>(
    `/api/portfolio${studentId ? `?student=${encodeURIComponent(studentId)}` : ""}`,
    15_000,
  );

  useEffect(() => {
    if (data && !studentId) setStudentId(data.student.id);
  }, [data, studentId, setStudentId]);

  return (
    <>
      <PageTitle title="My portfolio">
        {data ? (
          <select
            aria-label="Student"
            value={data.student.id}
            onChange={(e) => setStudentId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {data.students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.rollNo} · {s.name}
              </option>
            ))}
          </select>
        ) : null}
      </PageTitle>
      <ErrorNote error={error} />
      {!data ? (
        <Skeleton />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <MarketPills markets={data.markets} />
            <span className="text-xs text-slate-500">Updated {formatIST(data.asOf)}</span>
          </div>

          <Card className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
            <div className="text-sm text-emerald-100">Total portfolio value</div>
            <div className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl">{formatINR(data.summary.totalValue)}</div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <span>
                Overall{" "}
                <b className="tabular-nums">
                  {data.summary.absReturn >= 0 ? "+" : "-"}
                  {formatINR(Math.abs(data.summary.absReturn))} ({formatPct(data.summary.pctReturn)})
                </b>
              </span>
              <span>
                Today{" "}
                <b className="tabular-nums">
                  {data.summary.dayChange >= 0 ? "+" : "-"}
                  {formatINR(Math.abs(data.summary.dayChange))}
                </b>
              </span>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Cash balance" value={formatCompactINR(data.summary.cash)} sub={<span className="text-slate-500">{formatINR(data.summary.cash)}</span>} />
            <Stat label="Invested" value={formatCompactINR(data.summary.invested)} sub={<span className="text-slate-500">{formatINR(data.summary.invested)}</span>} />
            <Stat label="Current value" value={formatCompactINR(data.summary.currentValue)} sub={<Pnl value={data.summary.currentValue - data.summary.invested} />} />
            <Stat label="Realised P&L" value={<span className={tone(data.summary.realizedPnl)}>{formatCompactINR(data.summary.realizedPnl)}</span>} sub={<span className="text-slate-500">from closed trades</span>} />
          </div>

          <Card>
            <h2 className="mb-3 font-semibold">Allocation</h2>
            <div className="flex h-4 overflow-hidden rounded-full bg-slate-100">
              {data.summary.allocation.map((a) => (
                <div
                  key={a.assetClass}
                  title={`${a.label}: ${a.pct.toFixed(1)}%`}
                  style={{ width: `${a.pct}%`, background: a.assetClass === "CASH" ? "#cbd5e1" : ASSET_CLASS_COLOR[a.assetClass] }}
                />
              ))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
              {data.summary.allocation.map((a) => (
                <li key={a.assetClass} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: a.assetClass === "CASH" ? "#cbd5e1" : ASSET_CLASS_COLOR[a.assetClass] }} />
                  <span className="text-slate-600">{a.label}</span>
                  <span className="ml-auto font-medium tabular-nums">{a.pct.toFixed(1)}%</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="overflow-hidden p-0 sm:p-0">
            <div className="flex items-center justify-between p-4 sm:p-5">
              <h2 className="font-semibold">Holdings</h2>
              <Link href="/trade" className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white">
                Trade
              </Link>
            </div>
            {data.positions.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">No holdings yet. Your ₹1 crore is waiting.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Instrument</th>
                      <th className="px-4 py-2 text-right">Qty</th>
                      <th className="px-4 py-2 text-right">Avg cost</th>
                      <th className="px-4 py-2 text-right">LTP</th>
                      <th className="px-4 py-2 text-right">Current value</th>
                      <th className="px-4 py-2 text-right">P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.positions.map((p) => (
                      <tr key={p.symbol}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2 font-medium">
                            <span className="h-2 w-2 rounded-full" style={{ background: ASSET_CLASS_COLOR[p.assetClass] }} />
                            {p.name}
                            <SourceTag source={p.priceSource} />
                          </div>
                          <div className="text-xs text-slate-500">{p.symbol}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatQty(p.qty)} <span className="text-xs text-slate-400">{p.unit}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(p.avgCost)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(p.ltp)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(p.currentValue)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Pnl value={p.pnl} />
                          <div className="text-xs">
                            <Pct value={p.pnlPct} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden p-0 sm:p-0">
            <h2 className="p-4 font-semibold sm:p-5">Transaction history</h2>
            {data.transactions.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-slate-500">No trades yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Time (IST)</th>
                      <th className="px-4 py-2">Side</th>
                      <th className="px-4 py-2">Instrument</th>
                      <th className="px-4 py-2 text-right">Qty</th>
                      <th className="px-4 py-2 text-right">Fill price</th>
                      <th className="px-4 py-2 text-right">Charges</th>
                      <th className="px-4 py-2 text-right">Cash impact</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{formatIST(t.at)}</td>
                        <td className="px-4 py-2.5">
                          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${t.side === "BUY" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                            {t.side}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">{getInstrument(t.symbol)?.name ?? t.symbol}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatQty(t.qty)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(t.price)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(t.fees)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Pnl value={t.cashFlow} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4">
      <div className="h-28 animate-pulse rounded-2xl bg-slate-200" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
    </div>
  );
}
