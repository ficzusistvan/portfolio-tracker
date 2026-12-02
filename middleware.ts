import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Optional simple password gate via APP_PASSWORD.
 * Send header `x-app-password` or cookie `app_password`.
 */
export function middleware(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    return NextResponse.next();
  }

  const provided =
    request.headers.get("x-app-password") ??
    request.cookies.get("app_password")?.value ??
    "";

  if (provided === password) {
    return NextResponse.next();
  }

  // Allow OAuth callback without password so Google can redirect back
  if (request.nextUrl.pathname.startsWith("/api/auth/google")) {
    return NextResponse.next();
  }

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|login).*)"],
};
