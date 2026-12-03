import { describe, expect, it } from "vitest";
import { InMemoryStorage } from "@/src/storage/memory";
import { buildStorageStatus, tokenIsConnected } from "./storage-status";

const googleEnv = {
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
};

describe("storage status", () => {
  it("treats a refresh token as connected", () => {
    expect(tokenIsConnected({ refresh_token: "abc" })).toBe(true);
    expect(tokenIsConnected(null)).toBe(false);
  });

  it("reports disconnected when the browser has no session", async () => {
    const status = await buildStorageStatus({
      env: googleEnv,
      token: null,
    });
    expect(status.connected).toBe(false);
    expect(status.spreadsheetName).toBe("portfolio-tracker");
    expect(status.spreadsheetId).toBeNull();
  });

  it("reports a browser session as connected", async () => {
    const storage = new InMemoryStorage();
    const status = await buildStorageStatus({
      env: googleEnv,
      token: { refresh_token: "refresh-abc" },
      loadStorage: async () => storage,
    });
    expect(status.connected).toBe(true);
    expect(status.spreadsheetId).toBeNull();
    expect(status.error).toBeNull();
  });

  it("keeps the account connected when opening storage fails with a transient error", async () => {
    const status = await buildStorageStatus({
      env: googleEnv,
      token: { refresh_token: "refresh-abc" },
      loadStorage: async () => {
        throw new Error("sheet unavailable");
      },
    });
    expect(status.connected).toBe(true);
    expect(status.error).toBe("sheet unavailable");
  });

  it("marks the account disconnected when Google rejects the session token", async () => {
    const status = await buildStorageStatus({
      env: googleEnv,
      token: { refresh_token: "refresh-abc" },
      loadStorage: async () => {
        throw new Error("invalid_grant");
      },
    });
    expect(status.connected).toBe(false);
    expect(status.error).toMatch(/reconnect/i);
  });
});
