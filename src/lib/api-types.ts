import type { ChallengeConfig } from "./config";
import type { Instrument } from "./instruments";
import type { MarketStatus } from "./market-hours";
import type { Position, Student, Summary, Transaction } from "./portfolio";
import type { Quote } from "./prices/types";

export type PortfolioResponse = {
  asOf: string;
  student: Student;
  students: { id: string; name: string; rollNo: string }[];
  config: ChallengeConfig;
  markets: MarketStatus[];
  positions: Position[];
  summary: Summary;
  transactions: Transaction[];
};

export type QuotesResponse = {
  asOf: string;
  markets: MarketStatus[];
  instruments: (Instrument & { quote: Quote | null })[];
};

export type LeaderRow = {
  rank: number;
  id: string;
  name: string;
  rollNo: string;
  totalValue: number;
  absReturn: number;
  pctReturn: number;
  dayChange: number;
  dayChangePct: number;
  assetClasses: number;
  trades: number;
  topHolding: string | null;
};

export type LeaderboardResponse = {
  asOf: string;
  challenge: {
    name: string;
    startDate: string;
    endDate: string;
    startingCash: number;
    tradingFrozen: boolean;
  };
  rows: LeaderRow[];
};

export type AdminResponse = {
  config: ChallengeConfig;
  rows: LeaderRow[];
  protected: boolean;
};
