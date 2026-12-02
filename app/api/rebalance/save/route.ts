import type { BuyPlanLine, RebalanceHistoryRecord } from "@/src/domain/types";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { StorageWriteError } from "@/src/storage/google/write-queue";


export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      depositEur?: number;
      leftoverEur?: number;
      planJson?: BuyPlanLine[];
      note?: string;
      date?: string;
    };
    if (!Array.isArray(body.planJson) || body.depositEur == null) {
      return jsonError("depositEur and planJson are required");
    }

    const record: RebalanceHistoryRecord = {
      date: body.date ?? new Date().toISOString(),
      depositEur: Number(body.depositEur),
      planJson: body.planJson,
      leftoverEur: Number(body.leftoverEur ?? 0),
      note: body.note ?? "",
    };

    const storage = await getStorage();
    await storage.appendRebalanceHistory(record);
    return jsonOk({
      record,
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    if (error instanceof StorageWriteError) {
      return jsonError(error.message, 503, { pendingWrites: true });
    }
    const message =
      error instanceof Error ? error.message : "Failed to save rebalance history";
    return jsonError(message, 500);
  }
}
