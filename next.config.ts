import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

/**
 * Dev only: let the dev server answer this machine's own addresses (127.0.0.1 and its network IPs), so the app can be
 * opened from another device on the same network or on a second origin. Production is unaffected.
 */
const localDevOrigins = [
  "127.0.0.1",
  ...Object.values(networkInterfaces()).flat().filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => a!.address),
];

const nextConfig: NextConfig = {
  allowedDevOrigins: localDevOrigins,
  async headers() {
    return [
      {
        // Browser-push service worker: always fetch the latest, same-origin scripts only.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
