import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { bodyLimit } from "hono/body-limit";
import { apiError } from "./lib/errors.js";
import { health } from "./routes/health.js";
import { auth } from "./routes/auth.js";
import { wallet } from "./routes/wallet.js";
import { bookmarksRouter } from "./routes/bookmarks.js";
import type { AppEnv } from "./types.js";

const app = new Hono<AppEnv>();

// Global middleware
app.use("*", cors());
app.use("*", logger());
app.use("*", bodyLimit({ maxSize: 1024 * 1024 })); // 1MB

// Routes
app.route("/", health);
app.route("/", auth);
app.route("/", wallet);
app.route("/", bookmarksRouter);

// Global error handler
app.onError((err, c) => {
  console.error("Unhandled error:", err);
  return c.json(
    apiError("server_error", "An unexpected error occurred."),
    500
  );
});

// 404 handler
app.notFound((c) => {
  return c.json(apiError("not_found", "Route not found."), 404);
});

export { app };
