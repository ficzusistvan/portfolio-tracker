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
    const scopeKey = googleSessionKey(await readGoogleSession()) ?? "default";
    const result = await runScheduledRebalance(storage, undefined, scopeKey);
    return jsonOk(result);
  } catch (error) {
    return handleStorageError(error, "Scheduled rebalance failed", 500);
  }
}
