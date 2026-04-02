import { Hono } from "hono";
import { eq, and, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { bookmarks, wallets, walletTransactions } from "../db/schema.js";
import { apiError } from "../lib/errors.js";
import { authMiddleware } from "../lib/middleware.js";
import { rateLimitByKey } from "../lib/rate-limit.js";
import type { AppEnv } from "../types.js";

const bookmarksRouter = new Hono<AppEnv>();

// All routes require auth + rate limiting (10 req/sec)
bookmarksRouter.use("/v1/bookmarks/*", authMiddleware, rateLimitByKey(10, 1000));
bookmarksRouter.use("/v1/bookmarks", authMiddleware, rateLimitByKey(10, 1000));

async function debitWallet(userId: string): Promise<boolean> {
  return await db.transaction(async (tx) => {
    const [w] = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.userId, userId))
      .limit(1);

    if (!w || w.balanceCents < 1) return false;

    await tx
      .update(wallets)
      .set({
        balanceCents: sql`${wallets.balanceCents} - 1`,
        updatedAt: new Date(),
      })
      .where(eq(wallets.id, w.id));

    await tx.insert(walletTransactions).values({
      walletId: w.id,
      amountCents: -1,
      type: "usage",
      description: "API usage — bookmark mutation",
    });

    return true;
  });
}

bookmarksRouter.get("/v1/bookmarks", async (c) => {
  const user = c.get("user");

  const result = await db
    .select()
    .from(bookmarks)
    .where(eq(bookmarks.userId, user.id))
    .limit(100);

  return c.json({ bookmarks: result });
});

bookmarksRouter.post("/v1/bookmarks", async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ url?: string; title?: string; notes?: string }>();

  if (!body.url) {
    return c.json(apiError("invalid_request", "URL is required."), 400);
  }

  const charged = await debitWallet(user.id);
  if (!charged) {
    return c.json(
      apiError("insufficient_funds", "Insufficient wallet balance. Please top up."),
      402
    );
  }

  const [bookmark] = await db
    .insert(bookmarks)
    .values({
      userId: user.id,
      url: body.url,
      title: body.title ?? null,
      notes: body.notes ?? null,
    })
    .returning();

  return c.json({ bookmark }, 201);
});

bookmarksRouter.put("/v1/bookmarks/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const body = await c.req.json<{ url?: string; title?: string; notes?: string }>();

  const [existing] = await db
    .select()
    .from(bookmarks)
    .where(and(eq(bookmarks.id, id), eq(bookmarks.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json(apiError("not_found", "Bookmark not found."), 404);
  }

  const charged = await debitWallet(user.id);
  if (!charged) {
    return c.json(
      apiError("insufficient_funds", "Insufficient wallet balance. Please top up."),
      402
    );
  }

  const [updated] = await db
    .update(bookmarks)
    .set({
      ...(body.url !== undefined && { url: body.url }),
      ...(body.title !== undefined && { title: body.title }),
      ...(body.notes !== undefined && { notes: body.notes }),
      updatedAt: new Date(),
    })
    .where(eq(bookmarks.id, id))
    .returning();

  return c.json({ bookmark: updated });
});

bookmarksRouter.delete("/v1/bookmarks/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const [existing] = await db
    .select()
    .from(bookmarks)
    .where(and(eq(bookmarks.id, id), eq(bookmarks.userId, user.id)))
    .limit(1);

  if (!existing) {
    return c.json(apiError("not_found", "Bookmark not found."), 404);
  }

  const charged = await debitWallet(user.id);
  if (!charged) {
    return c.json(
      apiError("insufficient_funds", "Insufficient wallet balance. Please top up."),
      402
    );
  }

  await db.delete(bookmarks).where(eq(bookmarks.id, id));

  return c.json({ deleted: true });
});

export { bookmarksRouter };
