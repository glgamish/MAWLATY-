"use client";

import Link from "next/link";
import AdminGateLogo from "../components/AdminGateLogo";
import HeroAnimation from "../components/HeroAnimation";
import { useLang } from "../i18n";

export default function HomePage() {
  const { t } = useLang();

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white flex flex-col items-center justify-between px-4 py-6 select-none relative">
      {/* خلفية خفيفة — بدون نبض */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -right-24 w-72 h-72 rounded-full bg-blue-600/15 blur-3xl" />
        <div className="absolute -bottom-32 -left-24 w-72 h-72 rounded-full bg-fuchsia-600/15 blur-3xl" />
      </div>

      {/* ================ رأس الصفحة ================ */}
      <div className="relative w-full max-w-md text-center mt-1">
        <HeroAnimation />

        <AdminGateLogo className="inline-block mb-1 px-2">
          <div className="inline-flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3 gap-y-1 max-w-full">
            <span className="text-4xl sm:text-5xl font-black tracking-tight bg-gradient-to-r from-violet-400 via-fuchsia-400 to-blue-400 bg-clip-text text-transparent">
              Mawlaty
            </span>
            <span className="text-2xl sm:text-3xl text-slate-700 font-light">
              |
            </span>
            <span className="text-3xl sm:text-4xl font-black text-blue-400">
              {t("app_arabic")}
            </span>
          </div>
        </AdminGateLogo>

        <p className="text-xs sm:text-sm text-slate-400 tracking-wide">
          {t("app_tagline")}
        </p>
      </div>

      {/* ================ كروت أفقية أنحف ================ */}
      <div className="relative w-full max-w-md flex flex-col gap-2.5 my-5">
        {/* بطاقة بدء المطابقة */}
        <Link
          href="/client"
          className="group relative overflow-hidden flex items-center gap-3 p-3 rounded-xl border border-blue-400/40 bg-gradient-to-r from-blue-700/80 via-blue-800/70 to-indigo-900/85 shadow-[0_4px_0_#1e3a8a,0_6px_14px_rgba(0,0,0,0.45)] active:translate-y-[3px] active:shadow-[0_1px_0_#1e3a8a,0_2px_6px_rgba(0,0,0,0.3)] transition-all duration-150 hover:border-blue-300/70"
        >
          <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-blue-400/35 to-blue-950/65 border border-blue-300/25 flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-blue-100" fill="currentColor">
              <path d="M12 2a5 5 0 100 10 5 5 0 000-10zm0 12c-4.42 0-8 2.24-8 5v1a1 1 0 001 1h14a1 1 0 001-1v-1c0-2.76-3.58-5-8-5z" />
            </svg>
          </div>
          <div className="flex-1 text-right">
            <h2 className="text-base font-black text-blue-50">
              {t("client_portal_title")}
            </h2>
            <p className="text-[11px] text-blue-200/80 mt-0.5 font-medium">
              {t("client_portal_desc")}
            </p>
          </div>
          <span className="flex-shrink-0 text-blue-300/70 text-lg">←</span>
        </Link>

        {/* بطاقة بوابة المضيفات */}
        <Link
          href="/host"
          className="group relative overflow-hidden flex items-center gap-3 p-3 rounded-xl border border-pink-400/50 bg-gradient-to-r from-pink-700/80 via-fuchsia-800/70 to-purple-900/85 shadow-[0_4px_0_#831843,0_6px_14px_rgba(0,0,0,0.45)] active:translate-y-[3px] active:shadow-[0_1px_0_#831843,0_2px_6px_rgba(0,0,0,0.3)] transition-all duration-150 hover:border-pink-300/70"
        >
          <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-pink-400/35 to-fuchsia-950/65 border border-pink-300/25 flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-pink-100" fill="currentColor">
              <path d="M12 14a3 3 0 003-3V6a3 3 0 10-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V20H8v2h8v-2h-3v-2.08A7 7 0 0019 11h-2z" />
            </svg>
          </div>
          <div className="flex-1 text-right">
            <h2 className="text-base font-black text-pink-50">
              {t("host_portal_title")}
            </h2>
            <p className="text-[11px] text-pink-200/80 mt-0.5 font-medium">
              {t("host_portal_desc")}
            </p>
          </div>
          <span className="flex-shrink-0 text-pink-300/70 text-lg">←</span>
        </Link>

        {/* تلميح الحساب */}
        <p className="text-[11px] text-slate-500 text-center mt-1">
          {t("have_account_hint")}
        </p>
      </div>

      {/* ================ تذييل الصفحة — شروط + خصوصية + +18 ================ */}
      <div className="relative text-center pb-1 space-y-1.5 max-w-xs mx-auto">
        <p className="text-[10px] text-slate-500 leading-relaxed">
          {t("terms_prefix")}{" "}
          <Link href="/terms" className="text-slate-400 underline hover:text-slate-300">
            {t("terms_link")}
          </Link>
          {" "}
          {t("and_conjunction")}{" "}
          <Link href="/privacy" className="text-slate-400 underline hover:text-slate-300">
            {t("privacy_link")}
          </Link>
        </p>
        <p className="text-[10px] text-amber-500/80 font-bold">
          {t("age_notice")}
        </p>
        <p className="text-[10px] text-slate-700">
          {t("all_rights")}
        </p>
      </div>
    </main>
  );
}