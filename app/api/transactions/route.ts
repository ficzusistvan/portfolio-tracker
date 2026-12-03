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
    const component = (body.component ?? "").trim();
    if (!component || body.units == null) {
      return jsonError("component and units are required");
    }
    const units = Number(body.units);
    if (!Number.isFinite(units) || units === 0) {
      return jsonError("units must be a non-zero number");
    }
    const price = Number(body.price ?? 0);
    if (!Number.isFinite(price) || price < 0) {
      return jsonError("price must be a non-negative number");
    }

    const storage = await getStorage();
    const components = await storage.listComponents();
    if (!components.some((c) => c.name === component)) {
      return jsonError(
        `Unknown component "${component}". Add it on the Components page first.`,
        400,
      );
    }

    const tx: Transaction = {
      date: body.date ?? new Date().toISOString().slice(0, 10),
      component,
      units,
      price,
      currency: parseCurrency(body.currency ?? "EUR"),
      note: body.note ?? "",
    };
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
