import {
  getStorage,
  handleStorageError,
  jsonOk,
} from "@/src/server/services";
import { GoogleSheetsStorage } from "@/src/storage/google/sheets-storage";

export async function POST() {
  try {
    const storage = await getStorage();
    if (!(storage instanceof GoogleSheetsStorage)) {
      return jsonOk({ flushed: 0, remaining: 0, message: "No queued Google writes" });
    }
    const result = await storage.flushPendingWrites();
    return jsonOk(result);
  } catch (error) {
    return handleStorageError(error, "Flush failed", 500);
  }
}
