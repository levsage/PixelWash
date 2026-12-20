import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

let instance: NodePgDatabase | undefined;

/**
 * Returns the shared Drizzle client, creating the pool on first use.
 * Lazy so the app builds and runs without DATABASE_URL configured;
 * callers surface a clear error when the database is unavailable.
 */
export function getDb(): NodePgDatabase {
  if (!instance) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required");
    }
    const pool =
      globalForDb.__arenaNextJsPostgresqlPool ??
      new Pool({ connectionString: databaseUrl });
    if (process.env.NODE_ENV !== "production") {
      globalForDb.__arenaNextJsPostgresqlPool = pool;
    }
    instance = drizzle(pool);
  }
  return instance;
}
