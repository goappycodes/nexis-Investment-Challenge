import "server-only";
import { getInstrument, INSTRUMENTS } from "./instruments";
import { amfiStatus, mcxStatus, nseStatus } from "./market-hours";
import { valuePortfolio } from "./portfolio";
import { getQuotes } from "./prices";
import { getStore } from "./store";

export async function snapshot() {
  const [store, quotes] = await Promise.all([getStore(), getQuotes()]);
  return { store, quotes };
}

export function marketStatuses() {
  return [nseStatus(), mcxStatus(), amfiStatus()];
}

export async function quoteBoard() {
  const quotes = await getQuotes();
  return INSTRUMENTS.map((inst) => ({ ...inst, quote: quotes.get(inst.symbol) ?? null }));
}

export async function leaderboard() {
  const { store, quotes } = await snapshot();
  const rows = store.students.map((s) => {
    const txns = store.transactions.filter((t) => t.studentId === s.id);
    const { positions, summary } = valuePortfolio(s, txns, quotes, store.config.startingCash);
    const classes = new Set(positions.map((p) => p.assetClass)).size;
    return {
      id: s.id,
      name: s.name,
      rollNo: s.rollNo,
      totalValue: summary.totalValue,
      absReturn: summary.absReturn,
      pctReturn: summary.pctReturn,
      dayChange: summary.dayChange,
      dayChangePct: summary.totalValue ? (summary.dayChange / (summary.totalValue - summary.dayChange)) * 100 : 0,
      assetClasses: classes,
      trades: txns.length,
      topHolding: positions[0] ? getInstrument(positions[0].symbol)?.name ?? positions[0].symbol : null,
    };
  });
  rows.sort((a, b) => b.totalValue - a.totalValue);
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

export function csvEscape(v: unknown) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
