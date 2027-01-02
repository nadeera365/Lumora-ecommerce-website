// This file configures Vitest as native ESM and resolves the application's @/ imports.
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// This config mirrors the TypeScript source alias for tests.
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    projects: [
      // This project keeps backend and API suites in a Node environment.
      { extends: true, test: { name: "backend", environment: "node", include: ["tests/**/*.test.ts"] } },
      // This project gives React component interaction suites a browser-like DOM with headroom for parallel user-event flows.
      { extends: true, test: { name: "ui", environment: "jsdom", testTimeout: 15000, include: ["tests/**/*.ui.test.tsx"], setupFiles: ["./tests/setup-ui.ts"] } },
    ],
  },
});
