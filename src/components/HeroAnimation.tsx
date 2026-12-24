"use client";

interface Props {
  compact?: boolean;
}

export default function HeroAnimation({ compact = false }: Props) {
  return (
    <div
      className={`relative w-full flex items-center justify-center select-none pointer-events-none mb-2 ${
        compact ? "h-24 sm:h-28" : "h-36 sm:h-44"
      }`}
    >
      <style>{`
        @keyframes ha-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes ha-wave { 0%,100% { transform: scaleY(0.35); } 50% { transform: scaleY(1); } }
        @keyframes ha-drift { 0% { transform: translateY(8px) scale(0.8); opacity: 0; } 20% { opacity: 1; } 100% { transform: translateY(-32px) scale(1.1); opacity: 0; } }
        @keyframes ha-glow { 0%,100% { opacity: .3; } 50% { opacity: .65; } }
        .ha-panel-l { animation: ha-float 5s ease-in-out infinite; }
        .ha-panel-r { animation: ha-float 5s ease-in-out infinite; animation-delay: -2.5s; }
        .ha-bar { transform-origin: bottom; animation: ha-wave 1.1s ease-in-out infinite; }
        .ha-gift { animation: ha-drift 3.2s ease-out infinite; }
        .ha-glow { animation: ha-glow 4s ease-in-out infinite; }
      `}</style>

      {/* هالة خلفية */}
      <div className="ha-glow absolute w-60 h-24 rounded-full bg-gradient-to-r from-blue-500/45 via-fuchsia-500/35 to-pink-500/45 blur-2xl" />

      <div
        className={`relative flex items-center justify-center ${
          compact ? "gap-2" : "gap-3 sm:gap-5"
        } w-full h-full`}
      >
        {/* لوحة الذكر - أزرق */}
        <div
          className={`ha-panel-l relative ${
            compact ? "w-20 sm:w-24" : "w-28 sm:w-36"
          } aspect-[4/5] rounded-2xl border border-blue-400/50 bg-gradient-to-b from-blue-600/60 to-indigo-950/85 shadow-[0_10px_25px_rgba(37,99,235,0.35)] overflow-hidden -rotate-6`}
        >
          <svg
            viewBox="0 0 100 120"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMax meet"
          >
            {/* الأكتاف */}
            <path
              d="M8 120 C12 90 33 78 50 78 C67 78 88 90 92 120 Z"
              fill="#bfdbfe"
              opacity="0.85"
            />
            {/* الرقبة */}
            <rect x="42" y="62" width="16" height="20" rx="7" fill="#93c5fd" opacity="0.9" />
            {/* الرأس (بدون ملامح) */}
            <circle cx="50" cy="42" r="22" fill="#dbeafe" opacity="0.96" />
            {/* شعر قصير جانبي */}
            <path
              d="M29 40 C29 24 38 16 50 16 C62 16 71 24 71 40 C71 34 64 28 50 28 C36 28 29 34 29 40 Z"
              fill="#1e3a8a"
              opacity="0.75"
            />
          </svg>

          <span className="absolute top-1.5 left-2 flex items-center gap-1 text-[8px] font-bold text-blue-100/90">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            LIVE
          </span>
        </div>

        {/* أعمدة الصوت */}
        <div className={`flex items-end ${compact ? "gap-0.5 h-6" : "gap-1 h-10"}`}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="ha-bar rounded-full bg-gradient-to-t from-blue-400 to-pink-400"
              style={{
                width: compact ? 4 : 6,
                height: `${(compact ? 8 : 10) + (i % 3) * (compact ? 6 : 8)}px`,
                animationDelay: `${i * 0.12}s`,
              }}
            />
          ))}
        </div>

        {/* لوحة الأنثى - وردي */}
        <div
          className={`ha-panel-r relative ${
            compact ? "w-20 sm:w-24" : "w-28 sm:w-36"
          } aspect-[4/5] rounded-2xl border border-pink-400/50 bg-gradient-to-b from-pink-600/60 to-fuchsia-950/85 shadow-[0_10px_25px_rgba(236,72,153,0.35)] overflow-hidden rotate-6`}
        >
          <svg
            viewBox="0 0 100 120"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMax meet"
          >
            {/* شعر خلفي */}
            <path
              d="M27 50 C23 22 37 10 50 10 C63 10 77 22 73 50 C73 62 66 66 64 58 C66 40 58 30 50 30 C42 30 34 40 36 58 C34 66 27 62 27 50 Z"
              fill="#9d174d"
              opacity="0.75"
            />
            {/* الأكتاف */}
            <path
              d="M8 120 C12 91 33 80 50 80 C67 80 88 91 92 120 Z"
              fill="#fbcfe8"
              opacity="0.85"
            />
            {/* الرقبة */}
            <rect x="43" y="64" width="14" height="18" rx="7" fill="#f9a8d4" opacity="0.9" />
            {/* الرأس (بدون ملامح) */}
            <circle cx="50" cy="44" r="20" fill="#fce7f3" opacity="0.96" />
            {/* كعكة الشعر */}
            <circle cx="50" cy="20" r="7" fill="#be185d" opacity="0.8" />
          </svg>

          <span className="absolute top-1.5 right-2 flex items-center gap-1 text-[8px] font-bold text-pink-100/90">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            LIVE
          </span>
        </div>

        {/* هدايا عائمة */}
        {!compact && (
          <>
            <span className="ha-gift absolute left-[18%] bottom-1 text-lg">🌹</span>
            <span
              className="ha-gift absolute right-[18%] bottom-2 text-lg"
              style={{ animationDelay: "1.4s" }}
            >
              ❤️
            </span>
          </>
        )}
      </div>
    </div>
  );
}