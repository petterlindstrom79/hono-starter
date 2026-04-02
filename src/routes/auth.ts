import { Hono } from "hono";
import { randomBytes, createHash } from "node:crypto";
import { db } from "../db/index.js";
import { users, apiKeys, wallets } from "../db/schema.js";
import { apiError } from "../lib/errors.js";
import { authMiddleware } from "../lib/middleware.js";
import type { AppEnv } from "../types.js";

const auth = new Hono<AppEnv>();

auth.post("/v1/auth/register", async (c) => {
  const body = await c.req.json<{ email?: string }>();

  if (!body.email || typeof body.email !== "string") {
    return c.json(apiError("invalid_request", "Email is required."), 400);
  }

  const email = body.email.toLowerCase().trim();

  // Generate API key
  const rawKey = `sk_live_${randomBytes(16).toString("hex")}`;
  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  const prefix = rawKey.slice(0, 12);

  try {
    // Create user, wallet, and API key
    const [user] = await db.insert(users).values({ email }).returning();

    const [wallet] = await db
      .insert(wallets)
      .values({ userId: user.id, balanceCents: 200 })
      .returning();

    await db.insert(apiKeys).values({
      userId: user.id,
      keyHash,
      prefix,
      label: "Default",
    });

    return c.json(
      {
        user: { id: user.id, email: user.email },
        api_key: rawKey,
        wallet: { balance_cents: wallet.balanceCents },
      },
      201
    );
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      err.message.includes("unique") &&
      err.message.includes("email")
    ) {
      return c.json(
        apiError("conflict", "A user with this email already exists."),
        409
      );
    }
    throw err;
  }
});

auth.post("/v1/auth/keys", authMiddleware, async (c) => {
  const user = c.get("user");
  const body = await c.req
    .json<{ label?: string }>()
    .catch(() => ({ label: undefined }));

  const rawKey = `sk_live_${randomBytes(16).toString("hex")}`;
  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  const prefix = rawKey.slice(0, 12);

  await db.insert(apiKeys).values({
    userId: user.id,
    keyHash,
    prefix,
    label: body.label ?? null,
  });

  return c.json({ api_key: rawKey, prefix }, 201);
});

export { auth };
