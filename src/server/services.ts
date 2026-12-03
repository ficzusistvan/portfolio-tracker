import { connection } from "next/server";
import { createPriceRefreshService } from "@/src/prices/factory";
import { FrankfurterFxProvider } from "@/src/prices/fx";
import type { PriceRefreshService } from "@/src/prices/refresh";
import { createStorageFromEnv } from "@/src/storage/google/factory";
import { InMemoryStorage } from "@/src/storage/memory";
import type { Storage } from "@/src/storage/types";

let storagePromise: Promise<Storage> | null = null;
let priceService: PriceRefreshService | null = null;
let fxProvider: FrankfurterFxProvider | null = null;

export function resetServerServices(): void {
  storagePromise = null;
  priceService = null;
  fxProvider = null;
}

/** Mark the current request as dynamic (avoid prerendered API snapshots). */
export async function ensureDynamicRequest(): Promise<void> {
  await connection();
}

async function loadStorage(): Promise<Storage> {
  if (!storagePromise) {
    storagePromise = createStorageFromEnv().catch(async (error) => {
      storagePromise = null;
      // Fall back to memory so the app still boots without Google configured
      if (process.env.STORAGE_MODE === "google") {
        throw error;
      }
      const memory = new InMemoryStorage();
      await memory.ensureReady();
      return memory;
    });
  }
  return storagePromise;
}

export async function getStorage(): Promise<Storage> {
  await ensureDynamicRequest();
  return loadStorage();
}

/** Storage for work that runs outside an HTTP request (the scheduler). */
export function getBackgroundStorage(): Promise<Storage> {
  return loadStorage();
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
