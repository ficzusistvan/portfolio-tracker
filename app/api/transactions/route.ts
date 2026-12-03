import { parseCurrency, UnsupportedCurrencyError } from "@/src/domain/currencies";
import type { Transaction } from "@/src/domain/types";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { StorageWriteError } from "@/src/storage/google/write-queue";


export async function GET() {
  const storage = await getStorage();
  return jsonOk({ transactions: await storage.listTransactions() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<Transaction>;
    if (!body.component || body.units == null) {
      return jsonError("component and units are required");
    }
    const tx: Transaction = {
      date: body.date ?? new Date().toISOString().slice(0, 10),
      component: body.component,
      units: Number(body.units),
      price: Number(body.price ?? 0),
      currency: parseCurrency(body.currency ?? "EUR"),
      fees: Number(body.fees ?? 0),
      note: body.note ?? "",
    };
    const storage = await getStorage();
    await storage.appendTransaction(tx);
    return jsonOk({ transaction: tx });
  } catch (error) {
    if (error instanceof StorageWriteError) {
      return jsonError(error.message, 503, { pendingWrites: true });
    }
    if (error instanceof UnsupportedCurrencyError) {
      return jsonError(error.message, 400);
    }
    const message =
      error instanceof Error ? error.message : "Failed to append transaction";
    return jsonError(message, 500);
  }
}
