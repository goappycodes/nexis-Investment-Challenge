/**
 * Faculty session: an HMAC-signed, httpOnly cookie. Works in route handlers
 * and in proxy.ts (Web Crypto only, no Node APIs).
 *
 * Credentials come from FACULTY_EMAIL / FACULTY_PASSWORD. When they are not
 * set, demo credentials apply and the login page shows them.
 */
export const FACULTY_COOKIE = "nx_faculty";
const MAX_AGE_S = 7 * 24 * 3600;

export const DEMO_FACULTY = {
  email: "faculty@nexisschool.com",
  password: "outclass2027",
  name: "Faculty Desk",
};

export function facultyCredentials() {
  const email = process.env.FACULTY_EMAIL?.trim().toLowerCase();
  const password = process.env.FACULTY_PASSWORD;
  if (email && password) {
    return { email, password, name: process.env.FACULTY_NAME ?? "Faculty", demo: false };
  }
  return { ...DEMO_FACULTY, demo: true };
}

function secret() {
  // Prefer AUTH_SECRET; otherwise derive from the faculty password so a
  // configured deployment never signs with a public value.
  return process.env.AUTH_SECRET ?? `nexis-outclass:${facultyCredentials().password}`;
}

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  arr.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Sign any small JSON payload; `typ` keeps student and faculty tokens apart. */
async function signToken(payload: object) {
  const body = b64url(enc.encode(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + MAX_AGE_S })));
  return `${body}.${await hmac(body)}`;
}

async function verifyToken<T extends { exp: number; typ: string }>(token: string | undefined | null, typ: string): Promise<T | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !safeEqual(sig, await hmac(body))) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as T;
    return payload.typ === typ && payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

export type FacultySession = { typ: "faculty"; email: string; name: string; exp: number };

export function createFacultyToken(email: string, name: string) {
  return signToken({ typ: "faculty", email, name });
}

export function verifyFacultyToken(token: string | undefined | null) {
  return verifyToken<FacultySession>(token, "faculty");
}

/** Student session (Supabase mode): signed after the server checks roll number + PIN. */
export const STUDENT_COOKIE = "nx_student";
export type StudentSession = { typ: "student"; sid: string; name: string; exp: number };

export function createStudentToken(sid: string, name: string) {
  return signToken({ typ: "student", sid, name });
}

export function verifyStudentToken(token: string | undefined | null) {
  return verifyToken<StudentSession>(token, "student");
}

/** Constant-time-ish credential check (compares HMACs, not raw strings). */
export async function checkFacultyLogin(email: string, password: string) {
  const c = facultyCredentials();
  const [a, b, x, y] = await Promise.all([
    hmac(email.trim().toLowerCase()),
    hmac(c.email),
    hmac(password),
    hmac(c.password),
  ]);
  return safeEqual(a, b) && safeEqual(x, y) ? c : null;
}

export const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE_S,
};
