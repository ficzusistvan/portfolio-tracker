import { getStorage, ensureDynamicRequest, jsonOk } from "@/src/server/services";
import { buildStorageStatus } from "@/src/server/storage-status";

export async function GET() {
  await ensureDynamicRequest();
  const status = await buildStorageStatus({ loadStorage: getStorage });
  return jsonOk(status);
}
