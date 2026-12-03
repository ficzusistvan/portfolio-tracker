import { validateSettings } from "@/src/domain/bitcoin-boost";
import { parseCurrency } from "@/src/domain/currencies";
import type { Settings } from "@/src/domain/types";
import {
  getStorage,
  handleStorageError,
  jsonError,
  jsonOk,
} from "@/src/server/services";

export async function GET() {
  try {
    const storage = await getStorage();
    return jsonOk({ settings: await storage.getSettings() });
  } catch (error) {
    return handleStorageError(error, "Failed to load settings", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { settings?: Settings };
    if (!body.settings) {
      return jsonError("Body must include settings");
    }
    const storage = await getStorage();
    const previous = await storage.getSettings();
    const nextBaseCurrency = parseCurrency(
      body.settings.baseCurrency,
      "Base currency",
    );
    const baseCurrencyChanged =
      nextBaseCurrency !== previous.baseCurrency.toUpperCase();

    const settings: Settings = {
      ...body.settings,
      baseCurrency: nextBaseCurrency,
      bitcoinAverage200d: baseCurrencyChanged
        ? null
        : (body.settings.bitcoinAverage200d ?? previous.bitcoinAverage200d ?? null),
    };

    const validationError = validateSettings(settings);
    if (validationError) {
      return jsonError(validationError, 400);
    }

    await storage.saveSettings(settings);

    if (baseCurrencyChanged) {
      const existingPrices = await storage.listPrices();
      if (existingPrices.length > 0) {
        const invalidated = existingPrices.map((quote) => ({
          ...quote,
          priceEur: 0,
          status: "error" as const,
          source: `base currency changed to ${nextBaseCurrency}; refresh prices`,
        }));
        await storage.upsertPrices(invalidated);
      }
    }

    return jsonOk({
      settings: await storage.getSettings(),
      baseCurrencyChanged,
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    return handleStorageError(error, "Failed to save settings", 500);
  }
}
