import { totalsFromHistory } from "@/src/server/portfolio";
import { getStorage, jsonOk } from "@/src/server/services";


export async function GET() {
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
}
