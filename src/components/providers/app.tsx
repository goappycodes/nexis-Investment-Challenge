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
import { localStore, REMOTE, requestPersistence } from "@/lib/data/local-store";
import { applyOp, backupReasonFor, type Actor, type Op } from "@/lib/data/ops";
import { createSeedState } from "@/lib/data/seed";
import type { AppState, GameEvent, Session } from "@/lib/data/types";
import { todayIST } from "@/lib/game/quests";
import { FEATURED } from "@/lib/instruments";
import type { MarketStatus } from "@/lib/market-hours";
import type { TradeRequest, Transaction } from "@/lib/portfolio";
import type { Quote } from "@/lib/prices/types";
import { useSnackbar } from "./snackbar";

type QuoteBoard = { asOf: string; markets: MarketStatus[]; quotes: Quote[] };

export type RosterEntry = { id: string; name: string; rollNo: string; hue: number; cash: number; pin?: string };

export type ActResult = { ok: true; txn?: Transaction; events: GameEvent[] } | { ok: false; error: string };

type AppCtx = {
  /** "supabase": shared database; "local": this browser only. */
  backend: "supabase" | "local";
  /** undefined while reading storage (render skeletons), null = nothing loaded yet */
  state: AppState | null | undefined;
  session: Session | null | undefined;
  /** Demo accounts for the sign-in screen. */
  roster: RosterEntry[] | null;
  quotes: Map<string, Quote>;
  board: QuoteBoard | null;
  busy: number;
  ready: boolean;
  track: <T>(p: Promise<T>) => Promise<T>;
  /** Run one challenge action (locally, or on the server in Supabase mode). */
  act: (op: Op, opts?: { silent?: boolean }) => Promise<ActResult>;
  trade: (req: TradeRequest) => Promise<ActResult>;
  visitLeaderboard: () => void;
  loginStudent: (rollNo: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  loginFaculty: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshQuotes: () => Promise<void>;
  /** Also keep live prices for these (e.g. search results on screen). Replaces the previous list. */
  watch: (symbols: string[]) => void;
  sync: () => Promise<void>;
};

const Ctx = createContext<AppCtx | null>(null);

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

const POLL_MS = 10_000;
const SYNC_MS = 12_000;
const SNAPSHOT_MS = 10 * 60_000;

const FEATURED_SYMBOLS = FEATURED.map((i) => i.symbol);

async function fetchBoard(symbols: string[]): Promise<QuoteBoard> {
  const res = await fetch("/api/quotes", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ symbols }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Prices unavailable (HTTP ${res.status})`);
  return res.json();
}

type ServerSession = { role: "student"; studentId: string; name: string } | { role: "faculty"; name: string; email: string } | null;

function sameSession(a: Session | null | undefined, b: ServerSession) {
  if (!a || !b) return !a && !b;
  if (a.role !== b.role) return false;
  return a.role === "student" ? b.role === "student" && a.studentId === b.studentId : b.role === "faculty" && a.email === b.email;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const snack = useSnackbar();
  const state = useSyncExternalStore(localStore.subscribe, localStore.getState, () => undefined);
  const session = useSyncExternalStore(localStore.subscribe, localStore.getSession, () => undefined);
  const [board, setBoard] = useState<QuoteBoard | null>(null);
  const [remoteRoster, setRemoteRoster] = useState<RosterEntry[] | null>(null);
  const [busy, setBusy] = useState(0);
  const failures = useRef(0);
  const syncFailures = useRef(0);

  const quotes = useMemo(() => new Map((board?.quotes ?? []).map((q) => [q.symbol, q])), [board]);

  // Which prices to keep live: the featured board, everything anyone in the
  // class holds (leaderboard values), and whatever is on screen.
  const [watched, setWatched] = useState<string[]>([]);
  const watch = useCallback((symbols: string[]) => {
    setWatched((prev) => (prev.length === symbols.length && prev.every((s, i) => s === symbols[i]) ? prev : symbols));
  }, []);
  const heldKey = useMemo(() => [...new Set(state?.transactions.map((t) => t.symbol) ?? [])].sort().join(","), [state]);
  const wanted = useMemo(
    () => [...new Set([...FEATURED_SYMBOLS, ...(heldKey ? heldKey.split(",") : []), ...watched])],
    [heldKey, watched],
  );
  const wantedRef = useRef(wanted);
  const fetchedKey = useRef("");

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

  // ---- quotes: cached paint, then poll ----------------------------------
  const refreshQuotes = useCallback(async () => {
    fetchedKey.current = wantedRef.current.join(",");
    try {
      const b = await fetchBoard(wantedRef.current);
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

  // New symbols to price (a search, a fresh holding): fetch shortly, not at the next poll.
  useEffect(() => {
    wantedRef.current = wanted;
    if (wanted.join(",") === fetchedKey.current) return;
    const id = setTimeout(() => refreshQuotes(), 250);
    return () => clearTimeout(id);
  }, [wanted, refreshQuotes]);

  // ---- Supabase mode: keep the cached copy in sync with the database --------
  const sync = useCallback(async () => {
    if (!REMOTE) return;
    try {
      const cur = localStore.getState();
      const res = await fetch(`/api/state${cur?.rev != null ? `?rev=${cur.rev}` : ""}`, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      const server = body.session as ServerSession;
      if (!sameSession(localStore.getSession(), server)) {
        localStore.setSession(server ? { ...server, at: new Date().toISOString() } : null);
      }
      if (!server) {
        setRemoteRoster(body.roster ?? []);
        if (cur) localStore.cache(null);
      } else if (!body.unchanged && body.state) {
        localStore.cache(body.state);
      }
      if (syncFailures.current >= 2) snack.show({ kind: "success", title: "Back online", body: "Synced with the challenge." });
      syncFailures.current = 0;
    } catch (e) {
      syncFailures.current++;
      if (syncFailures.current === 2)
        snack.show({ kind: "error", title: "Offline", body: `Showing your last synced copy. ${e instanceof Error ? e.message : ""}`.trim() });
    }
  }, [snack]);

  useEffect(() => {
    if (!REMOTE) return;
    // Fetching from the server is the external system this effect syncs with.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    sync();
    const id = setInterval(() => document.visibilityState === "visible" && sync(), SYNC_MS);
    const onVis = () => document.visibilityState === "visible" && sync();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onVis);
    };
  }, [sync]);

  // ---- actions ---------------------------------------------------------------
  const studentId = session?.role === "student" ? session.studentId : null;

  const act = useCallback(
    async (op: Op, opts: { silent?: boolean } = {}): Promise<ActResult> => {
      const wrap = <T,>(p: Promise<T>) => (opts.silent ? p : track(p));

      if (REMOTE) {
        try {
          const res = await wrap(
            fetch("/api/ops", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op }) }),
          );
          const body = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (res.status === 401) sync();
            return { ok: false, error: body.error ?? "Couldn't save that. Please try again." };
          }
          if (body.state) localStore.cache(body.state);
          celebrate(body.events ?? []);
          return { ok: true, txn: body.txn, events: body.events ?? [] };
        } catch {
          return { ok: false, error: "You're offline. Nothing was changed; try again when you're connected." };
        }
      }

      // Local mode: same rules, applied in the browser.
      const cur = localStore.getState();
      const who = localStore.getSession();
      if (!cur) return { ok: false, error: "Still loading. Try again in a second." };
      const actor: Actor | null = who?.role === "student" ? { role: "student", studentId: who.studentId } : who?.role === "faculty" ? { role: "faculty" } : null;
      if (!actor) return { ok: false, error: "Please sign in again." };
      let q = quotes;
      if (op.kind === "trade") {
        try {
          const b = await wrap(fetchBoard([op.req.symbol]));
          q = new Map(quotes);
          for (const x of b.quotes) q.set(x.symbol, x);
        } catch {
          return { ok: false, error: "Couldn't get a live price. Check your connection and try again." };
        }
      }
      const r = applyOp(cur, op, actor, q);
      if (!r.ok) return r;
      if (r.state !== cur && !localStore.commit(r.state, { backup: backupReasonFor(op, cur) ?? undefined }))
        return { ok: false, error: localStore.lastError ?? "Could not save." };
      celebrate(r.events);
      return { ok: true, txn: r.txn, events: r.events };
    },
    [quotes, track, celebrate, sync],
  );

  const trade = useCallback((req: TradeRequest) => act({ kind: "trade", req }), [act]);

  // ---- local mode: seed the demo class once prices exist ---------------------
  useEffect(() => {
    if (!REMOTE && state === null && quotes.size) localStore.commit(createSeedState(quotes));
  }, [state, quotes]);

  // ---- value snapshots for charts & rank movement ---------------------------
  const snapshotTried = useRef(0);
  useEffect(() => {
    if (!state || !quotes.size) return;
    if (!REMOTE) {
      const next = engine.withSnapshots(state, quotes);
      if (next !== state) localStore.commit(next);
      return;
    }
    if (!session) return;
    const last = state.snapshotAt ? new Date(state.snapshotAt).getTime() : 0;
    const now = Date.now();
    if (now - last < SNAPSHOT_MS || now - snapshotTried.current < SNAPSHOT_MS) return;
    snapshotTried.current = now;
    act({ kind: "snapshot" }, { silent: true });
  }, [state, quotes, session, act]);

  // ---- daily check-in ----------------------------------------------------------
  const checkedIn = useRef<string | null>(null);
  useEffect(() => {
    if (!state || !studentId || !quotes.size) return;
    if (!state.students.some((s) => s.id === studentId)) {
      if (!REMOTE) localStore.setSession(null);
      return;
    }
    const today = todayIST();
    if (state.game[studentId]?.lastCheckIn === today || checkedIn.current === `${studentId}:${today}`) return;
    checkedIn.current = `${studentId}:${today}`;
    act({ kind: "checkIn" }, { silent: true });
  }, [state, studentId, quotes, act]);

  const visitLeaderboard = useCallback(() => {
    const cur = localStore.getState();
    if (!cur || !studentId || !quotes.size) return;
    if (cur.game[studentId]?.leaderboardDays.includes(todayIST())) return;
    act({ kind: "visitLeaderboard" }, { silent: true });
  }, [studentId, quotes, act]);

  // ---- sign-in -------------------------------------------------------------------
  const loginStudent = useCallback(
    async (rollNo: string, pin: string) => {
      if (REMOTE) {
        const res = await track(
          fetch("/api/auth/student", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rollNo, pin }) }),
        ).catch(() => null);
        const body = res ? await res.json().catch(() => ({})) : {};
        if (!res?.ok) return { ok: false, error: body.error ?? "Can't reach the server. Check your connection." };
        localStore.cache(null);
        localStore.setSession({ role: "student", studentId: body.studentId, name: body.name, at: new Date().toISOString() });
        await track(sync());
        return { ok: true };
      }
      const cur = localStore.getState();
      const s = cur?.students.find((x) => x.rollNo.toUpperCase() === rollNo.trim().toUpperCase());
      if (!s) return { ok: false, error: "No student with that roll number." };
      if (s.pin !== pin) return { ok: false, error: "Wrong PIN. Demo PIN is 1234." };
      localStore.setSession({ role: "student", studentId: s.id, name: s.name, at: new Date().toISOString() });
      return { ok: true };
    },
    [track, sync],
  );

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
      if (REMOTE) localStore.cache(null);
      localStore.setSession({ role: "faculty", name: body.name, email: body.email, at: new Date().toISOString() });
      if (REMOTE) await track(sync());
      return { ok: true };
    },
    [track, sync],
  );

  const logout = useCallback(async () => {
    const role = localStore.getSession()?.role;
    if (role === "faculty") await track(fetch("/api/auth/faculty", { method: "DELETE" }));
    if (REMOTE && role === "student") await track(fetch("/api/auth/student", { method: "DELETE" }));
    localStore.setSession(null);
    if (REMOTE) {
      localStore.cache(null);
      sync();
    }
  }, [track, sync]);

  const roster: RosterEntry[] | null = REMOTE ? remoteRoster : (state?.students ?? null);

  const value: AppCtx = {
    backend: REMOTE ? "supabase" : "local",
    state,
    session,
    roster,
    quotes,
    board,
    busy,
    ready: Boolean(state && quotes.size),
    track,
    act,
    trade,
    visitLeaderboard,
    loginStudent,
    loginFaculty,
    logout,
    refreshQuotes,
    watch,
    sync,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
