"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityFeed } from "@/components/ActivityFeed";
import { IconDatabase, IconGrid, IconLogout, IconSearch, IconSettings, IconUsers } from "@/components/icons";
import { useApp } from "@/components/providers/app";
import { useRankings, type RankRow } from "@/components/providers/selectors";
import { useSnackbar } from "@/components/providers/snackbar";
import { AnimatedNumber, Avatar, Logo, MarketPills, Segmented } from "@/components/ui";
import { download, toCsv } from "@/lib/csv";
import { localStore, migrate, type Backup } from "@/lib/data/local-store";
import type { AppState } from "@/lib/data/types";
import { DEMO_PIN } from "@/lib/data/seed";
import type { ChallengeConfig } from "@/lib/config";
import { formatAgo, formatCompactINR, formatINR, formatIST, formatPct, formatQty } from "@/lib/format";
import { todayIST } from "@/lib/game/quests";
import { getInstrument } from "@/lib/instruments";
import { deployCapEnds } from "@/lib/locks";

type Tab = "overview" | "students" | "settings" | "data";

const TABS: { id: Tab; label: string; Icon: typeof IconGrid }[] = [
  { id: "overview", label: "Overview", Icon: IconGrid },
  { id: "students", label: "Students", Icon: IconUsers },
  { id: "settings", label: "Settings", Icon: IconSettings },
  { id: "data", label: "Data", Icon: IconDatabase },
];

