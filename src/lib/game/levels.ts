/** Career ladder: each level needs 100 × n more XP than the last. */
export const LEVEL_TITLES = [
  "Trainee",
  "Intern",
  "Analyst",
  "Senior Analyst",
  "Associate",
  "Vice President",
  "Director",
  "Partner",
  "Fund Manager",
  "Market Legend",
] as const;

export function xpForLevel(level: number) {
  // L1 = 0, L2 = 100, L3 = 300, L4 = 600, ... (triangular)
  return (100 * (level - 1) * level) / 2;
}

export function levelInfo(xp: number) {
  let level = 1;
  while (level < LEVEL_TITLES.length && xp >= xpForLevel(level + 1)) level++;
  const floor = xpForLevel(level);
  const next = level < LEVEL_TITLES.length ? xpForLevel(level + 1) : null;
  return {
    level,
    title: LEVEL_TITLES[level - 1],
    floor,
    next,
    progress: next ? (xp - floor) / (next - floor) : 1,
    toNext: next ? next - xp : 0,
  };
}

export type League = { id: string; name: string; color: string; ring: string };

export const LEAGUES: League[] = [
  { id: "diamond", name: "Diamond", color: "#0ea5b7", ring: "from-cyan-300 to-sky-500" },
  { id: "platinum", name: "Platinum", color: "#6366f1", ring: "from-indigo-300 to-violet-500" },
  { id: "gold", name: "Gold", color: "#d4a017", ring: "from-amber-200 to-amber-500" },
  { id: "silver", name: "Silver", color: "#8b95a5", ring: "from-slate-200 to-slate-400" },
  { id: "bronze", name: "Bronze", color: "#b06a3b", ring: "from-orange-200 to-orange-500" },
];

/** League from leaderboard position: top 10% Diamond, 25% Platinum, 50% Gold, 75% Silver. */
export function leagueFor(rank: number, total: number): League {
  const pct = total ? rank / total : 1;
  if (pct <= 0.1) return LEAGUES[0];
  if (pct <= 0.25) return LEAGUES[1];
  if (pct <= 0.5) return LEAGUES[2];
  if (pct <= 0.75) return LEAGUES[3];
  return LEAGUES[4];
}

/** XP economy, in one place so it can be tuned. */
export const XP = {
  trade: 15,
  tradesPerDayWithXp: 5,
  newInstrument: 25,
  dailyCheckIn: 20,
  streakBonusPerDay: 5,
  streakBonusCap: 50,
  quest: 40,
} as const;
