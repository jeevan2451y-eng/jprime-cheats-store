/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Safe CSP parts only (they cannot break pages): no plugins, no <base> hijack, forms post only to this site, no framing by other sites.
  { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'" },
];

const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  // Private VIP website: on its own host every page shows the VIP portal (admin, api and files stay normal).
  async rewrites() {
    const host = (process.env.VIP_PORTAL_HOST || "viplicence.adminshop.store").toLowerCase();
    const has = [{ type: "host", value: host }];
    return {
      beforeFiles: [
        { source: "/", has, destination: "/vip" },
        { source: "/:path((?!api/|_next/|admin|vip|favicon|icon|apple-icon|images/|fonts/|.*\\..*).*)", has, destination: "/vip" },
      ],
    };
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
}

export default nextConfig
