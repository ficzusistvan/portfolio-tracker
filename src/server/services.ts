import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { UnsupportedCurrencyError } from "@/src/domain/currencies";
import { createPriceRefreshService } from "@/src/prices/factory";
import { FrankfurterFxProvider } from "@/src/prices/fx";
import type { PriceRefreshService } from "@/src/prices/refresh";
import {
  GoogleNotConnectedError,
  isGoogleAuthError,
  tokenIsPresent,
  type StoredToken,
} from "@/src/storage/google/auth";
import { createStorageFromEnv } from "@/src/storage/google/factory";
import {
  GOOGLE_SESSION_COOKIE,
  getSessionSecret,
  isSecureOrigin,
  sealJson,
  sessionCookieOptions,
  sessionMaxAgeForToken,
} from "@/src/storage/google/session";
import { StorageWriteError } from "@/src/storage/google/write-queue";
import { SchemaValidationError } from "@/src/storage/schema";
import type { Storage } from "@/src/storage/types";
import { googleSessionKey, readGoogleSession } from "./google-session";

let memoryPromise: Promise<Storage> | null = null;
let priceService: PriceRefreshService | null = null;
let fxProvider: FrankfurterFxProvider | null = null;

const MAX_GOOGLE_ENTRIES = 50;

const googleEntries = new Map<string, Promise<Storage>>();

export function resetServerServices(): void {
  memoryPromise = null;
  priceService = null;
  fxProvider = null;
  googleEntries.clear();
}

export function clearGoogleStorageCache(): void {
  googleEntries.clear();
}

export function clearGoogleStorageForToken(token: StoredToken | null): void {
  const key = googleSessionKey(token);
  if (key) {
    googleEntries.delete(key);
  }
}

/** Mark the current request as dynamic (avoid prerendered API snapshots). */
export async function ensureDynamicRequest(): Promise<void> {
  await connection();
}

async function persistRefreshedSession(updated: StoredToken): Promise<void> {
  const secret = getSessionSecret();
  if (!secret) return;
  try {
    const [jar, hdrs] = await Promise.all([cookies(), headers()]);
    const secure = isSecureOrigin(null, hdrs.get("x-forwarded-proto"));
    jar.set(
      GOOGLE_SESSION_COOKIE,
      sealJson(updated, secret),
      sessionCookieOptions({
        secure,
        maxAge: sessionMaxAgeForToken(updated),
      }),
    );
  } catch {
    // Ignore when called outside a mutable cookie context (e.g. closed response).
  }
}

async function loadStorage(): Promise<Storage> {
  const mode = (process.env.STORAGE_MODE ?? "memory").toLowerCase();
  if (mode !== "google") {
    if (!memoryPromise) {
      memoryPromise = createStorageFromEnv().catch((error) => {
        memoryPromise = null;
        throw error;
      });
    }
    return memoryPromise;
  }

  const token = await readGoogleSession();
  if (!token || !tokenIsPresent(token)) {
    throw new GoogleNotConnectedError();
  }

  const key = googleSessionKey(token);
  if (!key) {
    throw new GoogleNotConnectedError();
  }

  let storagePromise = googleEntries.get(key);
  if (!storagePromise) {
    if (googleEntries.size >= MAX_GOOGLE_ENTRIES) {
      const oldestKey = googleEntries.keys().next().value;
      if (oldestKey !== undefined) {
        googleEntries.delete(oldestKey);
      }
    }
    storagePromise = createStorageFromEnv(process.env, {
      token,
      onTokens: (updated) => {
        void persistRefreshedSession(updated);
      },
    }).catch((error: unknown) => {
      googleEntries.delete(key);
      throw error;
    });
    googleEntries.set(key, storagePromise);
  }

  return storagePromise;
}

export async function getStorage(): Promise<Storage> {
  await ensureDynamicRequest();
  return loadStorage();
}

export async function evictCurrentGoogleSession(): Promise<void> {
  try {
    const token = await readGoogleSession();
    clearGoogleStorageForToken(token);
  } catch {
    // Ignore outside request context.
  }
}

export function getPriceService(baseCurrency = "EUR"): PriceRefreshService {
  if (!priceService) {
    priceService = createPriceRefreshService({ baseCurrency });
  }
  return priceService;
}

export function getFxProvider(): FrankfurterFxProvider {
  if (!fxProvider) {
    fxProvider = new FrankfurterFxProvider();
  }
  return fxProvider;
}

export function jsonOk<T>(data: T, init?: ResponseInit): Response {
  return Response.json(data, { status: 200, ...init });
}

export function jsonError(
  message: string,
  status = 400,
  extra?: Record<string, unknown>,
): Response {
  return Response.json({ error: message, ...extra }, { status });
}

export async function handleStorageError(
  error: unknown,
  fallbackMessage: string,
  fallbackStatus = 500,
): Promise<Response> {
  if (error instanceof GoogleNotConnectedError) {
    return jsonError(error.message, 401, { code: "GOOGLE_NOT_CONNECTED" });
  }
  if (isGoogleAuthError(error)) {
    await evictCurrentGoogleSession();
    return jsonError(
      "Google session expired or was revoked. Reconnect your Google account.",
      401,
      { code: "GOOGLE_AUTH_EXPIRED" },
    );
  }
  if (error instanceof SchemaValidationError) {
    return jsonError(error.message, 500, { details: error.details });
  }
  if (error instanceof StorageWriteError) {
    return jsonError(error.message, 503, { pendingWrites: true });
  }
  if (error instanceof UnsupportedCurrencyError) {
    return jsonError(error.message, 400);
  }
  const message = error instanceof Error ? error.message : fallbackMessage;
  return jsonError(message, fallbackStatus);
}
