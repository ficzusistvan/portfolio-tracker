import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { safeEqual } from "@/src/storage/google/session";

/**
 * Optional simple password gate via APP_PASSWORD.
 * Send header `x-app-password` or cookie `app_password`.
 */
export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  const next = () =>
    NextResponse.next({ request: { headers: requestHeaders } });

  if (pathname === "/login") {
    return next();
  }

  const password = process.env.APP_PASSWORD;
  if (!password) {
    return next();
  }

  const provided =
    request.headers.get("x-app-password") ??
    request.cookies.get("app_password")?.value ??
    "";

  if (safeEqual(provided, password)) {
    return next();
  }

  // Allow OAuth callback without password so Google can redirect back
  if (pathname === "/api/auth/google/callback") {
    return next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const login = new URL("/login", request.url);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
