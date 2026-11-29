import type { NextConfig } from "next";

// Version info baked in at build time (Vercel provides the git details), shown in Settings.
const version = {
  NEXT_PUBLIC_APP_VERSION: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7),
  NEXT_PUBLIC_APP_CHANGE: (process.env.VERCEL_GIT_COMMIT_MESSAGE ?? "local build").split("\n")[0].slice(0, 100),
  NEXT_PUBLIC_APP_BUILT_AT: new Date().toISOString(),
};

const nextConfig: NextConfig = {
  env: version,
  cacheComponents: true,
  partialPrefetching: true,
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
