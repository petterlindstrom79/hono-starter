import type { users } from "./db/schema.js";

export type User = typeof users.$inferSelect;

export type AppEnv = {
  Variables: {
    user: User;
  };
};
