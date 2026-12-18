import { connection } from "next/server";
import { currentViewer } from "@/lib/auth/session";
import { getBackup, listBackups, readState, runOp, supabaseEnabled } from "@/lib/db/store";

async function facultyOnly() {
  const viewer = await currentViewer();
  return viewer?.session.role === "faculty";
}

/** Faculty: server-side snapshots taken before every destructive action. */
export async function GET(request: Request) {
  await connection();
  if (!supabaseEnabled()) return Response.json({ backups: [] });
  if (!(await facultyOnly())) return Response.json({ error: "Faculty only." }, { status: 403 });
  try {
    // ?full=1: the complete challenge (every chart point) for a downloaded backup.
    if (new URL(request.url).searchParams.get("full")) {
      return Response.json({ state: await readState(null, "all") }, { headers: { "cache-control": "no-store" } });
    }
    return Response.json({ backups: await listBackups() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("GET /api/backups", e);
    return Response.json({ error: "Can't reach the challenge database right now." }, { status: 503 });
  }
}

/** Restore one snapshot. The current data is backed up first. */
export async function POST(request: Request) {
  await connection();
  if (!supabaseEnabled()) return Response.json({ error: "Database not configured." }, { status: 404 });
  if (!(await facultyOnly())) return Response.json({ error: "Faculty only." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { id?: number } | null;
  if (!body?.id) return Response.json({ error: "Pick a backup." }, { status: 400 });
  try {
    const snapshot = await getBackup(body.id);
    if (!snapshot) return Response.json({ error: "That backup no longer exists." }, { status: 404 });
    const result = await runOp({ kind: "replaceAll", state: snapshot, reason: "Before restore" }, { role: "faculty" });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ ok: true, state: await readState(null) });
  } catch (e) {
    console.error("POST /api/backups", e);
    return Response.json({ error: "Restore failed. Nothing was changed." }, { status: 503 });
  }
}
