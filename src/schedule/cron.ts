import cron from "node-cron";
import { getBackgroundStorage } from "@/src/server/services";
import { isScheduleDue, runScheduledRebalance } from "./monthly";

let started = false;
let lastRunKey = "";

/**
 * Starts a once-per-minute checker. On the configured day/time, runs the
 * monthly rebalance once (deduped by YYYY-MM-DD-HH:MM).
 */
export function startScheduler(): void {
  if (started || process.env.DISABLE_SCHEDULER === "1") return;
  started = true;

  cron.schedule("* * * * *", async () => {
    try {
      const storage = await getBackgroundStorage();
      const settings = await storage.getSettings();
      const now = new Date();
      if (!isScheduleDue(now, settings.scheduleDay, settings.scheduleTime)) {
        return;
      }
      const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}:${now.getMinutes()}`;
      if (key === lastRunKey) return;
      lastRunKey = key;
      await runScheduledRebalance(storage);
    } catch (error) {
      console.error("[scheduler]", error);
    }
  });

  console.info("[scheduler] monthly rebalance checker started");
}
