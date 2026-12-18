import { connection, type NextRequest } from "next/server";
import { valuePortfolio } from "@/lib/portfolio";
import { marketStatuses, snapshot } from "@/lib/server";

export async function GET(request: NextRequest) {
  await connection();
  const id = request.nextUrl.searchParams.get("student");
  const { store, quotes } = await snapshot();
  const student = store.students.find((s) => s.id === id) ?? store.students[0];
  if (!student) return Response.json({ error: "No students yet." }, { status: 404 });

  const txns = store.transactions.filter((t) => t.studentId === student.id);
  const { positions, summary } = valuePortfolio(student, txns, quotes, store.config.startingCash);

  return Response.json({
    asOf: new Date().toISOString(),
    student,
    students: store.students.map(({ id, name, rollNo }) => ({ id, name, rollNo })),
    config: store.config,
    markets: marketStatuses(),
    positions,
    summary,
    transactions: [...txns].sort((a, b) => b.at.localeCompare(a.at)),
  });
}
