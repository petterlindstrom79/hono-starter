import { createMiddleware } from "hono/factory";
import { apiError } from "./errors.js";
import type { AppEnv } from "../types.js";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export function rateLimitByKey(maxRequests: number, windowMs: number) {
  const store = new Map<string, RateLimitEntry>();

  // Cleanup expired entries every 60 seconds
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }, 60_000);
  cleanup.unref();

  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get("user");
    const key = user.id;
    const now = Date.now();

    let entry = store.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }

    entry.count++;

    if (entry.count > maxRequests) {
      return c.json(
        apiError("rate_limit_exceeded", "Too many requests. Please slow down."),
        429
      );
    }

    await next();
  });
}
