import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import type { BirthFormValues } from "@/lib/birthForm";

/** Birth details a visitor chose to save, owned by their anonymous cookie id. */
export const profiles = pgTable(
  "profiles",
  {
    visitorId: uuid("visitor_id").notNull(),
    id: text("id").notNull(),
    values: jsonb("values").$type<BirthFormValues>().notNull(),
    lagnaIndex: integer("lagna_index"),
    savedAt: timestamp("saved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.visitorId, table.id] })],
);

/** Generated daily horoscopes, shared by every server instance (see lib/dailyCache.ts). */
export const dailyHoroscopeCache = pgTable(
  "daily_horoscope_cache",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("daily_horoscope_cache_expires_at_idx").on(table.expiresAt)],
);

/** A person who signed in with an OAuth provider (Google, Facebook). */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    email: text("email"),
    name: text("name"),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("users_provider_account_unique").on(table.provider, table.providerAccountId)],
);

/** Login sessions. Only a hash of the cookie token is stored. */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);
