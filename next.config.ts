import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  // لا تحزم مكتبة human على الخادم (تُستخدم فقط في المتصفح)
  serverExternalPackages: ["@vladmandic/human"],
  webpack: (config, { webpack, isServer }) => {
    if (isServer) {
      // تجاهل tfjs-node الذي لا نحتاجه على الخادم
      config.plugins.push(
        new webpack.IgnorePlugin({
          resourceRegExp: /^@tensorflow\/tfjs-node$/,
        })
      );
    }
    return config;
  },
};

export default nextConfig;