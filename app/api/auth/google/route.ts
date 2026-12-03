import { NextResponse, type NextRequest } from "next/server";
import {
  createOAuth2Client,
  getAuthUrl,
  getGoogleAuthConfigFromEnv,
  resolveRedirectUri,
} from "@/src/storage/google/auth";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  codeChallengeS256,
  getSessionSecret,
  newCodeVerifier,
  newOAuthState,
  oauthStateCookieOptions,
  sealJson,
  type OAuthStatePayload,
} from "@/src/storage/google/session";
import {
  getRequestOrigin,
  isSecureNextRequest,
} from "@/src/server/google-session";
import { jsonError } from "@/src/server/services";

export async function GET(request: NextRequest) {
  try {
    const config = getGoogleAuthConfigFromEnv();
    const requestOrigin = getRequestOrigin(request);
    config.redirectUri = resolveRedirectUri(requestOrigin);

    // Ensure the state cookie is set on the same origin that Google will redirect back to.
    const redirectOrigin = new URL(config.redirectUri).origin;
    if (redirectOrigin !== requestOrigin) {
      return NextResponse.redirect(new URL("/api/auth/google", redirectOrigin));
    }

    const secret = getSessionSecret();
    if (!secret) {
      return jsonError("Session secret is not configured.", 500);
    }

    const client = createOAuth2Client(config);
    const state = newOAuthState();
    const codeVerifier = newCodeVerifier();
    const payload: OAuthStatePayload = { state, codeVerifier };
    const response = NextResponse.redirect(
      getAuthUrl(client, state, codeChallengeS256(codeVerifier)),
    );
    response.cookies.set(
      GOOGLE_OAUTH_STATE_COOKIE,
      sealJson(payload, secret),
      oauthStateCookieOptions({ secure: isSecureNextRequest(request) }),
    );
    return response;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "OAuth setup failed";
    return jsonError(message, 500);
  }
}
