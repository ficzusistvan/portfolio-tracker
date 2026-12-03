import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { StoredToken } from "@/src/storage/google/auth";
import {
  GOOGLE_SESSION_COOKIE,
  getSessionSecret,
  isSecureOrigin,
  openJson,
} from "@/src/storage/google/session";

/** Read the Google OAuth session sealed in the request cookie. */
export async function readGoogleSession(): Promise<StoredToken | null> {
  const secret = getSessionSecret();
  if (!secret) return null;
  const jar = await cookies();
  const raw = jar.get(GOOGLE_SESSION_COOKIE)?.value;
  if (!raw) return null;
  return openJson<StoredToken>(raw, secret);
}

/** Resolve the external origin of an incoming request, respecting reverse-proxy headers. */
export function getRequestOrigin(request: NextRequest): string {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  if (forwardedHost) {
    const proto =
      forwardedProto || request.nextUrl.protocol.replace(/:$/, "") || "https";
    return `${proto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export function isSecureNextRequest(request: NextRequest): boolean {
  return isSecureOrigin(
    request.nextUrl.origin,
    request.headers.get("x-forwarded-proto"),
  );
}

/** Stable per-session key for server-side maps without exposing the raw token. */
export function googleSessionKey(token: StoredToken | null): string | null {
  const raw = token?.refresh_token || token?.access_token;
  if (!raw) return null;
  return createHash("sha256").update(raw).digest("hex");
}
