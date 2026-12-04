/**
 * Creates a Drizzle client. Shared by the app (src/db/index.ts) and scripts (seed).
 * Uses postgres.js over TCP. `prepare: false` keeps it compatible with Neon's
 * connection pooler (PgBouncer in transaction mode).
 */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

export function createDb(url: string, options: { max?: number } = {}) {
  const client = postgres(url, { prepare: false, max: options.max ?? 5 });
  return { db: drizzle(client, { schema, casing: "snake_case" }), client };
}

export type Database = ReturnType<typeof createDb>["db"];
