import { waitUntil } from "@vercel/functions";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { runInBackground } from "../background.js";
import { cancelSubscriptionNow } from "../billing/subscriptions.js";
import { isBillingEnabled } from "../billing/stripe.js";
import { db, schema } from "../db/index.js";
import { sendEmail } from "../email/send.js";
import * as templates from "../email/templates.js";
import { env, requireEnv } from "../env.js";
import { socialTwoFactor } from "./social-two-factor.js";

export const BANNED_MESSAGE =
  "This account has been suspended. Contact support if you think this is a mistake.";

const DAY = 60 * 60 * 24;

function createAuth() {
  const config = env();
  const { appUrl } = config;

  return betterAuth({
    appName: "CleanDocs",
    baseURL: appUrl,
    basePath: "/api/auth",
    secret: requireEnv(config.authSecret, "BETTER_AUTH_SECRET"),
    trustedOrigins: [appUrl],
    database: drizzleAdapter(db(), {
      provider: "pg",
      schema: schema.authSchema,
    }),

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(user.email, templates.resetPassword(user.name, url));
      },
      onPasswordReset: async ({ user }) => {
        runInBackground(
          "password changed email",
          sendEmail(user.email, templates.passwordChanged(user.name, appUrl)),
        );
      },
    },

    emailVerification: {
      sendOnSignUp: true,
      // Resend the link when an unverified user tries to sign in.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: DAY,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(user.email, templates.verifyEmail(user.name, url));
      },
      afterEmailVerification: async (user) => {
        runInBackground(
          "welcome email",
          sendEmail(user.email, templates.welcome(user.name, appUrl)),
        );
      },
    },

    socialProviders: config.google
      ? {
          google: {
            clientId: config.google.clientId,
            clientSecret: config.google.clientSecret,
            prompt: "select_account",
          },
        }
      : {},

    account: {
      accountLinking: {
        enabled: true,
        // Google verifies email ownership, so a Google sign-in joins an
        // existing (verified) account with the same email.
        trustedProviders: ["google"],
      },
    },

    user: {
      additionalFields: {
        banned: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
        banReason: { type: "string", required: false, input: false },
      },
      deleteUser: {
        enabled: true,
        deleteTokenExpiresIn: DAY,
        sendDeleteAccountVerification: async ({ user, url }) => {
          await sendEmail(
            user.email,
            templates.confirmDeleteAccount(user.name, url),
          );
        },
        beforeDelete: async (user) => {
          if (isBillingEnabled()) await cancelSubscriptionNow(user.id);
        },
        afterDelete: async (user) => {
          runInBackground(
            "account deleted email",
            sendEmail(user.email, templates.accountDeleted(user.name)),
          );
        },
      },
    },

    session: {
      expiresIn: 7 * DAY,
      updateAge: DAY,
    },

    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
        "/delete-user": { window: 60, max: 3 },
      },
    },

    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            // Google sign-ups arrive already verified; email sign-ups get
            // their welcome email after verification instead.
            if (user.emailVerified) {
              runInBackground(
                "welcome email",
                sendEmail(user.email, templates.welcome(user.name, appUrl)),
              );
            }
          },
        },
      },
      session: {
        create: {
          before: async (session, ctx) => {
            const owner = await ctx?.context.internalAdapter.findUserById(
              session.userId,
            );
            if (owner && (owner as { banned?: boolean | null }).banned) {
              throw new APIError("FORBIDDEN", {
                message: BANNED_MESSAGE,
                code: "BANNED_USER",
              });
            }
          },
        },
      },
    },

    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/change-password") return;
        if (ctx.context.returned instanceof APIError) return;
        const user = ctx.context.session?.user;
        if (user) {
          runInBackground(
            "password changed email",
            sendEmail(user.email, templates.passwordChanged(user.name, appUrl)),
          );
        }
      }),
    },

    onAPIError: {
      // OAuth errors (e.g. a banned account) land on the sign-in page.
      errorURL: `${appUrl}/signin`,
    },

    advanced: {
      ipAddress: { ipAddressHeaders: ["x-real-ip", "x-forwarded-for"] },
      backgroundTasks: { handler: waitUntil },
    },

    plugins: [
      twoFactor({
        issuer: "CleanDocs",
        // Google-only users have no password; they confirm with their
        // session instead.
        allowPasswordless: true,
        trustDeviceMaxAge: 30 * DAY,
      }),
      socialTwoFactor({ appUrl }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | undefined;

/** Lazily builds the Better Auth instance on first request. */
export function auth(): Auth {
  instance ??= createAuth();
  return instance;
}

export type SessionData = NonNullable<
  Awaited<ReturnType<Auth["api"]["getSession"]>>
>;
