// This file configures Vitest as native ESM and resolves the application's @/ imports.
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// This config mirrors the TypeScript source alias for tests.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["tests/**/*.test.ts"] },
});
