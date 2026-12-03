import { runScheduledRebalance } from "@/src/schedule/monthly";
import {
  googleSessionKey,
  readGoogleSession,
} from "@/src/server/google-session";
import {
  getStorage,
  handleStorageError,
  jsonOk,
} from "@/src/server/services";

/** On-demand trigger for the monthly rebalance path. Uses the signed-in Google session. */
export async function POST() {
  try {
    const storage = await getStorage();
    const mode = (process.env.STORAGE_MODE ?? "memory").toLowerCase();
    const scopeKey =
      mode === "google"
        ? (googleSessionKey(await readGoogleSession()) ?? "default")
        : "memory";
    const result = await runScheduledRebalance(storage, undefined, scopeKey);
    return jsonOk(result);
  } catch (error) {
    return handleStorageError(error, "Scheduled rebalance failed", 500);
  }
}
