import { DEFAULT_CONFIG, type ChallengeConfig } from "./config";
import { INSTRUMENTS } from "./instruments";
import type { Student, Transaction } from "./portfolio";
import { getQuotes } from "./prices";
import { round2 } from "./prices/types";

/**
 * DEMO STORE: in-memory, per server instance. On Vercel each serverless
 * instance has its own copy and it resets on every deploy or cold start.
 * Replace with Postgres (see README) before students use it for real.
 */
type Store = {
  config: ChallengeConfig;
  students: Student[];
  transactions: Transaction[];
};

const DEMO_STUDENTS: [string, string][] = [
  ["Aarav Sharma", "S4-01"],
  ["Diya Patel", "S4-02"],
  ["Kabir Mehta", "S4-03"],
  ["Ananya Iyer", "S4-04"],
  ["Vihaan Reddy", "S4-05"],
  ["Ishita Gupta", "S4-06"],
  ["Arjun Nair", "S4-07"],
  ["Meera Joshi", "S4-08"],
  ["Rohan Das", "S4-09"],
  ["Sara Khan", "S4-10"],
];

const g = globalThis as unknown as { __challengeStore?: Promise<Store> };

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

/** Pseudo-random but repeatable, so every instance seeds the same demo data. */
function seeded(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

async function seed(): Promise<Store> {
  const config = { ...DEFAULT_CONFIG };
  const quotes = await getQuotes();
  const students: Student[] = [];
  const transactions: Transaction[] = [];
  const start = new Date(`${config.startDate}T10:00:00+05:30`).getTime();

  DEMO_STUDENTS.forEach(([name, rollNo], si) => {
    const student: Student = { id: rollNo.toLowerCase(), name, rollNo, cash: config.startingCash };
    const picks = 3 + Math.floor(seeded(si) * 4);
    for (let k = 0; k < picks; k++) {
      const inst = INSTRUMENTS[Math.floor(seeded(si * 31 + k) * INSTRUMENTS.length)];
      const q = quotes.get(inst.symbol);
      if (!q) continue;
      // Entry price within ±8% of today's price, to give a spread of returns.
      const entry = round2(q.price * (0.92 + seeded(si * 17 + k) * 0.16));
      const budget = config.startingCash * (0.08 + seeded(si * 7 + k) * 0.12);
      let qty = budget / entry;
      qty = inst.fractional ? Math.floor(qty * 1000) / 1000 : Math.floor(qty / inst.lotSize) * inst.lotSize;
      if (qty <= 0) continue;
      const cost = round2(entry * qty);
      if (cost > student.cash) continue;
      student.cash = round2(student.cash - cost);
      transactions.push({
        id: newId(),
        studentId: student.id,
        symbol: inst.symbol,
        side: "BUY",
        qty,
        price: entry,
        quotePrice: entry,
        fees: 0,
        cashFlow: -cost,
        at: new Date(start + (si * 5 + k) * 3_600_000).toISOString(),
      });
    }
    students.push(student);
  });

  return { config, students, transactions };
}

export function getStore(): Promise<Store> {
  if (!g.__challengeStore) {
    g.__challengeStore = seed().catch((err) => {
      g.__challengeStore = undefined;
      throw err;
    });
  }
  return g.__challengeStore;
}
