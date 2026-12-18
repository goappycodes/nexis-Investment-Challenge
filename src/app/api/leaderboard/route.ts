import { connection } from "next/server";
import { leaderboard } from "@/lib/server";
import { getStore } from "@/lib/store";

export async function GET() {
  await connection();
  const [rows, store] = await Promise.all([leaderboard(), getStore()]);
  return Response.json({
    asOf: new Date().toISOString(),
    challenge: {
      name: store.config.name,
      startDate: store.config.startDate,
      endDate: store.config.endDate,
      startingCash: store.config.startingCash,
      tradingFrozen: store.config.tradingFrozen,
    },
    rows,
  });
}
