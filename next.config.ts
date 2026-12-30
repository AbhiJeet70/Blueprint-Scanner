import type { NextConfig } from "next";

const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
  serverExternalPackages: ["@huggingface/transformers"],
  // Only the finished data files are needed where the app runs.
  outputFileTracingExcludes: { "/*": ["data-raw/**", "tests/**", "scripts/**", "public/**", "README.md"] },
  outputFileTracingIncludes: { "/api/ask": ["data/manuals.json"] },
  headers: async () => [{ source: "/(.*)", headers }],
};
export default config;
