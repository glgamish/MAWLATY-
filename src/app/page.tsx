"use client";

import Link from "next/link";
import AdminGateLogo from "../components/AdminGateLogo";

export default function HomePage() {
  return (
    <main
      dir="rtl"
      className="min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-slate-950 via-[#0b1120] to-slate-950 text-white flex flex-col items-center justify-between px-4 py-8 select-none"
    >
      {/* العنوان: ضغط مطول 2.5 ثانية لفتح بوابة الإدارة السرية */}
      <div className="w-full max-w-md text-center mt-4">
        <AdminGateLogo className="inline-block mb-3 px-2">
          <div className="inline-flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3 gap-y-1 max-w-full">
            <span className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight bg-gradient-to-r from-violet-400 via-fuchsia-400 to-blue-400 bg-clip-text text-transparent drop-shadow-[0_4px_14px_rgba(192,132,252,0.35)]">
              Mawlaty
            </span>
            <span className="text-2xl sm:text-3xl text-slate-600 font-light">
              |
            </span>
            <span className="text-3xl sm:text-4xl md:text-5xl font-black text-blue-400 drop-shadow-[0_4px_14px_rgba(96,165,250,0.35)]">
              مولاتي
            </span>
          </div>
        </AdminGateLogo>

        <p className="text-sm sm:text-base text-slate-400 tracking-wide">
          منصة التواصل المرئي العشوائي
        </p>
      </div>

      {/* البطاقات المجسّمة */}
      <div className="w-full max-w-md flex flex-col gap-6 my-8">
        {/* دخول الزبائن */}
        <Link
          href="/client"
          className="group relative flex flex-col items-center justify-center text-center p-6 rounded-2xl border-2 border-blue-500/40 bg-gradient-to-b from-slate-800/90 via-slate-800/70 to-slate-900 shadow-[0_8px_0_#1e3a8a,0_14px_28px_rgba(0,0,0,0.55)] active:translate-y-[6px] active:shadow-[0_2px_0_#1e3a8a,0_4px_10px_rgba(0,0,0,0.4)] transition-all duration-150 hover:border-blue-400/70"
        >
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-b from-blue-500/30 to-blue-950/70 border border-blue-400/30 shadow-inner flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <span className="text-5xl drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]">
              🎮
            </span>
          </div>
          <h2 className="text-2xl font-extrabold text-blue-200 drop-shadow-[0_2px_0_rgba(0,0,0,0.6)]">
            دخول الزبائن
          </h2>
          <p className="text-sm text-slate-400 mt-2">
            ابحث عن شريك، أجرِ مكالمات، وأرسل هدايا.
          </p>
        </Link>

        {/* بوابة المضيفات */}
        <Link
          href="/host"
          className="group relative flex flex-col items-center justify-center text-center p-6 rounded-2xl border-2 border-pink-500/50 bg-gradient-to-b from-slate-800/90 via-slate-800/70 to-slate-900 shadow-[0_8px_0_#9d174d,0_14px_28px_rgba(0,0,0,0.55)] active:translate-y-[6px] active:shadow-[0_2px_0_#9d174d,0_4px_10px_rgba(0,0,0,0.4)] transition-all duration-150 hover:border-pink-400/80"
        >
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-b from-pink-500/30 to-fuchsia-950/70 border border-pink-400/30 shadow-inner flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <span className="text-5xl drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]">
              🎙️
            </span>
          </div>
          <h2 className="text-2xl font-extrabold text-pink-200 drop-shadow-[0_2px_0_rgba(0,0,0,0.6)]">
            بوابة المضيفات
          </h2>
          <p className="text-sm text-slate-400 mt-2">
            انضمي كعاملة، استقبلي المكالمات، وحققي الأرباح.
          </p>
        </Link>
      </div>

      <p className="text-xs text-slate-500 text-center pb-2">
        Mawlaty | مولاتي — جميع الحقوق محفوظة
      </p>
    </main>
  );
}