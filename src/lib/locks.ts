/**
 * Portfolio locks: hard limits on new buys that stop a student wrecking their
 * portfolio through over-concentration, plus the soft warnings shown before
 * them. Shared by the server (every order), the order ticket (Review and
 * Confirm) and the Max button, so all three always agree.
 *
 * Rules (from the change spec of 21 Dec 2026):
 * - Single instrument and asset-class caps are measured on live portfolio
 *   value after the trade; the early deployment cap on cost deployed, so a
 *   market move never causes a false breach.
 * - Buys only. Sells are never blocked and nothing is force-sold. A bucket
 *   that drifts over its cap just takes no more buying; holdings already over
 *   a cap (e.g. seeded demo portfolios) are left alone.
 * - Orders are checked on the post-slippage fill, with a small tolerance so a
 *   price tick between Review and Confirm doesn't tip an order over the line.
 */
import type { ChallengeConfig } from "./config";
import { formatINR } from "./format";
import type { AssetClass, Instrument } from "./instruments";
import { rule, ruleText } from "./learn";
import { istParts } from "./market-hours";

export type Bucket = "EQUITY" | "COMMODITY" | "PRECIOUS";
export type LockId = "instrument" | Bucket | "deploy";

/** Equity = stocks + equity ETFs + equity mutual funds; Gold BeES counts with gold and silver. */
export function bucketOf(inst: Pick<Instrument, "assetClass" | "bucket">): Bucket {
  if (inst.bucket) return inst.bucket;
  if (inst.assetClass === "BULLION") return "PRECIOUS";
  if (inst.assetClass === "COMMODITY") return "COMMODITY";
  return "EQUITY";
}

/** Price moves this small (as a share of the limit) between Review and Confirm are let through. */
const TOLERANCE = 0.002;
/** Concentration warning before the single-instrument lock. */
export const CONCENTRATION_WARN_PCT = 10;
const MIN_HOLDINGS = 5;

/** Last day (exclusive, IST) of the early deployment cap: one month after the start unless set. */
export function deployCapEnds(config: Pick<ChallengeConfig, "startDate" | "deployCapUntil">) {
  if (config.deployCapUntil) return config.deployCapUntil;
  const [y, m, d] = config.startDate.split("-").map(Number);
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
}

export function deployCapActive(config: ChallengeConfig, now = new Date()) {
  return config.locksEnabled && config.deployCapPct > 0 && istParts(now).date < deployCapEnds(config);
}

export type Exposure = {
  cash: number;
  /** Cash + live value of every holding. */
  total: number;
  /** Cost basis of what is held (incl. brokerage paid). */
  cost: number;
  value: Map<string, number>;
  bucket: Record<Bucket, number>;
  classes: Set<AssetClass>;
};

type Book = Map<string, { qty: number; cost: number }>;
type Lookup = (symbol: string) => Pick<Instrument, "assetClass" | "bucket"> | undefined;

/** Where the money is now, at live prices (average cost if a price is missing). */
export function exposure(cash: number, book: Book, price: (symbol: string) => number | undefined, lookup: Lookup): Exposure {
  const ex: Exposure = { cash, total: cash, cost: 0, value: new Map(), bucket: { EQUITY: 0, COMMODITY: 0, PRECIOUS: 0 }, classes: new Set() };
  for (const [symbol, p] of book) {
    const inst = lookup(symbol);
    const v = p.qty * (price(symbol) ?? (p.qty ? p.cost / p.qty : 0));
    ex.value.set(symbol, v);
    ex.total += v;
    ex.cost += p.cost;
    if (inst) {
      ex.bucket[bucketOf(inst)] += v;
      ex.classes.add(inst.assetClass);
    }
  }
  return ex;
}

export type Limit = {
  id: LockId;
  /** Largest order value (qty × fill price) this lock allows, ₹. Can be negative when already over. */
  headroom: number;
  tolerance: number;
  /** Student-facing message, with the headroom in rupees. */
  message: string;
  rule: number;
};

const more = (h: number, what: string) =>
  h >= 1 ? `You can add up to ${formatINR(h, { whole: true })} more${what}.` : `You can’t add more${what} right now.`;

