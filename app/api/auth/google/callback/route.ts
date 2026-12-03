import { NextResponse, type NextRequest } from "next/server";
import {
  createOAuth2Client,
  exchangeCode,
  getGoogleAuthConfigFromEnv,
  hasRequiredScopes,
  resolveRedirectUri,
  tokenIsPresent,
} from "@/src/storage/google/auth";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SESSION_COOKIE,
  getSessionSecret,
  oauthStateCookieOptions,
  openJson,
  safeEqual,
  sealJson,
  sessionCookieOptions,
  sessionMaxAgeForToken,
  type OAuthStatePayload,
} from "@/src/storage/google/session";
import {
  getRequestOrigin,
  isSecureNextRequest,
} from "@/src/server/google-session";

export type GoogleAuthErrorCode =
  | "access_denied"
  | "state_mismatch"
  | "missing_token"
  | "missing_scopes"
  | "callback_failed";

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const secure = isSecureNextRequest(request);
  try {
    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      return redirectAuthError(
        origin,
        secure,
        oauthError === "access_denied" ? "access_denied" : "callback_failed",
      );
    }

    const secret = getSessionSecret();
    const code = request.nextUrl.searchParams.get("code");
    const state = request.nextUrl.searchParams.get("state");
    const rawStateCookie = request.cookies.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
    const expected =
      rawStateCookie && secret
        ? openJson<OAuthStatePayload>(rawStateCookie, secret)
        : null;
    if (
      !code ||
      !state ||
      !expected?.state ||
      !expected.codeVerifier ||
      !safeEqual(state, expected.state)
    ) {
      return redirectAuthError(origin, secure, "state_mismatch");
    }

    const config = getGoogleAuthConfigFromEnv();
    config.redirectUri = resolveRedirectUri(origin);
    const client = createOAuth2Client(config);
    const tokens = await exchangeCode(client, code, expected.codeVerifier);
    if (!tokenIsPresent(tokens)) {
      return redirectAuthError(origin, secure, "missing_token");
    }
    if (!hasRequiredScopes(tokens.scope)) {
      return redirectAuthError(origin, secure, "missing_scopes");
    }

    const response = NextResponse.redirect(
      new URL(
        tokens.refresh_token
          ? "/settings?google=connected"
          : "/settings?google=temporary",
        origin,
      ),
    );
    response.cookies.set(
      GOOGLE_SESSION_COOKIE,
      sealJson(tokens, secret),
      sessionCookieOptions({
        secure,
        maxAge: sessionMaxAgeForToken(tokens),
      }),
    );
    clearStateCookie(response, secure);
    return response;
  } catch (error) {
    console.error("[google-oauth-callback]", error);
    return redirectAuthError(origin, secure, "callback_failed");
  }
}

function redirectAuthError(
  origin: string,
  secure: boolean,
  code: GoogleAuthErrorCode,
): NextResponse {
  const url = new URL("/settings", origin);
  url.searchParams.set("google", "error");
  url.searchParams.set("code", code);
  const response = NextResponse.redirect(url);
  clearStateCookie(response, secure);
  return response;
}

function clearStateCookie(response: NextResponse, secure: boolean): void {
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
    ...oauthStateCookieOptions({ secure }),
    maxAge: 0,
  });
}
