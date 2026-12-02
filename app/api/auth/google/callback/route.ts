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
    await exchangeCode(client, code, config.tokenPath!);

    return Response.redirect(new URL("/?google=connected", url.origin), 302);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "OAuth callback failed";
    return jsonError(message, 500);
  }
}
