import { describe, expect, it } from "vitest";
import {
  SESSION_MAX_AGE_SECONDS,
  codeChallengeS256,
  getSessionSecret,
  isSecureOrigin,
  mergeStoredTokens,
  newCodeVerifier,
  openJson,
  safeEqual,
  sealJson,
  sessionMaxAgeForToken,
} from "./session";

describe("Google session cookie", () => {
  it("round-trips a token payload", () => {
    const token = {
      refresh_token: "refresh-abc",
      access_token: "access-xyz",
      expiry_date: 1_700_000_000_000,
      token_type: "Bearer",
    };
    const sealed = sealJson(token, "client-secret");
    expect(sealed).not.toContain("refresh-abc");
    expect(openJson<typeof token>(sealed, "client-secret")).toEqual(token);
  });

  it("rejects a payload sealed with a different secret", () => {
    const sealed = sealJson({ refresh_token: "refresh-abc" }, "one");
    expect(openJson(sealed, "two")).toBeNull();
  });

  it("rejects a tampered payload", () => {
    const sealed = sealJson({ refresh_token: "refresh-abc" }, "secret");
    const flipped = sealed.slice(0, -2) + (sealed.endsWith("a") ? "b" : "a");
    expect(openJson(flipped, "secret")).toBeNull();
  });

  it("keeps the refresh token when a refresh response omits it", () => {
    expect(
      mergeStoredTokens(
        { refresh_token: "refresh-abc", access_token: "old" },
        { access_token: "new", expiry_date: 42, token_type: "Bearer" },
      ),
    ).toEqual({
      refresh_token: "refresh-abc",
      access_token: "new",
      expiry_date: 42,
      token_type: "Bearer",
      scope: undefined,
    });
  });

  it("compares OAuth state without treating different lengths as equal", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("prefers SESSION_SECRET over GOOGLE_CLIENT_SECRET", () => {
    expect(
      getSessionSecret({
        SESSION_SECRET: "dedicated",
        GOOGLE_CLIENT_SECRET: "google",
      }),
    ).toBe("dedicated");
    expect(getSessionSecret({ GOOGLE_CLIENT_SECRET: "google" })).toBe("google");
    expect(getSessionSecret({})).toBe("");
  });

  it("caps cookie maxAge to access token lifetime when no refresh token is present", () => {
    const now = 1_700_000_000_000;
    expect(
      sessionMaxAgeForToken({ refresh_token: "rt", expiry_date: now + 60_000 }, now),
    ).toBe(SESSION_MAX_AGE_SECONDS);
    expect(
      sessionMaxAgeForToken({ access_token: "at", expiry_date: now + 120_000 }, now),
    ).toBe(120);
    expect(
      sessionMaxAgeForToken({ access_token: "at", expiry_date: now - 10_000 }, now),
    ).toBe(0);
  });

  it("derives secure cookie flag from forwarded proto and URL scheme", () => {
    expect(isSecureOrigin("http://localhost:3000", null)).toBe(false);
    expect(isSecureOrigin("https://portfolio.example", null)).toBe(true);
    expect(isSecureOrigin("http://localhost:3000", "https")).toBe(true);
    expect(isSecureOrigin("https://portfolio.example", "http")).toBe(false);
  });

  it("computes an RFC 7636 S256 PKCE code challenge", () => {
    // RFC 7636 Appendix B test vector
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(codeChallengeS256(verifier)).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
    expect(newCodeVerifier().length).toBeGreaterThanOrEqual(43);
  });
});
