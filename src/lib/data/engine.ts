/**
 * Pure state transitions for the challenge. Every function takes the current
 * AppState and returns a new one (never mutates its input), plus the game
 * events the UI should celebrate. The local store and a future Supabase
 * backend share these rules.
 */
import type { ChallengeConfig } from "../config";
import { ACHIEVEMENTS } from "../game/achievements";
import { levelInfo, XP } from "../game/levels";
import { questsFor, todayIST, type QuestContext } from "../game/quests";
import { getInstrument } from "../instruments";
import { buildPositions, checkTrade, valuePortfolio, type Position, type TradeRequest, type Transaction } from "../portfolio";
import { round2, type Quote } from "../prices/types";
import type { ActivityEvent, AppState, GameEvent, GameState, StudentRecord } from "./types";

export type Quotes = Map<string, Quote>;

const MAX_ACTIVITY = 300;
const MAX_XP_LOG = 200;
const MAX_HISTORY = 1500;
const SNAPSHOT_EVERY_MS = 10 * 60_000;

export function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
}

export function newGame(): GameState {
  return {
    xp: 0,
    achievements: {},
    streak: 0,
    lastCheckIn: null,
    visitDays: [],
    questsDone: {},
    leaderboardDays: [],
    xpLog: [],
  };
}

export function previousDay(day: string) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function clone(state: AppState): AppState {
  return structuredClone(state);
}

function studentTxns(state: AppState, id: string) {
  return state.transactions.filter((t) => t.studentId === id);
}

function pushActivity(draft: AppState, e: Omit<ActivityEvent, "id">) {
  draft.activity.unshift({ id: newId(), ...e });
  if (draft.activity.length > MAX_ACTIVITY) draft.activity.length = MAX_ACTIVITY;
}

function grantXp(draft: AppState, id: string, amount: number, reason: string, at: string, events: GameEvent[]) {
  if (amount <= 0) return;
  const g = (draft.game[id] ??= newGame());
  g.xp += amount;
  g.xpLog.unshift({ at, amount, reason });
  if (g.xpLog.length > MAX_XP_LOG) g.xpLog.length = MAX_XP_LOG;
  events.push({ kind: "xp", amount, reason });
}

