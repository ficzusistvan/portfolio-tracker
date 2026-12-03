import { buildDisplayFxRates } from "@/src/lib/format";
import {
  loadPortfolioSnapshot,
  totalsFromHistory,
} from "@/src/server/portfolio";
import {
  getFxProvider,
  getStorage,
  handleStorageError,
  jsonOk,
} from "@/src/server/services";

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
    return handleStorageError(error, "Failed to load portfolio", 500);
  }
}
