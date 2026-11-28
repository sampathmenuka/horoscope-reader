import { decodeIdToken } from "arctic";
import { and, eq, notInArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { profiles, users } from "@/lib/db/schema";
import { facebookClient, googleClient, isProvider, type ProviderId } from "@/lib/auth/providers";
import { createSession } from "@/lib/auth/session";

const VISITOR_COOKIE = "handahana_visitor";

interface OAuthProfile {
  accountId: string;
  name: string | null;
  email: string | null;
  image: string | null;
}

const GoogleClaims = z.object({
  sub: z.string(),
  name: z.string().optional(),
  email: z.string().optional(),
  picture: z.string().optional(),
});

const FacebookMe = z.object({
  id: z.string(),
  name: z.string().optional(),
  email: z.string().optional(),
  picture: z.object({ data: z.object({ url: z.string() }) }).optional(),
});

async function fetchProfile(provider: ProviderId, request: Request, code: string, verifier?: string): Promise<OAuthProfile> {
  if (provider === "google") {
    const tokens = await googleClient(request).validateAuthorizationCode(code, verifier ?? "");
    const claims = GoogleClaims.parse(decodeIdToken(tokens.idToken()));
    return { accountId: claims.sub, name: claims.name ?? null, email: claims.email ?? null, image: claims.picture ?? null };
  }
  const tokens = await facebookClient(request).validateAuthorizationCode(code);
  const res = await fetch(
    `https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(tokens.accessToken())}`,
  );
  if (!res.ok) throw new Error(`Facebook profile request failed (${res.status})`);
  const me = FacebookMe.parse(await res.json());
  return { accountId: me.id, name: me.name ?? null, email: me.email ?? null, image: me.picture?.data.url ?? null };
}

/** Moves profiles saved anonymously in this browser onto the account (the account's own copy wins on a clash). */
async function adoptVisitorProfiles(userId: string, visitorId: string): Promise<void> {
  if (!db || !z.uuid().safeParse(visitorId).success) return;
  const owned = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.visitorId, userId));
  await db
    .update(profiles)
    .set({ visitorId: userId })
    .where(and(eq(profiles.visitorId, visitorId), notInArray(profiles.id, owned.length ? owned.map((p) => p.id) : [""])));
}

export async function GET(request: Request, ctx: RouteContext<"/api/auth/[provider]/callback">) {
  const { provider } = await ctx.params;
  const fail = (reason: string) => Response.redirect(new URL(`/?login=${reason}`, request.url));
  if (!db || !isProvider(provider)) return fail("unavailable");

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const savedState = jar.get(`oauth_state_${provider}`)?.value;
  const verifier = jar.get("oauth_verifier_google")?.value;
  jar.delete(`oauth_state_${provider}`);
  jar.delete("oauth_verifier_google");

  if (url.searchParams.get("error")) return fail("cancelled");
  if (!code || !state || !savedState || state !== savedState) return fail("failed");

  try {
    const profile = await fetchProfile(provider, request, code, verifier);
    const [user] = await db
      .insert(users)
      .values({ provider, providerAccountId: profile.accountId, name: profile.name, email: profile.email, image: profile.image })
      .onConflictDoUpdate({
        target: [users.provider, users.providerAccountId],
        set: { name: profile.name, email: profile.email, image: profile.image },
      })
      .returning({ id: users.id });

    const visitor = jar.get(VISITOR_COOKIE)?.value;
    if (visitor) {
      await adoptVisitorProfiles(user.id, visitor);
      jar.delete(VISITOR_COOKIE);
    }
    await createSession(user.id);
  } catch (error) {
    console.error(`[auth/${provider}] sign-in failed:`, error);
    return fail("failed");
  }
  return Response.redirect(new URL("/", request.url));
}
