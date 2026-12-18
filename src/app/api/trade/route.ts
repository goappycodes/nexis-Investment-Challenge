import { connection } from "next/server";
import { checkTrade, type Side, type Transaction } from "@/lib/portfolio";
import { getQuotes } from "@/lib/prices";
import { getInstrument } from "@/lib/instruments";
import { round2 } from "@/lib/prices/types";
import { getStore, newId } from "@/lib/store";

export async function POST(request: Request) {
  await connection();
  const body = (await request.json().catch(() => null)) as {
    studentId?: string;
    symbol?: string;
    side?: Side;
    qty?: number;
  } | null;

  if (!body?.studentId || !body.symbol || (body.side !== "BUY" && body.side !== "SELL")) {
    return Response.json({ error: "studentId, symbol and side (BUY/SELL) are required." }, { status: 400 });
  }

  // TODO(auth): take the student from the session, not the request body.
  const store = await getStore();
  const student = store.students.find((s) => s.id === body.studentId);
  if (!student) return Response.json({ error: "Unknown student." }, { status: 404 });

  const inst = getInstrument(body.symbol);
  const quotes = inst ? await getQuotes([inst]) : new Map();
  const txns = store.transactions.filter((t) => t.studentId === student.id);
  const req = { symbol: body.symbol, side: body.side, qty: Number(body.qty) };
  const check = checkTrade(store.config, student, txns, req, quotes.get(body.symbol));
  if (!check.ok) return Response.json({ error: check.error }, { status: 422 });

  const txn: Transaction = {
    id: newId(),
    studentId: student.id,
    symbol: req.symbol,
    side: req.side,
    qty: req.qty,
    price: check.fillPrice,
    quotePrice: quotes.get(req.symbol)!.price,
    fees: check.fees,
    cashFlow: round2(check.cashFlow),
    at: new Date().toISOString(),
  };
  store.transactions.push(txn);
  student.cash = round2(student.cash + txn.cashFlow);

  return Response.json({ ok: true, transaction: txn, cash: student.cash });
}
