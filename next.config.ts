import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    const noReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
    return [
      { source: "/verify-email", headers: noReferrer },
      { source: "/reset-password", headers: noReferrer },
      { source: "/invitations/accept", headers: noReferrer },
    ];
  },
  output: "standalone",
  // The only raster is the local logo. Skipping the optimizer avoids sharp in the Railway image.
  images: { unoptimized: true },
  agentRules: false,
  // The access token lives in the browser tab. Cache Components would treat the
  // shell as a cached server tree and fight that client-only session.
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
