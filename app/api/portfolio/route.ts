import {
  loadPortfolioSnapshot,
  totalsFromHistory,
} from "@/src/server/portfolio";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { SchemaValidationError } from "@/src/storage/schema";


export async function GET() {
  try {
    const storage = await getStorage();
    const snapshot = await loadPortfolioSnapshot(storage);
    return jsonOk({
      ...snapshot,
      valueHistory: totalsFromHistory(snapshot.priceHistory),
    });
  } catch (error) {
    if (error instanceof SchemaValidationError) {
      return jsonError(error.message, 500, { details: error.details });
    }
    const message =
      error instanceof Error ? error.message : "Failed to load portfolio";
    return jsonError(message, 500);
  }
}
