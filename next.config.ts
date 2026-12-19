import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // `pg` is a native-ish driver and must stay outside the bundler.
  serverExternalPackages: ["pg", "tesseract.js", "sharp", "pdfjs-dist", "@napi-rs/canvas"],
  // Vercel hanya menyalin sebagian paket; worker OCR butuh paket utuh + core WASM.
  outputFileTracingIncludes: {
    "/api/scan": ["./node_modules/tesseract.js/**/*", "./node_modules/tesseract.js-core/**/*", "./node_modules/bmp-js/**/*", "./node_modules/idb-keyval/**/*", "./node_modules/is-url/**/*", "./node_modules/node-fetch/**/*", "./node_modules/regenerator-runtime/**/*", "./node_modules/wasm-feature-detect/**/*", "./node_modules/zlibjs/**/*", "./node_modules/pdfjs-dist/**/*"],
    "/api/scan/[id]": ["./node_modules/tesseract.js/**/*", "./node_modules/tesseract.js-core/**/*", "./node_modules/bmp-js/**/*", "./node_modules/idb-keyval/**/*", "./node_modules/is-url/**/*", "./node_modules/node-fetch/**/*", "./node_modules/regenerator-runtime/**/*", "./node_modules/wasm-feature-detect/**/*", "./node_modules/zlibjs/**/*", "./node_modules/pdfjs-dist/**/*"],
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
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      {
        // Receipts and exports are private: never cache them in shared caches.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      },
    ];
  },
};

export default nextConfig;
