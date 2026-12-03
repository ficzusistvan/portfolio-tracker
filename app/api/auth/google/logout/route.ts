import { NextResponse, type NextRequest } from "next/server";
import {
  getRequestOrigin,
  isSecureNextRequest,
  readGoogleSession,
} from "@/src/server/google-session";
import { clearGoogleStorageForToken, jsonError } from "@/src/server/services";
import {
  GOOGLE_SESSION_COOKIE,
  sessionCookieOptions,
} from "@/src/storage/google/session";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== getRequestOrigin(request)) {
    return jsonError("Forbidden", 403);
  }

  const token = await readGoogleSession();
  clearGoogleStorageForToken(token);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(GOOGLE_SESSION_COOKIE, "", {
    ...sessionCookieOptions({
      secure: isSecureNextRequest(request),
      maxAge: 0,
    }),
  });
  return response;
}
