import { connection } from "next/server";
import { marketStatuses, quoteBoard } from "@/lib/server";

export async function GET() {
  await connection();
  const instruments = await quoteBoard();
  return Response.json({
    asOf: new Date().toISOString(),
    markets: marketStatuses(),
    instruments,
  });
}
