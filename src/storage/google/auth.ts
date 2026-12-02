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
  /** Where to persist the refresh token JSON (local / Docker). */
  tokenPath?: string;
  /**
   * Refresh token from env (preferred on Vercel / serverless).
   * When set, file persistence is skipped.
   */
  refreshToken?: string;
}

export interface StoredToken {
  access_token?: string | null;
  refresh_token?: string | null;
  scope?: string;
  token_type?: string | null;
  expiry_date?: number | null;
}

export function getGoogleAuthConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): GoogleAuthConfig {
  const clientId = env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = env.GOOGLE_CLIENT_SECRET ?? "";
  const redirectUri =
    env.GOOGLE_REDIRECT_URI ?? "http://localhost:3000/api/auth/google/callback";
  const refreshToken = env.GOOGLE_REFRESH_TOKEN?.trim() || undefined;
  const tokenPath =
    env.GOOGLE_TOKEN_PATH ?? path.join(process.cwd(), ".data", "google-token.json");

  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in environment.",
    );
  }

  return { clientId, clientSecret, redirectUri, tokenPath, refreshToken };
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

/** Resolve credentials: env refresh token wins, then token file. */
export async function resolveStoredToken(
  config: Pick<GoogleAuthConfig, "tokenPath" | "refreshToken">,
): Promise<StoredToken | null> {
  if (config.refreshToken) {
    return {
      refresh_token: config.refreshToken,
      token_type: "Bearer",
    };
  }
  if (config.tokenPath) {
    return loadToken(config.tokenPath);
  }
  return null;
}

export function usesEnvRefreshToken(
  config: Pick<GoogleAuthConfig, "refreshToken">,
): boolean {
  return Boolean(config.refreshToken);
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
  const token = await resolveStoredToken(config);
  if (!token?.refresh_token && !token?.access_token) {
    throw new Error(
      "Google account not connected. Set GOOGLE_REFRESH_TOKEN (Vercel) or visit /api/auth/google to authorize locally.",
    );
  }
  client.setCredentials(token);

  // Persist refreshed access tokens only when using a writable token file.
  // On Vercel (env refresh token), the client refreshes in-memory; keep the
  // long-lived refresh token in the env var and do not write to disk.
  if (!usesEnvRefreshToken(config) && config.tokenPath) {
    const tokenPath = config.tokenPath;
    client.on("tokens", (tokens) => {
      void (async () => {
        const existing = (await loadToken(tokenPath)) ?? {};
        await saveToken(tokenPath, { ...existing, ...tokens });
      })();
    });
  }

  return client;
}
