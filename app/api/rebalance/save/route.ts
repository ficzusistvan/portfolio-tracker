import type { BuyPlanLine, RebalanceHistoryRecord } from "@/src/domain/types";
import {
  getStorage,
  handleStorageError,
  jsonError,
  jsonOk,
} from "@/src/server/services";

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
    return handleStorageError(error, "Failed to save rebalance history", 500);
  }
}
