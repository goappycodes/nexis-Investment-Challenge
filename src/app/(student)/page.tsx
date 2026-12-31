"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { AllocationBar, ValueChart } from "@/components/charts";
import { useApp } from "@/components/providers/app";
import { useMe } from "@/components/providers/selectors";
import { HoldingsCard, LevelCard, PageSkeleton, QuestCard } from "@/components/student-widgets";
import { AnimatedNumber, Card, Delta, LeagueBadge, MarketPills, SectionTitle, tone } from "@/components/ui";
import { formatCompactINR, formatINR, formatIST } from "@/lib/format";
import { istParts } from "@/lib/market-hours";

function greeting() {
  const h = Math.floor(istParts().minutes / 60);
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const rise = {
  hidden: { opacity: 0, y: 14 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } }),
};

export default function HomePage() {
  const { board, state } = useApp();
  const me = useMe();
  if (!me || !state) return <PageSkeleton />;

  const { summary } = me;
  const lastT = board ? new Date(board.asOf).getTime() : (me.history.at(-1)?.t ?? 0);
  const points = [...me.history.filter((p) => p.t < lastT), { t: lastT, v: summary.totalValue }];

  return (
    <div className="space-y-5">
      <motion.div initial="hidden" animate="show" custom={0} variants={rise} className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker text-crimson">{greeting()}</p>
          <h1 className="mt-1 font-serif text-3xl leading-tight sm:text-4xl">{me.student.name.split(" ")[0]}, here’s your fund.</h1>
        </div>
        <MarketPills markets={board?.markets} />
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <motion.section initial="hidden" animate="show" custom={1} variants={rise} className="grain relative overflow-hidden rounded-3xl bg-night p-5 text-white shadow-2xl shadow-night/20 sm:p-7">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-crimson/30 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="kicker text-white/50">Portfolio value</div>
              <AnimatedNumber value={summary.totalValue} format={(n) => formatINR(n)} className="mt-2 block font-serif text-4xl leading-none sm:text-5xl" />
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-white/60">
                  Overall <Delta value={summary.absReturn} pct={summary.pctReturn} className={summary.absReturn >= 0 ? "!text-lime" : "!text-[#ff8aa1]"} />
                </span>
                <span className="text-white/60">
                  24h <Delta value={me.change24h} pct={me.change24hPct} className={me.change24h >= 0 ? "!text-lime" : "!text-[#ff8aa1]"} />
                </span>
              </div>
            </div>
            <Link href="/leaderboard" className="group rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-right transition hover:bg-white/10">
              <div className="kicker text-white/50">Rank</div>
              <div className="font-serif text-3xl leading-none">
                #{me.rank}
                <span className="text-base text-white/40"> / {me.total}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-end gap-2">
                {me.move !== 0 ? <span className={`text-xs font-bold ${me.move > 0 ? "text-lime" : "text-[#ff8aa1]"}`}>{me.move > 0 ? "▲" : "▼"} {Math.abs(me.move)}</span> : null}
                <LeagueBadge league={me.league} size="sm" />
              </div>
            </Link>
          </div>
          <div className="relative mt-6">
            <ValueChart points={points} baseline={state.config.startingCash} height={150} dark />
          </div>
          <div className="relative mt-3 flex justify-between text-[11px] text-white/40">
            <span>Since {formatIST(points[0].t).split(",")[0]}</span>
            <span>Live · {board ? formatIST(board.asOf).split(", ")[1] : "…"}</span>
          </div>
        </motion.section>

        <div className="space-y-5">
          <motion.div initial="hidden" animate="show" custom={2} variants={rise}>
            <LevelCard me={me} />
          </motion.div>
          <motion.div initial="hidden" animate="show" custom={3} variants={rise}>
            <QuestCard studentId={me.student.id} />
          </motion.div>
        </div>
      </div>

      <motion.div initial="hidden" animate="show" custom={4} variants={rise} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Cash", value: summary.cash, sub: `${((summary.cash / summary.totalValue) * 100).toFixed(1)}% idle` },
          { label: "Invested", value: summary.invested, sub: `${me.positions.length} holdings` },
          { label: "Current value", value: summary.currentValue, delta: summary.currentValue - summary.invested },
          { label: "Realised P&L", value: summary.realizedPnl, colored: true, sub: "from sells" },
        ].map((s) => (
          <Card key={s.label} className="p-4 sm:p-5">
            <div className="kicker text-muted">{s.label}</div>
            <AnimatedNumber value={s.value} format={formatCompactINR} className={`mt-1.5 block font-serif text-2xl ${s.colored ? tone(s.value) : ""}`} />
            <div className="mt-1 text-xs text-muted">{s.delta !== undefined ? <Delta value={s.delta} /> : s.sub}</div>
          </Card>
        ))}
      </motion.div>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <motion.div initial="hidden" animate="show" custom={5} variants={rise}>
          <Card>
            <SectionTitle kicker="Allocation" title="Where your crore sits" />
            <AllocationBar allocation={summary.allocation} />
            <p className="mt-4 text-xs leading-relaxed text-muted">
              {me.positions.length === 0
                ? "All cash for now."
                : new Set(me.positions.map((p) => p.assetClass)).size >= 4
                  ? "Nicely diversified across asset classes."
                  : "Tip: holding 4+ asset classes unlocks the Diversifier badge."}
            </p>
          </Card>
        </motion.div>
        <motion.div initial="hidden" animate="show" custom={6} variants={rise}>
          <HoldingsCard positions={me.positions} limit={6} />
        </motion.div>
      </div>
    </div>
  );
}
