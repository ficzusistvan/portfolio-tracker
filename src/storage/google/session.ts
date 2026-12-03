import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import type { StoredToken } from "./auth";

export const GOOGLE_SESSION_COOKIE = "pt_google_session";
export const GOOGLE_OAUTH_STATE_COOKIE = "pt_oauth_state";

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;
const TEMPORARY_SESSION_FALLBACK_SECONDS = 60 * 60;
const OAUTH_STATE_MAX_AGE_SECONDS = 10 * 60;

export interface CookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
}

export interface OAuthStatePayload {
  state: string;
  codeVerifier: string;
}

type TokenLike = Partial<StoredToken> | null | undefined;

/**
 * Prefer a dedicated SESSION_SECRET for cookie encryption, falling back to
 * GOOGLE_CLIENT_SECRET when unset so single-user deploys need no extra env var.
 */
export function getSessionSecret(
  env: Record<string, string | undefined> = process.env,
): string {
  return env.SESSION_SECRET?.trim() || env.GOOGLE_CLIENT_SECRET?.trim() || "";
}

function encryptionKey(secret: string): Buffer {
  return Buffer.from(
    hkdfSync(
      "sha256",
      secret,
      "portfolio-tracker:cookie-v1",
      "google-session",
      32,
    ),
  );
}

/** Encrypt a JSON payload for an httpOnly cookie. The secret never leaves the server. */
export function sealJson(value: unknown, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64url");
}

export function openJson<T>(sealed: string, secret: string): T | null {
  try {
    if (!sealed || !secret) return null;
    const buf = Buffer.from(sealed, "base64url");
    if (buf.length < 12 + 16 + 1) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(secret), iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    const parsed = JSON.parse(json) as T;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Keep the existing refresh token when Google's refresh response omits it.
 * The tokens event fires before the library copies the refresh token back.
 */
export function mergeStoredTokens(current: TokenLike, update: TokenLike): StoredToken {
  return {
    access_token: update?.access_token ?? current?.access_token,
    refresh_token: update?.refresh_token || current?.refresh_token,
    scope: update?.scope ?? current?.scope,
    token_type: update?.token_type ?? current?.token_type,
    expiry_date: update?.expiry_date ?? current?.expiry_date,
  };
}

export function sessionMaxAgeForToken(
  token: StoredToken,
  now = Date.now(),
): number {
  if (token.refresh_token) {
    return SESSION_MAX_AGE_SECONDS;
  }
  if (token.expiry_date != null) {
    return Math.max(0, Math.floor((token.expiry_date - now) / 1000));
  }
  return TEMPORARY_SESSION_FALLBACK_SECONDS;
}

export function isSecureOrigin(
  urlOrOrigin?: string | null,
  forwardedProto?: string | null,
): boolean {
  const proto = forwardedProto?.split(",")[0]?.trim().toLowerCase();
  if (proto === "https") return true;
  if (proto === "http") return false;
  if (urlOrOrigin) {
    return urlOrOrigin.toLowerCase().startsWith("https:");
  }
  return process.env.NODE_ENV === "production";
}

export function sessionCookieOptions(options?: {
  secure?: boolean;
  maxAge?: number;
}): CookieOptions {
  return {
    httpOnly: true,
    secure: options?.secure ?? process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: options?.maxAge ?? SESSION_MAX_AGE_SECONDS,
  };
}

export function oauthStateCookieOptions(options?: {
  secure?: boolean;
}): CookieOptions {
  return {
    ...sessionCookieOptions({ secure: options?.secure }),
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
  };
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function newOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

export function newCodeVerifier(): string {
  return randomBytes(32).toString("base64url");
}

export function codeChallengeS256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}
