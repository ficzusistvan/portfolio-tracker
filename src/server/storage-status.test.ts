import { describe, expect, it } from "vitest";
import { InMemoryStorage } from "@/src/storage/memory";
import {
  buildStorageStatus,
  storageModeFromEnv,
  tokenIsConnected,
} from "./storage-status";

const googleEnv = {
  STORAGE_MODE: "google",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
};

describe("storage status", () => {
  it("reads memory when STORAGE_MODE is unset", () => {
    expect(storageModeFromEnv({})).toBe("memory");
  });

  it("treats a refresh token as connected", () => {
    expect(tokenIsConnected({ refresh_token: "abc" })).toBe(true);
    expect(tokenIsConnected(null)).toBe(false);
  });

  it("reports memory mode without a Google connection", async () => {
    const status = await buildStorageStatus({ env: { STORAGE_MODE: "memory" } });
    expect(status).toEqual({
      storageMode: "memory",
      connected: false,
      spreadsheetName: null,
      spreadsheetId: null,
      error: null,
    });
  });

  it("reports google mode as disconnected when no token is stored", async () => {
    const status = await buildStorageStatus({
      env: { ...googleEnv, GOOGLE_TOKEN_PATH: "/tmp/portfolio-tracker-missing-token.json" },
    });
    expect(status.storageMode).toBe("google");
    expect(status.connected).toBe(false);
    expect(status.spreadsheetName).toBe("portfolio-tracker");
    expect(status.spreadsheetId).toBeNull();
  });

  it("reports an env refresh token as connected", async () => {
    const storage = new InMemoryStorage();
    const status = await buildStorageStatus({
      env: { ...googleEnv, GOOGLE_REFRESH_TOKEN: "refresh-abc" },
      loadStorage: async () => storage,
    });
    expect(status.connected).toBe(true);
    expect(status.spreadsheetId).toBeNull();
    expect(status.error).toBeNull();
  });

  it("keeps the account connected when opening storage fails", async () => {
    const status = await buildStorageStatus({
      env: { ...googleEnv, GOOGLE_REFRESH_TOKEN: "refresh-abc" },
      loadStorage: async () => {
        throw new Error("sheet unavailable");
      },
    });
    expect(status.connected).toBe(true);
    expect(status.error).toBe("sheet unavailable");
  });
});
