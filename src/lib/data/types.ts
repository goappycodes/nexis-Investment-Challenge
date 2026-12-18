import type { ChallengeConfig } from "../config";
import type { Student, Transaction } from "../portfolio";

export type StudentRecord = Student & {
  /** Demo PIN. Real auth (Supabase) replaces this. */
  pin: string;
  /** Avatar hue, 0-360. */
  hue: number;
  joinedAt: string;
  demo: boolean;
};

export type XpEntry = { at: string; amount: number; reason: string };

export type GameState = {
  xp: number;
  /** achievement id -> unlocked at (ISO) */
  achievements: Record<string, string>;
  streak: number;
  lastCheckIn: string | null;
  /** IST dates the student opened the app (capped). */
  visitDays: string[];
  /** IST date -> quest ids completed that day. */
  questsDone: Record<string, string[]>;
  /** IST dates the student opened the leaderboard. */
  leaderboardDays: string[];
  xpLog: XpEntry[];
};

export type ActivityKind = "trade" | "achievement" | "levelup" | "bonus" | "join" | "quest";

export type ActivityEvent = {
  id: string;
  at: string;
  studentId: string;
  kind: ActivityKind;
  text: string;
  icon: string;
};

export type ValuePoint = { t: number; v: number };

export type AppState = {
  version: 1;
  createdAt: string;
  updatedAt: string;
  config: ChallengeConfig;
  students: StudentRecord[];
  transactions: Transaction[];
  game: Record<string, GameState>;
  history: Record<string, ValuePoint[]>;
  activity: ActivityEvent[];
  /** Supabase mode: server revision this copy was read at. */
  rev?: number;
  /** Supabase mode: when the last value snapshot was recorded (ISO). */
  snapshotAt?: string | null;
};

/** What a user action produced, so the UI can celebrate it. */
export type GameEvent =
  | { kind: "xp"; amount: number; reason: string }
  | { kind: "achievement"; id: string; name: string; icon: string; xp: number }
  | { kind: "levelup"; level: number; title: string }
  | { kind: "quest"; id: string; title: string; xp: number };

export type Session =
  | { role: "student"; studentId: string; name: string; at: string }
  | { role: "faculty"; name: string; email: string; at: string };
