import { Resend } from "resend";
import { env } from "../env.js";
import { log } from "../log.js";
import type { EmailContent } from "./templates.js";

let client: Resend | undefined;

/**
 * Sends one email through Resend. Without RESEND_API_KEY in development the
 * message is logged instead, so sign-up and reset flows can be tested
 * locally; in production a missing key is an error.
 */
export async function sendEmail(to: string, content: EmailContent) {
  const { email, isProduction } = env();

  if (!email.resendApiKey) {
    if (isProduction) {
      throw new Error("RESEND_API_KEY is not set; cannot send email.");
    }
    log.info("email (dev, not sent)", {
      to,
      subject: content.subject,
      text: content.text,
    });
    return;
  }

  client ??= new Resend(email.resendApiKey);
  const { error } = await client.emails.send({
    from: email.from,
    to,
    subject: content.subject,
    html: content.html,
    text: content.text,
  });
  if (error) {
    throw new Error(`Resend rejected the email: ${error.message}`);
  }
  log.info("email sent", { subject: content.subject });
}
