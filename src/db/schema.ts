import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable("users", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  email: varchar("email", { length: 255 }).unique().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const apiKeys = pgTable("api_keys", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  keyHash: varchar("key_hash", { length: 64 }).unique().notNull(),
  prefix: varchar("prefix", { length: 12 }).notNull(),
  label: varchar("label", { length: 100 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const wallets = pgTable("wallets", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .references(() => users.id)
    .unique()
    .notNull(),
  balanceCents: integer("balance_cents").notNull().default(0),
  currency: varchar("currency", { length: 3 }).notNull().default("EUR"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const walletTransactions = pgTable("wallet_transactions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  walletId: uuid("wallet_id")
    .references(() => wallets.id)
    .notNull(),
  amountCents: integer("amount_cents").notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  description: varchar("description", { length: 255 }),
  stripeSessionId: varchar("stripe_session_id", { length: 255 }),
  idempotencyKey: varchar("idempotency_key", { length: 255 }).unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const bookmarks = pgTable("bookmarks", {
  id: uuid("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: uuid("user_id")
    .references(() => users.id)
    .notNull(),
  url: varchar("url", { length: 2048 }).notNull(),
  title: varchar("title", { length: 255 }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});
