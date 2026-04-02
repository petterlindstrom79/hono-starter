import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

let _db: ReturnType<typeof drizzle<typeof schema>> | undefined;

export function getConnectionString() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL environment variable is required");
  return url;
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_, prop) {
    if (!_db) {
      const client = postgres(getConnectionString(), {
        max: 10,
        idle_timeout: 20,
      });
      _db = drizzle(client, { schema });
    }
    return (_db as unknown as Record<string | symbol, unknown>)[prop];
  },
});
