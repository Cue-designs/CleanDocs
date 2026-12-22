import { inferAdditionalFields, twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const RETURN_KEY = "cleandocs:return-to";

/** Remembers where to go after a sign-in that needs a 2FA step. */
export function rememberReturnTo(path: string) {
  sessionStorage.setItem(RETURN_KEY, path);
}

export function takeReturnTo(): string | null {
  const value = sessionStorage.getItem(RETURN_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  return value;
}

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [
    twoFactorClient({
      onTwoFactorRedirect() {
        const next = sessionStorage.getItem(RETURN_KEY) ?? "/workspace";
        window.location.assign(`/two-factor?redirect=${encodeURIComponent(next)}`);
      },
    }),
    inferAdditionalFields({
      user: {
        banned: { type: "boolean", required: false },
        banReason: { type: "string", required: false },
      },
    }),
  ],
});

export const { useSession, signOut } = authClient;

/** Only allows same-site paths as post-login redirects. */
export function safeRedirect(value: string | null | undefined, fallback = "/workspace"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  return value;
}

/** Friendly text for Better Auth error codes. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match.";
    case "EMAIL_NOT_VERIFIED":
      return "Verify your email first. We've sent you a new verification link.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Try signing in.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 8 characters.";
    case "PASSWORD_TOO_LONG":
      return "Use at most 128 characters.";
    case "INVALID_TOKEN":
    case "INVALID_TWO_FACTOR_CODE":
    case "INVALID_CODE":
      return "That code isn't right. Try again.";
    case "BANNED_USER":
      return "This account has been suspended. Contact support if you think this is a mistake.";
  }
  if (error?.status === 429) return "Too many attempts. Wait a minute and try again.";
  return error?.message || "Something went wrong. Please try again.";
}

/** Messages for ?error= codes that Better Auth adds to redirect URLs. */
export function redirectErrorMessage(code: string | null): string | null {
  if (!code) return null;
  switch (code.toLowerCase()) {
    case "banned_user":
      return authErrorMessage({ code: "BANNED_USER" });
    case "invalid_token":
    case "token_expired":
      return "That link is invalid or has expired. Request a new one.";
    case "account_not_linked":
      return "This Google account can't be linked automatically. Sign in with your password first, then link Google from Account settings.";
    case "access_denied":
      return "Google sign-in was cancelled.";
    case "email_not_verified":
      return authErrorMessage({ code: "EMAIL_NOT_VERIFIED" });
    default:
      return "Sign-in failed. Please try again.";
  }
}
