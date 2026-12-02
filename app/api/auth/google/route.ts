import {
  createOAuth2Client,
  getAuthUrl,
  getGoogleAuthConfigFromEnv,
} from "@/src/storage/google/auth";
import { jsonError } from "@/src/server/services";


export async function GET() {
  try {
    const config = getGoogleAuthConfigFromEnv();
    const client = createOAuth2Client(config);
    const url = getAuthUrl(client);
    return Response.redirect(url, 302);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "OAuth setup failed";
    return jsonError(message, 500);
  }
}
