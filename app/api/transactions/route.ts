import { parseCurrency } from "@/src/domain/currencies";
import type { Transaction } from "@/src/domain/types";
import {
  getStorage,
  handleStorageError,
  jsonError,
  jsonOk,
} from "@/src/server/services";

export async function GET() {
  try {
    const storage = await getStorage();
    return jsonOk({ transactions: await storage.listTransactions() });
  } catch (error) {
    return handleStorageError(error, "Failed to load transactions", 500);
  }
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
    return handleStorageError(error, "Failed to append transaction", 500);
  }
}
