import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@valoraiplus/core": fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url)),
      "@valoraiplus/data": fileURLToPath(new URL("./packages/data/index.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    pool: "forks",
    fileParallelism: false,
  },
});
