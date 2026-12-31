"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useMemo } from "react";
import { questBoard } from "@/lib/data/engine";
import { formatINR, formatQty } from "@/lib/format";
import { ASSET_CLASS_COLOR, getInstrument } from "@/lib/instruments";
import type { Position } from "@/lib/portfolio";
import { IconFlame } from "./icons";
import { useApp } from "./providers/app";
import type { useMe } from "./providers/selectors";
import { AnimatedNumber, Card, Delta, EmptyState, LevelBadge, SectionTitle, Skeleton, SourceTag, XpBar } from "./ui";

type Me = NonNullable<ReturnType<typeof useMe>>;

export function LevelCard({ me }: { me: Me }) {
  return (
    <Card className="relative overflow-hidden">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="kicker text-muted">Your level</div>
          <div className="mt-1 font-serif text-2xl">{me.level.title}</div>
        </div>
        <LevelBadge xp={me.xp} />
      </div>
      <div className="mt-4">
        <XpBar xp={me.xp} />
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-paper-2 px-3.5 py-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-crimson/10 text-crimson">
          <IconFlame width={22} height={22} />
        </span>
        <div className="flex-1">
          <div className="text-sm font-semibold">{me.streak}-day streak</div>
          <div className="text-xs text-muted">Check in daily for bonus XP (up to +50).</div>
        </div>
        <div className="flex gap-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} className={`h-6 w-1.5 rounded-full ${i < Math.min(7, me.streak) ? "bg-crimson" : "bg-paper-3"}`} />
          ))}
        </div>
      </div>
    </Card>
  );
}

export function QuestCard({ studentId }: { studentId: string }) {
  const { state, quotes } = useApp();
  const quests = useMemo(() => (state ? questBoard(state, studentId, quotes) : []), [state, studentId, quotes]);
  const doneCount = quests.filter((q) => q.done).length;
  return (
    <Card>
      <SectionTitle
        kicker="Daily quests"
        title="Today's missions"
        action={
          <span className="num rounded-full bg-lime px-2.5 py-1 text-xs font-bold text-night">
            {doneCount}/{quests.length}
          </span>
        }
      />
      <ul className="space-y-2.5">
        {quests.map(({ quest, progress, done, xp }) => (
          <li key={quest.id} className={`flex items-center gap-3 rounded-2xl border p-3 transition ${done ? "border-lime/60 bg-lime/10" : "border-line-soft"}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-base ${done ? "bg-lime text-night" : "bg-paper-2"}`}>
              {done ? <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>✓</motion.span> : quest.icon}
            </span>
            <div className="min-w-0 flex-1">
              <div className={`text-sm font-medium ${done ? "text-ink-2 line-through decoration-ink/30" : ""}`}>{quest.title}</div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-paper-2">
                <div className="h-full rounded-full bg-ink transition-[width] duration-700" style={{ width: `${(progress / quest.target) * 100}%` }} />
              </div>
            </div>
            <span className="num shrink-0 text-xs font-bold text-ink-3">+{xp}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">New quests every day at midnight IST.</p>
    </Card>
  );
}

export function HoldingsCard({ positions, limit }: { positions: Position[]; limit?: number }) {
  const { quotes } = useApp();
  const list = limit ? positions.slice(0, limit) : positions;
  return (
    <Card className="p-0">
      <div className="p-5 pb-3">
        <SectionTitle
          kicker="Holdings"
          title={`${positions.length} position${positions.length === 1 ? "" : "s"}`}
          action={
            <Link href="/trade" className="rounded-xl bg-ink px-3.5 py-2 text-sm font-semibold text-paper transition hover:bg-ink-2">
              Trade
            </Link>
          }
        />
      </div>
      {positions.length === 0 ? (
        <EmptyState icon="💼" title="Your ₹1 crore is waiting" body="Start with something you understand. Every first trade earns the Opening Bell badge." action={<Link href="/trade" className="rounded-xl bg-crimson px-4 py-2.5 text-sm font-semibold text-white">Make your first trade</Link>} />
      ) : (
        <ul className="divide-y divide-line-soft">
          {list.map((p) => {
            const q = quotes.get(p.symbol);
            return (
              <li key={p.symbol}>
                <Link href={`/trade?symbol=${encodeURIComponent(p.symbol)}`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-paper">
                  <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: ASSET_CLASS_COLOR[p.assetClass] }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{p.name}</span>
                      <SourceTag source={q?.source} stale={q?.stale} />
                    </div>
                    <div className="num text-xs text-muted">
                      {p.assetClass === "EQUITY" ? `${getInstrument(p.symbol)?.exchange ?? ""} · ` : ""}
                      {formatQty(p.qty)} {p.unit}s · avg {formatINR(p.avgCost)}
                    </div>
                  </div>
                  <div className="text-right">
                    <AnimatedNumber value={p.currentValue} format={(n) => formatINR(n, { whole: true })} className="block font-semibold" />
                    <Delta value={p.pnl} pct={p.pnlPct} className="text-xs" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {limit && positions.length > limit ? (
        <Link href="/history" className="block border-t border-line-soft py-3 text-center text-sm font-medium text-muted hover:text-ink">
          View all {positions.length} holdings
        </Link>
      ) : null}
    </Card>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Skeleton className="h-[330px] rounded-3xl" />
        <div className="space-y-5">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-44 rounded-3xl" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24 rounded-3xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-3xl" />
    </div>
  );
}
