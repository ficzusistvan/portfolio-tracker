import { applyManualPrice } from "@/src/prices/refresh";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { StorageWriteError } from "@/src/storage/google/write-queue";


export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      component?: string;
      priceEur?: number;
    };
    if (!body.component || body.priceEur == null || !(body.priceEur > 0)) {
      return jsonError("component and positive priceEur are required");
    }
    const storage = await getStorage();
    const previous = await storage.listPrices();
    const quotes = applyManualPrice(body.component, Number(body.priceEur), previous);
    await storage.upsertPrices(quotes);
    return jsonOk({
      quotes,
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    if (error instanceof StorageWriteError) {
      return jsonError(error.message, 503, { pendingWrites: true });
    }
    const message =
      error instanceof Error ? error.message : "Failed to set manual price";
    return jsonError(message, 500);
  }
}
