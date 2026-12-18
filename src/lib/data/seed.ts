import { DEFAULT_CONFIG } from "../config";
import { INSTRUMENTS, getInstrument } from "../instruments";
import type { Transaction } from "../portfolio";
import { mockPrice } from "../prices/mock";
import { round2 } from "../prices/types";
import { checkIn, newGame, newId, rankings, settleQuietly, type Quotes } from "./engine";
import type { AppState, StudentRecord, ValuePoint } from "./types";

/** Demo roster. Everyone's demo PIN is 1234. */
export const DEMO_ROSTER: { name: string; rollNo: string; hue: number }[] = [
  { name: "Aarav Sharma", rollNo: "OC26-01", hue: 12 },
  { name: "Diya Patel", rollNo: "OC26-02", hue: 330 },
  { name: "Kabir Mehta", rollNo: "OC26-03", hue: 210 },
  { name: "Ananya Iyer", rollNo: "OC26-04", hue: 280 },
  { name: "Vihaan Reddy", rollNo: "OC26-05", hue: 160 },
  { name: "Ishita Gupta", rollNo: "OC26-06", hue: 40 },
  { name: "Arjun Nair", rollNo: "OC26-07", hue: 190 },
  { name: "Meera Joshi", rollNo: "OC26-08", hue: 350 },
  { name: "Rohan Das", rollNo: "OC26-09", hue: 100 },
  { name: "Sara Khan", rollNo: "OC26-10", hue: 260 },
];

export const DEMO_PIN = "1234";

/** Repeatable pseudo-random numbers so the demo class looks the same everywhere. */
function rand(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

export function createSeedState(quotes: Quotes, now = new Date()): AppState {
  const config = { ...DEFAULT_CONFIG };
  const startMs = Math.min(new Date(`${config.startDate}T09:30:00+05:30`).getTime(), now.getTime() - 3 * 3_600_000);
  const at = now.toISOString();

  const students: StudentRecord[] = [];
  const transactions: Transaction[] = [];

  DEMO_ROSTER.forEach((r, si) => {
    const s: StudentRecord = {
      id: r.rollNo.toLowerCase(),
      name: r.name,
      rollNo: r.rollNo,
      pin: DEMO_PIN,
      cash: config.startingCash,
      hue: r.hue,
      joinedAt: new Date(startMs).toISOString(),
      demo: true,
    };
    const picks = 3 + Math.floor(rand(si) * 4);
    const used = new Set<string>();
    for (let k = 0; k < picks; k++) {
      const inst = INSTRUMENTS[Math.floor(rand(si * 31 + k) * INSTRUMENTS.length)];
      if (used.has(inst.symbol)) continue;
      const q = quotes.get(inst.symbol);
      if (!q) continue;
      const t = startMs + (si * 3 + k * 5) * 3_600_000 * 0.25;
      const entry = round2(
        q.source.startsWith("mock") ? mockPrice(inst, t) : q.price * (0.94 + rand(si * 17 + k) * 0.08),
      );
      const budget = config.startingCash * (0.08 + rand(si * 7 + k) * 0.14);
      let qty = budget / entry;
      qty = inst.fractional ? Math.floor(qty * 1000) / 1000 : Math.floor(qty / inst.lotSize) * inst.lotSize;
      if (qty <= 0) continue;
      const cost = round2(entry * qty);
      if (cost > s.cash) continue;
      used.add(inst.symbol);
      s.cash = round2(s.cash - cost);
      transactions.push({
        id: newId(),
        studentId: s.id,
        symbol: inst.symbol,
        side: "BUY",
        qty,
        price: entry,
        quotePrice: entry,
        fees: 0,
        cashFlow: -cost,
        at: new Date(Math.min(t, now.getTime() - 60_000)).toISOString(),
      });
    }
    students.push(s);
  });

  let state: AppState = {
    version: 1,
    createdAt: at,
    updatedAt: at,
    config,
    students,
    transactions,
    game: Object.fromEntries(students.map((s) => [s.id, newGame()])),
    history: {},
    activity: [],
  };

  state.history = backfillHistory(state, quotes, startMs, now.getTime());

  // Give the demo class some XP, streaks and badges so the board feels alive.
  for (const [i, s] of students.entries()) {
    const g = state.game[s.id];
    g.streak = 1 + Math.floor(rand(i * 13) * 4);
    g.lastCheckIn = null;
    g.xp = Math.floor(rand(i * 5) * 260);
    if (g.xp) g.xpLog.push({ at: new Date(startMs).toISOString(), amount: g.xp, reason: "Early-bird bonus" });
    if (i > 0) {
      // Everyone except the first demo student has already checked in today.
      g.lastCheckIn = previousDayFromNow(now);
      state = checkIn(state, s.id, quotes, now).state;
    } else {
      // The first student's check-in happens live on first sign-in; settle past badges now.
      state = settleQuietly(state, s.id, quotes, now);
    }
  }

  state.activity = [
    ...state.activity,
    ...transactions
      .slice()
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((t) => ({
        id: newId(),
        at: t.at,
        studentId: t.studentId,
        kind: "trade" as const,
        icon: "🟢",
        text: `bought ${getInstrument(t.symbol)?.name ?? t.symbol}`,
      })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // Rank sanity: make sure ranks can be computed with the seeded data.
  rankings(state, quotes);
  return state;
}

function previousDayFromNow(now: Date) {
  const d = new Date(now.getTime() - 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/**
 * Hourly value history from the start date, so charts and rank changes work on
 * day one. Simulated instruments use the same deterministic price function as
 * the live mock feed; real-priced instruments (fund NAVs) interpolate from the
 * entry price to today's price. Demo data only.
 */
function backfillHistory(state: AppState, quotes: Quotes, from: number, to: number) {
  const history: Record<string, ValuePoint[]> = {};
  const step = 3_600_000;

  const priceAt = (symbol: string, t: number, entryT: number, entryP: number) => {
    const inst = getInstrument(symbol)!;
    const q = quotes.get(symbol)!;
    if (q.source.startsWith("mock")) return mockPrice(inst, t);
    const f = Math.min(1, Math.max(0, (t - entryT) / Math.max(1, to - entryT)));
    return entryP + (q.price - entryP) * f;
  };

  for (const s of state.students) {
    const txns = state.transactions.filter((t) => t.studentId === s.id).sort((a, b) => a.at.localeCompare(b.at));
    const pts: ValuePoint[] = [];
    for (let t = from; t <= to; t += step) {
      let cash = state.config.startingCash;
      let value = 0;
      for (const tx of txns) {
        const txT = new Date(tx.at).getTime();
        if (txT > t) break;
        cash += tx.cashFlow;
        value += tx.qty * priceAt(tx.symbol, t, txT, tx.price) * (tx.side === "BUY" ? 1 : -1);
      }
      pts.push({ t, v: round2(cash + value) });
    }
    history[s.id] = pts;
  }
  return history;
}
