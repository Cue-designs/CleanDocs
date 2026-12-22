import { createHmac } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { deleteSessionCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";

/*
 * Better Auth's two-factor plugin only challenges email/password sign-ins.
 * This plugin applies the same challenge to OAuth (Google) sign-ins: when a
 * user with 2FA enabled finishes the OAuth callback on an untrusted device,
 * the new session is discarded and the browser is sent to /two-factor with
 * the same signed `two_factor` cookie and verification records the official
 * plugin uses, so its /two-factor/verify-* endpoints complete the sign-in.
 *
 * The cookie names and record formats mirror better-auth's two-factor plugin
 * (dist/plugins/two-factor/index.mjs). Re-check them when upgrading.
 */

const TWO_FACTOR_COOKIE_NAME = "two_factor";
const TRUST_DEVICE_COOKIE_NAME = "trust_device";
const TRUST_DEVICE_MAX_AGE = 30 * 24 * 60 * 60;
const CHALLENGE_MAX_AGE = 10 * 60;

/** Same as better-auth's createHMAC("SHA-256", "base64urlnopad").sign(). */
function sign(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

interface Options {
  /** Public app origin, used to build the /two-factor URL. */
  appUrl: string;
}

export function socialTwoFactor({ appUrl }: Options) {
  return {
    id: "social-two-factor",
    hooks: {
      after: [
        {
          matcher: (context) => context.path === "/callback/:id",
          handler: createAuthMiddleware(async (ctx) => {
            const created = ctx.context.newSession;
            const user = created?.user as
              | { id: string; twoFactorEnabled?: boolean | null }
              | undefined;
            if (!created || !user?.twoFactorEnabled) return;

            const secret = ctx.context.secret;

            // A valid "trust this device" cookie skips the challenge, exactly
            // like the email/password flow.
            const trustCookie = ctx.context.createAuthCookie(
              TRUST_DEVICE_COOKIE_NAME,
              { maxAge: TRUST_DEVICE_MAX_AGE },
            );
            const trusted = await ctx.getSignedCookie(trustCookie.name, secret);
            if (trusted) {
              const [token, identifier] = trusted.split("!");
              if (
                token &&
                identifier &&
                token === sign(secret, `${user.id}!${identifier}`)
              ) {
                const record =
                  await ctx.context.internalAdapter.findVerificationValue(
                    identifier,
                  );
                if (
                  record &&
                  record.value === user.id &&
                  new Date(record.expiresAt).getTime() > Date.now()
                ) {
                  return;
                }
              }
            }

            // Undo the session the OAuth callback just created.
            deleteSessionCookie(ctx, true);
            await ctx.context.internalAdapter.deleteSession(
              created.session.token,
            );
            ctx.context.setNewSession(null);

            // Start a challenge the official verify endpoints understand.
            const identifier = `2fa-${generateRandomString(20)}`;
            const expiresAt = new Date(Date.now() + CHALLENGE_MAX_AGE * 1000);
            await ctx.context.internalAdapter.createVerificationValue({
              value: user.id,
              identifier,
              expiresAt,
            });
            await ctx.context.internalAdapter.createVerificationValue({
              value: "0",
              identifier: `2fa-attempts-${identifier}`,
              expiresAt,
            });
            const challengeCookie = ctx.context.createAuthCookie(
              TWO_FACTOR_COOKIE_NAME,
              { maxAge: CHALLENGE_MAX_AGE },
            );
            await ctx.setSignedCookie(
              challengeCookie.name,
              identifier,
              secret,
              challengeCookie.attributes,
            );

            // Keep the page the user was heading to, if it is on this site.
            const headers = (
              ctx.context as { responseHeaders?: Headers }
            ).responseHeaders;
            let next = "/workspace";
            const location = headers?.get("location");
            if (location) {
              const target = new URL(location, appUrl);
              if (target.origin === new URL(appUrl).origin) {
                next = `${target.pathname}${target.search}`;
              }
            }
            throw ctx.redirect(
              `${appUrl}/two-factor?redirect=${encodeURIComponent(next)}`,
            );
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
