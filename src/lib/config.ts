/**
 * Challenge-wide rules. Faculty can override most of these at runtime from the
 * admin view (in demo mode those overrides live in memory only).
 */
export type ChallengeConfig = {
  name: string;
  startingCash: number; // INR
  /** ISO date (IST) the challenge opens for trading. */
  startDate: string;
  /** ISO date (IST) after which trading closes and results are final. */
  endDate: string;
  /** When true, no student can place trades (exam week, disputes, etc). */
  tradingFrozen: boolean;
  /** Short selling is off for this challenge: you can only sell what you hold. */
  allowShort: boolean;
  /** Apply brokerage + slippage to every trade. */
  costsEnabled: boolean;
  /** Brokerage in basis points of trade value (3 bps = 0.03%). */
  brokerageBps: number;
  /** Cap on brokerage per order, INR (0 = no cap). */
  brokerageCap: number;
  /** Slippage in basis points: buys fill this much higher, sells this much lower. */
  slippageBps: number;
  /** Enforce exchange trading hours (NSE / MCX). Mutual funds are exempt. */
  enforceMarketHours: boolean;
  /** Max share of starting capital in a single instrument (0 = no limit). */
  maxPositionPct: number;
  /** Banner shown to every student. Empty = hidden. */
  announcement: string;
};

export const DEFAULT_CONFIG: ChallengeConfig = {
  name: "OUTCLASS · ₹1 Crore Challenge",
  startingCash: 1_00_00_000,
  startDate: process.env.CHALLENGE_START_DATE ?? "2026-12-14",
  endDate: process.env.CHALLENGE_END_DATE ?? "2027-04-14",
  tradingFrozen: false,
  allowShort: false,
  costsEnabled: true,
  brokerageBps: 3,
  brokerageCap: 20,
  slippageBps: 5,
  enforceMarketHours: process.env.ENFORCE_MARKET_HOURS !== "false",
  maxPositionPct: 0,
  announcement: "Welcome to OUTCLASS: the ₹1 Crore Challenge is live. Build a portfolio you can defend in your viva.",
};

/**
 * Exchange holidays (IST dates). NSE had not published the official 2027
 * circular at the time of writing: replace these with the dates from the NSE
 * and MCX holiday circulars before the challenge starts. BSE follows the same
 * equity holiday list as NSE.
 */
export const NSE_HOLIDAYS: string[] = ["2026-12-25", "2027-01-26"];
export const MCX_HOLIDAYS: string[] = ["2026-12-25", "2027-01-26"];
