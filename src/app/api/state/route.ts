import { cookies } from "next/headers";
import { connection } from "next/server";
import { STUDENT_COOKIE } from "@/lib/auth/faculty";
import { currentViewer } from "@/lib/auth/session";
import { currentRev, demoRoster, readState, supabaseEnabled } from "@/lib/db/store";

const NO_STORE = { "cache-control": "no-store" };

/**
 * The shared challenge for the signed-in viewer. Clients pass the revision
 * they hold (?rev=); if nothing changed the reply is tiny.
 */
export async function GET(request: Request) {
  await connection();
  if (!supabaseEnabled()) return Response.json({ backend: "local" }, { headers: NO_STORE });

  try {
    const viewer = await currentViewer();
    if (!viewer) {
      return Response.json({ backend: "supabase", session: null, roster: await demoRoster() }, { headers: NO_STORE });
    }

    const since = new URL(request.url).searchParams.get("rev");
    const rev = await currentRev();
    if (since !== null && rev !== null && Number(since) === rev) {
      return Response.json({ backend: "supabase", session: viewer.session, rev, unchanged: true }, { headers: NO_STORE });
    }

    const studentId = viewer.session.role === "student" ? viewer.session.studentId : null;
    const state = await readState(studentId);
    if (studentId && !state.students.some((s) => s.id === studentId)) {
      // The account was removed by faculty: sign the browser out.
      (await cookies()).delete(STUDENT_COOKIE);
      return Response.json({ backend: "supabase", session: null, roster: await demoRoster() }, { headers: NO_STORE });
    }
    return Response.json({ backend: "supabase", session: viewer.session, rev: state.rev, state }, { headers: NO_STORE });
  } catch (e) {
    console.error("GET /api/state", e);
    return Response.json({ error: "Can't reach the challenge database right now." }, { status: 503, headers: NO_STORE });
  }
}
