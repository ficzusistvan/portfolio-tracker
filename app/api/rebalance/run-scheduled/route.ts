import { runScheduledRebalance } from "@/src/schedule/monthly";
import { getStorage, jsonError, jsonOk } from "@/src/server/services";


/** On-demand trigger for the same path the monthly cron uses. */
export async function POST() {
  try {
    const storage = await getStorage();
    const result = await runScheduledRebalance(storage);
    return jsonOk(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Scheduled rebalance failed";
    return jsonError(message, 500);
  }
}
