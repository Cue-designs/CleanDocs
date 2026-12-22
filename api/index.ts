/**
 * Vercel Function entry point. vercel.json rewrites every /api/* request
 * here; the Hono app routes on the original path.
 */
import { app } from "../server/app.js";

export default {
  fetch: (request: Request) => app.fetch(request),
};
