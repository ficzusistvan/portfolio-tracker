import {
  clearPendingNotifications,
  listPendingNotifications,
} from "@/src/schedule/monthly";
import { ensureDynamicRequest, jsonOk } from "@/src/server/services";

export async function GET() {
  await ensureDynamicRequest();
  return jsonOk({ notifications: listPendingNotifications() });
}

export async function DELETE() {
  await ensureDynamicRequest();
  clearPendingNotifications();
  return jsonOk({ cleared: true });
}
