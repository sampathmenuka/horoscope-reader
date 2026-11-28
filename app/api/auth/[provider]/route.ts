import { generateCodeVerifier, generateState } from "arctic";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { enabledProviders, googleClient, isProvider } from "@/lib/auth/providers";

/** Starts the OAuth sign-in: remembers a state value and sends the visitor to Google. */
export async function GET(request: Request, ctx: RouteContext<"/api/auth/[provider]">) {
  const { provider } = await ctx.params;
  if (!db || !isProvider(provider) || !enabledProviders().includes(provider)) {
    return Response.redirect(new URL("/?login=unavailable", request.url));
  }

  const state = generateState();
  const jar = await cookies();
  const options = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 };
  jar.set(`oauth_state_${provider}`, state, options);

  const verifier = generateCodeVerifier();
  jar.set("oauth_verifier_google", verifier, options);
  return Response.redirect(googleClient(request).createAuthorizationURL(state, verifier, ["openid", "profile", "email"]));
}
