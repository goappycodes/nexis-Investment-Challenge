import { cookies } from "next/headers";
import {
  checkFacultyLogin,
  COOKIE_OPTIONS,
  createFacultyToken,
  FACULTY_COOKIE,
  facultyCredentials,
  verifyFacultyToken,
} from "@/lib/auth/faculty";

/** Who is signed in, plus demo credentials when no real ones are configured. */
export async function GET() {
  const store = await cookies();
  const session = await verifyFacultyToken(store.get(FACULTY_COOKIE)?.value);
  const c = facultyCredentials();
  return Response.json({
    session: session ? { email: session.email, name: session.name } : null,
    demo: c.demo ? { email: c.email, password: c.password } : null,
  });
}

// Simple in-memory throttle per instance: slows down password guessing.
const attempts = new Map<string, { n: number; until: number }>();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const a = attempts.get(ip);
  if (a && a.until > Date.now()) {
    return Response.json({ error: "Too many attempts. Try again in a minute." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { email?: string; password?: string } | null;
  if (!body?.email || !body.password) {
    return Response.json({ error: "Enter your email and password." }, { status: 400 });
  }

  const ok = await checkFacultyLogin(body.email, body.password);
  if (!ok) {
    const n = (a?.n ?? 0) + 1;
    attempts.set(ip, { n, until: n >= 5 ? Date.now() + 60_000 : 0 });
    await new Promise((r) => setTimeout(r, 400));
    return Response.json({ error: "That email and password don't match." }, { status: 401 });
  }
  attempts.delete(ip);

  const token = await createFacultyToken(ok.email, ok.name);
  (await cookies()).set(FACULTY_COOKIE, token, COOKIE_OPTIONS);
  return Response.json({ ok: true, email: ok.email, name: ok.name });
}

export async function DELETE() {
  (await cookies()).delete(FACULTY_COOKIE);
  return Response.json({ ok: true });
}
