import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
  },
  outputFileTracingIncludes: {
    "/api/market/btc/history": ["./src/data/**/*"],
  },
};

export default nextConfig;
