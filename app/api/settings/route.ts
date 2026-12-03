import { parseCurrency, UnsupportedCurrencyError } from "@/src/domain/currencies";
import type { Settings } from "@/src/domain/types";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { StorageWriteError } from "@/src/storage/google/write-queue";


export async function GET() {
  const storage = await getStorage();
  return jsonOk({ settings: await storage.getSettings() });
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { settings?: Settings };
    if (!body.settings) {
      return jsonError("Body must include settings");
    }
    const settings: Settings = {
      ...body.settings,
      baseCurrency: parseCurrency(body.settings.baseCurrency, "Base currency"),
    };
    const storage = await getStorage();
    await storage.saveSettings(settings);
    return jsonOk({
      settings: await storage.getSettings(),
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    if (error instanceof StorageWriteError) {
      return jsonError(error.message, 503, { pendingWrites: true });
    }
    if (error instanceof UnsupportedCurrencyError) {
      return jsonError(error.message, 400);
    }
    const message =
      error instanceof Error ? error.message : "Failed to save settings";
    return jsonError(message, 500);
  }
}
