import { buildDisplayFxRates } from "@/src/lib/format";
import {
  loadPortfolioSnapshot,
  totalsFromHistory,
} from "@/src/server/portfolio";
import {
  getFxProvider,
  getStorage,
  jsonError,
  jsonOk,
} from "@/src/server/services";
import { SchemaValidationError } from "@/src/storage/schema";


export async function GET() {
  try {
    const storage = await getStorage();
    const snapshot = await loadPortfolioSnapshot(storage);
    const liveFx = await getFxProvider()
      .getRates(snapshot.settings.baseCurrency)
      .catch(() => null);
    const fxRates = buildDisplayFxRates(
      snapshot.settings.baseCurrency,
      liveFx,
      snapshot.prices,
    );
    return jsonOk({
      ...snapshot,
      fxRates,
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
