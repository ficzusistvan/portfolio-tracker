import { GoogleNotConnectedError, createAuthorizedClient, getGoogleAuthConfigFromEnv, tokenIsPresent, type StoredToken } from "./auth";
import { GoogleApiBackend } from "./google-backend";
import { GoogleSheetsStorage } from "./sheets-storage";
import type { Storage } from "../types";
import { mergeStoredTokens } from "./session";

export interface GoogleStorageOptions {
  token: StoredToken;
  /** Called when Google refreshes the access token during this process. */
  onTokens?: (token: StoredToken) => void;
}

/**
 * Create Google Sheets storage for the signed-in browser session.
 */
export async function createStorageFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  google?: GoogleStorageOptions,
): Promise<Storage> {
  if (!google || !tokenIsPresent(google.token)) {
    throw new GoogleNotConnectedError();
  }

  const config = getGoogleAuthConfigFromEnv(env);
  const auth = createAuthorizedClient(config, google.token);
  auth.on("tokens", (update) => {
    google.onTokens?.(mergeStoredTokens(auth.credentials, update));
  });
  const backend = new GoogleApiBackend(auth);
  const store = new GoogleSheetsStorage({
    backend,
    spreadsheetId: env.GOOGLE_SPREADSHEET_ID || undefined,
  });
  await store.ensureReady();
  return store;
}
