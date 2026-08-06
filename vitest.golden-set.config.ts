import { defineConfig } from "vitest/config";
import path from "node:path";

// Separate config for the golden-set regression suite (issue #4) — real
// Claude + embedding API calls per case, so it's excluded from the default
// `npm test` run (see vitest.config.ts) and invoked explicitly via
// `npm run test:golden-set`, intended for a pre-deploy/nightly CI job.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/lib/consultas/golden-set/**/*.test.ts"],
    testTimeout: 30_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
