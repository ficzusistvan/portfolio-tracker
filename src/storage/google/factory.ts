import {
  getAuthorizedClient,
  getGoogleAuthConfigFromEnv,
} from "./auth";
import { GoogleApiBackend } from "./google-backend";
import { GoogleSheetsStorage } from "./sheets-storage";
import { InMemoryStorage } from "../memory";
import type { Storage } from "../types";

export type StorageMode = "memory" | "google";

/**
 * Resolve storage from env.
 * - STORAGE_MODE=memory → InMemoryStorage (default in test / no credentials)
 * - STORAGE_MODE=google → Google Sheets (requires OAuth token)
 */
export async function createStorageFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): Promise<Storage> {
  const mode = (env.STORAGE_MODE ?? "memory").toLowerCase() as StorageMode;

  if (mode === "memory") {
    const store = new InMemoryStorage();
    await store.ensureReady();
    return store;
  }

  const config = getGoogleAuthConfigFromEnv(env);
  const auth = await getAuthorizedClient(config);
  const backend = new GoogleApiBackend(auth);
  const store = new GoogleSheetsStorage({
    backend,
    spreadsheetId: env.GOOGLE_SPREADSHEET_ID || undefined,
  });
  await store.ensureReady();
  return store;
}
