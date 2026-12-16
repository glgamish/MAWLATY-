import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    // يتجاوز فحص الأنواع أثناء بناء Next.js على Vercel
    ignoreBuildErrors: true,
  },
};

export default nextConfig;