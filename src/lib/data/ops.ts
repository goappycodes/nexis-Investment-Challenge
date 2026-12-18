/**
 * Every change to the challenge is one of these operations. The same
 * applyOp() runs in the browser (local mode) and on the server (Supabase
 * mode), so the game rules live in exactly one place: engine.ts.
 */
import type { ChallengeConfig } from "../config";
import type { TradeRequest, Transaction } from "../portfolio";
import * as engine from "./engine";
import type { AppState, GameEvent } from "./types";

export type Op =
  // student
  | { kind: "trade"; req: TradeRequest }
  | { kind: "checkIn" }
  | { kind: "visitLeaderboard" }
  // anyone signed in (throttled by the engine to one point per 10 min)
  | { kind: "snapshot" }
  // faculty
  | { kind: "updateConfig"; patch: Partial<ChallengeConfig> }
  | { kind: "resetStudent"; id: string }
  | { kind: "resetAll" }
  | { kind: "awardXp"; id: string; amount: number; reason: string }
  | { kind: "addStudent"; name: string; rollNo: string; pin: string }
  | { kind: "removeStudent"; id: string }
  | { kind: "setPin"; id: string; pin: string }
  | { kind: "replaceAll"; state: AppState; reason: string };

export type Actor = { role: "student"; studentId: string } | { role: "faculty" };

const FACULTY_ONLY = new Set<Op["kind"]>([
  "updateConfig",
  "resetStudent",
  "resetAll",
  "awardXp",
  "addStudent",
  "removeStudent",
  "setPin",
  "replaceAll",
]);
const STUDENT_ONLY = new Set<Op["kind"]>(["trade", "checkIn", "visitLeaderboard"]);

/** Destructive operations save a full backup first. */
export function backupReasonFor(op: Op, state: AppState): string | null {
  const who = (id: string) => state.students.find((s) => s.id === id)?.rollNo ?? id;
  switch (op.kind) {
    case "resetStudent":
      return `Before reset of ${who(op.id)}`;
    case "removeStudent":
      return `Before removal of ${who(op.id)}`;
    case "resetAll":
      return "Before reset all";
    case "replaceAll":
      return op.reason;
    case "updateConfig":
      return "tradingFrozen" in op.patch && Object.keys(op.patch).length === 1 ? null : "Before settings change";
    default:
      return null;
  }
}

/**
 * Which value history the server loads for an op. 'self' keeps frequent
 * student actions fast; anything that may take a backup or touch everyone's
 * chart loads it all, so a backup is always complete.
 */
export function historyScope(op: Op): "self" | "all" {
  return op.kind === "trade" || op.kind === "checkIn" || op.kind === "visitLeaderboard" || op.kind === "awardXp" || op.kind === "setPin"
    ? "self"
    : "all";
}

export type OpResult =
  | { ok: true; state: AppState; events: GameEvent[]; txn?: Transaction }
  | { ok: false; error: string; status?: number };

export function applyOp(state: AppState, op: Op, actor: Actor, quotes: engine.Quotes, now = new Date()): OpResult {
  if (FACULTY_ONLY.has(op.kind) && actor.role !== "faculty") return { ok: false, error: "Faculty only.", status: 403 };
  if (STUDENT_ONLY.has(op.kind) && actor.role !== "student") return { ok: false, error: "Sign in as a student.", status: 403 };
  const me = actor.role === "student" ? actor.studentId : null;
  if (me && !state.students.some((s) => s.id === me)) return { ok: false, error: "Your account no longer exists.", status: 401 };

  try {
    switch (op.kind) {
      case "trade": {
        // Never fill at a last-known or stand-in price while the live feed is down.
        if (quotes.get(op.req.symbol)?.stale)
          return { ok: false, error: "The live price for this instrument is briefly unavailable. Try again in a minute.", status: 503 };
        const r = engine.placeTrade(state, me!, op.req, quotes, now);
        return r.ok ? { ok: true, state: r.state, events: r.events, txn: r.txn } : r;
      }
      case "checkIn":
        return { ok: true, ...engine.checkIn(state, me!, quotes, now) };
      case "visitLeaderboard":
        return { ok: true, ...engine.visitLeaderboard(state, me!, quotes, now) };
      case "snapshot":
        return { ok: true, state: engine.withSnapshots(state, quotes, now), events: [] };
      case "updateConfig":
        return { ok: true, state: engine.updateConfig(state, op.patch), events: [] };
      case "resetStudent":
        return { ok: true, state: engine.resetStudent(state, op.id), events: [] };
      case "resetAll":
        return { ok: true, state: engine.resetAll(state), events: [] };
      case "awardXp": {
        const amount = Math.max(1, Math.min(1000, Math.round(op.amount)));
        return { ok: true, state: engine.awardXp(state, op.id, amount, op.reason.slice(0, 80), quotes, now), events: [] };
      }
      case "addStudent":
        return { ok: true, state: engine.addStudent(state, op), events: [] };
      case "removeStudent":
        return { ok: true, state: engine.removeStudent(state, op.id), events: [] };
      case "setPin":
        return { ok: true, state: engine.setPin(state, op.id, op.pin), events: [] };
      case "replaceAll":
        if (!op.state || op.state.version !== 1 || !Array.isArray(op.state.students))
          return { ok: false, error: "That is not a valid challenge backup.", status: 400 };
        return { ok: true, state: { ...op.state, updatedAt: now.toISOString() }, events: [] };
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong.", status: 400 };
  }
}
