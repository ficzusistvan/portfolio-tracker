import { createPriceRefreshService } from "@/src/prices/factory";
import { mergeWithPreviousPrices } from "@/src/prices/refresh";
import { unitsByComponent } from "@/src/domain/holdings";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { StorageWriteError } from "@/src/storage/google/write-queue";


export async function POST() {
  try {
    const storage = await getStorage();
    const [components, settings, previous, transactions] = await Promise.all([
      storage.listComponents(),
      storage.getSettings(),
      storage.listPrices(),
      storage.listTransactions(),
    ]);

    const service = createPriceRefreshService({
      baseCurrency: settings.baseCurrency,
    });
    const result = await service.refresh(components);
    const quotes = mergeWithPreviousPrices(result.quotes, previous);
    await storage.upsertPrices(quotes);

    if (
      result.bitcoinAverage200d != null &&
      Number.isFinite(result.bitcoinAverage200d) &&
      result.bitcoinAverage200d > 0 &&
      settings.bitcoinAverage200d !== result.bitcoinAverage200d
    ) {
      await storage.saveSettings({
        ...settings,
        bitcoinAverage200d: result.bitcoinAverage200d,
      });
    }

    const today = new Date().toISOString().slice(0, 10);
    const history = await storage.listPriceHistory();
    const alreadySnapshotted = history.some((h) => h.date === today);
    if (!alreadySnapshotted) {
      const units = unitsByComponent(transactions);
      const priceByName = new Map(quotes.map((q) => [q.component, q]));
      let totalEur = 0;
      const values = components.map((c) => {
        const u = units.get(c.name) ?? 0;
        const valueEur = u * (priceByName.get(c.name)?.priceEur ?? 0);
        totalEur += valueEur;
        return { component: c.name, valueEur };
      });
      await storage.appendPriceHistory(
        values.map((v) => ({
          date: today,
          component: v.component,
          valueEur: v.valueEur,
          totalEur,
        })),
      );
    }

    return jsonOk({
      quotes,
      errors: result.errors,
      fxFetchedAt: result.fxFetchedAt,
      bitcoinAverage200d: result.bitcoinAverage200d ?? null,
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    if (error instanceof StorageWriteError) {
      return jsonError(error.message, 503, { pendingWrites: true });
    }
    const message =
      error instanceof Error ? error.message : "Price refresh failed";
    return jsonError(message, 500);
  }
}
