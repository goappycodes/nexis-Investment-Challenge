"use client";

import { AnimatePresence, motion } from "motion/react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { levelInfo } from "@/lib/game/levels";
import { AppearancePicker, InstallButton, ThemeToggle } from "./app-chrome";
import { IconClock, IconFlame, IconHome, IconLogout, IconSpark, IconTrade, IconTrophy } from "./icons";
import { useApp } from "./providers/app";
import { useMe } from "./providers/selectors";
import { Avatar, Logo, Skeleton, TopProgress } from "./ui";

const TABS = [
  { href: "/", label: "Home", Icon: IconHome },
  { href: "/trade", label: "Trade", Icon: IconTrade },
  { href: "/leaderboard", label: "Ranks", Icon: IconTrophy },
  { href: "/rewards", label: "Rewards", Icon: IconSpark },
  { href: "/history", label: "History", Icon: IconClock },
];

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <TopProgress active /> : null;
}

export function StudentShell({ children }: { children: ReactNode }) {
  const { session, state, logout } = useApp();
  const router = useRouter();
  const path = usePathname();
  const me = useMe();

  // Route guard: students only.
  useEffect(() => {
    if (session === undefined) return;
    if (!session) router.replace("/login");
    else if (session.role === "faculty") router.replace("/faculty");
  }, [session, router]);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const announcement = state?.config.announcement?.trim();

  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-40 border-b border-line-soft bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="OUTCLASS home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 rounded-2xl bg-paper-2 p-1 md:flex">
            {TABS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`relative rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${active(href) ? "text-ink" : "text-muted hover:text-ink"}`}
              >
                {active(href) ? (
                  <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-xl bg-surface shadow-sm dark:bg-paper-3" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                ) : null}
                <span className="relative">{label}</span>
                <Pending />
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {me ? <AccountMenu onLogout={async () => { await logout(); router.replace("/login"); }} /> : <Skeleton className="h-10 w-32 rounded-full" />}
          </div>
        </div>
      </header>

      {announcement ? (
        <div className="border-b border-line-soft bg-night text-white">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 text-sm sm:px-6">
            <span className="kicker shrink-0 rounded-full bg-lime px-2 py-0.5 !text-[10px] text-night">Faculty</span>
            <p className="line-clamp-2 text-white/85">{announcement}</p>
          </div>
        </div>
      ) : null}
      {state?.config.tradingFrozen ? (
        <div className="bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
          <div className="mx-auto max-w-6xl px-4 py-2 text-sm font-medium sm:px-6">Trading is paused by the faculty. You can still view your portfolio.</div>
        </div>
      ) : null}

      <main className="mx-auto max-w-6xl px-4 pb-32 pt-6 sm:px-6 md:pb-16">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line-soft bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="grid grid-cols-5">
          {TABS.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={`relative flex flex-col items-center gap-0.5 pb-2 pt-2.5 text-[10.5px] font-semibold ${active(href) ? "text-ink" : "text-muted"}`}>
              {active(href) ? <motion.span layoutId="tab-dot" className="absolute top-0 h-[3px] w-8 rounded-b-full bg-crimson" /> : null}
              <Icon width={22} height={22} />
              {label}
              <Pending />
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

function AccountMenu({ onLogout }: { onLogout: () => void }) {
  const me = useMe()!;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const info = levelInfo(me.xp);

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2.5 rounded-full border border-line-soft bg-surface py-1 pl-1 pr-3 shadow-sm transition hover:border-line"
      >
        <Avatar name={me.student.name} hue={me.student.hue} size={32} />
        <span className="hidden text-left sm:block">
          <span className="block text-xs font-semibold leading-tight">{me.student.name.split(" ")[0]}</span>
          <span className="num block text-[10px] leading-tight text-muted">Lv {info.level} · {me.xp.toLocaleString("en-IN")} XP</span>
        </span>
        <span className="flex items-center gap-0.5 text-xs font-bold text-crimson">
          <IconFlame width={14} height={14} />
          {me.streak}
        </span>
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 top-12 z-50 w-64 origin-top-right rounded-2xl border border-line-soft bg-surface p-2 shadow-2xl shadow-night/10"
          >
            <div className="flex items-center gap-3 rounded-xl p-2.5">
              <Avatar name={me.student.name} hue={me.student.hue} size={40} />
              <div className="min-w-0">
                <div className="truncate font-semibold">{me.student.name}</div>
                <div className="text-xs text-muted">{me.student.rollNo} · Rank #{me.rank}</div>
              </div>
            </div>
            <div className="mx-2.5 mb-2 mt-1 rounded-xl bg-paper-2 px-3 py-2 text-xs text-muted">
              Progress is saved on this device automatically.
            </div>
            <div className="px-2.5 pb-2 pt-1">
              <div className="kicker mb-1.5 !text-[10px] text-muted">Appearance</div>
              <AppearancePicker />
            </div>
            <InstallButton variant="menu" onDone={() => setOpen(false)} />
            <button role="menuitem" onClick={onLogout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-2 hover:bg-paper-2">
              <IconLogout width={18} height={18} /> Sign out
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
