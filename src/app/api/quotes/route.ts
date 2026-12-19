import { connection, type NextRequest } from "next/server";
import { INSTRUMENTS } from "@/lib/instruments";
import { amfiStatus, mcxStatus, nseStatus } from "@/lib/market-hours";
import { getQuotes } from "@/lib/prices";

/**
 * Live quote board. `?symbols=GOLD,TCS` limits it to a few instruments
 * (used right before placing an order, so fills use a fresh price).
 */
export async function GET(request: NextRequest) {
  await connection();
  const wanted = request.nextUrl.searchParams.get("symbols")?.split(",").filter(Boolean);
  const list = wanted?.length ? INSTRUMENTS.filter((i) => wanted.includes(i.symbol)) : INSTRUMENTS;
  const quotes = await getQuotes(list);
  return Response.json(
    {
      asOf: new Date().toISOString(),
      markets: [nseStatus(undefined, "NSE · BSE"), mcxStatus(), amfiStatus()],
      quotes: list.map((i) => quotes.get(i.symbol)).filter(Boolean),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
