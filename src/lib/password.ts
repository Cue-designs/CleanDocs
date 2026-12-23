export interface Strength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  color: string;
}

const COMMON = new Set([
  "password",
  "password1",
  "12345678",
  "123456789",
  "qwertyui",
  "qwerty123",
  "iloveyou",
  "11111111",
  "abc12345",
  "letmein1",
]);

/**
 * A rough, length-first strength estimate for the sign-up hint. The server
 * enforces only the 8–128 length rule; this is guidance, not a gate.
 */
export function passwordStrength(password: string): Strength {
  if (password.length < 8) {
    return { score: password ? 1 : 0, label: "Too short", color: "bg-red-500" };
  }
  if (COMMON.has(password.toLowerCase()) || /^(.)\1+$/.test(password)) {
    return { score: 1, label: "Too common", color: "bg-red-500" };
  }
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) =>
    re.test(password),
  ).length;
  let score = password.length >= 16 ? 3 : password.length >= 12 ? 2 : 1;
  if (classes >= 3) score += 1;
  if (score >= 4) return { score: 4, label: "Strong", color: "bg-emerald-500" };
  if (score === 3) return { score: 3, label: "Good", color: "bg-emerald-500" };
  if (score === 2) return { score: 2, label: "Fair", color: "bg-amber-500" };
  return { score: 1, label: "Weak — try a longer phrase", color: "bg-amber-500" };
}
