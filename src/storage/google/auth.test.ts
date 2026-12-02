import { describe, expect, it } from "vitest";
import {
  getGoogleAuthConfigFromEnv,
  isServerlessEnv,
  resolveStoredToken,
  usesEnvRefreshToken,
} from "./auth";

describe("Google auth env config", () => {
  it("reads GOOGLE_REFRESH_TOKEN for serverless deploys", () => {
    const config = getGoogleAuthConfigFromEnv({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      GOOGLE_REFRESH_TOKEN: "  refresh-abc  ",
      GOOGLE_REDIRECT_URI: "https://example.vercel.app/api/auth/google/callback",
    });
    expect(config.refreshToken).toBe("refresh-abc");
    expect(usesEnvRefreshToken(config)).toBe(true);
    expect(config.tokenPath).toBeUndefined();
  });

  it("does not default to a disk token path on Vercel", () => {
    const config = getGoogleAuthConfigFromEnv({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      VERCEL: "1",
    });
    expect(isServerlessEnv({ VERCEL: "1" })).toBe(true);
    expect(config.tokenPath).toBeUndefined();
  });

  it("keeps a local token path off serverless", () => {
    const config = getGoogleAuthConfigFromEnv({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
    });
    expect(config.tokenPath).toMatch(/google-token\.json$/);
  });

  it("prefers env refresh token over a token file", async () => {
    const token = await resolveStoredToken({
      refreshToken: "from-env",
      tokenPath: "/tmp/does-not-matter.json",
    });
    expect(token).toEqual({
      refresh_token: "from-env",
      token_type: "Bearer",
    });
  });

  it("falls back to file when env refresh token is absent", async () => {
    const token = await resolveStoredToken({
      tokenPath: "/tmp/portfolio-tracker-missing-token.json",
    });
    expect(token).toBeNull();
  });
});
