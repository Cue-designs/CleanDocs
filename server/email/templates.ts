/**
 * Transactional email templates. Each returns a subject plus matching HTML
 * and plain-text bodies. All user-supplied values are HTML-escaped.
 */

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface LayoutInput {
  preheader: string;
  heading: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footnote?: string;
}

function layout({
  preheader,
  heading,
  paragraphs,
  action,
  footnote,
}: LayoutInput): { html: string; text: string } {
  const body = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3f3f46">${escapeHtml(p)}</p>`,
    )
    .join("");
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#10b981;color:#09090b;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px;font-size:15px">${escapeHtml(action.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#71717a">If the button doesn't work, copy this link into your browser:<br><a href="${escapeHtml(action.url)}" style="color:#047857;word-break:break-all">${escapeHtml(action.url)}</a></p>`
    : "";
  const note = footnote
    ? `<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#71717a">${escapeHtml(footnote)}</p>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head>
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
    <span style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px;border:1px solid #e4e4e7">
          <tr><td>
            <p style="margin:0 0 24px;font-size:16px;font-weight:800;color:#09090b">CleanDocs</p>
            <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#09090b">${escapeHtml(heading)}</h1>
            ${body}${button}${note}
          </td></tr>
        </table>
        <p style="margin:16px 0 0;font-size:12px;color:#a1a1aa">CleanDocs · JSON in, types out, docs ready</p>
      </td></tr>
    </table>
  </body>
</html>`;

  const text = [
    heading,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(action ? [`${action.label}: ${action.url}`, ""] : []),
    ...(footnote ? [footnote, ""] : []),
    "— CleanDocs",
  ].join("\n");

  return { html, text };
}

function greeting(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? `Hi ${trimmed},` : "Hi,";
}

export function verifyEmail(name: string, url: string): EmailContent {
  return {
    subject: "Verify your email for CleanDocs",
    ...layout({
      preheader: "Confirm your email address to finish creating your account.",
      heading: "Confirm your email",
      paragraphs: [
        greeting(name),
        "Thanks for signing up for CleanDocs. Confirm your email address to activate your account.",
      ],
      action: { label: "Verify email", url },
      footnote:
        "This link expires in 24 hours. If you didn't create an account, you can ignore this email.",
    }),
  };
}

export function resetPassword(name: string, url: string): EmailContent {
  return {
    subject: "Reset your CleanDocs password",
    ...layout({
      preheader: "Use this link to choose a new password.",
      heading: "Reset your password",
      paragraphs: [
        greeting(name),
        "We received a request to reset the password for your CleanDocs account.",
      ],
      action: { label: "Choose a new password", url },
      footnote:
        "This link expires in 1 hour. If you didn't ask for a reset, ignore this email and your password stays the same.",
    }),
  };
}

export function welcome(name: string, appUrl: string): EmailContent {
  return {
    subject: "Welcome to CleanDocs",
    ...layout({
      preheader: "Your account is ready.",
      heading: "Welcome to CleanDocs",
      paragraphs: [
        greeting(name),
        "Your account is ready. Paste any API response into the workspace to get TypeScript types and field docs, then save it to come back later or share a read-only link with your team.",
        "On the free plan you can save up to 10 docs of up to 100 KB each.",
      ],
      action: { label: "Open the workspace", url: `${appUrl}/workspace` },
    }),
  };
}

export function passwordChanged(name: string, appUrl: string): EmailContent {
  return {
    subject: "Your CleanDocs password was changed",
    ...layout({
      preheader: "A security notice about your account.",
      heading: "Your password was changed",
      paragraphs: [
        greeting(name),
        `The password for your CleanDocs account was changed on ${new Date().toUTCString()}.`,
        "If this was you, there's nothing else to do.",
        "If it wasn't you, reset your password right away and sign out of other devices from your account settings.",
      ],
      action: { label: "Reset password", url: `${appUrl}/forgot-password` },
    }),
  };
}

export function proActivated(
  name: string,
  interval: "month" | "year" | null,
  appUrl: string,
): EmailContent {
  const billing =
    interval === "year" ? "billed yearly" : interval === "month" ? "billed monthly" : "";
  return {
    subject: "CleanDocs Pro is active",
    ...layout({
      preheader: "Unlimited docs, bigger documents and exports are unlocked.",
      heading: "You're on CleanDocs Pro",
      paragraphs: [
        greeting(name),
        `Thanks for upgrading${billing ? ` (${billing})` : ""}. You now have unlimited saved docs, documents up to 1 MB, and Markdown and file exports.`,
        "Stripe sends your payment receipts. You can change or cancel your plan any time from your account.",
      ],
      action: { label: "Go to your account", url: `${appUrl}/account` },
    }),
  };
}

export function proCancelled(
  name: string,
  endsAt: Date | null,
  appUrl: string,
): EmailContent {
  const when = endsAt
    ? `Pro stays active until ${endsAt.toUTCString().replace(/ \d\d:\d\d:\d\d GMT$/, "")}. After that`
    : "From now on";
  return {
    subject: "Your CleanDocs Pro plan was cancelled",
    ...layout({
      preheader: "Your saved docs are safe.",
      heading: "Your Pro plan was cancelled",
      paragraphs: [
        greeting(name),
        `${when}, your account moves to the free plan. Nothing is deleted: docs beyond the free limit of 10 become read-only until you upgrade again or delete some.`,
      ],
      action: { label: "Manage your plan", url: `${appUrl}/account` },
    }),
  };
}

export function confirmDeleteAccount(name: string, url: string): EmailContent {
  return {
    subject: "Confirm deleting your CleanDocs account",
    ...layout({
      preheader: "This permanently deletes your account and saved docs.",
      heading: "Confirm account deletion",
      paragraphs: [
        greeting(name),
        "You asked to delete your CleanDocs account. This permanently deletes your profile, saved docs and share links, and cancels any Pro subscription.",
        "Open the link in the same browser where you're signed in.",
      ],
      action: { label: "Delete my account", url },
      footnote:
        "This link expires in 24 hours. If you didn't ask for this, ignore this email and nothing will change.",
    }),
  };
}

export function accountDeleted(name: string): EmailContent {
  return {
    subject: "Your CleanDocs account was deleted",
    ...layout({
      preheader: "Your account and data have been removed.",
      heading: "Your account was deleted",
      paragraphs: [
        greeting(name),
        "Your CleanDocs account, saved docs and share links have been permanently deleted, and any subscription was cancelled.",
        "Thanks for trying CleanDocs. You're welcome back any time.",
      ],
    }),
  };
}
