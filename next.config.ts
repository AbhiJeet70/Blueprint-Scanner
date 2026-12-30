import type { NextConfig } from "next";

const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const searchFiles = [
  "data/manuals.json",
  // The engine for the search model picks its files as it starts, so the build cannot find them.
  "node_modules/onnxruntime-node/package.json",
  "node_modules/onnxruntime-node/dist/**/*.js",
  "node_modules/onnxruntime-common/package.json",
  "node_modules/onnxruntime-common/dist/cjs/**",
  ...["onnxruntime_binding.node", "libonnxruntime.so.1", "*.dll", "*.dylib"].map(
    (file) => `node_modules/onnxruntime-node/bin/napi-v6/${process.platform}/${process.arch}/${file}`,
  ),
];

const config: NextConfig = {
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
  serverExternalPackages: ["@huggingface/transformers"],
  // Only the finished data files are needed where the app runs.
  outputFileTracingExcludes: { "/*": ["data-raw/**", "tests/**", "scripts/**", "public/**", "README.md"] },
  outputFileTracingIncludes: {
    // The image library. Its files for this system are loaded in a way that the build can miss.
    "/api/*": ["node_modules/@img/**/*"],
    "/api/part": ["data/manuals.json"],
    "/api/ask": searchFiles,
    "/api/mcp": searchFiles,
  },
  output: process.env.STANDALONE ? "standalone" : undefined,
  headers: async () => [{ source: "/(.*)", headers }],
};
export default config;
