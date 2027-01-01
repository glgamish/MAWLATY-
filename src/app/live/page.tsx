"use client";

import { useRouter } from "next/navigation";
import { useLang } from "../../i18n";

export default function LivePage() {
  const router = useRouter();
  const { t } = useLang();
  const isEmbedded = typeof window !== "undefined" && window.self !== window.top;

  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* توهجات خلفية */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-32 w-96 h-96 rounded-full bg-purple-600/25 blur-[110px] animate-pulse" />
        <div className="absolute -bottom-40 -left-32 w-96 h-96 rounded-full bg-pink-600/20 blur-[110px] animate-pulse" />
      </div>

      <div className="relative w-full max-w-md text-center">
        {/* أيقونة مع توهج */}
        <div className="relative inline-block mb-6">
          <div className="absolute inset-0 bg-purple-500/40 rounded-full blur-2xl animate-pulse" />
          <div className="relative text-8xl">📺</div>
        </div>

        <h1 className="text-3xl font-black bg-gradient-to-r from-purple-400 via-pink-400 to-fuchsia-400 bg-clip-text text-transparent mb-4">
          {t("live_title")}
        </h1>

        <p className="text-slate-300 text-sm mb-6 leading-relaxed">
          {t("live_desc")}
        </p>

        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-500/40 mb-8">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span className="text-sm font-bold text-amber-300">{t("live_soon")}</span>
        </div>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => alert(t("live_notify_sent"))}
            className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl font-bold hover:from-purple-500 hover:to-pink-500 shadow-[0_5px_0_#7e22ce] active:shadow-[0_0px_0_#7e22ce] active:translate-y-[5px] transition-all"
          >
            🔔 {t("live_notify_btn")}
          </button>

          {!isEmbedded && (
            <button
              type="button"
              onClick={() => router.back()}
              className="w-full py-3 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold border border-slate-700"
            >
              {t("back")}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}