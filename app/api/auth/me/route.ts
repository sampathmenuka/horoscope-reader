import { enabledProviders } from "@/lib/auth/providers";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  return Response.json({ user: await getSessionUser(), providers: enabledProviders() }, { headers: { "Cache-Control": "no-store" } });
}
