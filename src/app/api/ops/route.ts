import { connection } from "next/server";
import { currentViewer } from "@/lib/auth/session";
import type { Op } from "@/lib/data/ops";
import { readState, runOp, supabaseEnabled } from "@/lib/db/store";

const KINDS = new Set<Op["kind"]>([
  "trade",
  "checkIn",
  "visitLeaderboard",
  "snapshot",
  "updateConfig",
  "resetStudent",
  "resetAll",
  "awardXp",
  "addStudent",
  "removeStudent",
  "setPin",
  "replaceAll",
]);

function validTrade(op: Op) {
  if (op.kind !== "trade") return true;
  const r = op.req as Partial<{ symbol: string; side: string; qty: number }> | undefined;
  return (
    !!r && typeof r.symbol === "string" && (r.side === "BUY" || r.side === "SELL") && typeof r.qty === "number" && Number.isFinite(r.qty) && r.qty > 0
  );
}

/** Run one challenge action on the server and return the fresh state. */
export async function POST(request: Request) {
  await connection();
  if (!supabaseEnabled()) return Response.json({ error: "Database not configured." }, { status: 404 });

  const viewer = await currentViewer();
  if (!viewer) return Response.json({ error: "Your session has ended. Please sign in again." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { op?: Op } | null;
  const op = body?.op;
  if (!op || !KINDS.has(op.kind) || !validTrade(op)) return Response.json({ error: "Unknown action." }, { status: 400 });

  try {
    const result = await runOp(op, viewer.actor);
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    const studentId = viewer.session.role === "student" ? viewer.session.studentId : null;
    const state = await readState(studentId);
    return Response.json({ ok: true, rev: state.rev, events: result.events, txn: result.txn, state }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("POST /api/ops", op.kind, e);
    return Response.json({ error: "Couldn't save that. Please try again." }, { status: 503 });
  }
}
