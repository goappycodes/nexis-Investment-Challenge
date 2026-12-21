import type { ChallengeConfig } from "./config";
import { ASSET_CLASS_LABEL, getInstrument, tickerOf, type AssetClass, type Instrument } from "./instruments";
import { brokenLock, buyLimits, exposure, lockError, type LockId } from "./locks";
import { istParts, statusFor } from "./market-hours";
import { round2, type Quote } from "./prices/types";

export type Side = "BUY" | "SELL";

export type Student = {
  id: string;
  name: string;
  rollNo: string;
  cash: number;
};

export type Transaction = {
  id: string;
  studentId: string;
  symbol: string;
  side: Side;
  qty: number;
  /** Fill price after slippage. */
  price: number;
  /** Quote price at the time of the order, before slippage. */
  quotePrice: number;
  fees: number;
  /** Cash impact: negative for buys, positive for sells. */
  cashFlow: number;
  at: string;
};

export type Position = {
  symbol: string;
  name: string;
  assetClass: AssetClass;
  unit: string;
  qty: number;
  avgCost: number;
  invested: number;
  ltp: number;
  currentValue: number;
  pnl: number;
  pnlPct: number;
  dayChange: number;
  priceSource: string;
};

export type Summary = {
  cash: number;
  invested: number;
  currentValue: number;
  totalValue: number;
  absReturn: number;
  pctReturn: number;
  realizedPnl: number;
  dayChange: number;
  allocation: { assetClass: AssetClass | "CASH"; label: string; value: number; pct: number }[];
};

/** Rebuild open positions (average-cost method) from the transaction log. */
export function buildPositions(txns: Transaction[]) {
  const book = new Map<string, { qty: number; cost: number }>();
  let realizedPnl = 0;
  /** Realised P&L of each sell, by transaction id. */
  const sellPnl = new Map<string, number>();
  for (const t of [...txns].sort((a, b) => a.at.localeCompare(b.at))) {
    const p = book.get(t.symbol) ?? { qty: 0, cost: 0 };
    if (t.side === "BUY") {
      p.qty += t.qty;
      p.cost += -t.cashFlow; // includes fees
    } else {
      const avg = p.qty ? p.cost / p.qty : 0;
      const pnl = t.cashFlow - avg * t.qty;
      sellPnl.set(t.id, pnl);
      realizedPnl += pnl;
      p.cost -= avg * t.qty;
      p.qty -= t.qty;
    }
    if (Math.abs(p.qty) < 1e-9) book.delete(t.symbol);
    else book.set(t.symbol, p);
  }
  return { book, realizedPnl, sellPnl };
}

