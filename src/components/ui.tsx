"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { formatPct, formatSignedINR } from "@/lib/format";
import { leagueFor, levelInfo, type League } from "@/lib/game/levels";
import type { MarketStatus } from "@/lib/market-hours";

/* ---------------- brand ---------------- */

export function Logo({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      {compact ? (
        <Image src="/brand/nexis-icon.png" alt="NEXIS" width={30} height={29} priority />
      ) : (
        <>
          <Image
            src={dark ? "/brand/nexis-logo-white.png" : "/brand/nexis-logo-dark.png"}
            alt="NEXIS"
            width={92}
            height={24}
            priority
            className={`h-[18px] w-auto sm:h-5 ${dark ? "" : "dark:hidden"}`}
          />
          {dark ? null : (
            <Image src="/brand/nexis-logo-white.png" alt="NEXIS" width={92} height={24} priority className="hidden h-[18px] w-auto sm:h-5 dark:block" />
          )}
        </>
      )}
      <span className={`h-5 w-px ${dark ? "bg-white/20" : "bg-line"}`} />
      <span className={`kicker !text-[0.62rem] leading-tight ${dark ? "text-white/70" : "text-ink-2"}`}>
        Outclass
        <span className={`block font-serif text-[0.8rem] normal-case tracking-normal ${dark ? "text-white" : "text-ink"}`}>
          ₹1 Crore Challenge
        </span>
      </span>
    </span>
  );
}

/* ---------------- layout ---------------- */

export function Card({ children, className = "", as: As = "div" }: { children: ReactNode; className?: string; as?: "div" | "section" }) {
  return <As className={`rounded-3xl border border-line-soft bg-surface p-5 shadow-[0_1px_0_rgba(11,12,16,0.03),0_8px_24px_-12px_rgba(11,12,16,0.08)] ${className}`}>{children}</As>;
}

export function SectionTitle({ kicker, title, action }: { kicker?: string; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        {kicker ? <div className="kicker mb-1 text-crimson">{kicker}</div> : null}
        <h2 className="font-serif text-xl leading-tight text-ink sm:text-2xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ink" | "ghost" | "outline" | "gain" | "loss" | "lime"; size?: "sm" | "md" | "lg" }) {
  const v = {
    primary: "bg-crimson text-white hover:bg-crimson-deep shadow-lg shadow-crimson/25",
    ink: "bg-ink text-paper hover:bg-ink-2",
    ghost: "text-ink-2 hover:bg-paper-2",
    outline: "border border-line bg-surface text-ink hover:border-ink/40",
    gain: "bg-gain text-white hover:brightness-110 shadow-lg shadow-gain/25",
    loss: "bg-loss text-white hover:brightness-110 shadow-lg shadow-loss/25",
    lime: "bg-lime text-night hover:brightness-95",
  }[variant];
  const s = { sm: "h-8 px-3 text-xs", md: "h-10 px-4 text-sm", lg: "h-12 px-5 text-base" }[size];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 ease-[var(--ease-premium)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 ${v} ${s} ${className}`}
    />
  );
}

/* ---------------- numbers ---------------- */

/** Tweens between values so portfolio numbers glide instead of jumping. */
export function AnimatedNumber({ value, format, className = "" }: { value: number; format: (n: number) => string; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const [flash, setFlash] = useState<"" | "up" | "down">("");

  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    setFlash(value > start ? "up" : "down");
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(start + (value - start) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    const clear = setTimeout(() => setFlash(""), 1100);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clear);
      from.current = value;
    };
  }, [value]);

  return (
    <span className={`num rounded-md transition-colors ${flash === "up" ? "animate-flash-up" : flash === "down" ? "animate-flash-down" : ""} ${className}`}>
      {format(shown)}
    </span>
  );
}

export function tone(v: number) {
  return v > 0 ? "text-gain" : v < 0 ? "text-loss" : "text-muted";
}

/** Signed change with an arrow glyph, so gain/loss never relies on colour alone. */
export function Delta({ value, pct, className = "", money = true }: { value?: number; pct?: number; className?: string; money?: boolean }) {
  const v = value ?? pct ?? 0;
  const arrow = v > 0 ? "▲" : v < 0 ? "▼" : "•";
  return (
    <span className={`num inline-flex items-center gap-1 font-medium ${tone(v)} ${className}`}>
      <span className="text-[0.65em]">{arrow}</span>
      {value !== undefined && money ? formatSignedINR(value).replace(/^[+-]/, "") : null}
      {pct !== undefined ? <span className={value !== undefined ? "opacity-80" : ""}>{value !== undefined ? `(${formatPct(pct).replace(/^[+-]/, "")})` : formatPct(pct).replace(/^[+-]/, "")}</span> : null}
    </span>
  );
}

export function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>{children}</span>;
}

/* ---------------- people & game ---------------- */

export function Avatar({ name, hue, size = 40, ring }: { name: string; hue: number; size?: number; ring?: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-white ${ring ? `ring-2 ring-offset-2 ring-offset-white ${ring}` : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(135deg, hsl(${hue} 70% 52%), hsl(${(hue + 40) % 360} 65% 38%))`,
      }}
    >
      {initials}
    </span>
  );
}