export default function FacultyConsole() {
  const { state, session, board, logout, track } = useApp();
  const rows = useRankings();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [verified, setVerified] = useState(false);

  // The cookie is the source of truth; restore the local session if it's missing.
  useEffect(() => {
    track(fetch("/api/auth/faculty").then((r) => r.json()))
      .then((d) => {
        if (!d.session) router.replace("/faculty/login");
        else {
          if (localStore.getSession()?.role !== "faculty")
            localStore.setSession({ role: "faculty", name: d.session.name, email: d.session.email, at: new Date().toISOString() });
          setVerified(true);
        }
      })
      .catch(() => setVerified(true));
  }, [router, track]);

  const ready = verified && state && rows;

  return (
    <div className="min-h-dvh bg-console text-white">
      <header className="sticky top-0 z-40 border-b border-white/8 bg-console/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo dark />
          <nav className="hidden gap-1 rounded-2xl bg-white/5 p-1 md:flex">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} onClick={() => setTab(id)} className={`relative flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${tab === id ? "text-night" : "text-white/60 hover:text-white"}`}>
                {tab === id ? <motion.span layoutId="fac-pill" className="absolute inset-0 rounded-xl bg-white" transition={{ type: "spring", stiffness: 500, damping: 38 }} /> : null}
                <Icon width={16} height={16} className="relative" />
                <span className="relative">{label}</span>
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-semibold">{session?.role === "faculty" ? session.name : "Faculty"}</div>
              <div className="text-[11px] text-white/45">{session?.role === "faculty" ? session.email : ""}</div>
            </div>
            <button
              onClick={async () => {
                await logout();
                router.replace("/faculty/login");
              }}
              className="grid h-10 w-10 place-items-center rounded-xl bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              aria-label="Sign out"
            >
              <IconLogout width={18} height={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 md:pb-12">
        {!ready ? (
          <ConsoleSkeleton />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
              {tab === "overview" ? <Overview rows={rows} markets={board?.markets} goStudents={() => setTab("students")} /> : null}
              {tab === "students" ? <Students rows={rows} /> : null}
              {tab === "settings" ? <Settings config={state.config} /> : null}
              {tab === "data" ? <DataTab rows={rows} /> : null}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-white/8 bg-console-2/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} onClick={() => setTab(id)} className={`flex flex-col items-center gap-0.5 py-2.5 text-[10.5px] font-semibold ${tab === id ? "text-white" : "text-white/45"}`}>
            <Icon width={20} height={20} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ---------------- shared dark primitives ---------------- */

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl border border-white/8 bg-console-2 p-5 ${className}`}>{children}</section>;
}

function PanelTitle({ kicker, title, action }: { kicker?: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        {kicker ? <div className="kicker mb-1 text-[#ff6b86]">{kicker}</div> : null}
        <h2 className="font-serif text-xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

function DarkButton({ children, variant = "ghost", className = "", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "ghost" | "primary" | "danger" | "lime" }) {
  const v = {
    ghost: "bg-white/6 text-white hover:bg-white/12",
    primary: "bg-crimson text-white hover:bg-crimson-deep",
    danger: "border border-crimson/50 text-[#ff8aa1] hover:bg-crimson/15",
    lime: "bg-lime text-night hover:brightness-95",
  }[variant];
  return (
    <button {...p} className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition active:scale-[0.97] disabled:opacity-40 ${v} ${className}`}>
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, label, hint, danger }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; danger?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint ? <span className="block text-xs text-white/45">{hint}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${checked ? (danger ? "bg-crimson" : "bg-lime") : "bg-white/15"}`}
      >
        <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 35 }} className={`absolute top-1 h-5 w-5 rounded-full shadow ${checked ? (danger ? "bg-white" : "bg-night") : "bg-white"}`} style={{ left: checked ? 24 : 4 }} />
      </button>
    </label>
  );
}

function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Close" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal
            aria-label={title}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl border border-white/10 bg-console-2 p-6 text-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-serif text-2xl">{title}</h3>
              <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-lg text-white/60 hover:text-white" aria-label="Close">
                ×
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/* ---------------- Overview ---------------- */

function Overview({ rows, markets, goStudents }: { rows: RankRow[]; markets?: Parameters<typeof MarketPills>[0]["markets"]; goStudents: () => void }) {
  const { state, act } = useApp();
  const snack = useSnackbar();
  const s = state!;
  const aum = rows.reduce((a, r) => a + r.summary.totalValue, 0);
  const avg = rows.length ? rows.reduce((a, r) => a + r.summary.pctReturn, 0) / rows.length : 0;
  const today = todayIST();
  const tradesToday = s.transactions.filter((t) => todayIST(new Date(t.at)) === today).length;
  const badges = rows.reduce((a, r) => a + r.badges, 0);
  const activeToday = rows.filter((r) => s.game[r.student.id]?.lastCheckIn === today).length;

  const setFrozen = async (v: boolean) => {
    const r = await act({ kind: "updateConfig", patch: { tradingFrozen: v } });
    if (!r.ok) return snack.show({ kind: "error", title: "Couldn't change trading", body: r.error });
    snack.show({ kind: v ? "info" : "success", icon: v ? "❄" : "▶", title: v ? "Trading frozen for everyone" : "Trading resumed", body: v ? "Students can still view portfolios." : "Orders are open again." });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker text-[#ff6b86]">Faculty console</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl">{s.config.name}</h1>
          <p className="mt-1 text-sm text-white/50">
            {s.config.startDate} → {s.config.endDate} (IST)
          </p>
        </div>
        <MarketPills markets={markets} dark />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { l: "Students", v: rows.length, f: (n: number) => Math.round(n).toString(), sub: `${activeToday} active today` },
          { l: "Total AUM", v: aum, f: formatCompactINR, sub: "across all portfolios" },
          { l: "Avg return", v: avg, f: (n: number) => formatPct(n), sub: "since start", tone: true },
          { l: "Trades today", v: tradesToday, f: (n: number) => Math.round(n).toString(), sub: `${s.transactions.length} all-time` },
          { l: "Badges earned", v: badges, f: (n: number) => Math.round(n).toString(), sub: "by the batch" },
        ].map((k) => (
          <Panel key={k.l} className="p-4">
            <div className="kicker text-white/45">{k.l}</div>
            <AnimatedNumber value={k.v} format={k.f} className={`mt-1.5 block font-serif text-2xl sm:text-3xl ${k.tone ? (k.v >= 0 ? "text-lime" : "text-[#ff8aa1]") : ""}`} />
            <div className="mt-1 text-xs text-white/40">{k.sub}</div>
          </Panel>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-5">
          <Panel className={s.config.tradingFrozen ? "border-crimson/40 bg-gradient-to-br from-crimson/15 to-console-2" : ""}>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="kicker text-white/45">Trading status</div>
                <div className="mt-1 font-serif text-2xl">{s.config.tradingFrozen ? "Frozen" : "Open to students"}</div>
                <p className="mt-1 text-sm text-white/50">{s.config.tradingFrozen ? "No orders can be placed until you resume." : "Market-hour rules still apply."}</p>
              </div>
              <DarkButton variant={s.config.tradingFrozen ? "lime" : "danger"} onClick={() => setFrozen(!s.config.tradingFrozen)}>
                {s.config.tradingFrozen ? "Resume trading" : "Freeze trading"}
              </DarkButton>
            </div>
          </Panel>

          <Panel>
            <PanelTitle kicker="Standings" title="Top of the batch" action={<button onClick={goStudents} className="text-sm text-white/55 hover:text-white">All students →</button>} />
            <ul className="space-y-1">
              {rows.slice(0, 5).map((r) => (
                <li key={r.student.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-white/4">
                  <span className="num w-6 text-center font-serif text-lg text-white/70">{r.rank}</span>
                  <Avatar name={r.student.name} hue={r.student.hue} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.student.name}</div>
                    <div className="text-xs text-white/45">
                      {r.student.rollNo} · Lv {r.level.level} · {r.badges} badges
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="num text-sm font-semibold">{formatINR(r.summary.totalValue, { whole: true })}</div>
                    <div className={`num text-xs ${r.summary.pctReturn >= 0 ? "text-lime" : "text-[#ff8aa1]"}`}>{formatPct(r.summary.pctReturn)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <Panel>
          <PanelTitle kicker="Live" title="Activity" />
          <ActivityFeed state={s} dark limit={12} />
        </Panel>
      </div>
    </div>
  );
}

/* ---------------- Students ---------------- */

function Students({ rows }: { rows: RankRow[] }) {
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { state } = useApp();
  const list = rows.filter((r) => !q || `${r.student.name} ${r.student.rollNo}`.toLowerCase().includes(q.toLowerCase()));
  const open = rows.find((r) => r.student.id === openId) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker text-[#ff6b86]">Roster</p>
          <h1 className="mt-1 font-serif text-3xl">Students</h1>
        </div>
        <div className="flex gap-2">
          <label className="relative block flex-1 sm:w-72">
            <IconSearch width={16} height={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or roll no." className="field-dark !pl-9" />
          </label>
          <DarkButton variant="primary" onClick={() => setAdding(true)}>
            + Add
          </DarkButton>
        </div>
      </div>

      <Panel className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-white/40">
              <tr className="border-b border-white/8">
                <th className="px-5 py-3">#</th>
                <th className="px-3 py-3">Student</th>
                <th className="px-3 py-3 text-right">Value</th>
                <th className="px-3 py-3 text-right">Return</th>
                <th className="px-3 py-3 text-right">XP</th>
                <th className="px-3 py-3 text-right">Trades</th>
                <th className="px-5 py-3 text-right">Last seen</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.student.id} onClick={() => setOpenId(r.student.id)} className="cursor-pointer border-b border-white/5 transition hover:bg-white/4">
                  <td className="num px-5 py-3 font-serif text-base text-white/70">{r.rank}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={r.student.name} hue={r.student.hue} size={34} />
                      <div>
                        <div className="font-medium">{r.student.name}</div>
                        <div className="text-xs text-white/45">
                          {r.student.rollNo}
                          {r.student.demo ? " · demo" : ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="num px-3 py-3 text-right">{formatINR(r.summary.totalValue, { whole: true })}</td>
                  <td className={`num px-3 py-3 text-right ${r.summary.pctReturn >= 0 ? "text-lime" : "text-[#ff8aa1]"}`}>{formatPct(r.summary.pctReturn)}</td>
                  <td className="num px-3 py-3 text-right">
                    {r.xp.toLocaleString("en-IN")} <span className="text-white/40">· L{r.level.level}</span>
                  </td>
                  <td className="num px-3 py-3 text-right">{r.txns.length}</td>
                  <td className="px-5 py-3 text-right text-white/50">{state!.game[r.student.id]?.lastCheckIn ?? "never"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!list.length ? <p className="p-8 text-center text-sm text-white/50">No students match “{q}”.</p> : null}
      </Panel>

      <StudentDrawer row={open} onClose={() => setOpenId(null)} />
      <AddStudent open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function StudentDrawer({ row, onClose }: { row: RankRow | null; onClose: () => void }) {
  const { act } = useApp();
  const snack = useSnackbar();
  const [xp, setXp] = useState("50");
  const [reason, setReason] = useState("Great viva answer");
  const [pin, setPin] = useState("");
  const [confirmFor, setConfirmFor] = useState<{ id: string; kind: "reset" | "remove" } | null>(null);
  const confirm = confirmFor && confirmFor.id === row?.student.id ? confirmFor.kind : null;
  const setConfirm = (kind: "reset" | "remove" | null) => setConfirmFor(kind && row ? { id: row.student.id, kind } : null);

  useEffect(() => {
    if (!row) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [row, onClose]);

  return (
    <AnimatePresence>
      {row ? (
        <motion.div className="fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 340, damping: 36 }}
            className="absolute inset-y-0 right-0 w-full max-w-xl overflow-y-auto border-l border-white/10 bg-console-2 p-6"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <Avatar name={row.student.name} hue={row.student.hue} size={56} />
                <div>
                  <div className="font-serif text-2xl">{row.student.name}</div>
                  <div className="text-sm text-white/50">
                    {row.student.rollNo} · Rank #{row.rank} · {row.league.name}
                  </div>
                </div>
              </div>
              <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-white/8 text-xl text-white/60 hover:text-white" aria-label="Close">
                ×
              </button>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2.5">
              {[
                ["Value", formatCompactINR(row.summary.totalValue)],
                ["Return", formatPct(row.summary.pctReturn)],
                ["Cash", formatCompactINR(row.summary.cash)],
                ["XP", `${row.xp} · L${row.level.level}`],
                ["Streak", `${row.streak} days`],
                ["Badges", String(row.badges)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-white/5 p-3">
                  <div className="text-[11px] text-white/45">{k}</div>
                  <div className="num mt-0.5 font-semibold">{v}</div>
                </div>
              ))}
            </div>

            <h4 className="kicker mt-7 text-white/45">Holdings</h4>
            <ul className="mt-2 divide-y divide-white/6 rounded-2xl bg-white/4">
              {row.positions.length ? (
                row.positions.map((p) => (
                  <li key={p.symbol} className="flex justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="truncate">
                      {p.name} <span className="text-white/40">· {formatQty(p.qty)} {p.unit}s</span>
                    </span>
                    <span className={`num shrink-0 ${p.pnl >= 0 ? "text-lime" : "text-[#ff8aa1]"}`}>{formatCompactINR(p.currentValue)}</span>
                  </li>
                ))
              ) : (
                <li className="px-4 py-3 text-sm text-white/50">All cash.</li>
              )}
            </ul>

            <h4 className="kicker mt-7 text-white/45">Recent trades</h4>
            <ul className="mt-2 space-y-1 text-sm">
              {[...row.txns]
                .sort((a, b) => b.at.localeCompare(a.at))
                .slice(0, 6)
                .map((t) => (
                  <li key={t.id} className="flex justify-between gap-3 rounded-xl px-3 py-2 hover:bg-white/4">
                    <span className="truncate">
                      <b className={t.side === "BUY" ? "text-lime" : "text-[#ff8aa1]"}>{t.side}</b> {getInstrument(t.symbol)?.name}
                    </span>
                    <span className="shrink-0 text-white/45">{formatAgo(t.at)}</span>
                  </li>
                ))}
              {!row.txns.length ? <li className="px-3 py-2 text-white/50">No trades yet.</li> : null}
            </ul>

            <h4 className="kicker mt-7 text-white/45">Reward</h4>
            <div className="mt-2 grid grid-cols-[90px_1fr_auto] gap-2">
              <input value={xp} onChange={(e) => setXp(e.target.value.replace(/\D/g, ""))} className="field-dark num" aria-label="XP amount" />
              <input value={reason} onChange={(e) => setReason(e.target.value)} className="field-dark" aria-label="Reason" />
              <DarkButton
                variant="lime"
                disabled={!Number(xp) || !reason.trim()}
                onClick={async () => {
                  const r = await act({ kind: "awardXp", id: row.student.id, amount: Math.min(1000, Number(xp)), reason: reason.trim() });
                  if (!r.ok) return snack.show({ kind: "error", title: "Couldn't award XP", body: r.error });
                  snack.show({ kind: "xp", title: `+${xp} XP to ${row.student.name.split(" ")[0]}`, body: reason });
                }}
              >
                Award
              </DarkButton>
            </div>

            <h4 className="kicker mt-7 text-white/45">Account</h4>
            <div className="mt-2 flex gap-2">
              <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="New 4-digit PIN" className="field-dark num" inputMode="numeric" />
              <DarkButton
                disabled={pin.length !== 4}
                onClick={async () => {
                  const r = await act({ kind: "setPin", id: row.student.id, pin });
                  if (!r.ok) return snack.show({ kind: "error", title: "Couldn't set PIN", body: r.error });
                  setPin("");
                  snack.show({ kind: "success", title: "PIN updated" });
                }}
              >
                Set PIN
              </DarkButton>
            </div>

            <div className="mt-7 rounded-2xl border border-crimson/30 p-4">
              <div className="text-sm font-semibold text-[#ff8aa1]">Danger zone</div>
              {confirm ? (
                <div className="mt-3">
                  <p className="text-sm text-white/70">
                    {confirm === "reset"
                      ? `Reset ${row.student.name} to ₹1 crore cash and clear their trades, XP and badges?`
                      : `Remove ${row.student.name} from the challenge entirely?`}{" "}
                    A backup is saved first.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <DarkButton onClick={() => setConfirm(null)}>Cancel</DarkButton>
                    <DarkButton
                      variant="primary"
                      onClick={async () => {
                        const r = await act(confirm === "reset" ? { kind: "resetStudent", id: row.student.id } : { kind: "removeStudent", id: row.student.id });
                        if (!r.ok) {
                          setConfirm(null);
                          return snack.show({ kind: "error", title: `Couldn't ${confirm} this student`, body: r.error });
                        }
                        if (confirm === "remove") onClose();
                        snack.show({ kind: "info", title: confirm === "reset" ? "Student reset" : "Student removed", body: "Restore it from Data → Backups if needed." });
                        setConfirm(null);
                      }}
                    >
                      Yes, {confirm}
                    </DarkButton>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex gap-2">
                  <DarkButton variant="danger" onClick={() => setConfirm("reset")}>
                    Reset portfolio
                  </DarkButton>
                  <DarkButton variant="danger" onClick={() => setConfirm("remove")}>
                    Remove student
                  </DarkButton>
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function AddStudent({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { act } = useApp();
  const snack = useSnackbar();
  const [name, setName] = useState("");
  const [roll, setRoll] = useState("");
  const [pin, setPin] = useState(DEMO_PIN);
  const [error, setError] = useState<string | null>(null);

  return (
    <Modal open={open} onClose={onClose} title="Add a student">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await act({ kind: "addStudent", name, rollNo: roll, pin });
          if (!r.ok) setError(r.error);
          else {
            snack.show({ kind: "success", icon: "👋", title: `${name} added`, body: `Roll ${roll.toUpperCase()} · PIN ${pin}` });
            setName("");
            setRoll("");
            setError(null);
            onClose();
          }
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-sm text-white/70">Full name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="field-dark" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-sm text-white/70">Roll number</span>
            <input required value={roll} onChange={(e) => setRoll(e.target.value)} className="field-dark uppercase" placeholder="OC26-11" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm text-white/70">4-digit PIN</span>
            <input required value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} className="field-dark num" inputMode="numeric" />
          </label>
        </div>
        {error ? <p className="rounded-xl bg-crimson/15 px-3 py-2 text-sm text-[#ff8aa1]">{error}</p> : null}
        <DarkButton variant="primary" className="w-full" type="submit">
          Add student with ₹1 crore
        </DarkButton>
      </form>
    </Modal>
  );
}

