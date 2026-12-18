import { connection } from "next/server";
import type { ChallengeConfig } from "@/lib/config";
import { leaderboard } from "@/lib/server";
import { getStore } from "@/lib/store";

/**
 * Faculty endpoints. Set ADMIN_KEY in the environment to require an
 * `x-admin-key` header. TODO(auth): replace with a faculty role on real login.
 */
function authorized(request: Request) {
  const key = process.env.ADMIN_KEY;
  return !key || request.headers.get("x-admin-key") === key;
}

export async function GET(request: Request) {
  await connection();
  if (!authorized(request)) return Response.json({ error: "Admin key required." }, { status: 401 });
  const [store, rows] = await Promise.all([getStore(), leaderboard()]);
  return Response.json({
    config: store.config,
    rows,
    protected: Boolean(process.env.ADMIN_KEY),
  });
}

type Action =
  | { action: "config"; config: Partial<ChallengeConfig> }
  | { action: "resetStudent"; studentId: string }
  | { action: "resetAll" };

const EDITABLE: (keyof ChallengeConfig)[] = [
  "startDate",
  "endDate",
  "tradingFrozen",
  "allowShort",
  "costsEnabled",
  "brokerageBps",
  "brokerageCap",
  "slippageBps",
  "enforceMarketHours",
  "maxPositionPct",
];

export async function POST(request: Request) {
  await connection();
  if (!authorized(request)) return Response.json({ error: "Admin key required." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Action | null;
  const store = await getStore();

  switch (body?.action) {
    case "config": {
      const next = { ...store.config };
      for (const key of EDITABLE) {
        if (key in body.config) (next as Record<string, unknown>)[key] = body.config[key];
      }
      store.config = next;
      return Response.json({ ok: true, config: store.config });
    }
    case "resetStudent": {
      const s = store.students.find((x) => x.id === body.studentId);
      if (!s) return Response.json({ error: "Unknown student." }, { status: 404 });
      store.transactions = store.transactions.filter((t) => t.studentId !== s.id);
      s.cash = store.config.startingCash;
      return Response.json({ ok: true });
    }
    case "resetAll": {
      store.transactions = [];
      for (const s of store.students) s.cash = store.config.startingCash;
      return Response.json({ ok: true });
    }
    default:
      return Response.json({ error: "Unknown action." }, { status: 400 });
  }
}