export function XpBar({ xp, dark = false, compact = false }: { xp: number; dark?: boolean; compact?: boolean }) {
  const info = levelInfo(xp);
  return (
    <div className="w-full">
      {!compact ? (
        <div className={`mb-1.5 flex justify-between text-xs ${dark ? "text-white/60" : "text-muted"}`}>
          <span className="num">{xp.toLocaleString("en-IN")} XP</span>
          <span className="num">{info.next ? `${info.toNext.toLocaleString("en-IN")} XP to Level ${info.level + 1}` : "Max level"}</span>
        </div>
      ) : null}
      <div className={`h-2 overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-paper-2"}`}>
        <div
          className="h-full rounded-full bg-gradient-to-r from-lime-deep to-lime transition-[width] duration-700 ease-[var(--ease-premium)]"
          style={{ width: `${Math.max(4, info.progress * 100)}%` }}
        />
      </div>
    </div>
  );
}

export function LevelBadge({ xp, size = "md" }: { xp: number; size?: "sm" | "md" }) {
  const info = levelInfo(xp);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full bg-night font-semibold text-white ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}>
      <span className="grid h-4 w-4 place-items-center rounded-full bg-lime text-[10px] font-bold text-night">{info.level}</span>
      {info.title}
    </span>
  );
}

export function LeagueBadge({ rank, total, league: given, size = "md" }: { rank?: number; total?: number; league?: League; size?: "sm" | "md" }) {
  const league = given ?? leagueFor(rank ?? 1, total ?? 1);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}
      style={{ borderColor: `${league.color}55`, color: league.color, background: `${league.color}12` }}
    >
      <span className="h-2 w-2 rotate-45 rounded-[2px]" style={{ background: league.color }} />
      {league.name}
    </span>
  );
}

/* ---------------- markets ---------------- */

export function MarketPills({ markets, dark = false }: { markets?: MarketStatus[]; dark?: boolean }) {
  if (!markets) return <Skeleton className="h-7 w-72" />;
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto">
      {markets.map((m) => (
        <span
          key={m.market}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            m.open ? (dark ? "bg-gain/20 text-emerald-300" : "bg-gain-soft text-gain") : dark ? "bg-white/8 text-white/60" : "bg-paper-2 text-muted"
          }`}
        >
          <span className="relative flex h-1.5 w-1.5">
            {m.open ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gain opacity-60" /> : null}
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${m.open ? "bg-gain" : "bg-muted/60"}`} />
          </span>
          <b className="font-semibold">{m.market}</b> {m.label}
        </span>
      ))}
    </div>
  );
}

export function SourceTag({ source, stale }: { source?: string; stale?: boolean }) {
  if (!source) return null;
  const kind = stale ? "stale" : source.startsWith("mock") ? "sim" : source.includes("NAV") ? "nav" : "live";
  const look = {
    sim: ["Sim", "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300", "Simulated price: no free live feed for this instrument"],
    stale: ["Paused", "bg-zinc-200 text-zinc-700 dark:bg-white/10 dark:text-zinc-300", "Live feed briefly unavailable: showing the last known price. Trading resumes when it returns."],
    nav: ["NAV", "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300", `Price source: ${source}`],
    live: ["Live", "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300", `Price source: ${source} (may be delayed up to 15 min)`],
  }[kind];
  return (
    <span title={look[2]} className={`rounded-md px-1.5 py-px text-[9px] font-bold uppercase tracking-wider ${look[1]}`}>
      {look[0]}
    </span>
  );
}

/* ---------------- feedback ---------------- */

/** Thin animated "snake" bar across the top while anything is loading. */
export function TopProgress({ active }: { active: boolean }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-x-0 top-0 z-[70] h-[3px] overflow-hidden transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`}
    >
      <div className="absolute inset-0 bg-crimson/15" />
      <div className="absolute top-0 h-full animate-snake rounded-full bg-gradient-to-r from-crimson via-oxblood to-lime" />
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid h-14 w-14 animate-float place-items-center rounded-2xl bg-paper-2 text-2xl">{icon}</div>
      <div className="font-serif text-lg">{title}</div>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  dark = false,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  dark?: boolean;
}) {
  return (
    <div className={`no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-xl p-1 ${dark ? "bg-white/6" : "bg-paper-2"}`}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            value === o.value
              ? dark
                ? "bg-white text-night shadow"
                : "bg-surface text-ink shadow-sm dark:bg-paper-3"
              : dark
                ? "text-white/60 hover:text-white"
                : "text-muted hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
