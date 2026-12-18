import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_CONFIG } from "../config";
import * as engine from "../data/engine";
import { applyOp, backupReasonFor, historyScope, type Actor, type Op } from "../data/ops";
import { createSeedState, DEMO_PIN } from "../data/seed";
import type { AppState, GameEvent, StudentRecord, ValuePoint } from "../data/types";
import type { Transaction } from "../portfolio";
import { getQuotes } from "../prices";

/**
 * Supabase persistence. The server is the only database client: it loads the
 * challenge as one AppState (get_state), runs the shared engine via applyOp,
 * then writes just what changed (apply_changes) in one transaction. Student
 * rows carry an optimistic-lock revision, so concurrent actions never
 * overwrite each other; a conflict simply retries with fresh data.
 */

export function supabaseEnabled() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

let client: SupabaseClient | null = null;
function db() {
  if (!supabaseEnabled()) throw new Error("Supabase is not configured.");
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

// ------------------------------------------------------------------ PINs
const HASHED = "h1:";

export function hashPin(studentId: string, pin: string) {
  return HASHED + createHash("sha256").update(`outclass:${studentId}:${pin}`).digest("hex");
}

function checkPin(studentId: string, pin: string, stored: string) {
  const a = Buffer.from(hashPin(studentId, pin));
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------- loading
type Loaded = { state: AppState; revs: Map<string, number>; historyIds: Set<string> };

type RawState = Omit<AppState, "students" | "rev" | "snapshotAt"> & { students: (StudentRecord & { rev: number })[]; rev: number; snapshotAt: string | null };

async function fetchState(scope: "all" | "self" | "recent", studentId: string | null): Promise<RawState | null> {
  const { data, error } = await db().rpc("get_state", { p_history: scope, p_student: studentId });
  if (error) throw new Error(`Database read failed: ${error.message}`);
  if (!data) return null;
  const raw = data as RawState;
  raw.config = { ...DEFAULT_CONFIG, ...raw.config };
  return raw;
}

function toLoaded(raw: RawState, scope: "all" | "self", studentId: string | null): Loaded {
  const revs = new Map<string, number>();
  const students = raw.students.map(({ rev, ...s }) => {
    revs.set(s.id, rev);
    return s;
  });
  const historyIds = new Set<string>(scope === "all" ? students.map((s) => s.id) : studentId ? [studentId] : []);
  const history: Record<string, ValuePoint[]> = {};
  for (const id of historyIds) history[id] = raw.history[id] ?? [];
  return { state: { ...raw, students, history }, revs, historyIds };
}

/** First run: create the demo class in an empty database. */
async function bootstrap() {
  const quotes = await getQuotes();
  const seed = createSeedState(quotes);
  const empty: AppState = { ...seed, students: [], transactions: [], game: {}, history: {}, activity: [] };
  try {
    await persist({ state: empty, revs: new Map(), historyIds: new Set() }, seed, { init: seed.config });
  } catch (e) {
    if (!isConflict(e)) throw e; // someone else seeded it first: fine
  }
}

async function load(scope: "all" | "self", studentId: string | null): Promise<Loaded> {
  let raw = await fetchState(scope, studentId);
  if (!raw) {
    await bootstrap();
    raw = await fetchState(scope, studentId);
    if (!raw) throw new Error("Could not initialise the database.");
  }
  return toLoaded(raw, scope, studentId);
}

// ---------------------------------------------------------------- writing
class ConflictError extends Error {}
const isConflict = (e: unknown) => e instanceof ConflictError;

const json = (v: unknown) => JSON.stringify(v);

function thinHistory(history: Record<string, ValuePoint[]>) {
  return Object.fromEntries(
    Object.entries(history).map(([id, pts]) => {
      const step = Math.max(1, Math.ceil(pts.length / 240));
      return [id, pts.filter((_, i) => i % step === 0 || i === pts.length - 1)];
    }),
  );
}

type PersistExtra = {
  init?: object;
  backup?: string | null;
  snapshot?: boolean;
  /** Students whose entire activity feed is wiped (resets); "all" also re-inserts the new feed. */
  clearActivity?: string[] | "all";
};

async function persist(before: Loaded, after: AppState, extra: PersistExtra = {}) {
  const b = before.state;
  const changes: Record<string, unknown> = {};
  if (extra.init) changes.init = extra.init;
  if (json(b.config) !== json(after.config)) changes.config = after.config;

  // Students (+ their game state, which lives on the same row)
  const bStudents = new Map(b.students.map((s) => [s.id, s]));
  const aIds = new Set(after.students.map((s) => s.id));
  changes.studentsDelete = [...bStudents.keys()].filter((id) => !aIds.has(id));
  changes.studentsUpsert = after.students
    .filter((s) => {
      const old = bStudents.get(s.id);
      return !old || json(old) !== json(s) || json(b.game[s.id]) !== json(after.game[s.id]);
    })
    .map((s) => ({
      ...s,
      // Downloaded backups carry blank PINs: keep the stored one (or the demo PIN for new rows).
      pin: s.pin.startsWith(HASHED) ? s.pin : s.pin ? hashPin(s.id, s.pin) : (bStudents.get(s.id)?.pin ?? hashPin(s.id, DEMO_PIN)),
      game: after.game[s.id] ?? engine.newGame(),
      expectRev: bStudents.has(s.id) ? (before.revs.get(s.id) ?? 0) : null,
    }));

  // Transactions: append-only, except resets
  const bTx = new Set(b.transactions.map((t) => t.id));
  const aTx = new Set(after.transactions.map((t) => t.id));
  changes.txnsInsert = after.transactions.filter((t) => !bTx.has(t.id));
  changes.txnsDelete = [...bTx].filter((id) => !aTx.has(id));

  // Value history: only for students whose history was loaded (or new ones)
  const historyUpsert: Record<string, ValuePoint[]> = {};
  for (const s of after.students) {
    const loaded = before.historyIds.has(s.id);
    if (!loaded && bStudents.has(s.id)) continue;
    const pts = after.history[s.id] ?? [];
    if (!loaded || json(b.history[s.id] ?? []) !== json(pts)) historyUpsert[s.id] = pts;
  }
  changes.historyUpsert = historyUpsert;

  // Activity feed: append-only (older entries simply age out of the 300 shown)
  if (extra.clearActivity === "all") {
    changes.activityClear = b.students.map((s) => s.id);
    changes.activityInsert = after.activity;
  } else {
    const bAct = new Set(b.activity.map((a) => a.id));
    changes.activityClear = extra.clearActivity ?? [];
    changes.activityInsert = after.activity.filter((a) => !bAct.has(a.id));
  }

  if (extra.backup) changes.backup = { reason: extra.backup, state: { ...b, history: thinHistory(b.history), rev: undefined } };
  if (extra.snapshot) changes.snapshot = true;

  const { data, error } = await db().rpc("apply_changes", { p: changes });
  if (error) {
    if (error.code === "40001") throw new ConflictError(error.message);
    throw new Error(`Database write failed: ${error.message}`);
  }
  return Number(data);
}

// ---------------------------------------------------------------- public API

/** What a signed-in viewer is allowed to see: never PIN hashes. */
export function sanitize(state: AppState): AppState {
  return { ...state, students: state.students.map((s) => ({ ...s, pin: "" })) };
}

/** The challenge for a viewer: own full chart, everyone else's last 26 hours ("all" for full backups). */
export async function readState(studentId: string | null, scope: "recent" | "all" = "recent"): Promise<AppState> {
  let raw = await fetchState(scope, studentId);
  if (!raw) {
    await bootstrap();
    raw = await fetchState(scope, studentId);
    if (!raw) throw new Error("Could not initialise the database.");
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const students = raw.students.map(({ rev, ...s }) => s);
  return sanitize({ ...raw, students });
}

export async function currentRev(): Promise<number | null> {
  const { data, error } = await db().from("app_meta").select("rev").eq("id", 1).maybeSingle();
  if (error) throw new Error(`Database read failed: ${error.message}`);
  return data ? Number(data.rev) : null;
}

export type RunResult =
  | { ok: true; rev: number; events: GameEvent[]; txn?: Transaction }
  | { ok: false; error: string; status: number };

export async function runOp(op: Op, actor: Actor): Promise<RunResult> {
  const quotes = await getQuotes();
  const scope = historyScope(op);
  const selfId = actor.role === "student" ? actor.studentId : null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const before = await load(scope, selfId);
    const result = applyOp(before.state, op, actor, quotes, new Date());
    if (!result.ok) return { ok: false, error: result.error, status: result.status ?? 400 };
    if (result.state === before.state) return { ok: true, rev: before.state.rev ?? 0, events: [] };
    try {
      const rev = await persist(before, result.state, {
        backup: backupReasonFor(op, before.state),
        snapshot: op.kind === "snapshot",
        clearActivity:
          op.kind === "resetStudent" ? [op.id] : op.kind === "resetAll" || op.kind === "replaceAll" ? "all" : undefined,
      });
      return { ok: true, rev, events: result.events, txn: result.txn };
    } catch (e) {
      if (!isConflict(e)) throw e;
      await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
    }
  }
  return { ok: false, error: "The market is busy. Please try again.", status: 409 };
}

/** Roll number + PIN check for student sign-in. */
export async function verifyStudentLogin(rollNo: string, pin: string) {
  const { data, error } = await db()
    .from("students")
    .select("id, name, pin_hash")
    .eq("roll_no", rollNo.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(`Database read failed: ${error.message}`);
  if (!data || !checkPin(data.id, pin, data.pin_hash)) return null;
  return { id: data.id as string, name: data.name as string };
}

export type RosterEntry = { id: string; name: string; rollNo: string; hue: number; cash: number };

/** Public sign-in roster: demo students only (names and avatars, no portfolio data). */
export async function demoRoster(): Promise<RosterEntry[]> {
  if ((await currentRev()) === null) await readState(null); // first visit seeds the demo class
  const { data, error } = await db()
    .from("students")
    .select("id, name, roll_no, hue, cash")
    .eq("demo", true)
    .order("roll_no");
  if (error) throw new Error(`Database read failed: ${error.message}`);
  return (data ?? []).map((s) => ({ id: s.id, name: s.name, rollNo: s.roll_no, hue: s.hue, cash: Number(s.cash) }));
}

export async function studentExists(id: string) {
  const { data } = await db().from("students").select("id").eq("id", id).maybeSingle();
  return Boolean(data);
}

/** Faculty: latest server-side backups (metadata only). */
export async function listBackups() {
  const { data, error } = await db().from("backups").select("id, at, reason").order("id", { ascending: false }).limit(30);
  if (error) throw new Error(`Database read failed: ${error.message}`);
  return data as { id: number; at: string; reason: string }[];
}

export async function getBackup(id: number): Promise<AppState | null> {
  const { data, error } = await db().from("backups").select("state").eq("id", id).maybeSingle();
  if (error) throw new Error(`Database read failed: ${error.message}`);
  return (data?.state as AppState) ?? null;
}
