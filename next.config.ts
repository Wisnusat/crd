import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen is per-user and session-dependent, so cacheComponents /
  // partialPrefetching from the scaffold are off (T04 decision).
  experimental: {
    // Enables forbidden() for 403 responses (AC-02).
    authInterrupts: true,
  },
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
