import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
    // The API suite boots an in-memory Postgres (PGlite) once per file.
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