/** Every lock that applies to buying this instrument, given the order's brokerage. */
export function buyLimits(config: ChallengeConfig, ex: Exposure, inst: Instrument, fees: number, now = new Date()): Limit[] {
  if (!config.locksEnabled) return [];
  const out: Limit[] = [];
  const after = ex.total - fees; // buying swaps cash for the holding; only brokerage leaves
  const pctCap = (pct: number, used: number) => ({ headroom: (pct / 100) * after - used, tolerance: (pct / 100) * ex.total * TOLERANCE });

  if (config.maxInstrumentPct > 0) {
    const { headroom, tolerance } = pctCap(config.maxInstrumentPct, ex.value.get(inst.symbol) ?? 0);
    out.push({
      id: "instrument",
      headroom,
      tolerance,
      rule: 1,
      message: `Diversify. Keep any one holding under ${config.maxInstrumentPct}% of your portfolio. ${more(headroom, "")}`,
    });
  }

  const b = bucketOf(inst);
  const cap = { EQUITY: config.maxEquityPct, COMMODITY: config.maxCommodityPct, PRECIOUS: config.maxPreciousPct }[b];
  if (cap > 0) {
    const { headroom, tolerance } = pctCap(cap, ex.bucket[b]);
    const text = {
      EQUITY: [`Equities are capped at ${cap}%.`, " in equities", 12],
      COMMODITY: [`Commodities (crude, natural gas and base metals) are capped at ${cap}% combined.`, " in commodities", 8],
      PRECIOUS: [`Gold and silver are capped at ${cap}% combined.`, " in gold and silver", 10],
    }[b] as [string, string, number];
    out.push({ id: b, headroom, tolerance, rule: text[2], message: `${text[0]} ${more(headroom, text[1])}` });
  }

  if (deployCapActive(config, now)) {
    const pct = config.deployCapPct;
    const limit = (pct / 100) * config.startingCash;
    const headroom = limit - ex.cost - fees;
    out.push({
      id: "deploy",
      headroom,
      tolerance: limit * TOLERANCE,
      rule: 9,
      message: `Month 1: keep at least ${100 - pct}% in cash. ${
        headroom >= 1 ? `You can invest up to ${formatINR(headroom, { whole: true })} more this month.` : "You can’t invest more this month."
      }`,
    });
  }
  return out;
}

/** The lock an order of this value would break (the tightest one), if any. */
export function brokenLock(limits: Limit[], orderValue: number) {
  return limits.filter((l) => orderValue > l.headroom + l.tolerance).sort((a, b) => a.headroom - b.headroom)[0];
}

export const lockError = (l: Limit) => `${l.message} Rule ${l.rule}: ${ruleText(rule(l.rule))}`;

/** Largest order value the locks allow (Infinity if none apply), and which lock sets it. */
export function lockHeadroom(limits: Limit[]) {
  const tight = [...limits].sort((a, b) => a.headroom - b.headroom)[0];
  return { headroom: tight ? Math.max(0, tight.headroom) : Infinity, lock: tight };
}

export type Warning = { id: "concentration" | "diversify" | "overtrading"; message: string; rule: number };

/** Soft warnings for a buy: shown, but the order is still allowed. */
export function buyWarnings(
  config: ChallengeConfig,
  ex: Exposure,
  inst: Instrument,
  orderValue: number,
  fees: number,
  tradesToday: number,
  tradesWithXp: number,
): Warning[] {
  const out: Warning[] = [];
  const after = ex.total - fees;
  const share = after > 0 ? (((ex.value.get(inst.symbol) ?? 0) + orderValue) / after) * 100 : 0;
  const hard = config.locksEnabled ? config.maxInstrumentPct : 0;
  if (orderValue > 0 && share >= CONCENTRATION_WARN_PCT && (!hard || share <= hard)) {
    out.push({
      id: "concentration",
      rule: 10,
      message: `This would make ${inst.name} ${share.toFixed(1)}% of your portfolio. Above ${CONCENTRATION_WARN_PCT}% one holding starts to drive your whole result${hard ? `; the limit is ${hard}%` : ""}.`,
    });
  }

  const holdings = new Set([...ex.value.keys(), inst.symbol]).size;
  const classes = new Set([...ex.classes, inst.assetClass]).size;
  if (holdings < MIN_HOLDINGS || classes === 1) {
    out.push({
      id: "diversify",
      rule: 12,
      message: `After this you’ll hold ${holdings} instrument${holdings === 1 ? "" : "s"}${classes === 1 ? " in one asset class" : ""}. Aim for at least ${MIN_HOLDINGS} across more than one asset class.`,
    });
  }

  if (tradesToday >= tradesWithXp) {
    out.push({
      id: "overtrading",
      rule: 7,
      message: `That’s ${tradesToday} trade${tradesToday === 1 ? "" : "s"} today. Only the first ${tradesWithXp} earn XP, and every order pays brokerage.`,
    });
  }
  return out;
}
