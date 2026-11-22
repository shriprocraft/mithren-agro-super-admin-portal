import type { NextConfig } from "next";

/**
 * Production runs the portal and its API on one origin: the browser calls
 * https://<portal>/api/v1/admin/... and Vercel forwards it to BACKEND_ORIGIN. The admin session cookie is then
 * first-party (Secure, SameSite=Lax, host-only), which the backend requires outside development.
 *
 * BACKEND_ORIGIN is server-side only (no NEXT_PUBLIC_), e.g. https://api.example.com, with no path or trailing
 * slash. Left unset (local development), there are no rewrites and NEXT_PUBLIC_ADMIN_API_URL points straight at
 * the backend instead.
 */
const backend = (process.env.BACKEND_ORIGIN ?? "").trim().replace(/\/+$/, "");
if (backend && !/^https?:\/\/[^/]+$/.test(backend)) {
  throw new Error("BACKEND_ORIGIN must be an origin such as https://api.example.com, with no path.");
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    if (!backend) return [];
    return [
      { source: "/api/v1/admin/:path*", destination: `${backend}/api/v1/admin/:path*` },
      // Product and seller images the API refers to by path.
      { source: "/static/uploads/:path*", destination: `${backend}/static/uploads/:path*` },
    ];
  },
};

export default nextConfig;
