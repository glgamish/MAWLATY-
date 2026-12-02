import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 🔹 السماح لـ Next.js بقبول الطلبات من Ngrok
  allowedDevOrigins: ['shimmer-patronage-tropical.ngrok-free.dev', '192.168.1.9', 'localhost'],
  
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:3001/api/:path*',
      },
    ];
  },
};

export default nextConfig;