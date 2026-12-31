"use client";

import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { ActivityFeed } from "@/components/ActivityFeed";
import { IconFlame } from "@/components/icons";
import { useApp } from "@/components/providers/app";
import { useMe, useRankings, type RankRow } from "@/components/providers/selectors";
import { AnimatedNumber, Avatar, Card, Delta, LeagueBadge, Segmented, SectionTitle, Skeleton } from "@/components/ui";
import { formatCompactINR, formatINR, formatPct } from "@/lib/format";
import { LEAGUES } from "@/lib/game/levels";

type Sort = "value" | "return" | "day" | "xp";

const MEDAL = ["#d4a017", "#9aa3b2", "#b06a3b"];

function daysLeft(end: string) {
  return Math.max(0, Math.ceil((new Date(`${end}T23:59:59+05:30`).getTime() - Date.now()) / 86_400_000));
}

export default function LeaderboardPage() {
  const { state, visitLeaderboard, ready } = useApp();
  const rows = useRankings();
  const me = useMe();
  const [sort, setSort] = useState<Sort>("value");

  useEffect(() => {
    if (ready) visitLeaderboard();
  }, [ready, visitLeaderboard]);

  const sorted = useMemo(() => {
    if (!rows) return [];
    const key = (r: RankRow) => (sort === "xp" ? r.xp : sort === "day" ? r.change24hPct : sort === "return" ? r.summary.pctReturn : r.summary.totalValue);
    return [...rows].sort((a, b) => key(b) - key(a)).map((r, i) => ({ ...r, place: i + 1 }));
  }, [rows, sort]);

  if (!rows || !state || !me) return <BoardSkeleton />;

  const metric = (r: RankRow) =>
    sort === "xp" ? `${r.xp.toLocaleString("en-IN")} XP` : sort === "day" ? formatPct(r.change24hPct) : sort === "return" ? formatPct(r.summary.pctReturn) : formatCompactINR(r.summary.totalValue);
  const myPlace = sorted.find((r) => r.student.id === me.student.id)?.place ?? me.rank;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker text-crimson">Season · OUTCLASS 2026–27</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Leaderboard</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-paper">⏳ {daysLeft(state.config.endDate)} days left</span>
          <span className="flex items-center gap-1.5 rounded-full bg-gain-soft px-3 py-1.5 text-xs font-semibold text-gain">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gain" /> Live
          </span>
        </div>
      </div>

      <Segmented<Sort>
        value={sort}
        onChange={setSort}
        options={[
          { value: "value", label: "Portfolio value" },
          { value: "return", label: "% return" },
          { value: "day", label: "Last 24h" },
          { value: "xp", label: "XP" },
        ]}
      />

      {/* Podium */}
      <div className="mx-auto grid max-w-2xl grid-cols-3 items-end gap-2.5 sm:gap-4">
        {[1, 0, 2].map((idx) => {
          const r = sorted[idx];
          if (!r) return <div key={idx} />;
          const h = idx === 0 ? "h-36 sm:h-44" : idx === 1 ? "h-28 sm:h-36" : "h-24 sm:h-28";
          return (
            <motion.div key={`${sort}-${r.student.id}`} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + (2 - idx) * 0.08, type: "spring", stiffness: 260, damping: 24 }} className="flex flex-col items-center text-center">
              <div className="relative">
                {idx === 0 ? <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-2xl">👑</span> : null}
                <span className="block rounded-full p-[3px]" style={{ background: MEDAL[idx] }}>
                  <Avatar name={r.student.name} hue={r.student.hue} size={idx === 0 ? 64 : 52} />
                </span>
                <span className="absolute -bottom-2 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full text-xs font-bold text-white ring-2 ring-paper" style={{ background: MEDAL[idx] }}>
                  {idx + 1}
                </span>
              </div>
              <div className="mt-3 max-w-full truncate text-sm font-semibold">{r.student.name.split(" ")[0]}</div>
              <div className="num text-xs text-muted">{metric(r)}</div>
              <div className={`mt-2 w-full rounded-t-2xl ${h} grain relative overflow-hidden ${idx === 0 ? "bg-night" : "bg-night-2"}`}>
                <div className="absolute inset-x-0 top-3 font-serif text-3xl text-white/90 sm:text-4xl">{idx + 1}</div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-3">
          {/* You */}
          <Card className="border-crimson/30 bg-gradient-to-r from-crimson/[0.06] to-transparent p-4">
            <div className="flex items-center gap-3">
              <span className="num w-8 text-center font-serif text-2xl">{myPlace}</span>
              <Avatar name={me.student.name} hue={me.student.hue} size={40} ring="ring-crimson" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">You</div>
                <div className="text-xs text-muted">
                  {myPlace === 1 ? "You're leading the batch. Defend it." : `${formatCompactINR(Math.max(0, sorted[myPlace - 2]?.summary.totalValue - me.summary.totalValue))} behind #${myPlace - 1}`}
                </div>
              </div>
              <LeagueBadge league={me.league} size="sm" />
            </div>
          </Card>

          <Card className="p-0">
            <ul className="divide-y divide-line-soft">
              {sorted.map((r) => {
                const mine = r.student.id === me.student.id;
                return (
                  <motion.li key={r.student.id} layout transition={{ type: "spring", stiffness: 400, damping: 40 }} className={`flex items-center gap-3 px-4 py-3 ${mine ? "bg-crimson/[0.05]" : ""}`}>
                    <div className="w-8 text-center">
                      <div className="num font-serif text-lg leading-none">{r.place}</div>
                      {sort === "value" && r.move !== 0 ? (
                        <div className={`text-[10px] font-bold ${r.move > 0 ? "text-gain" : "text-loss"}`}>
                          {r.move > 0 ? "▲" : "▼"}
                          {Math.abs(r.move)}
                        </div>
                      ) : null}
                    </div>
                    <Avatar name={r.student.name} hue={r.student.hue} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium">{r.student.name}</span>
                        {mine ? <span className="rounded bg-crimson px-1.5 text-[10px] font-bold text-white">YOU</span> : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                        <span className="font-semibold" style={{ color: r.league.color }}>
                          ◆ {r.league.name}
                        </span>
                        <span>Lv {r.level.level}</span>
                        {r.streak > 1 ? (
                          <span className="flex items-center text-crimson">
                            <IconFlame width={11} height={11} />
                            {r.streak}
                          </span>
                        ) : null}
                        <span>🏅 {r.badges}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <AnimatedNumber value={r.summary.totalValue} format={(n) => formatINR(n, { whole: true })} className="block text-sm font-semibold" />
                      {sort === "xp" ? (
                        <div className="num text-xs text-muted">{r.xp.toLocaleString("en-IN")} XP</div>
                      ) : sort === "day" ? (
                        <Delta pct={r.change24hPct} className="text-xs" />
                      ) : (
                        <Delta pct={r.summary.pctReturn} className="text-xs" />
                      )}
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle kicker="Live" title="Trading floor" />
            <ActivityFeed state={state} highlight={me.student.id} />
          </Card>
          <Card>
            <SectionTitle kicker="Leagues" title="How leagues work" />
            <ul className="space-y-2 text-sm">
              {LEAGUES.map((l, i) => (
                <li key={l.id} className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rotate-45 rounded-[3px]" style={{ background: l.color }} />
                  <span className="font-medium">{l.name}</span>
                  <span className="ml-auto text-muted">{["Top 10%", "Top 25%", "Top 50%", "Top 75%", "Everyone else"][i]}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-9 w-80" />
      <div className="grid grid-cols-3 items-end gap-3">
        <Skeleton className="h-52 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
        <Skeleton className="h-44 rounded-3xl" />
      </div>
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-16 rounded-2xl" />
      ))}
    </div>
  );
}
