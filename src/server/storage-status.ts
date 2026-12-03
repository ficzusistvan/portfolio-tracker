import {
  getGoogleAuthConfigFromEnv,
  isGoogleAuthError,
  tokenIsPresent,
  type StoredToken,
} from "@/src/storage/google/auth";
import { GoogleSheetsStorage } from "@/src/storage/google/sheets-storage";
import { SPREADSHEET_NAME } from "@/src/storage/schema";
import type { Storage } from "@/src/storage/types";

export type StorageMode = "memory" | "google";

export interface StorageStatus {
  storageMode: StorageMode;
  connected: boolean;
  spreadsheetName: string | null;
  spreadsheetId: string | null;
  error: string | null;
}

export function storageModeFromEnv(
  env: Record<string, string | undefined>,
): StorageMode {
  return (env.STORAGE_MODE ?? "memory").toLowerCase() === "google"
    ? "google"
    : "memory";
}

export function tokenIsConnected(token: StoredToken | null): boolean {
  return tokenIsPresent(token);
}

function spreadsheetIdOf(storage: Storage): string | null {
  if (storage instanceof GoogleSheetsStorage) {
    return storage.getSpreadsheetId();
  }
  return null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Storage status failed";
}

export async function buildStorageStatus(options: {
  env?: Record<string, string | undefined>;
  /** Browser session token. Connection is per browser, not an env var. */
  token?: StoredToken | null;
  loadStorage?: () => Promise<Storage>;
}): Promise<StorageStatus> {
  const env = options.env ?? process.env;
  const storageMode = storageModeFromEnv(env);
  if (storageMode === "memory") {
    return {
      storageMode,
      connected: false,
      spreadsheetName: null,
      spreadsheetId: null,
      error: null,
    };
  }

  try {
    getGoogleAuthConfigFromEnv(env);
  } catch (error) {
    return {
      storageMode,
      connected: false,
      spreadsheetName: SPREADSHEET_NAME,
      spreadsheetId: null,
      error: errorMessage(error),
    };
  }

  const connected = tokenIsConnected(options.token ?? null);
  if (!connected || !options.loadStorage) {
    return {
      storageMode,
      connected,
      spreadsheetName: SPREADSHEET_NAME,
      spreadsheetId: null,
      error: null,
    };
  }

  try {
    const storage = await options.loadStorage();
    return {
      storageMode,
      connected: true,
      spreadsheetName: SPREADSHEET_NAME,
      spreadsheetId: spreadsheetIdOf(storage),
      error: null,
    };
  } catch (error) {
    if (isGoogleAuthError(error)) {
      return {
        storageMode,
        connected: false,
        spreadsheetName: SPREADSHEET_NAME,
        spreadsheetId: null,
        error: "Google session expired or was revoked. Reconnect your Google account.",
      };
    }
    return {
      storageMode,
      connected: true,
      spreadsheetName: SPREADSHEET_NAME,
      spreadsheetId: null,
      error: errorMessage(error),
    };
  }
}
