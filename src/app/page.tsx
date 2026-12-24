"use client";

import Link from "next/link";
import AdminGateLogo from "../components/AdminGateLogo";
import HeroAnimation from "../components/HeroAnimation";

export default function HomePage() {
  return (
    <main
      dir="rtl"
      className="min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white flex flex-col items-center justify-between px-4 py-8 select-none relative"
    >
      {/* هالات خلفية خفيفة */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -right-24 w-80 h-80 rounded-full bg-blue-600/20 blur-3xl animate-pulse" />
        <div className="absolute -bottom-32 -left-24 w-80 h-80 rounded-full bg-fuchsia-600/20 blur-3xl animate-pulse" />
      </div>

      <div className="relative w-full max-w-md text-center mt-1">
        {/* أنيميشن شخصين يتحدثان (بدون وجوه واضحة) */}
        <HeroAnimation />

        <AdminGateLogo className="inline-block mb-2 px-2">
          <div className="inline-flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3 gap-y-1 max-w-full">
            <span className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight bg-gradient-to-r from-violet-400 via-fuchsia-400 to-blue-400 bg-clip-text text-transparent drop-shadow-[0_4px_14px_rgba(192,132,252,0.4)]">
              Mawlaty
            </span>
            <span className="text-2xl sm:text-3xl text-slate-700 font-light">
              |
            </span>
            <span className="text-3xl sm:text-4xl md:text-5xl font-black text-blue-400 drop-shadow-[0_4px_14px_rgba(96,165,250,0.4)]">
              مولاتي
            </span>
          </div>
        </AdminGateLogo>

        <p className="text-sm sm:text-base text-slate-400 tracking-wide">
          منصة التواصل المرئي العشوائي
        </p>
      </div>

      <div className="relative w-full max-w-md flex flex-col gap-6 my-7">
        {/* البطاقة الزرقاء - الزبائن */}
        <Link
          href="/client"
          className="group relative overflow-hidden flex flex-col items-center justify-center text-center p-7 rounded-3xl border border-blue-400/40 bg-gradient-to-br from-blue-700/90 via-blue-800/80 to-indigo-900/95 shadow-[0_10px_0_#1e3a8a,0_20px_40px_rgba(0,0,0,0.6)] active:translate-y-[8px] active:shadow-[0_2px_0_#1e3a8a,0_6px_14px_rgba(0,0,0,0.4)] transition-all duration-150 hover:border-blue-300/70"
        >
          <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_20%_0%,rgba(96,165,250,0.35),transparent_60%)]" />
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-blue-400/40 to-blue-950/70 border border-blue-300/30 shadow-inner flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="w-12 h-12 text-blue-100 drop-shadow" fill="currentColor">
              <path d="M12 2a5 5 0 100 10 5 5 0 000-10zm0 12c-4.42 0-8 2.24-8 5v1a1 1 0 001 1h14a1 1 0 001-1v-1c0-2.76-3.58-5-8-5z" />
            </svg>
          </div>
          <h2 className="relative text-2xl font-black text-blue-50 drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            دخول الزبائن
          </h2>
          <p className="relative text-sm text-blue-200/80 mt-2 font-medium">
            ابحث عن شريك محادثة الآن
          </p>
        </Link>

        {/* البطاقة الوردية - المضيفات */}
        <Link
          href="/host"
          className="group relative overflow-hidden flex flex-col items-center justify-center text-center p-7 rounded-3xl border border-pink-400/50 bg-gradient-to-br from-pink-700/90 via-fuchsia-800/80 to-purple-900/95 shadow-[0_10px_0_#831843,0_20px_40px_rgba(0,0,0,0.6)] active:translate-y-[8px] active:shadow-[0_2px_0_#831843,0_6px_14px_rgba(0,0,0,0.4)] transition-all duration-150 hover:border-pink-300/70"
        >
          <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_20%_0%,rgba(244,114,182,0.35),transparent_60%)]" />
          <div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-pink-400/40 to-fuchsia-950/70 border border-pink-300/30 shadow-inner flex items-center justify-center mb-4 group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="w-12 h-12 text-pink-100 drop-shadow" fill="currentColor">
              <path d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V20H8v2h8v-2h-3v-2.08A7 7 0 0019 11h-2z" />
            </svg>
          </div>
          <h2 className="relative text-2xl font-black text-pink-50 drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            بوابة المضيفات
          </h2>
          <p className="relative text-sm text-pink-200/80 mt-2 font-medium">
            ابدئي في استقبال المكالمات واكسبي الأرباح
          </p>
        </Link>
      </div>

      <div className="relative text-center pb-2 space-y-1">
        <p className="text-[11px] text-slate-500">
          بدخولك فإنك توافق على{" "}
          <Link href="/terms" className="text-slate-400 underline hover:text-slate-300">
            الشروط والأحكام
          </Link>
        </p>
        <p className="text-[11px] text-slate-600">
          Mawlaty | مولاتي — جميع الحقوق محفوظة
        </p>
      </div>
    </main>
  );
}