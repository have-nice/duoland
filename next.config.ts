import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow the hosted dev preview to load Next.js dev resources (HMR/client
  // chunks). This only affects `next dev`; authentication is untouched.
  allowedDevOrigins: ["*.freebuff.site", "*.agent37.app"],
  // The hosted dev preview terminates TLS in front of `next dev`, so the
  // request's Origin (public preview host) differs from x-forwarded-host.
  // Without this, every Server Action POST is rejected as an invalid request.
  // Development only: production keeps the strict same-origin check.
  experimental:
    process.env.NODE_ENV === "development"
      ? { serverActions: { allowedOrigins: ["*.freebuff.site", "*.agent37.app"] } }
      : {},
  // Tailwind CSS v4 is compiled by Turbopack in this setup.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
};

export default nextConfig;
