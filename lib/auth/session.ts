import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";

export const SESSION_COOKIE = "handahana_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // seconds

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

/** Starts a login session for the user and sets the cookie. */
export async function createSession(userId: string): Promise<void> {
  if (!db) throw new Error("database_unavailable");
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({
    tokenHash: hash(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE * 1000),
  });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_MAX_AGE));
}

/** The signed-in user for this request, or null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!db) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const [row] = await db
      .select({ id: users.id, name: users.name, email: users.email, image: users.image, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, hash(token)))
      .limit(1);
    if (!row || row.expiresAt.getTime() < Date.now()) return null;
    return { id: row.id, name: row.name, email: row.email, image: row.image };
  } catch (error) {
    console.error("[auth] session lookup failed:", error);
    return null;
  }
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token && db) await db.delete(sessions).where(eq(sessions.tokenHash, hash(token))).catch(() => {});
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
}
