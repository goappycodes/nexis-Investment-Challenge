"use client";

import { useMemo, useState } from "react";
import { useLive, useStudentId } from "@/components/hooks";
import { Card, ErrorNote, PageTitle, Pct, Pnl } from "@/components/ui";
import type { LeaderboardResponse, LeaderRow } from "@/lib/api-types";
import { formatCompactINR, formatINR, formatIST } from "@/lib/format";

type SortKey = "totalValue" | "pctReturn" | "dayChangePct";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "totalValue", label: "Portfolio value" },
  { key: "pctReturn", label: "% return" },
  { key: "dayChangePct", label: "Today" },
];

const MEDALS = ["🥇", "🥈", "🥉"];

function daysLeft(end: string) {
  const ms = new Date(`${end}T23:59:59+05:30`).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

function badges(r: LeaderRow, rows: LeaderRow[]) {
  const out: string[] = [];
  const bestToday = rows.reduce((a, b) => (b.dayChangePct > a.dayChangePct ? b : a), rows[0]);
  if (bestToday && bestToday.id === r.id && r.dayChangePct > 0) out.push("🔥 Hot today");
  if (r.assetClasses >= 4) out.push("🌈 Diversified");
  if (r.trades >= 10) out.push("⚡ Active");
  return out;
}

export default function LeaderboardPage() {
  const [me] = useStudentId();
  const { data, error } = useLive<LeaderboardResponse>("/api/leaderboard", 15_000);
  const [sort, setSort] = useState<SortKey>("totalValue");

  const rows = useMemo(() => {
    if (!data) return [];
    return [...data.rows].sort((a, b) => b[sort] - a[sort]).map((r, i) => ({ ...r, place: i + 1 }));
  }, [data, sort]);

  const podium = rows.slice(0, 3);

  return (
    <>
      <PageTitle title="Leaderboard">
        {data ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {data.challenge.tradingFrozen ? (
              <span className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800">Trading frozen</span>
            ) : null}
            <span className="rounded-full bg-slate-900 px-3 py-1 font-medium text-white">
              ⏳ {daysLeft(data.challenge.endDate)} days left
            </span>
          </div>
        ) : null}
      </PageTitle>
      <ErrorNote error={error} />

      {!data ? (
        <div className="h-96 animate-pulse rounded-2xl bg-slate-200" />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
            {[1, 0, 2].map((idx) => {
              const r = podium[idx];
              if (!r) return <div key={idx} />;
              const height = idx === 0 ? "pt-8 sm:pt-10" : idx === 1 ? "pt-5 sm:pt-6" : "pt-3 sm:pt-4";
              return (
                <Card
                  key={r.id}
                  className={`${height} text-center ${idx === 0 ? "border-amber-300 bg-gradient-to-b from-amber-50 to-white" : ""}`}
                >
                  <div className="text-3xl sm:text-4xl">{MEDALS[idx]}</div>
                  <div className="mt-1 truncate text-sm font-semibold sm:text-base">{r.name}</div>
                  <div className="text-xs text-slate-500">{r.rollNo}</div>
                  <div className="mt-2 text-base font-bold tabular-nums sm:text-xl">{formatCompactINR(r.totalValue)}</div>
                  <div className="text-sm">
                    <Pct value={r.pctReturn} />
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="overflow-hidden p-0 sm:p-0">
            <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-1.5">
                {SORTS.map((s) => (
                  <button
                    key={s.key}
                    onClick={() => setSort(s.key)}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      sort === s.key ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500">Live · updated {formatIST(data.asOf)}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {rows.map((r) => (
                <li
                  key={r.id}
                  className={`flex items-center gap-3 px-4 py-3 ${r.id === me ? "bg-emerald-50" : ""}`}
                >
                  <span className="w-8 text-center text-lg font-bold tabular-nums text-slate-400">
                    {r.place <= 3 ? MEDALS[r.place - 1] : r.place}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {r.name}
                      {r.id === me ? <span className="ml-1.5 text-xs font-semibold text-emerald-700">(you)</span> : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs text-slate-500">
                      <span>{r.rollNo}</span>
                      {badges(r, rows).map((b) => (
                        <span key={b} className="rounded bg-slate-100 px-1.5">
                          {b}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{formatINR(r.totalValue, { whole: true })}</div>
                    <div className="text-xs">
                      <Pnl value={r.absReturn} pct={r.pctReturn} />
                    </div>
                  </div>
                  <div className="hidden w-24 text-right text-xs sm:block">
                    <div className="text-slate-400">Today</div>
                    <Pct value={r.dayChangePct} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <p className="text-center text-xs text-slate-500">
            Everyone starts with {formatINR(data.challenge.startingCash, { whole: true })}, so value and % return rank the same way unless the faculty resets someone mid-challenge.
          </p>
        </div>
      )}
    </>
  );
}
