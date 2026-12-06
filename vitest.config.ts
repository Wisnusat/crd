import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Vite 8 reads the "@/*" alias from tsconfig.json.
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
