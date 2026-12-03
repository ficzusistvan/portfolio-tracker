import { applyManualPrice } from "@/src/prices/refresh";
import {
  getStorage,
  handleStorageError,
  jsonError,
  jsonOk,
} from "@/src/server/services";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      component?: string;
      priceEur?: number;
    };
    const price = Number(body.priceEur);
    if (!body.component || !Number.isFinite(price) || !(price > 0)) {
      return jsonError("component and positive price are required");
    }
    const storage = await getStorage();
    const [previous, settings] = await Promise.all([
      storage.listPrices(),
      storage.getSettings(),
    ]);
    const quotes = applyManualPrice(
      body.component,
      price,
      previous,
      new Date(),
      settings.baseCurrency,
    );
    await storage.upsertPrices(quotes);
    return jsonOk({
      quotes,
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    return handleStorageError(error, "Failed to set manual price", 500);
  }
}
