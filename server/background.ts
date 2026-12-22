import { waitUntil } from "@vercel/functions";
import { log } from "./log.js";

/**
 * Runs work after the response is sent. On Vercel, `waitUntil` keeps the
 * function alive until the promise settles; on a long-running Node server it
 * simply lets the promise run. Failures are logged, never thrown.
 */
export function runInBackground(label: string, work: Promise<unknown>) {
  waitUntil(
    work.catch((error: unknown) => {
      log.error(`background task failed: ${label}`, error);
    }),
  );
}
