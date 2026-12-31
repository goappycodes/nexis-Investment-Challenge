"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

export type SnackKind = "success" | "error" | "info" | "xp" | "achievement" | "levelup";

export type Snack = {
  id: number;
  kind: SnackKind;
  title: string;
  body?: string;
  icon?: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
};

type Ctx = {
  show: (s: Omit<Snack, "id">) => void;
  dismiss: (id: number) => void;
};

const SnackCtx = createContext<Ctx | null>(null);

export function useSnackbar() {
  const ctx = useContext(SnackCtx);
  if (!ctx) throw new Error("useSnackbar outside SnackbarProvider");
  return ctx;
}

const STYLES: Record<SnackKind, string> = {
  success: "bg-night text-white",
  error: "bg-loss text-white",
  info: "bg-night-2 text-white",
  xp: "bg-lime text-night",
  achievement: "bg-gradient-to-r from-night to-night-3 text-white ring-1 ring-lime/50",
  levelup: "bg-gradient-to-r from-crimson to-oxblood text-white",
};

const DEFAULT_ICON: Record<SnackKind, string> = {
  success: "✓",
  error: "!",
  info: "i",
  xp: "✦",
  achievement: "🏅",
  levelup: "⭐",
};

export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [snacks, setSnacks] = useState<Snack[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    setSnacks((list) => list.filter((s) => s.id !== id));
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
  }, []);

  const show = useCallback(
    (s: Omit<Snack, "id">) => {
      const id = nextId.current++;
      setSnacks((list) => [...list.slice(-3), { ...s, id }]);
      const ms = s.duration ?? (s.kind === "error" ? 6000 : s.kind === "achievement" || s.kind === "levelup" ? 5500 : 3800);
      timers.current.set(id, setTimeout(() => dismiss(id), ms));
    },
    [dismiss],
  );

  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <SnackCtx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-3 sm:bottom-6"
      >
        <AnimatePresence initial={false}>
          {snacks.map((s) => (
            <motion.div
              key={s.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96, transition: { duration: 0.18 } }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              role={s.kind === "error" ? "alert" : "status"}
              className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl px-4 py-3 shadow-2xl shadow-night/20 ${STYLES[s.kind]}`}
            >
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-base font-bold ${
                  s.kind === "xp" ? "bg-night text-lime" : "bg-white/12"
                }`}
              >
                {s.icon ?? DEFAULT_ICON[s.kind]}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold leading-tight">{s.title}</div>
                {s.body ? <div className="mt-0.5 text-xs leading-snug opacity-75">{s.body}</div> : null}
              </div>
              {s.action ? (
                <button
                  onClick={() => {
                    s.action!.onClick();
                    dismiss(s.id);
                  }}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${s.kind === "xp" ? "bg-night text-lime" : "bg-white/15 hover:bg-white/25"}`}
                >
                  {s.action.label}
                </button>
              ) : (
                <button aria-label="Dismiss" onClick={() => dismiss(s.id)} className="shrink-0 px-1 text-lg leading-none opacity-50 hover:opacity-100">
                  ×
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </SnackCtx.Provider>
  );
}
