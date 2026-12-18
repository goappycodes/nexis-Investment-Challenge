import "server-only";
import { cookies } from "next/headers";
import type { Actor } from "../data/ops";
import { FACULTY_COOKIE, STUDENT_COOKIE, verifyFacultyToken, verifyStudentToken } from "./faculty";

export type ViewerSession =
  | { role: "student"; studentId: string; name: string }
  | { role: "faculty"; name: string; email: string };

/** Who is calling, from the signed cookies. Faculty wins if both are present. */
export async function currentViewer(): Promise<{ session: ViewerSession; actor: Actor } | null> {
  const store = await cookies();
  const faculty = await verifyFacultyToken(store.get(FACULTY_COOKIE)?.value);
  if (faculty) return { session: { role: "faculty", name: faculty.name, email: faculty.email }, actor: { role: "faculty" } };
  const student = await verifyStudentToken(store.get(STUDENT_COOKIE)?.value);
  if (student) {
    return {
      session: { role: "student", studentId: student.sid, name: student.name },
      actor: { role: "student", studentId: student.sid },
    };
  }
  return null;
}

/** Tiny per-instance throttle for sign-in attempts. */
const attempts = new Map<string, { n: number; until: number }>();

export function throttle(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const a = attempts.get(ip);
  return {
    blocked: Boolean(a && a.until > Date.now()),
    fail() {
      const n = (attempts.get(ip)?.n ?? 0) + 1;
      attempts.set(ip, { n, until: n >= 5 ? Date.now() + 60_000 : 0 });
    },
    succeed() {
      attempts.delete(ip);
    },
  };
}
