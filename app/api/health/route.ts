import {
  GoogleNotConnectedError,
  isGoogleAuthError,
} from "@/src/storage/google/auth";
import { SchemaValidationError } from "@/src/storage/schema";
import {
  evictCurrentGoogleSession,
  getStorage,
  jsonError,
  jsonOk,
} from "@/src/server/services";

export async function GET() {
  try {
    const storage = await getStorage();
    await storage.ensureReady();
    return jsonOk({
      ok: true,
      pendingWrites: storage.pendingWriteCount(),
    });
  } catch (error) {
    if (error instanceof GoogleNotConnectedError || isGoogleAuthError(error)) {
      if (isGoogleAuthError(error)) {
        await evictCurrentGoogleSession();
      }
      return jsonOk({
        ok: true,
        connected: false,
        pendingWrites: 0,
      });
    }
    if (error instanceof SchemaValidationError) {
      return jsonError(error.message, 500, { details: error.details });
    }
    const message = error instanceof Error ? error.message : "Health check failed";
    return jsonError(message, 500);
  }
}
