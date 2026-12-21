import { connection, type NextRequest } from "next/server";
import { FEATURED } from "@/lib/instruments";
import { amfiStatus, mcxStatus, nseStatus } from "@/lib/market-hours";
import { getQuotes, instrumentsFor } from "@/lib/prices";

/**
 * Live quotes. With no symbols: the featured board. `?symbols=GOLD,TCS` (or
 * POST {"symbols": [...]}, for long lists) prices exactly those: what the
 * class holds plus what a student is looking at, out of every listed share.
 */
async function board(wanted: string[] | undefined) {
  const list = wanted?.length ? instrumentsFor(wanted) : FEATURED;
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

export async function GET(request: NextRequest) {
  await connection();
  return board(request.nextUrl.searchParams.get("symbols")?.split(",").filter(Boolean));
}

export async function POST(request: NextRequest) {
  await connection();
  const body = (await request.json().catch(() => null)) as { symbols?: unknown } | null;
  const symbols = Array.isArray(body?.symbols) ? body.symbols.filter((s): s is string => typeof s === "string") : undefined;
  return board(symbols);
}
