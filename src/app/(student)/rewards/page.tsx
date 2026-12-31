"use client";

import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { useApp } from "@/components/providers/app";
import { useMe } from "@/components/providers/selectors";
import { LevelCard, QuestCard } from "@/components/student-widgets";
import { Card, Segmented, SectionTitle, Skeleton } from "@/components/ui";
import { formatAgo, formatIST } from "@/lib/format";
import { ACHIEVEMENTS } from "@/lib/game/achievements";
import { LEVEL_TITLES, xpForLevel } from "@/lib/game/levels";
import { todayIST } from "@/lib/game/quests";
import { RULES } from "@/lib/learn";
import { deployCapActive, deployCapEnds } from "@/lib/locks";

const TIER: Record<string, string> = {
  bronze: "from-orange-200 via-amber-100 to-orange-300",
  silver: "from-slate-200 via-white to-slate-300",
  gold: "from-amber-200 via-yellow-100 to-amber-400",
};

export default function RewardsPage() {
  const { state } = useApp();
  const me = useMe();
  const [filter, setFilter] = useState<"all" | "earned" | "locked">("all");

  const days = useMemo(() => {
    const out: { day: string; visited: boolean }[] = [];
    if (!me) return out; // never read the clock during prerender
    const visited = new Set(me?.game?.visitDays ?? []);
    const today = new Date(`${todayIST()}T00:00:00Z`);
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      out.push({ day: key, visited: visited.has(key) });
    }
    return out;
  }, [me]);

  if (!me || !state) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-56" />
        <div className="grid gap-5 lg:grid-cols-3">
          <Skeleton className="h-60 rounded-3xl" />
          <Skeleton className="h-60 rounded-3xl" />
          <Skeleton className="h-60 rounded-3xl" />
        </div>
        <Skeleton className="h-96 rounded-3xl" />
      </div>
    );
  }

  const earned = me.game?.achievements ?? {};
  const earnedCount = Object.keys(earned).length;
  const list = ACHIEVEMENTS.filter((a) => (filter === "all" ? true : filter === "earned" ? earned[a.id] : !earned[a.id]));

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker text-crimson">Rewards</p>
        <h1 className="mt-1 font-serif text-3xl sm:text-4xl">Your trophy room</h1>
        <p className="mt-1 text-muted">
          {earnedCount} of {ACHIEVEMENTS.length} badges · {me.xp.toLocaleString("en-IN")} XP
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <LevelCard me={me} />
        <QuestCard studentId={me.student.id} />
        <Card>
          <SectionTitle kicker="Streak" title={`${me.streak} day${me.streak === 1 ? "" : "s"} in a row`} />
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((d) => (
              <div
                key={d.day}
                title={d.day}
                className={`aspect-square rounded-lg ${d.visited ? "bg-crimson" : "bg-paper-2"} ${d.day === todayIST() ? "ring-2 ring-ink ring-offset-1 ring-offset-surface" : ""}`}
              />
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Last 4 weeks. Each filled square is a day you checked in.</p>
        </Card>
      </div>

      <Card>
        <SectionTitle
          kicker="Badges"
          title="Achievements"
          action={
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "earned", label: `Earned · ${earnedCount}` },
                { value: "locked", label: "Locked" },
              ]}
            />
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((a, i) => {
            const at = earned[a.id];
            return (
              <motion.div
                key={a.id}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.025 }}
                className={`relative rounded-2xl border p-4 text-center transition ${at ? "border-line-soft bg-surface shadow-sm" : "border-dashed border-line bg-paper"}`}
              >
                <div className={`mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br text-3xl shadow-inner ${at ? TIER[a.tier] : "from-paper-2 to-paper-3 grayscale"}`}>
                  <span className={at ? "" : "opacity-35"}>{a.icon}</span>
                </div>
                <div className={`mt-3 text-sm font-semibold ${at ? "" : "text-ink-3"}`}>{a.name}</div>
                <div className="mt-0.5 text-xs leading-snug text-muted">{a.description}</div>
                <div className={`num mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${at ? "bg-lime text-night" : "bg-paper-2 text-muted"}`}>
                  {at ? `Earned ${formatAgo(at)}` : `+${a.xp} XP`}
                </div>
                {at ? <span className="absolute right-3 top-3 text-[10px] font-bold uppercase tracking-wider text-muted">{a.tier}</span> : null}
              </motion.div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <SectionTitle kicker="Career ladder" title="Levels" />
          <ol className="space-y-1.5">
            {LEVEL_TITLES.map((t, i) => {
              const lvl = i + 1;
              const reached = me.level.level >= lvl;
              const current = me.level.level === lvl;
              return (
                <li key={t} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${current ? "bg-night text-white" : reached ? "bg-paper-2" : ""}`}>
                  <span className={`num grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${current ? "bg-lime text-night" : reached ? "bg-ink text-paper" : "bg-paper-2 text-muted"}`}>{lvl}</span>
                  <span className={`text-sm font-medium ${reached ? "" : "text-muted"}`}>{t}</span>
                  <span className={`num ml-auto text-xs ${current ? "text-white/60" : "text-muted"}`}>{xpForLevel(lvl).toLocaleString("en-IN")} XP</span>
                </li>
              );
            })}
          </ol>
        </Card>
        <Card>
          <SectionTitle kicker="XP log" title="How you earned it" />
          {me.game?.xpLog.length ? (
            <ul className="max-h-[440px] space-y-1 overflow-y-auto pr-1">
              {me.game.xpLog.map((x, i) => (
                <li key={i} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-paper">
                  <span className="num w-14 shrink-0 rounded-lg bg-lime/70 py-1 text-center text-xs font-bold text-night">+{x.amount}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{x.reason}</span>
                  <span className="shrink-0 text-[11px] text-muted" title={formatIST(x.at)}>
                    {formatAgo(x.at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Trade, check in and complete quests to earn XP.</p>
          )}
        </Card>
      </div>

      <Card>
        <SectionTitle kicker="Learn" title="The 12 rules" />
        <ol className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {RULES.map((r) => (
            <li key={r.n} className="flex gap-3">
              <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-paper-2 text-xs font-bold text-ink">{r.n}</span>
              <p className="text-sm leading-relaxed">
                <b className="font-semibold">{r.title}</b>
                {r.body ? <span className="text-muted"> {r.body}</span> : null}
              </p>
            </li>
          ))}
        </ol>
        {state.config.locksEnabled ? <Limits config={state.config} /> : null}
      </Card>
    </div>
  );
}

/** The portfolio locks, in plain words. */
function Limits({ config }: { config: NonNullable<ReturnType<typeof useApp>["state"]>["config"] }) {
  const items = [
    config.maxInstrumentPct > 0 && `Any one holding: up to ${config.maxInstrumentPct}% of your portfolio`,
    config.maxEquityPct > 0 && `Equities (stocks, equity ETFs and equity funds): up to ${config.maxEquityPct}%`,
    config.maxCommodityPct > 0 && `Crude, natural gas and base metals: up to ${config.maxCommodityPct}% combined`,
    config.maxPreciousPct > 0 && `Gold and silver: up to ${config.maxPreciousPct}% combined`,
    deployCapActive(config) &&
      `Until ${new Date(`${deployCapEnds(config)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}: invest at most ${config.deployCapPct}% of your starting ₹1 crore`,
  ].filter(Boolean) as string[];
  if (!items.length) return null;
  return (
    <div className="mt-6 rounded-2xl bg-paper p-4">
      <div className="text-sm font-semibold">Your portfolio limits</div>
      <p className="mt-0.5 text-xs text-muted">New buys that would break one of these are blocked. Selling is always allowed.</p>
      <ul className="mt-2.5 space-y-1 text-sm">
        {items.map((t) => (
          <li key={t} className="flex gap-2">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-crimson" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
