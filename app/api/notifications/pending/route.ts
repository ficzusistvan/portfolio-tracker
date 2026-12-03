import {
  clearPendingNotifications,
  listPendingNotifications,
  runScheduleIfDue,
} from "@/src/schedule/monthly";
import {
  googleSessionKey,
  readGoogleSession,
} from "@/src/server/google-session";
import {
  ensureDynamicRequest,
  evictCurrentGoogleSession,
  getStorage,
  jsonError,
  jsonOk,
} from "@/src/server/services";
import {
  GoogleNotConnectedError,
  isGoogleAuthError,
  tokenIsPresent,
} from "@/src/storage/google/auth";

async function resolveNotificationScope(): Promise<string | null> {
  const mode = (process.env.STORAGE_MODE ?? "memory").toLowerCase();
  if (mode !== "google") {
    return "memory";
  }
  const token = await readGoogleSession();
  if (!tokenIsPresent(token)) {
    return null;
  }
  return googleSessionKey(token);
}

export async function GET() {
  await ensureDynamicRequest();
  const scopeKey = await resolveNotificationScope();
  if (!scopeKey) {
    return jsonOk({ notifications: [] });
  }
  try {
    const storage = await getStorage();
    await runScheduleIfDue(storage, new Date(), undefined, scopeKey);
  } catch (error) {
    if (isGoogleAuthError(error)) {
      await evictCurrentGoogleSession();
    } else if (!(error instanceof GoogleNotConnectedError)) {
      console.error("[schedule]", error);
    }
  }
  return jsonOk({ notifications: listPendingNotifications(scopeKey) });
}

export async function DELETE() {
  await ensureDynamicRequest();
  const scopeKey = await resolveNotificationScope();
  if (!scopeKey) {
    return jsonError("Google account not connected.", 401, {
      code: "GOOGLE_NOT_CONNECTED",
    });
  }
  clearPendingNotifications(scopeKey);
  return jsonOk({ cleared: true });
}
