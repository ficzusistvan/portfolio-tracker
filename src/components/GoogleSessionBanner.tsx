import { headers } from "next/headers";
import { readGoogleSession } from "@/src/server/google-session";
import {
  getGoogleAuthConfigFromEnv,
  tokenIsPresent,
} from "@/src/storage/google/auth";

export async function GoogleSessionBanner() {
  if ((process.env.STORAGE_MODE ?? "memory").toLowerCase() !== "google") {
    return null;
  }

  const pathname = (await headers()).get("x-pathname") ?? "";
  if (pathname === "/login") return null;

  const token = await readGoogleSession();
  if (tokenIsPresent(token)) return null;

  let setupError: string | null = null;
  try {
    getGoogleAuthConfigFromEnv();
  } catch (error) {
    setupError =
      error instanceof Error ? error.message : "Google sign-in is not configured.";
  }

  return (
    <div className="border-b border-[var(--border)] bg-[var(--header-bg)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[var(--header-fg)]">
          {setupError ?? "Connect Google to open your portfolio sheet."}
        </p>
        {setupError ? null : (
          <a
            href="/api/auth/google"
            className="btn-primary inline-flex items-center justify-center rounded px-3 py-2 text-sm"
          >
            Connect Google account
          </a>
        )}
      </div>
    </div>
  );
}
