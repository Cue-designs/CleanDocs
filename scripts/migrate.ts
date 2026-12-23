/**
 * Applies the SQL migrations in ./drizzle to DATABASE_URL.
 * Usage: npm run db:migrate
 */
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env file: rely on the shell environment.
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to .env first.");
  process.exit(1);
}

await migrate(drizzle({ client: neon(url) }), {
  migrationsFolder: "./drizzle",
});
console.log("Migrations applied.");
