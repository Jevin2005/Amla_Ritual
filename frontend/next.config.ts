import type { NextConfig } from "next";

// Allow the explicitly configured HTTPS development address for live reload.
// Shopify authentication still enforces the exact SITE_URL origin separately.
const allowedDevOrigins: string[] = [];
if (process.env.NODE_ENV === "development" && process.env.SITE_URL) {
  try {
    const site = new URL(process.env.SITE_URL);
    if (site.protocol === "https:" && !site.username && !site.password &&
        !site.search && !site.hash && site.pathname === "/") allowedDevOrigins.push(site.hostname);
  } catch { /* Invalid authentication configuration is reported by its setup check. */ }
}

const nextConfig: NextConfig = {
  allowedDevOrigins,
  images: {
    qualities: [75, 82, 90, 95],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.shopify.com",
        port: "",
        pathname: "/s/files/**",
      },
    ],
  },
  experimental: {
    cpus: 4,
  },
  async redirects() {
    return [{ source: "/rituals", destination: "/shop", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
