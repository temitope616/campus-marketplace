/**
 * The application's database handle. SERVER ONLY.
 *
 * Without Supabase-style Row Level Security, authorisation lives in our
 * server-side data access layer (src/features/<domain>/…): every query that
 * touches user data is scoped by the signed-in user's id or checks their role.
 * `server-only` makes the build fail if this module is ever imported by
 * browser code, so the database credentials can never leak to the client.
 */
import "server-only";
import { createDb, type Database } from "./client";

const globalForDb = globalThis as unknown as { __campuscycleDb?: Database };

function getDb(): Database {
  if (!globalForDb.__campuscycleDb) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and add your Neon connection string.");
    }
    // Reuse one connection pool per server instance (and across hot reloads in dev).
    globalForDb.__campuscycleDb = createDb(url).db;
  }
  return globalForDb.__campuscycleDb;
}

/** Lazily connected so builds succeed without database credentials. */
export const db = new Proxy({} as Database, {
  get(_target, property, receiver) {
    return Reflect.get(getDb(), property, receiver);
  },
});

export * as schema from "./schema";
