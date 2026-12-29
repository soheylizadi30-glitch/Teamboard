import type { NextConfig } from "next";

// The NestJS API. Every API route lives under /api on both sides.
const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  /* config options here */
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

  // The browser only talks to this origin: /api/* is proxied to NestJS.
  // That keeps the httpOnly refresh cookie (Path=/api/auth) first-party,
  // also in production where the web app and the API are on different domains.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
