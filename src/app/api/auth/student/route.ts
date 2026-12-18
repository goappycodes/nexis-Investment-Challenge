import { cookies } from "next/headers";
import { COOKIE_OPTIONS, createStudentToken, STUDENT_COOKIE } from "@/lib/auth/faculty";
import { throttle } from "@/lib/auth/session";
import { supabaseEnabled, verifyStudentLogin } from "@/lib/db/store";

/** Student sign-in with roll number + 4-digit PIN (Supabase mode). */
export async function POST(request: Request) {
  if (!supabaseEnabled()) return Response.json({ error: "Database not configured." }, { status: 404 });
  const t = throttle(request);
  if (t.blocked) return Response.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { rollNo?: string; pin?: string } | null;
  if (!body?.rollNo || !body.pin || !/^\d{4}$/.test(body.pin)) {
    return Response.json({ error: "Enter your roll number and 4-digit PIN." }, { status: 400 });
  }

  try {
    const student = await verifyStudentLogin(body.rollNo, body.pin);
    if (!student) {
      t.fail();
      await new Promise((r) => setTimeout(r, 400));
      return Response.json({ error: "Roll number and PIN don't match." }, { status: 401 });
    }
    t.succeed();
    const store = await cookies();
    store.set(STUDENT_COOKIE, await createStudentToken(student.id, student.name), COOKIE_OPTIONS);
    return Response.json({ ok: true, studentId: student.id, name: student.name });
  } catch (e) {
    console.error("POST /api/auth/student", e);
    return Response.json({ error: "Can't reach the challenge database right now." }, { status: 503 });
  }
}

export async function DELETE() {
  (await cookies()).delete(STUDENT_COOKIE);
  return Response.json({ ok: true });
}
