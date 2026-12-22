/**
 * Local API server for development (Vite proxies /api here).
 * Usage: npm run dev
 */
import { serve } from "@hono/node-server";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env file: rely on the shell environment.
}

const { app } = await import("./app.js");
const port = Number(process.env.API_PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});
