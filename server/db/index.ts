import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { env, requireEnv } from "../env.js";
import * as schema from "./schema.js";

export type Database = NeonHttpDatabase<typeof schema>;

let instance: Database | undefined;

/**
 * Returns the shared Drizzle client. Neon's HTTP driver keeps no open
 * connections, which suits serverless functions; the client is created on
 * first use so the app can boot (and serve /api/config) before a database
 * is connected.
 */
export function db(): Database {
  if (!instance) {
    const url = requireEnv(env().databaseUrl, "DATABASE_URL");
    instance = drizzle({ client: neon(url), schema });
  }
  return instance;
}

/** Test hook: use another Drizzle Postgres client (e.g. in-memory PGlite). */
export function setDatabaseForTests(database: unknown) {
  instance = database as Database;
}

export { schema };
