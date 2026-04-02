import { Hono } from "hono";
import Stripe from "stripe";
import { eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { wallets, walletTransactions } from "../db/schema.js";
import { apiError } from "../lib/errors.js";
import { authMiddleware } from "../lib/middleware.js";
import type { AppEnv } from "../types.js";

const wallet = new Hono<AppEnv>();

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is required");
  return new Stripe(key);
}

wallet.get("/v1/wallet", authMiddleware, async (c) => {
  const user = c.get("user");

  const [w] = await db
    .select()
    .from(wallets)
    .where(eq(wallets.userId, user.id))
    .limit(1);

  if (!w) {
    return c.json(apiError("not_found", "Wallet not found."), 404);
  }

  return c.json({
    balance_cents: w.balanceCents,
    currency: w.currency,
    updated_at: w.updatedAt,
  });
});

wallet.post("/v1/wallet/topup", authMiddleware, async (c) => {
  const user = c.get("user");
  const body = await c.req.json<{ amount_cents?: number }>();

  if (!body.amount_cents || body.amount_cents < 500) {
    return c.json(
      apiError("invalid_request", "Minimum top-up is 500 cents (€5.00)."),
      400
    );
  }

  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "eur",
          unit_amount: body.amount_cents,
          product_data: { name: "Wallet Top-Up" },
        },
        quantity: 1,
      },
    ],
    metadata: { user_id: user.id },
    success_url: process.env.STRIPE_SUCCESS_URL ?? "https://example.com/success",
    cancel_url: process.env.STRIPE_CANCEL_URL ?? "https://example.com/cancel",
  });

  return c.json({ checkout_url: session.url });
});

wallet.post("/v1/wallet/webhook", async (c) => {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return c.json(apiError("server_error", "Webhook not configured."), 500);
  }

  const signature = c.req.header("stripe-signature");
  if (!signature) {
    return c.json(apiError("invalid_request", "Missing Stripe signature."), 400);
  }

  const rawBody = await c.req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return c.json(apiError("invalid_request", "Invalid webhook signature."), 400);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const userId = session.metadata?.user_id;
    const amountCents = session.amount_total;

    if (!userId || !amountCents) {
      return c.json({ received: true });
    }

    const idempotencyKey = session.id;

    // Credit wallet in a transaction
    try {
      await db.transaction(async (tx) => {
        // Check idempotency
        const existing = await tx
          .select()
          .from(walletTransactions)
          .where(eq(walletTransactions.idempotencyKey, idempotencyKey))
          .limit(1);

        if (existing.length > 0) return; // Already processed

        const [w] = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.userId, userId))
          .limit(1);

        if (!w) return;

        await tx
          .update(wallets)
          .set({
            balanceCents: sql`${wallets.balanceCents} + ${amountCents}`,
            updatedAt: new Date(),
          })
          .where(eq(wallets.id, w.id));

        await tx.insert(walletTransactions).values({
          walletId: w.id,
          amountCents,
          type: "topup",
          description: `Stripe top-up of ${amountCents} cents`,
          stripeSessionId: session.id,
          idempotencyKey,
        });
      });
    } catch (err) {
      console.error("Webhook processing error:", err);
      return c.json(apiError("server_error", "Failed to process webhook."), 500);
    }
  }

  return c.json({ received: true });
});

export { wallet };
