import { getInstrument } from "../instruments";
import { istParts } from "../market-hours";
import type { Position, Transaction } from "../portfolio";

export type QuestContext = {
  today: string;
  todaysTxns: Transaction[];
  /** Positions before today's first trade, to spot "new" asset classes. */
  classesBeforeToday: Set<string>;
  positions: Position[];
  visitedLeaderboard: boolean;
  profitableSellsToday: number;
};

export type Quest = {
  id: string;
  title: string;
  icon: string;
  target: number;
  progress: (c: QuestContext) => number;
};

const boughtToday = (c: QuestContext, pred: (cls: string, sym: string) => boolean) =>
  c.todaysTxns.filter((t) => t.side === "BUY" && pred(getInstrument(t.symbol)?.assetClass ?? "", t.symbol)).length;

export const QUEST_POOL: Quest[] = [
  { id: "any-trade", title: "Place a trade", icon: "⇅", target: 1, progress: (c) => c.todaysTxns.length },
  { id: "three-trades", title: "Make 3 trades today", icon: "⚡", target: 3, progress: (c) => c.todaysTxns.length },
  { id: "new-class", title: "Buy into an asset class you don't hold", icon: "🧭", target: 1, progress: (c) => boughtToday(c, (cls) => !c.classesBeforeToday.has(cls)) },
  { id: "visit-ranks", title: "Check where you stand on the leaderboard", icon: "🏁", target: 1, progress: (c) => (c.visitedLeaderboard ? 1 : 0) },
  { id: "book-profit", title: "Sell something at a profit", icon: "💰", target: 1, progress: (c) => c.profitableSellsToday },
  { id: "fund-buy", title: "Add to a mutual fund", icon: "🌱", target: 1, progress: (c) => boughtToday(c, (cls) => cls === "MUTUAL_FUND") },
  { id: "bullion-buy", title: "Buy gold or silver", icon: "🪙", target: 1, progress: (c) => boughtToday(c, (cls) => cls === "BULLION") },
  { id: "five-holdings", title: "Hold 5 or more instruments", icon: "🧩", target: 5, progress: (c) => c.positions.length },
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Three quests per IST day, the same for every student so the class can compare notes. */
export function questsFor(day: string): Quest[] {
  const pool = [...QUEST_POOL];
  const out: Quest[] = [];
  let seed = hash(day);
  while (out.length < 3 && pool.length) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0;
    out.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return out;
}

export function todayIST(now = new Date()) {
  return istParts(now).date;
}
