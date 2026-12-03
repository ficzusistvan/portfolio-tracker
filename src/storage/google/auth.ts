import { google } from "googleapis";
import { CodeChallengeMethod, type OAuth2Client } from "google-auth-library";

/** Minimum scopes: Sheets + only Drive files created/opened by this app. */
export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive.file",
] as const;

export interface GoogleAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface StoredToken {
  access_token?: string | null;
  refresh_token?: string | null;
  scope?: string;
  token_type?: string | null;
  expiry_date?: number | null;
}

export class GoogleNotConnectedError extends Error {
  constructor() {
    super(
      "Google account not connected. Open Settings and choose Connect Google account.",
    );
    this.name = "GoogleNotConnectedError";
  }
}

export function getGoogleAuthConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): GoogleAuthConfig {
  const clientId = env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = env.GOOGLE_CLIENT_SECRET ?? "";
  const redirectUri =
    env.GOOGLE_REDIRECT_URI?.trim() ||
    "http://localhost:3000/api/auth/google/callback";

  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in environment.",
    );
  }

  return { clientId, clientSecret, redirectUri };
}

/** OAuth redirect must match the URI registered for this host. */
export function resolveRedirectUri(
  requestUrl: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = env.GOOGLE_REDIRECT_URI?.trim();
  if (configured) return configured;
  const origin = new URL(requestUrl).origin;
  return `${origin}/api/auth/google/callback`;
}

export function createOAuth2Client(config: GoogleAuthConfig): OAuth2Client {
  return new google.auth.OAuth2(
    config.clientId,
    config.clientSecret,
    config.redirectUri,
  );
}

export function getAuthUrl(
  client: OAuth2Client,
  state: string,
  codeChallenge?: string,
): string {
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [...GOOGLE_SCOPES],
    state,
    ...(codeChallenge
      ? {
          code_challenge: codeChallenge,
          code_challenge_method: CodeChallengeMethod.S256,
        }
      : {}),
  });
}

export function tokenIsPresent(
  token: StoredToken | null | undefined,
  now = Date.now(),
): boolean {
  if (!token) return false;
  if (token.refresh_token) return true;
  if (!token.access_token) return false;
  if (token.expiry_date != null && token.expiry_date <= now) return false;
  return true;
}

export function hasRequiredScopes(scope: string | null | undefined): boolean {
  if (!scope) return false;
  const granted = new Set(scope.trim().split(/\s+/));
  return GOOGLE_SCOPES.every((required) => granted.has(required));
}

export function isGoogleAuthError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    message?: unknown;
    code?: unknown;
    status?: unknown;
    response?: { status?: unknown; data?: { error?: unknown } };
  };
  if (err.status === 401 || err.code === 401 || err.response?.status === 401) {
    return true;
  }
  if (err.response?.data?.error === "invalid_grant") {
    return true;
  }
  if (typeof err.message === "string") {
    return (
      err.message.includes("invalid_grant") ||
      err.message.includes("No refresh token is set") ||
      err.message.includes("Invalid Credentials")
    );
  }
  return false;
}

export function createAuthorizedClient(
  config: GoogleAuthConfig,
  token: StoredToken,
): OAuth2Client {
  if (!tokenIsPresent(token)) {
    throw new GoogleNotConnectedError();
  }
  const client = createOAuth2Client(config);
  client.setCredentials(token);
  return client;
}

export async function exchangeCode(
  client: OAuth2Client,
  code: string,
  codeVerifier?: string,
): Promise<StoredToken> {
  const { tokens } = await client.getToken({ code, codeVerifier });
  client.setCredentials(tokens);
  return {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    scope: tokens.scope,
    token_type: tokens.token_type,
    expiry_date: tokens.expiry_date,
  };
}
