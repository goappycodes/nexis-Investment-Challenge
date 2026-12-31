import { connection, type NextRequest } from "next/server";
import { getInstrument } from "@/lib/instruments";
import { getHistory, HISTORY_RANGES, type HistoryRange } from "@/lib/prices/history";

/** Price history for one instrument: `?symbol=RELIANCE&range=1M`. */
export async function GET(request: NextRequest) {
  await connection();
  const params = request.nextUrl.searchParams;
  const inst = getInstrument(params.get("symbol") ?? "");
  const range = params.get("range") as HistoryRange;
  if (!inst || !HISTORY_RANGES.includes(range)) {
    return Response.json({ error: "Unknown symbol or range" }, { status: 400 });
  }
  try {
    const history = await getHistory(inst, range);
    // Public market data: let the CDN share it between students for a minute.
    return Response.json(history, { headers: { "cache-control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300" } });
  } catch (err) {
    console.error("history failed", inst.symbol, range, err instanceof Error ? err.message : err);
    return Response.json({ error: "Price history is unavailable right now." }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
