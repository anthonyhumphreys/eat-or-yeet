import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/mcp": ["./public/mcp-app/result-v2.html"] },
  async redirects() {
    return [
      { source: "/incidents", destination: "/", permanent: false },
      { source: "/scan", destination: "/search?mode=scan", permanent: false },
    ];
  },
  async rewrites() {
    return [{ source: "/play", destination: "/play/index.html" }];
  },
  async headers() {
    return [
      {
        source: "/.well-known/openai-apps-challenge",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), browsing-topics=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
