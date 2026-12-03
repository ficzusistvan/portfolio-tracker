import { describe, expect, it } from "vitest";
import {
  GOOGLE_SCOPES,
  createOAuth2Client,
  getAuthUrl,
  getGoogleAuthConfigFromEnv,
  hasRequiredScopes,
  isGoogleAuthError,
  resolveRedirectUri,
  tokenIsPresent,
} from "./auth";

describe("Google auth config", () => {
  it("requires the OAuth client id and secret", () => {
    expect(() => getGoogleAuthConfigFromEnv({})).toThrow(/GOOGLE_CLIENT_ID/);
  });

  it("uses the configured redirect URI", () => {
    const config = getGoogleAuthConfigFromEnv({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      GOOGLE_REDIRECT_URI: "https://app.example/api/auth/google/callback",
      GOOGLE_REFRESH_TOKEN: "ignored",
      GOOGLE_TOKEN_PATH: "/tmp/token.json",
    });
    expect(config).toEqual({
      clientId: "id",
      clientSecret: "secret",
      redirectUri: "https://app.example/api/auth/google/callback",
    });
  });

  it("defaults the redirect URI for local development", () => {
    const config = getGoogleAuthConfigFromEnv({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
    });
    expect(config.redirectUri).toBe(
      "http://localhost:3000/api/auth/google/callback",
    );
  });

  it("derives the redirect URI from the request when none is configured", () => {
    expect(
      resolveRedirectUri("https://portfolio.vercel.app/api/auth/google", {}),
    ).toBe("https://portfolio.vercel.app/api/auth/google/callback");
  });

  it("prefers GOOGLE_REDIRECT_URI over the request host", () => {
    expect(
      resolveRedirectUri("https://preview.vercel.app/api/auth/google", {
        GOOGLE_REDIRECT_URI: "https://portfolio.example/api/auth/google/callback",
      }),
    ).toBe("https://portfolio.example/api/auth/google/callback");
  });

  it("includes PKCE S256 parameters when a code challenge is provided", () => {
    const client = createOAuth2Client({
      clientId: "id",
      clientSecret: "secret",
      redirectUri: "http://localhost:3000/api/auth/google/callback",
    });
    const url = new URL(getAuthUrl(client, "state-123", "challenge-xyz"));
    expect(url.searchParams.get("state")).toBe("state-123");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-xyz");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("treats expired access-token-only sessions as disconnected", () => {
    const now = 1_700_000_000_000;
    expect(
      tokenIsPresent({ access_token: "at", expiry_date: now - 1000 }, now),
    ).toBe(false);
    expect(
      tokenIsPresent({ access_token: "at", expiry_date: now + 60_000 }, now),
    ).toBe(true);
    expect(
      tokenIsPresent(
        { refresh_token: "rt", access_token: "at", expiry_date: now - 1000 },
        now,
      ),
    ).toBe(true);
  });

  it("requires both Google Sheets and Drive scopes", () => {
    expect(hasRequiredScopes(GOOGLE_SCOPES.join(" "))).toBe(true);
    expect(hasRequiredScopes(GOOGLE_SCOPES[0])).toBe(false);
    expect(hasRequiredScopes("")).toBe(false);
    expect(hasRequiredScopes(undefined)).toBe(false);
  });

  it("recognizes revoked and expired Google auth errors", () => {
    expect(isGoogleAuthError(new Error("invalid_grant"))).toBe(true);
    expect(isGoogleAuthError(new Error("No refresh token is set."))).toBe(true);
    expect(isGoogleAuthError({ response: { status: 401 } })).toBe(true);
    expect(isGoogleAuthError({ response: { data: { error: "invalid_grant" } } })).toBe(
      true,
    );
    expect(isGoogleAuthError(new Error("sheet unavailable"))).toBe(false);
  });
});
