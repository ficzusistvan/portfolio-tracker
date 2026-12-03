import { parseCurrency, UnsupportedCurrencyError } from "@/src/domain/currencies";
import { normalizeGroupName } from "@/src/domain/groups";
import type { Component } from "@/src/domain/types";
import { assertTargetsSumTo100 } from "@/src/domain/targets";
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
      group: normalizeGroupName(component.group),
      currency: parseCurrency(
        component.currency,
        `Currency for ${component.name || "a component"}`,
      ),
    }));
    assertTargetsSumTo100(normalized);
    const storage = await getStorage();
    await storage.saveComponents(normalized);
    return jsonOk({ components: await storage.listComponents() });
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
