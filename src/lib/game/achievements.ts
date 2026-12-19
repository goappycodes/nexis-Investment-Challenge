import type { AssetClass } from "../instruments";
import { getInstrument } from "../instruments";
import { istParts } from "../market-hours";
import type { Position, Summary, Transaction } from "../portfolio";

export type AchievementContext = {
  txns: Transaction[];
  positions: Position[];
  summary: Summary;
  streak: number;
  rank: number;
  total: number;
  realizedWins: number;
};

export type Achievement = {
  id: string;
  name: string;
  description: string;
  icon: string;
  xp: number;
  tier: "bronze" | "silver" | "gold";
  check: (c: AchievementContext) => boolean;
};

const classesHeld = (c: AchievementContext) => new Set<AssetClass>(c.positions.map((p) => p.assetClass));

function tradeAtIST(c: AchievementContext, test: (minutes: number, exchange: string) => boolean) {
  return c.txns.some((t) => {
    const inst = getInstrument(t.symbol);
    return inst ? test(istParts(new Date(t.at)).minutes, inst.exchange) : false;
  });
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "opening-bell", name: "Opening Bell", description: "Place your first trade.", icon: "🔔", xp: 50, tier: "bronze", check: (c) => c.txns.length >= 1 },
  { id: "active-trader", name: "Active Trader", description: "Place 10 trades.", icon: "⚡", xp: 100, tier: "silver", check: (c) => c.txns.length >= 10 },
  { id: "diversifier", name: "Diversifier", description: "Hold 4 different asset classes at once.", icon: "🧩", xp: 120, tier: "silver", check: (c) => classesHeld(c).size >= 4 },
  { id: "all-rounder", name: "All-Rounder", description: "Hold all 5 asset classes at once.", icon: "🌈", xp: 200, tier: "gold", check: (c) => classesHeld(c).size >= 5 },
  { id: "gold-bug", name: "Gold Bug", description: "Own gold or silver.", icon: "🪙", xp: 40, tier: "bronze", check: (c) => c.positions.some((p) => p.assetClass === "BULLION" || p.symbol === "GOLDBEES") },
  { id: "sip-mindset", name: "SIP Mindset", description: "Hold 3 or more mutual funds.", icon: "🌱", xp: 80, tier: "silver", check: (c) => c.positions.filter((p) => p.assetClass === "MUTUAL_FUND").length >= 3 },
  { id: "commodity-trader", name: "Commodity Trader", description: "Take a position on MCX commodities.", icon: "🛢️", xp: 40, tier: "bronze", check: (c) => c.positions.some((p) => p.assetClass === "COMMODITY") },
  { id: "profit-booker", name: "Profit Booker", description: "Sell a holding at a profit.", icon: "💰", xp: 80, tier: "silver", check: (c) => c.realizedWins >= 1 },
  { id: "in-the-green", name: "In the Green", description: "Reach +1% overall return.", icon: "📈", xp: 60, tier: "bronze", check: (c) => c.summary.pctReturn >= 1 },
  { id: "market-beater", name: "Market Beater", description: "Reach +5% overall return.", icon: "🚀", xp: 150, tier: "silver", check: (c) => c.summary.pctReturn >= 5 },
  { id: "crorepati-plus", name: "Crorepati Plus", description: "Reach +10% overall return.", icon: "👑", xp: 300, tier: "gold", check: (c) => c.summary.pctReturn >= 10 },
  { id: "fully-invested", name: "Fully Invested", description: "Put at least 90% of your money to work.", icon: "🎯", xp: 60, tier: "bronze", check: (c) => c.summary.totalValue > 0 && c.summary.cash / c.summary.totalValue <= 0.1 },
  { id: "night-owl", name: "Night Owl", description: "Trade on MCX after 9 pm IST.", icon: "🦉", xp: 50, tier: "bronze", check: (c) => tradeAtIST(c, (m, ex) => ex === "MCX" && m >= 21 * 60) },
  { id: "opening-act", name: "Opening Act", description: "Trade on NSE or BSE within 15 minutes of the open.", icon: "🌅", xp: 50, tier: "bronze", check: (c) => tradeAtIST(c, (m, ex) => (ex === "NSE" || ex === "BSE") && m >= 555 && m < 570) },
  { id: "on-a-roll", name: "On a Roll", description: "Check in 3 days in a row.", icon: "🔥", xp: 60, tier: "bronze", check: (c) => c.streak >= 3 },
  { id: "week-warrior", name: "Week Warrior", description: "Check in 7 days in a row.", icon: "🗓️", xp: 150, tier: "silver", check: (c) => c.streak >= 7 },
  { id: "podium", name: "Podium Finish", description: "Break into the top 3 of the leaderboard.", icon: "🏆", xp: 200, tier: "gold", check: (c) => c.total >= 3 && c.rank <= 3 },
];

export const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
