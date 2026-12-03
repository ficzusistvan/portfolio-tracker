import { totalsFromHistory } from "@/src/server/portfolio";
import {
  getStorage,
  handleStorageError,
  jsonOk,
} from "@/src/server/services";

export async function GET() {
  try {
    const storage = await getStorage();
    const [priceHistory, rebalanceHistory] = await Promise.all([
      storage.listPriceHistory(),
      storage.listRebalanceHistory(),
    ]);
    return jsonOk({
      priceHistory,
      valueHistory: totalsFromHistory(priceHistory),
      rebalanceHistory,
    });
  } catch (error) {
    return handleStorageError(error, "Failed to load history", 500);
  }
}
