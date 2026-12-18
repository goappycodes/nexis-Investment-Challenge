import { connection, type NextRequest } from "next/server";
import { csvEscape, leaderboard } from "@/lib/server";
import { formatIST } from "@/lib/format";

/** Results as CSV. Pass ?key=... when ADMIN_KEY is set (plain link download). */
export async function GET(request: NextRequest) {
  await connection();
  const key = process.env.ADMIN_KEY;
  if (key && request.nextUrl.searchParams.get("key") !== key) {
    return new Response("Admin key required.", { status: 401 });
  }
  const rows = await leaderboard();
  const header = [
    "Rank",
    "Roll No",
    "Name",
    "Total Value (INR)",
    "Absolute Return (INR)",
    "Return %",
    "Asset Classes",
    "Trades",
    "Exported At (IST)",
  ];
  const at = formatIST(new Date());
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [r.rank, r.rollNo, r.name, r.totalValue.toFixed(2), r.absReturn.toFixed(2), r.pctReturn.toFixed(4), r.assetClasses, r.trades, at]
        .map(csvEscape)
        .join(","),
    ),
  ];
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="challenge-results.csv"`,
    },
  });
}