/** Everyone's value and rank (by total value, ties broken by name). */
export function rankings(state: AppState, quotes: Quotes) {
  const rows = state.students.map((s) => {
    const txns = studentTxns(state, s.id);
    const { positions, summary } = valuePortfolio(s, txns, quotes, state.config.startingCash);
    return { student: s, positions, summary, txns };
  });
  rows.sort((a, b) => b.summary.totalValue - a.summary.totalValue || a.student.name.localeCompare(b.student.name));
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/**
 * Unlock achievements and complete quests the student now qualifies for.
 * Called after anything that could change them.
 */
function evaluate(draft: AppState, id: string, quotes: Quotes, now: Date, events: GameEvent[], quiet = false) {
  const g = (draft.game[id] ??= newGame());
  const at = now.toISOString();
  const today = todayIST(now);
  const ranks = rankings(draft, quotes);
  const me = ranks.find((r) => r.student.id === id);
  if (!me) return;

  const { sellPnl } = buildPositions(me.txns);
  const wins = [...sellPnl.values()].filter((v) => v > 0).length;

  for (const a of ACHIEVEMENTS) {
    if (g.achievements[a.id]) continue;
    const ok = a.check({
      txns: me.txns,
      positions: me.positions,
      summary: me.summary,
      streak: g.streak,
      rank: me.rank,
      total: ranks.length,
      realizedWins: wins,
    });
    if (!ok) continue;
    g.achievements[a.id] = at;
    if (!quiet) events.push({ kind: "achievement", id: a.id, name: a.name, icon: a.icon, xp: a.xp });
    grantXp(draft, id, a.xp, `Badge: ${a.name}`, at, quiet ? [] : events);
    pushActivity(draft, { at, studentId: id, kind: "achievement", icon: a.icon, text: `unlocked ${a.name}` });
  }

  // Daily quests
  const done = new Set(g.questsDone[today] ?? []);
  const ctx = questContext(me.txns, me.positions, g, today);
  for (const q of questsFor(today)) {
    if (done.has(q.id) || q.progress(ctx) < q.target) continue;
    done.add(q.id);
    if (!quiet) events.push({ kind: "quest", id: q.id, title: q.title, xp: XP.quest });
    grantXp(draft, id, XP.quest, `Quest: ${q.title}`, at, quiet ? [] : events);
  }
  g.questsDone[today] = [...done];
}

/** Award anything already earned without celebrating it (used when seeding demo data). */
export function settleQuietly(state: AppState, id: string, quotes: Quotes, now = new Date()): AppState {
  const draft = structuredClone(state);
  evaluate(draft, id, quotes, now, [], true);
  return draft;
}

function questContext(txns: Transaction[], positions: Position[], g: GameState, today: string): QuestContext {
  const { sellPnl } = buildPositions(txns);
  const todays = txns.filter((t) => todayIST(new Date(t.at)) === today);
  const before = txns.filter((t) => todayIST(new Date(t.at)) < today);
  return {
    today,
    todaysTxns: todays,
    classesBeforeToday: new Set([...buildPositions(before).book.keys()].map((s) => getInstrument(s)?.assetClass ?? "")),
    positions,
    visitedLeaderboard: g.leaderboardDays.includes(today),
    profitableSellsToday: todays.filter((t) => (sellPnl.get(t.id) ?? 0) > 0).length,
  };
}

/** Today's three quests with progress, for display. */
export function questBoard(state: AppState, id: string, quotes: Quotes, now = new Date()) {
  const today = todayIST(now);
  const s = state.students.find((x) => x.id === id);
  if (!s) return [];
  const txns = studentTxns(state, id);
  const { positions } = valuePortfolio(s, txns, quotes, state.config.startingCash);
  const g = state.game[id] ?? newGame();
  const ctx = questContext(txns, positions, g, today);
  const done = new Set(g.questsDone[today] ?? []);
  return questsFor(today).map((q) => ({
    quest: q,
    progress: Math.min(q.target, q.progress(ctx)),
    done: done.has(q.id),
    xp: XP.quest,
  }));
}

/** Wrap an operation: snapshot level before/after to emit a level-up event. */
function withLevelUp(draft: AppState, id: string, events: GameEvent[], now: Date) {
  const before = levelInfo(draft.game[id]?.xp ?? 0).level;
  return () => {
    const info = levelInfo(draft.game[id]?.xp ?? 0);
    if (info.level > before) {
      events.push({ kind: "levelup", level: info.level, title: info.title });
      pushActivity(draft, {
        at: now.toISOString(),
        studentId: id,
        kind: "levelup",
        icon: "⭐",
        text: `reached Level ${info.level} · ${info.title}`,
      });
    }
  };
}

/** Daily check-in: streaks and the check-in XP. Safe to call on every app open. */
export function checkIn(state: AppState, id: string, quotes: Quotes, now = new Date()) {
  const today = todayIST(now);
  const g = state.game[id];
  if (g?.lastCheckIn === today) return { state, events: [] as GameEvent[] };

  const draft = clone(state);
  const events: GameEvent[] = [];
  const done = withLevelUp(draft, id, events, now);
  const game = (draft.game[id] ??= newGame());
  game.streak = game.lastCheckIn === previousDay(today) ? game.streak + 1 : 1;
  game.lastCheckIn = today;
  game.visitDays = [...game.visitDays.filter((d) => d !== today), today].slice(-180);
  const bonus = Math.min(game.streak * XP.streakBonusPerDay, XP.streakBonusCap);
  grantXp(draft, id, XP.dailyCheckIn + bonus, `Daily check-in · ${game.streak}-day streak`, now.toISOString(), events);
  evaluate(draft, id, quotes, now, events);
  done();
  draft.updatedAt = now.toISOString();
  return { state: draft, events };
}

export function visitLeaderboard(state: AppState, id: string, quotes: Quotes, now = new Date()) {
  const today = todayIST(now);
  if (state.game[id]?.leaderboardDays.includes(today)) return { state, events: [] as GameEvent[] };
  const draft = clone(state);
  const events: GameEvent[] = [];
  const done = withLevelUp(draft, id, events, now);
  const g = (draft.game[id] ??= newGame());
  g.leaderboardDays = [...g.leaderboardDays, today].slice(-180);
  evaluate(draft, id, quotes, now, events);
  done();
  draft.updatedAt = now.toISOString();
  return { state: draft, events };
}

export type TradeResult =
  | { ok: true; state: AppState; txn: Transaction; events: GameEvent[] }
  | { ok: false; error: string };

export function placeTrade(
  state: AppState,
  id: string,
  req: TradeRequest,
  quotes: Quotes,
  now = new Date(),
): TradeResult {
  const student = state.students.find((s) => s.id === id);
  if (!student) return { ok: false, error: "Student not found." };
  const txns = studentTxns(state, id);
  const quote = quotes.get(req.symbol);
  const check = checkTrade(state.config, student, txns, req, quotes, now);
  if (!check.ok) return check;

  const draft = clone(state);
  const events: GameEvent[] = [];
  const done = withLevelUp(draft, id, events, now);
  const at = now.toISOString();
  const txn: Transaction = {
    id: newId(),
    studentId: id,
    symbol: req.symbol,
    side: req.side,
    qty: req.qty,
    price: check.fillPrice,
    quotePrice: quote!.price,
    fees: check.fees,
    cashFlow: round2(check.cashFlow),
    at,
  };
  draft.transactions.push(txn);
  const s = draft.students.find((x) => x.id === id)!;
  s.cash = round2(s.cash + txn.cashFlow);

  const today = todayIST(now);
  const tradesToday = txns.filter((t) => todayIST(new Date(t.at)) === today).length + 1;
  if (tradesToday <= XP.tradesPerDayWithXp) grantXp(draft, id, XP.trade, "Trade placed", at, events);
  if (req.side === "BUY" && !txns.some((t) => t.symbol === req.symbol))
    grantXp(draft, id, XP.newInstrument, `New holding: ${check.inst.name}`, at, events);

  pushActivity(draft, {
    at,
    studentId: id,
    kind: "trade",
    icon: req.side === "BUY" ? "🟢" : "🔴",
    text: `${req.side === "BUY" ? "bought" : "sold"} ${check.inst.name}`,
  });

  evaluate(draft, id, quotes, now, events);
  // A trade can change everyone's rank (podium badge), but only the trader is evaluated
  // here; others pick it up on their next check-in.
  done();
  recordSnapshots(draft, quotes, now, true);
  draft.updatedAt = at;
  return { ok: true, state: draft, txn, events };
}

/** Append a value point per student, at most every 10 minutes (or forced after a trade). */
export function recordSnapshots(draft: AppState, quotes: Quotes, now = new Date(), force = false) {
  const t = now.getTime();
  let changed = false;
  for (const r of rankings(draft, quotes)) {
    const h = (draft.history[r.student.id] ??= []);
    const last = h[h.length - 1];
    if (!force && last && t - last.t < SNAPSHOT_EVERY_MS) continue;
    h.push({ t, v: round2(r.summary.totalValue) });
    changed = true;
    if (h.length > MAX_HISTORY) {
      // Thin the older half so a 4-month challenge still fits.
      const half = Math.floor(h.length / 2);
      draft.history[r.student.id] = [...h.slice(0, half).filter((_, i) => i % 2 === 0), ...h.slice(half)];
    }
  }
  return changed;
}

export function withSnapshots(state: AppState, quotes: Quotes, now = new Date()) {
  const t = now.getTime();
  const due = state.students.some((s) => {
    const h = state.history[s.id];
    return !h?.length || t - h[h.length - 1].t >= SNAPSHOT_EVERY_MS;
  });
  if (!due) return state;
  const draft = clone(state);
  recordSnapshots(draft, quotes, now);
  return draft;
}

// ---------------- Faculty operations ----------------

const EDITABLE: (keyof ChallengeConfig)[] = [
  "startDate",
  "endDate",
  "tradingFrozen",
  "allowShort",
  "costsEnabled",
  "brokerageBps",
  "brokerageCap",
  "slippageBps",
  "enforceMarketHours",
  "locksEnabled",
  "maxInstrumentPct",
  "maxEquityPct",
  "maxCommodityPct",
  "maxPreciousPct",
  "deployCapPct",
  "deployCapUntil",
  "announcement",
];

export function updateConfig(state: AppState, patch: Partial<ChallengeConfig>) {
  const draft = clone(state);
  for (const k of EDITABLE) if (k in patch) (draft.config as Record<string, unknown>)[k] = patch[k];
  draft.updatedAt = new Date().toISOString();
  return draft;
}

export function resetStudent(state: AppState, id: string) {
  const draft = clone(state);
  draft.transactions = draft.transactions.filter((t) => t.studentId !== id);
  const s = draft.students.find((x) => x.id === id);
  if (s) s.cash = draft.config.startingCash;
  draft.game[id] = newGame();
  draft.history[id] = [];
  draft.activity = draft.activity.filter((a) => a.studentId !== id);
  draft.updatedAt = new Date().toISOString();
  return draft;
}

export function resetAll(state: AppState) {
  const draft = clone(state);
  draft.transactions = [];
  for (const s of draft.students) {
    s.cash = draft.config.startingCash;
    draft.game[s.id] = newGame();
    draft.history[s.id] = [];
  }
  draft.activity = [];
  draft.updatedAt = new Date().toISOString();
  return draft;
}

export function awardXp(state: AppState, id: string, amount: number, reason: string, quotes: Quotes, now = new Date()) {
  const draft = clone(state);
  const events: GameEvent[] = [];
  const done = withLevelUp(draft, id, events, now);
  grantXp(draft, id, Math.round(amount), `Faculty bonus: ${reason}`, now.toISOString(), events);
  pushActivity(draft, { at: now.toISOString(), studentId: id, kind: "bonus", icon: "🎖️", text: `earned ${Math.round(amount)} bonus XP · ${reason}` });
  evaluate(draft, id, quotes, now, events);
  done();
  draft.updatedAt = now.toISOString();
  return draft;
}

export function addStudent(state: AppState, input: { name: string; rollNo: string; pin: string }) {
  const rollNo = input.rollNo.trim().toUpperCase();
  if (!input.name.trim() || !rollNo) throw new Error("Name and roll number are required.");
  if (!/^\d{4}$/.test(input.pin)) throw new Error("PIN must be 4 digits.");
  if (state.students.some((s) => s.rollNo.toUpperCase() === rollNo)) throw new Error("That roll number already exists.");
  const draft = clone(state);
  const now = new Date().toISOString();
  const student: StudentRecord = {
    id: rollNo.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: input.name.trim(),
    rollNo,
    pin: input.pin,
    cash: draft.config.startingCash,
    hue: Math.floor(Math.random() * 360),
    joinedAt: now,
    demo: false,
  };
  draft.students.push(student);
  draft.game[student.id] = newGame();
  draft.history[student.id] = [];
  pushActivity(draft, { at: now, studentId: student.id, kind: "join", icon: "👋", text: "joined the challenge" });
  draft.updatedAt = now;
  return draft;
}

export function removeStudent(state: AppState, id: string) {
  const draft = resetStudent(state, id);
  draft.students = draft.students.filter((s) => s.id !== id);
  delete draft.game[id];
  delete draft.history[id];
  return draft;
}

export function setPin(state: AppState, id: string, pin: string) {
  if (!/^\d{4}$/.test(pin)) throw new Error("PIN must be 4 digits.");
  const draft = clone(state);
  const s = draft.students.find((x) => x.id === id);
  if (s) s.pin = pin;
  return draft;
}
