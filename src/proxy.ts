import { NextResponse, type NextRequest } from "next/server";
import { FACULTY_COOKIE, verifyFacultyToken } from "@/lib/auth/faculty";

/** Optimistic guard for the faculty console. Student routes guard on the client. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const session = await verifyFacultyToken(request.cookies.get(FACULTY_COOKIE)?.value);
  const isLogin = pathname === "/faculty/login";

  if (!session && !isLogin) {
    const url = new URL("/faculty/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (session && isLogin) return NextResponse.redirect(new URL("/faculty", request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/faculty", "/faculty/:path*"],
};
