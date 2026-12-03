import { readGoogleSession } from "@/src/server/google-session";
import {
  ensureDynamicRequest,
  evictCurrentGoogleSession,
  getStorage,
  jsonOk,
} from "@/src/server/services";
import { buildStorageStatus } from "@/src/server/storage-status";
import { isGoogleAuthError } from "@/src/storage/google/auth";

export async function GET() {
  await ensureDynamicRequest();
  const token = await readGoogleSession();
  const status = await buildStorageStatus({
    token,
    loadStorage: async () => {
      try {
        return await getStorage();
      } catch (error) {
        if (isGoogleAuthError(error)) {
          await evictCurrentGoogleSession();
        }
        throw error;
      }
    },
  });
  return jsonOk(status);
}
