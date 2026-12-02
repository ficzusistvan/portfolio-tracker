import { getStorage, jsonError, jsonOk } from "@/src/server/services";
import { GoogleSheetsStorage } from "@/src/storage/google/sheets-storage";


export async function POST() {
  const storage = await getStorage();
  if (!(storage instanceof GoogleSheetsStorage)) {
    return jsonOk({ flushed: 0, remaining: 0, message: "No queued Google writes" });
  }
  try {
    const result = await storage.flushPendingWrites();
    return jsonOk(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Flush failed";
    return jsonError(message, 500);
  }
}
