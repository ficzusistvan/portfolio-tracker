import { google } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Minimum scopes: Sheets + only Drive files created/opened by this app. */
export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
] as const;

export interface GoogleAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Where to persist the refresh token JSON. */
  tokenPath?: string;
}

export interface StoredToken {
  access_token?: string | null;
  refresh_token?: string | null;
  scope?: string;
  token_type?: string | null;
  expiry_date?: number | null;
}

export function getGoogleAuthConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): GoogleAuthConfig {
  const clientId = env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = env.GOOGLE_CLIENT_SECRET ?? "";
  const redirectUri =
    env.GOOGLE_REDIRECT_URI ?? "http://localhost:3000/api/auth/google/callback";
  const tokenPath =
    env.GOOGLE_TOKEN_PATH ?? path.join(process.cwd(), ".data", "google-token.json");

  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in environment.",
    );
  }

  return { clientId, clientSecret, redirectUri, tokenPath };
}

export function createOAuth2Client(config: GoogleAuthConfig): OAuth2Client {
  return new google.auth.OAuth2(
    config.clientId,
    config.clientSecret,
    config.redirectUri,
  );
}

export function getAuthUrl(client: OAuth2Client): string {
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [...GOOGLE_SCOPES],
  });
}

export async function loadToken(
  tokenPath: string,
): Promise<StoredToken | null> {
  try {
    const raw = await readFile(tokenPath, "utf8");
    return JSON.parse(raw) as StoredToken;
  } catch {
    return null;
  }
}

export async function saveToken(
  tokenPath: string,
  token: StoredToken,
): Promise<void> {
  await mkdir(path.dirname(tokenPath), { recursive: true });
  await writeFile(tokenPath, JSON.stringify(token, null, 2), "utf8");
}

export async function exchangeCode(
  client: OAuth2Client,
  code: string,
  tokenPath: string,
): Promise<StoredToken> {
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  await saveToken(tokenPath, tokens);
  return tokens;
}

export async function getAuthorizedClient(
  config: GoogleAuthConfig,
): Promise<OAuth2Client> {
  const client = createOAuth2Client(config);
  const token = await loadToken(config.tokenPath!);
  if (!token?.refresh_token && !token?.access_token) {
    throw new Error(
      "Google account not connected. Visit /api/auth/google to authorize.",
    );
  }
  client.setCredentials(token);
  client.on("tokens", (tokens) => {
    void (async () => {
      const existing = (await loadToken(config.tokenPath!)) ?? {};
      await saveToken(config.tokenPath!, { ...existing, ...tokens });
    })();
  });
  return client;
}
