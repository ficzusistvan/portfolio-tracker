import { parseCurrency, UnsupportedCurrencyError } from "@/src/domain/currencies";
import { normalizeGroupName } from "@/src/domain/groups";
import { findOrphanedTransactionComponents } from "@/src/domain/holdings";
import type { Component } from "@/src/domain/types";
import {
  assertTargetsSumTo100,
  assertValidComponentNames,
} from "@/src/domain/targets";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { StorageWriteError } from "@/src/storage/google/write-queue";


export async function GET() {
  const storage = await getStorage();
  return jsonOk({ components: await storage.listComponents() });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { components?: Component[] };
    const components = body.components;
    if (!Array.isArray(components)) {
      return jsonError("Body must include components: Component[]");
    }
    const normalized = components.map((component) => ({
      ...component,
      name: (component.name ?? "").trim(),
      ticker: (component.ticker ?? "").trim(),
      group: normalizeGroupName(component.group),
      currency: parseCurrency(
        component.currency,
        `Currency for ${component.name || "a component"}`,
      ),
    }));
    assertValidComponentNames(normalized);
    assertTargetsSumTo100(normalized);
    const storage = await getStorage();
    await storage.saveComponents(normalized);
    const [saved, transactions] = await Promise.all([
      storage.listComponents(),
      storage.listTransactions(),
    ]);
    const orphanedTransactions = findOrphanedTransactionComponents(
      saved,
      transactions,
    );
    return jsonOk({ components: saved, orphanedTransactions });
  } catch (error) {
    if (error instanceof StorageWriteError) {
      return jsonError(error.message, 503, { pendingWrites: true });
    }
    if (error instanceof UnsupportedCurrencyError) {
      return jsonError(error.message, 400);
    }
    const message =
      error instanceof Error ? error.message : "Failed to save components";
    return jsonError(message, 400);
  }
}
