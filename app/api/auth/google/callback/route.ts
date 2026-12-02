import {
  createOAuth2Client,
  exchangeCode,
  getGoogleAuthConfigFromEnv,
} from "@/src/storage/google/auth";
import { jsonError } from "@/src/server/services";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const oauthError = url.searchParams.get("error");
    if (oauthError) {
      return jsonError(`Google OAuth error: ${oauthError}`, 400);
    }
    if (!code) {
      return jsonError("Missing OAuth code", 400);
    }

    const config = getGoogleAuthConfigFromEnv();
    const client = createOAuth2Client(config);
    const { tokens, persisted } = await exchangeCode(
      client,
      code,
      config.tokenPath,
    );

    // Local/Docker: token file written → redirect home.
    if (persisted) {
      return Response.redirect(new URL("/?google=connected", url.origin), 302);
    }

    // Vercel / read-only FS: show refresh token once so it can be pasted into
    // GOOGLE_REFRESH_TOKEN. Do not write under /var/task.
    const refresh = tokens.refresh_token ?? "";
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Google connected</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 40rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
    code, textarea { font-family: ui-monospace, monospace; }
    textarea { width: 100%; min-height: 5rem; }
    .warn { background: #fff7ed; border: 1px solid #fdba74; padding: 0.75rem 1rem; border-radius: 0.5rem; }
  </style>
</head>
<body>
  <h1>Google connected</h1>
  <p class="warn">This host cannot save a token file (typical on Vercel). Copy the refresh token into your project env as <code>GOOGLE_REFRESH_TOKEN</code>, then redeploy.</p>
  <p><label for="token">refresh_token</label></p>
  <textarea id="token" readonly>${escapeHtml(refresh)}</textarea>
  <p>${refresh ? "Keep this secret. You can close this tab after saving it in Vercel." : "No refresh_token was returned. Revoke app access in your Google account and authorize again with prompt=consent."}</p>
  <p><a href="/">Back to app</a></p>
</body>
</html>`;

    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "OAuth callback failed";
    return jsonError(message, 500);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
