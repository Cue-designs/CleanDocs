import { randomUUID } from "node:crypto";

const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Unbiased random base62 string (24 chars ≈ 142 bits). */
export function randomToken(length = 24): string {
  const out: string[] = [];
  const bytes = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      // 248 = 62 * 4: rejecting larger values keeps the distribution uniform.
      if (byte < 248) out.push(ALPHABET[byte % 62]);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

export const SHARE_ID_PATTERN = /^[0-9A-Za-z]{24}$/;

export function newId(): string {
  return randomUUID();
}