export function valuePortfolio(
  student: Student,
  txns: Transaction[],
  quotes: Map<string, Quote>,
  startingCash: number,
): { positions: Position[]; summary: Summary } {
  const { book, realizedPnl } = buildPositions(txns);
  const positions: Position[] = [];

  for (const [symbol, { qty, cost }] of book) {
    const inst = getInstrument(symbol);
    const q = quotes.get(symbol);
    if (!inst || !q) continue;
    const currentValue = qty * q.price;
    positions.push({
      symbol,
      name: inst.name,
      assetClass: inst.assetClass,
      unit: inst.unit,
      qty,
      avgCost: qty ? cost / qty : 0,
      invested: cost,
      ltp: q.price,
      currentValue,
      pnl: currentValue - cost,
      pnlPct: cost ? ((currentValue - cost) / cost) * 100 : 0,
      dayChange: qty * q.change,
      priceSource: q.source,
    });
  }
  positions.sort((a, b) => b.currentValue - a.currentValue);

  const invested = positions.reduce((s, p) => s + p.invested, 0);
  const currentValue = positions.reduce((s, p) => s + p.currentValue, 0);
  const totalValue = student.cash + currentValue;

  const byClass = new Map<AssetClass, number>();
  for (const p of positions) byClass.set(p.assetClass, (byClass.get(p.assetClass) ?? 0) + p.currentValue);
  const allocation: Summary["allocation"] = [...byClass]
    .map(([assetClass, value]) => ({
      assetClass,
      label: ASSET_CLASS_LABEL[assetClass],
      value,
      pct: totalValue ? (value / totalValue) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);
  allocation.push({
    assetClass: "CASH",
    label: "Cash",
    value: student.cash,
    pct: totalValue ? (student.cash / totalValue) * 100 : 0,
  });

  return {
    positions,
    summary: {
      cash: student.cash,
      invested,
      currentValue,
      totalValue,
      absReturn: totalValue - startingCash,
      pctReturn: ((totalValue - startingCash) / startingCash) * 100,
      realizedPnl,
      dayChange: positions.reduce((s, p) => s + p.dayChange, 0),
      allocation,
    },
  };
}

export type TradeRequest = { symbol: string; side: Side; qty: number };

export type TradeCheck =
  | { ok: true; fillPrice: number; fees: number; cashFlow: number; inst: Instrument }
  | { ok: false; error: string; lock?: LockId };

/** Live exposure of one student's portfolio, for the locks and warnings. */
export function exposureOf(student: Pick<Student, "cash">, txns: Transaction[], quotes: Map<string, Quote>) {
  return exposure(student.cash, buildPositions(txns).book, (s) => quotes.get(s)?.price, getInstrument);
}

/**
 * Fill price and brokerage. Direct mutual fund plans fill exactly at NAV with
 * no brokerage, so costs only apply to exchange-traded instruments.
 */
export function tradeCosts(
  config: Pick<ChallengeConfig, "costsEnabled" | "slippageBps" | "brokerageBps" | "brokerageCap">,
  inst: Pick<Instrument, "assetClass">,
  side: Side,
  price: number,
  qty: number,
) {
  const costs = config.costsEnabled && inst.assetClass !== "MUTUAL_FUND";
  const slip = costs ? config.slippageBps / 10_000 : 0;
  const fillPrice = round2(price * (side === "BUY" ? 1 + slip : 1 - slip));
  let fees = costs ? (fillPrice * qty * config.brokerageBps) / 10_000 : 0;
  if (config.brokerageCap > 0) fees = Math.min(fees, config.brokerageCap);
  return { fillPrice, fees: round2(fees) };
}

/** All the challenge rules in one place, so the API and any future UI preview agree. */
export function checkTrade(
  config: ChallengeConfig,
  student: Student,
  txns: Transaction[],
  req: TradeRequest,
  quotes: Map<string, Quote>,
  now = new Date(),
): TradeCheck {
  const quote = quotes.get(req.symbol);
  const inst = getInstrument(req.symbol);
  if (!inst) return { ok: false, error: "Unknown instrument." };
  if (!quote) return { ok: false, error: "No live price available right now. Try again shortly." };
  if (config.tradingFrozen) return { ok: false, error: "Trading is frozen by the faculty." };

  const today = istParts(now).date;
  if (today < config.startDate) return { ok: false, error: `The challenge opens on ${config.startDate}.` };
  if (today > config.endDate) return { ok: false, error: "The challenge has ended. Portfolios are final." };

  if (config.enforceMarketHours) {
    const status = statusFor(inst, now);
    if (!status.open) return { ok: false, error: `${status.market} is closed (${status.label}).` };
  }

  const qty = Number(req.qty);
  if (!Number.isFinite(qty) || qty <= 0) return { ok: false, error: "Quantity must be greater than zero." };
  if (!inst.fractional && !Number.isInteger(qty)) return { ok: false, error: `${tickerOf(inst)} trades in whole ${inst.unit}s.` };
  if (!inst.fractional && qty % inst.lotSize !== 0)
    return { ok: false, error: `${tickerOf(inst)} trades in lots of ${inst.lotSize} ${inst.unit}s.` };

  const { fillPrice, fees } = tradeCosts(config, inst, req.side, quote.price, qty);
  const value = fillPrice * qty;

  const held = buildPositions(txns).book.get(inst.symbol)?.qty ?? 0;

  if (req.side === "BUY") {
    if (value + fees > student.cash + 1e-6) return { ok: false, error: "Not enough cash for this order." };
    // Portfolio locks: new buys only, checked on the post-slippage fill.
    const broken = brokenLock(buyLimits(config, exposureOf(student, txns, quotes), inst, fees, now), value);
    if (broken) return { ok: false, error: lockError(broken), lock: broken.id };
    return { ok: true, fillPrice, fees, cashFlow: -(value + fees), inst };
  }

  if (!config.allowShort && qty > held + 1e-9)
    return { ok: false, error: `You hold ${held} ${inst.unit}s. Short selling is not allowed.` };
  return { ok: true, fillPrice, fees, cashFlow: value - fees, inst };
}
