import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Vite 8 reads the "@/*" alias from tsconfig.json.
    tsconfigPaths: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Test files share one Postgres cluster and the cluster-wide branchx_app
    // role; running them one at a time avoids concurrent ALTER ROLE errors.
    fileParallelism: false,
  },
});
