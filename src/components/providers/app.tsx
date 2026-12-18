"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import * as engine from "@/lib/data/engine";
import { localStore, requestPersistence } from "@/lib/data/local-store";
import { createSeedState } from "@/lib/data/seed";
import type { AppState, GameEvent, Session } from "@/lib/data/types";
import type { MarketStatus } from "@/lib/market-hours";
import type { TradeRequest } from "@/lib/portfolio";
import type { Quote } from "@/lib/prices/types";
import { useSnackbar } from "./snackbar";

type QuoteBoard = { asOf: string; markets: MarketStatus[]; quotes: Quote[] };

type AppCtx = {
  /** undefined while reading storage (render skeletons), null = nothing saved yet */
  state: AppState | null | undefined;
  session: Session | null | undefined;
  quotes: Map<string, Quote>;
  board: QuoteBoard | null;
  busy: number;
  ready: boolean;
  track: <T>(p: Promise<T>) => Promise<T>;
  trade: (req: TradeRequest) => Promise<engine.TradeResult>;
  visitLeaderboard: () => void;
  commit: (fn: (s: AppState) => AppState, backup?: string) => boolean;
  loginStudent: (rollNo: string, pin: string) => { ok: boolean; error?: string };
  loginFaculty: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshQuotes: () => Promise<void>;
};

const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

const POLL_MS = 10_000;

async function fetchBoard(symbols?: string[]): Promise<QuoteBoard> {
  const res = await fetch(`/api/quotes${symbols ? `?symbols=${symbols.join(",")}` : ""}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Prices unavailable (HTTP ${res.status})`);
  return res.json();
}