/* ---------------- Settings ---------------- */

function Settings({ config }: { config: ChallengeConfig }) {
  const { act } = useApp();
  const snack = useSnackbar();
  const [c, setC] = useState(config);
  const set = <K extends keyof ChallengeConfig>(k: K, v: ChallengeConfig[K]) => setC((p) => ({ ...p, [k]: v }));
  const dirty = JSON.stringify(c) !== JSON.stringify(config);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker text-[#ff6b86]">Rules</p>
        <h1 className="mt-1 font-serif text-3xl">Challenge settings</h1>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelTitle kicker="Window" title="Dates & trading" />
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-xs text-white/55">Start date (IST)</span>
              <input type="date" value={c.startDate} onChange={(e) => set("startDate", e.target.value)} className="field-dark [color-scheme:dark]" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs text-white/55">End date (IST)</span>
              <input type="date" value={c.endDate} onChange={(e) => set("endDate", e.target.value)} className="field-dark [color-scheme:dark]" />
            </label>
          </div>
          <div className="mt-3 divide-y divide-white/6">
            <Toggle label="Freeze all trading" hint="Stops every order immediately" checked={c.tradingFrozen} onChange={(v) => set("tradingFrozen", v)} danger />
            <Toggle label="Enforce market hours" hint="NSE/BSE 9:15–3:30 · MCX 9:00–11:30/11:55 pm" checked={c.enforceMarketHours} onChange={(v) => set("enforceMarketHours", v)} />
            <Toggle label="Allow short selling" hint="Off: students can only sell what they hold" checked={c.allowShort} onChange={(v) => set("allowShort", v)} />
          </div>
        </Panel>
        <Panel>
          <PanelTitle kicker="Realism" title="Costs & limits" />
          <Toggle label="Apply brokerage & slippage" hint="Exchange-traded assets only; funds fill at NAV" checked={c.costsEnabled} onChange={(v) => set("costsEnabled", v)} />
          <div className="mt-3 grid grid-cols-3 gap-3">
            {(
              [
                ["brokerageBps", "Brokerage (bps)"],
                ["brokerageCap", "Cap ₹/order"],
                ["slippageBps", "Slippage (bps)"],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="block">
                <span className="mb-1.5 block text-xs text-white/55">{l}</span>
                <input type="number" min={0} value={c[k]} onChange={(e) => set(k, Number(e.target.value))} className="field-dark num" />
              </label>
            ))}
          </div>
        </Panel>
        <Panel className="lg:col-span-2">
          <PanelTitle kicker="Guardrails" title="Portfolio locks" />
          <Toggle
            label="Enforce portfolio locks"
            hint="Blocks new buys that break a limit. Selling is never blocked; nothing is force-sold."
            checked={c.locksEnabled}
            onChange={(v) => set("locksEnabled", v)}
          />
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                ["maxInstrumentPct", "One instrument, max %"],
                ["maxEquityPct", "Equities, max %"],
                ["maxCommodityPct", "Commodities, max %"],
                ["maxPreciousPct", "Gold & silver, max %"],
                ["deployCapPct", "Month-1 deployed, max %"],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="block">
                <span className="mb-1.5 block text-xs text-white/55">{l}</span>
                <input type="number" min={0} max={100} value={c[k]} disabled={!c.locksEnabled} onChange={(e) => set(k, Number(e.target.value))} className="field-dark num disabled:opacity-40" />
              </label>
            ))}
            <label className="block">
              <span className="mb-1.5 block text-xs text-white/55">Month-1 cap ends</span>
              <input
                type="date"
                value={deployCapEnds(c)}
                disabled={!c.locksEnabled}
                onChange={(e) => set("deployCapUntil", e.target.value)}
                className="field-dark [color-scheme:dark] disabled:opacity-40"
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-white/45">
            % of live portfolio value after the trade; the month-1 cap is on cost deployed, as % of starting capital. 0 turns a lock off. Equities include equity ETFs and
            equity mutual funds; Gold BeES counts as gold.
          </p>
        </Panel>
        <Panel className="lg:col-span-2">
          <PanelTitle kicker="Students see this" title="Announcement banner" />
          <textarea value={c.announcement} onChange={(e) => set("announcement", e.target.value)} rows={3} maxLength={240} className="field-dark resize-none" placeholder="Leave empty to hide the banner." />
          <div className="mt-1 text-right text-xs text-white/40">{c.announcement.length}/240</div>
        </Panel>
      </div>
      <div className="sticky bottom-20 z-10 flex justify-end gap-2 md:bottom-4">
        <AnimatePresence>
          {dirty ? (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="flex gap-2 rounded-2xl border border-white/10 bg-console-3/95 p-2 shadow-2xl backdrop-blur">
              <DarkButton onClick={() => setC(config)}>Discard</DarkButton>
              <DarkButton
                variant="primary"
                onClick={async () => {
                  if (c.endDate < c.startDate) {
                    snack.show({ kind: "error", title: "End date is before start date" });
                    return;
                  }
                  const r = await act({ kind: "updateConfig", patch: c });
                  if (!r.ok) return snack.show({ kind: "error", title: "Settings not saved", body: r.error });
                  snack.show({ kind: "success", title: "Settings saved", body: "Students see the new rules immediately." });
                }}
              >
                Save changes
              </DarkButton>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------------- Data ---------------- */

type BackupRow = { key: string; at: string; reason: string; ref: number; students?: number; trades?: number };

function DataTab({ rows }: { rows: RankRow[] }) {
  const { state, act, backend, track, sync } = useApp();
  const remote = backend === "supabase";
  const snack = useSnackbar();
  const fileRef = useRef<HTMLInputElement>(null);
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [confirmAll, setConfirmAll] = useState(false);
  const [usage, setUsage] = useState(0);

  useEffect(() => {
    // Refresh the backup list whenever the data changes.
    if (remote) {
      let live = true;
      fetch("/api/backups", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { backups?: { id: number; at: string; reason: string }[] }) => live && setBackups((d.backups ?? []).map((b) => ({ key: String(b.id), at: b.at, reason: b.reason, ref: b.id }))))
        .catch(() => {});
      return () => {
        live = false;
      };
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBackups(localStore.backups().map((b: Backup, i) => ({ key: b.at, at: b.at, reason: b.reason, ref: i, students: b.state.students.length, trades: b.state.transactions.length })));
    setUsage(localStore.usage());
  }, [state?.rev, state?.updatedAt, remote]);

  const restore = async (b: BackupRow) => {
    if (remote) {
      const res = await track(fetch("/api/backups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: b.ref }) })).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) return snack.show({ kind: "error", title: "Restore failed", body: body.error ?? "Check your connection." });
      await sync();
    } else if (!localStore.restore(b.ref)) return snack.show({ kind: "error", title: "Restore failed" });
    snack.show({ kind: "success", title: "Snapshot restored", body: "Current data was backed up first." });
  };

  const stamp = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const exportResults = () => {
    const at = formatIST(new Date());
    download(
      `outclass-results-${stamp}.csv`,
      toCsv(
        ["Rank", "Roll No", "Name", "Total value (INR)", "Absolute return (INR)", "Return %", "Cash (INR)", "Holdings", "Trades", "XP", "Level", "Badges", "Streak", "Exported (IST)"],
        rows.map((r) => [r.rank, r.student.rollNo, r.student.name, r.summary.totalValue.toFixed(2), r.summary.absReturn.toFixed(2), r.summary.pctReturn.toFixed(4), r.summary.cash.toFixed(2), r.positions.length, r.txns.length, r.xp, r.level.level, r.badges, r.streak, at]),
      ),
    );
    snack.show({ kind: "success", title: "Results exported" });
  };

  const exportTrades = () => {
    const byId = new Map(state!.students.map((s) => [s.id, s]));
    download(
      `outclass-trades-${stamp}.csv`,
      toCsv(
        ["Time (IST)", "Roll No", "Name", "Side", "Symbol", "Instrument", "Quantity", "Fill price", "Charges", "Cash impact"],
        [...state!.transactions]
          .sort((a, b) => a.at.localeCompare(b.at))
          .map((t) => [formatIST(t.at), byId.get(t.studentId)?.rollNo, byId.get(t.studentId)?.name, t.side, t.symbol, getInstrument(t.symbol)?.name, t.qty, t.price.toFixed(2), t.fees.toFixed(2), t.cashFlow.toFixed(2)]),
      ),
    );
    snack.show({ kind: "success", title: "All trades exported" });
  };

  const exportBackup = async () => {
    let full: AppState | null | undefined = state;
    if (remote) {
      // The live view keeps only recent chart points: fetch the complete copy.
      const res = await track(fetch("/api/backups?full=1", { cache: "no-store" })).catch(() => null);
      full = res?.ok ? ((await res.json()).state as AppState) : null;
      if (!full) return snack.show({ kind: "error", title: "Backup failed", body: "Couldn't reach the database." });
    }
    download(`outclass-backup-${stamp}.json`, JSON.stringify(full), "application/json");
    snack.show({ kind: "success", title: "Full backup downloaded", body: "Keep it safe. You can import it on any device." });
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker text-[#ff6b86]">Data</p>
        <h1 className="mt-1 font-serif text-3xl">Exports, backups & storage</h1>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelTitle kicker="Grading" title="Exports" />
          <div className="grid gap-2 sm:grid-cols-2">
            <DarkButton variant="lime" onClick={exportResults}>
              Results CSV
            </DarkButton>
            <DarkButton onClick={exportTrades}>All trades CSV</DarkButton>
          </div>
          <p className="mt-3 text-xs text-white/45">INR values, IST timestamps. Opens cleanly in Excel and Google Sheets.</p>
        </Panel>

        <Panel>
          <PanelTitle kicker="Where data lives" title="Storage" />
          {remote ? (
            <div className="flex items-start gap-3 rounded-2xl bg-white/5 p-4">
              <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full bg-lime" />
              <div className="text-sm">
                <div className="font-semibold">Supabase: shared cloud database</div>
                <p className="mt-1 text-white/55">
                  Every trade is saved on the server and seen on every device. Each browser also keeps an offline copy, and a full backup is stored in the database before any reset, removal, restore or settings change.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3 rounded-2xl bg-white/5 p-4">
                <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" />
                <div className="text-sm">
                  <div className="font-semibold">Local mode: saved in this browser</div>
                  <p className="mt-1 text-white/55">
                    Every change saves instantly to this device and survives refreshes and redeploys. Supabase is not connected, so other devices don&apos;t see this data.
                  </p>
                </div>
              </div>
              <div className="mt-3 flex justify-between text-xs text-white/45">
                <span>Used</span>
                <span className="num">{(usage / 1024).toFixed(0)} KB of ~5,000 KB</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-lime" style={{ width: `${Math.min(100, (usage / (5 * 1024 * 1024)) * 100)}%` }} />
              </div>
            </>
          )}
        </Panel>

        <Panel>
          <PanelTitle kicker="Safety net" title="Backups" />
          <div className="grid gap-2 sm:grid-cols-2">
            <DarkButton onClick={exportBackup}>Download backup (.json)</DarkButton>
            <DarkButton onClick={() => fileRef.current?.click()}>Import backup…</DarkButton>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const imported = migrate(JSON.parse(await f.text()));
                  if (!imported) throw new Error("This file is not a valid challenge backup.");
                  const r = await act({ kind: "replaceAll", state: imported, reason: "Before import" });
                  if (!r.ok) throw new Error(r.error);
                  snack.show({ kind: "success", title: "Backup imported", body: "Your previous data was saved as an automatic backup." });
                } catch (err) {
                  snack.show({ kind: "error", title: "Import failed", body: err instanceof Error ? err.message : "Unreadable file." });
                }
              }}
            />
          </div>
          <h4 className="kicker mt-5 text-white/45">Automatic snapshots</h4>
          <ul className="mt-2 space-y-1">
            {backups.length ? (
              backups.map((b) => (
                <li key={b.key} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-white/4">
                  <span>
                    <span className="font-medium">{b.reason}</span>
                    <span className="block text-xs text-white/45">
                      {formatIST(b.at)}
                      {b.students != null ? ` · ${b.students} students · ${b.trades} trades` : ""}
                    </span>
                  </span>
                  <button
                    className="shrink-0 rounded-lg bg-white/8 px-2.5 py-1 text-xs font-semibold hover:bg-white/15"
                    onClick={() => restore(b)}
                  >
                    Restore
                  </button>
                </li>
              ))
            ) : (
              <li className="px-3 py-2 text-sm text-white/45">{remote ? "A snapshot is saved before every reset, removal, restore or settings change." : "Snapshots are taken every 30 minutes and before risky actions."}</li>
            )}
          </ul>
        </Panel>

        <Panel className="border-crimson/30">
          <PanelTitle kicker="Careful" title="Danger zone" />
          {!confirmAll ? (
            <DarkButton variant="danger" onClick={() => setConfirmAll(true)}>
              Reset every student
            </DarkButton>
          ) : (
            <div>
              <p className="text-sm text-white/70">This sets all {rows.length} students back to ₹1 crore cash and clears trades, XP and badges. A backup is saved first.</p>
              <div className="mt-3 flex gap-2">
                <DarkButton onClick={() => setConfirmAll(false)}>Cancel</DarkButton>
                <DarkButton
                  variant="primary"
                  onClick={async () => {
                    const r = await act({ kind: "resetAll" });
                    setConfirmAll(false);
                    if (!r.ok) return snack.show({ kind: "error", title: "Reset failed", body: r.error });
                    snack.show({ kind: "info", title: "Challenge reset", body: "Restore from Backups if this was a mistake." });
                  }}
                >
                  Yes, reset everyone
                </DarkButton>
              </div>
            </div>
          )}
        </Panel>
      </div>
      <p className="text-xs text-white/35">Last change {state ? formatAgo(state.updatedAt) : ""}.</p>
    </div>
  );
}

function ConsoleSkeleton() {
  return (
    <div className="space-y-5">
      <div className="skeleton-dark h-14 w-80" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="skeleton-dark h-28 rounded-3xl" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="skeleton-dark h-96 rounded-3xl" />
        <div className="skeleton-dark h-96 rounded-3xl" />
      </div>
    </div>
  );
}

// Keep the Segmented import used for future filters without lint noise.
void Segmented;
