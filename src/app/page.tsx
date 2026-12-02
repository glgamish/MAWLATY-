"use client";

import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white">
      <h1 className="text-5xl font-extrabold mb-4 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-600">
        Mawlaty | مولاتي
      </h1>
      <p className="text-gray-400 mb-12 text-lg">منصة التواصل المرئي العشوائي</p>

      <div className="flex flex-col md:flex-row gap-6 w-full max-w-4xl px-4">
        
        {/* بوابة الزبائن */}
        <Link href="/client" className="flex-1 group">
          <div className="h-full bg-gray-800 p-8 rounded-2xl border border-gray-700 hover:border-blue-500 transition-all shadow-lg hover:shadow-blue-500/20 flex flex-col items-center text-center">
            <span className="text-5xl mb-4 group-hover:scale-110 transition-transform">🎮</span>
            <h2 className="text-2xl font-bold mb-2">دخول الزبائن</h2>
            <p className="text-gray-400 text-sm">ابحث عن شريك، أجرِ مكالمات، وأرسل هدايا.</p>
          </div>
        </Link>

        {/* بوابة المضيفات */}
        <Link href="/host" className="flex-1 group">
          <div className="h-full bg-gray-800 p-8 rounded-2xl border border-gray-700 hover:border-pink-500 transition-all shadow-lg hover:shadow-pink-500/20 flex flex-col items-center text-center">
            <span className="text-5xl mb-4 group-hover:scale-110 transition-transform">🎙️</span>
            <h2 className="text-2xl font-bold mb-2">بوابة المضيفات</h2>
            <p className="text-gray-400 text-sm">انضمي كعاملة، استقبلي المكالمات، وحققي الأرباح.</p>
          </div>
        </Link>

        {/* بوابة الإدارة */}
        <Link href="/admin" className="flex-1 group">
          <div className="h-full bg-gray-800 p-8 rounded-2xl border border-gray-700 hover:border-green-500 transition-all shadow-lg hover:shadow-green-500/20 flex flex-col items-center text-center">
            <span className="text-5xl mb-4 group-hover:scale-110 transition-transform">🛡️</span>
            <h2 className="text-2xl font-bold mb-2">لوحة الإدارة</h2>
            <p className="text-gray-400 text-sm">تقييم المضيفات الجديدات وإدارة المنصة.</p>
          </div>
        </Link>

      </div>
    </main>
  );
}