export function AppProvider({ children }: { children: ReactNode }) {
  const snack = useSnackbar();
  const state = useSyncExternalStore(localStore.subscribe, localStore.getState, () => undefined);
  const session = useSyncExternalStore(localStore.subscribe, localStore.getSession, () => undefined);
  const [board, setBoard] = useState<QuoteBoard | null>(null);
  const [busy, setBusy] = useState(0);
  const failures = useRef(0);

  const quotes = useMemo(() => new Map((board?.quotes ?? []).map((q) => [q.symbol, q])), [board]);

  const track = useCallback(<T,>(p: Promise<T>) => {
    setBusy((b) => b + 1);
    return p.finally(() => setBusy((b) => Math.max(0, b - 1)));
  }, []);

  // ---- celebrations -------------------------------------------------------
  const celebrate = useCallback(
    async (events: GameEvent[]) => {
      if (!events.length) return;
      const xp = events.filter((e) => e.kind === "xp").reduce((s, e) => s + (e.kind === "xp" ? e.amount : 0), 0);
      const big = events.filter((e) => e.kind === "achievement" || e.kind === "levelup");
      for (const e of events) {
        if (e.kind === "achievement") snack.show({ kind: "achievement", icon: e.icon, title: `Badge unlocked: ${e.name}`, body: `+${e.xp} XP` });
        if (e.kind === "quest") snack.show({ kind: "xp", icon: "✓", title: `Quest complete`, body: `${e.title} · +${e.xp} XP` });
        if (e.kind === "levelup") snack.show({ kind: "levelup", title: `Level ${e.level} · ${e.title}`, body: "You levelled up. Keep climbing." });
      }
      const firstXp = events.find((e): e is Extract<GameEvent, { kind: "xp" }> => e.kind === "xp");
      if (xp > 0 && !events.some((e) => e.kind === "quest" || e.kind === "achievement"))
        snack.show({ kind: "xp", title: `+${xp} XP`, body: firstXp?.reason });
      if (big.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const confetti = (await import("canvas-confetti")).default;
        const colors = ["#ef3a5d", "#d5fe00", "#0b0c10", "#ffffff", "#af103d"];
        confetti({ particleCount: big.some((e) => e.kind === "levelup") ? 160 : 90, spread: 75, origin: { y: 0.75 }, colors, disableForReducedMotion: true });
      }
    },
    [snack],
  );

  const commit = useCallback(
    (fn: (s: AppState) => AppState, backup?: string) => {
      const cur = localStore.getState();
      if (!cur) return false;
      const ok = localStore.commit(fn(cur), { backup });
      if (!ok && localStore.lastError) snack.show({ kind: "error", title: "Not saved", body: localStore.lastError });
      return ok;
    },
    [snack],
  );

  // ---- quotes: cached paint, then poll ----------------------------------
  const refreshQuotes = useCallback(async () => {
    try {
      const b = await fetchBoard();
      setBoard(b);
      localStore.cacheQuotes(b);
      if (failures.current >= 2) snack.show({ kind: "success", title: "Live prices are back" });
      failures.current = 0;
    } catch (e) {
      failures.current++;
      if (failures.current === 2)
        snack.show({ kind: "error", title: "Can't reach live prices", body: e instanceof Error ? e.message : "Retrying…" });
    }
  }, [snack]);

  useEffect(() => {
    const cached = localStore.cachedQuotes<QuoteBoard>();
    // Cached prices paint instantly; a fresh fetch follows straight away.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (cached?.quotes?.length) setBoard(cached);
    requestPersistence();
    refreshQuotes();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refreshQuotes();
    }, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && refreshQuotes();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refreshQuotes]);

  // ---- first run: seed the demo class once prices exist ---------------------
  useEffect(() => {
    if (state === null && quotes.size) {
      localStore.commit(createSeedState(quotes));
    }
  }, [state, quotes]);

  // ---- value snapshots for charts & rank movement ---------------------------
  useEffect(() => {
    if (!state || !quotes.size) return;
    const next = engine.withSnapshots(state, quotes);
    if (next !== state) localStore.commit(next);
  }, [state, quotes]);

  // ---- daily check-in ----------------------------------------------------------
  const studentId = session?.role === "student" ? session.studentId : null;
  useEffect(() => {
    if (!state || !studentId || !quotes.size) return;
    if (!state.students.some((s) => s.id === studentId)) {
      localStore.setSession(null);
      return;
    }
    const { state: next, events } = engine.checkIn(state, studentId, quotes);
    if (next !== state) {
      localStore.commit(next);
      celebrate(events);
    }
  }, [state, studentId, quotes, celebrate]);

  // ---- actions ---------------------------------------------------------------
  const trade = useCallback(
    async (req: TradeRequest): Promise<engine.TradeResult> => {
      if (!studentId) return { ok: false, error: "Sign in as a student to trade." };
      let fresh: Map<string, Quote>;
      try {
        const b = await track(fetchBoard([req.symbol]));
        fresh = new Map(quotes);
        for (const q of b.quotes) fresh.set(q.symbol, q);
      } catch {
        return { ok: false, error: "Couldn't get a live price. Check your connection and try again." };
      }
      const cur = localStore.getState();
      if (!cur) return { ok: false, error: "Still loading. Try again in a second." };
      const result = engine.placeTrade(cur, studentId, req, fresh);
      if (!result.ok) return result;
      if (!localStore.commit(result.state)) return { ok: false, error: localStore.lastError ?? "Could not save the trade." };
      celebrate(result.events);
      return result;
    },
    [studentId, quotes, track, celebrate],
  );

  const visitLeaderboard = useCallback(() => {
    const cur = localStore.getState();
    if (!cur || !studentId || !quotes.size) return;
    const { state: next, events } = engine.visitLeaderboard(cur, studentId, quotes);
    if (next !== cur) {
      localStore.commit(next);
      celebrate(events);
    }
  }, [studentId, quotes, celebrate]);

  const loginStudent = useCallback((rollNo: string, pin: string) => {
    const cur = localStore.getState();
    const s = cur?.students.find((x) => x.rollNo.toUpperCase() === rollNo.trim().toUpperCase());
    if (!s) return { ok: false, error: "No student with that roll number." };
    if (s.pin !== pin) return { ok: false, error: "Wrong PIN. Demo PIN is 1234." };
    localStore.setSession({ role: "student", studentId: s.id, name: s.name, at: new Date().toISOString() });
    return { ok: true };
  }, []);

  const loginFaculty = useCallback(
    async (email: string, password: string) => {
      const res = await track(
        fetch("/api/auth/faculty", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password }),
        }),
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: body.error ?? "Sign-in failed." };
      localStore.setSession({ role: "faculty", name: body.name, email: body.email, at: new Date().toISOString() });
      return { ok: true };
    },
    [track],
  );

  const logout = useCallback(async () => {
    if (localStore.getSession()?.role === "faculty") await track(fetch("/api/auth/faculty", { method: "DELETE" }));
    localStore.setSession(null);
  }, [track]);

  const value: AppCtx = {
    state,
    session,
    quotes,
    board,
    busy,
    ready: Boolean(state && quotes.size),
    track,
    trade,
    visitLeaderboard,
    commit,
    loginStudent,
    loginFaculty,
    logout,
    refreshQuotes,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
