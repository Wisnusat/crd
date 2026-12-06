import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen is per-user and session-dependent, so cacheComponents /
  // partialPrefetching from the scaffold are off (T04 decision).
  experimental: {
    // Enables forbidden() for 403 responses (AC-02).
    authInterrupts: true,
    serverActions: {
      // T09: one evidence file (max 5 MB) per upload plus form overhead.
      // The upload action and service still enforce the 5 MB file limit.
      bodySizeLimit: "6mb",
    },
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
