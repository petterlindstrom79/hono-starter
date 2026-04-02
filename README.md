# Hono Starter

A production-ready Hono API starter kit with API key authentication, wallet-based billing (Stripe), per-key rate limiting, and one-command deployment to Railway. Skip the boilerplate and start shipping your API product in minutes.

## Tech Stack

- **[Hono](https://hono.dev)** — Ultrafast web framework running on Node.js
- **[Drizzle ORM](https://orm.drizzle.team)** — Type-safe SQL with zero overhead
- **[PostgreSQL](https://www.postgresql.org)** — Database (via postgres.js driver)
- **[Stripe](https://stripe.com)** — Payment processing for wallet top-ups
- **TypeScript** — End-to-end type safety
- **[Railway](https://railway.app)** — One-click deployment

## Quick Start

```bash
# Clone the repository
git clone https://github.com/petterlindstrom79/hono-starter.git
cd hono-starter

# Install dependencies
pnpm install

# Set up environment variables
cp .env.example .env
# Edit .env with your actual values

# Run database migrations
pnpm db:migrate

# Start the dev server
pnpm dev
```

The API will be running at `http://localhost:3000`.

## Project Structure

```
src/
  index.ts              — Entry point: starts the HTTP server
  app.ts                — Hono app setup, middleware, route mounting
  types.ts              — Shared TypeScript types (AppEnv, User)
  db/
    index.ts            — Database connection (postgres.js + Drizzle)
    schema.ts           — Drizzle schema: users, api_keys, wallets, bookmarks
  lib/
    middleware.ts       — API key authentication middleware
    rate-limit.ts       — In-memory per-key rate limiter
    errors.ts           — Consistent API error response helper
  routes/
    auth.ts             — POST /v1/auth/register, POST /v1/auth/keys
    health.ts           — GET /health
    wallet.ts           — GET /v1/wallet, POST /v1/wallet/topup, webhook
    bookmarks.ts        — CRUD example: /v1/bookmarks
drizzle/                — Auto-generated migration SQL files
drizzle.config.ts       — Drizzle Kit configuration
Dockerfile              — Multi-stage production Docker build
railway.toml            — Railway deployment config
```

## How Auth Works

This starter uses **API key authentication** — no sessions, no cookies, no JWTs.

1. **Register** — `POST /v1/auth/register` with `{ "email": "you@example.com" }`
2. You receive an API key like `sk_live_a1b2c3d4e5f6...` — **save it, it's shown only once**
3. The key is SHA-256 hashed before storage — the raw key is never persisted
4. **Use it** — pass `Authorization: Bearer sk_live_...` on every request
5. **Create more keys** — `POST /v1/auth/keys` (authenticated) to generate additional keys

```bash
# Register
curl -X POST http://localhost:3000/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "dev@example.com"}'

# Use the API key
curl http://localhost:3000/v1/bookmarks \
  -H "Authorization: Bearer sk_live_your_key_here"
```

## How Billing Works

The starter includes a **prepaid wallet model** powered by Stripe:

1. **Trial credit** — New users get 200 cents (€2.00) to start
2. **Top up** — `POST /v1/wallet/topup` creates a Stripe Checkout session; the user pays in their browser
3. **Webhook** — Stripe calls `POST /v1/wallet/webhook` on successful payment, crediting the wallet
4. **Usage charges** — Each bookmark mutation debits 1 cent from the wallet
5. **Insufficient funds** — Returns `402 Payment Required` when the balance is too low

The wallet uses idempotency keys (Stripe session IDs) to prevent double-crediting, and all balance changes run inside database transactions.

## Adding New Routes

1. Create a new file in `src/routes/`, e.g. `src/routes/posts.ts`:

```typescript
import { Hono } from "hono";
import { authMiddleware } from "../lib/middleware.js";
import type { AppEnv } from "../types.js";

const posts = new Hono<AppEnv>();

posts.get("/v1/posts", authMiddleware, async (c) => {
  const user = c.get("user");
  // Your logic here
  return c.json({ posts: [] });
});

export { posts };
```

2. Add the table to `src/db/schema.ts`
3. Mount the route in `src/app.ts`:

```typescript
import { posts } from "./routes/posts.js";
app.route("/", posts);
```

4. Generate and run the migration:

```bash
pnpm db:generate
pnpm db:migrate
```

## Deployment

### Railway

1. Create a new project on [Railway](https://railway.app)
2. Add a **PostgreSQL** service
3. Connect your GitHub repository
4. Set environment variables in the Railway dashboard:
   - `DATABASE_URL` — provided automatically by Railway's PostgreSQL service
   - `STRIPE_SECRET_KEY` — from your Stripe dashboard
   - `STRIPE_WEBHOOK_SECRET` — from Stripe webhook settings
5. Deploy — Railway will use the `Dockerfile` automatically
6. Set up the Stripe webhook to point to `https://your-app.railway.app/v1/wallet/webhook`

The `railway.toml` configures health checks on `/health` and automatic restarts on failure.

## Environment Variables

| Variable | Description | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Yes |
| `STRIPE_SECRET_KEY` | Stripe secret API key | Yes |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret | Yes |
| `PORT` | Server port (default: 3000) | No |

## Scripts

| Script | Description |
|---|---|
| `pnpm dev` | Start dev server with hot reload |
| `pnpm build` | Compile TypeScript |
| `pnpm start` | Run compiled JavaScript |
| `pnpm db:generate` | Generate migration from schema changes |
| `pnpm db:migrate` | Run pending migrations |
| `pnpm db:studio` | Open Drizzle Studio (database GUI) |

## License

MIT — see [LICENSE](LICENSE) for details.
