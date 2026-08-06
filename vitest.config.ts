import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Golden-set makes real Claude + embedding API calls per case — run
    // separately via `npm run test:golden-set` (vitest.golden-set.config.ts),
    // not on every default test run.
    exclude: ["**/node_modules/**", "**/golden-set/**"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
