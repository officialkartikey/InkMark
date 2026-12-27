// Only Next.js contacts Express. Keep the host-only session on the UI origin.
const target =
  process.env.BACKEND_API_URL ||
  (process.env.VERCEL ? process.env.NEXT_PUBLIC_API_URL : "http://127.0.0.1:5000/api");

if (!target) throw new Error("Set BACKEND_API_URL to the Express API URL");
const api = new URL(target);
if (
  !["http:", "https:"].includes(api.protocol) ||
  (process.env.VERCEL && api.protocol !== "https:") ||
  !/^\/api\/?$/.test(api.pathname) ||
  api.search || api.hash || api.username || api.password
) throw new Error("Expected an Express API URL ending in /api");

/** @type {import('next').NextConfig} */
export default {
  // Leave time for the Express detector client's 140-second deadline.
  experimental: { proxyTimeout: 150000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: api.origin + "/api/:path*" }];
  },
};
