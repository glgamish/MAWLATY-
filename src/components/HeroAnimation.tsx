"use client";

interface Props {
  compact?: boolean;
}

export default function HeroAnimation({ compact = false }: Props) {
  return (
    <div
      className={`relative w-full flex items-center justify-center select-none pointer-events-none ${
        compact ? "h-40 sm:h-44" : "h-52 sm:h-60"
      }`}
    >
      <style>{`
        @keyframes ha-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes ha-wave { 0%,100% { transform: scaleY(0.4); opacity: 0.7; } 50% { transform: scaleY(1); opacity: 1; } }
        @keyframes ha-glow { 0%,100% { opacity: 0.3; } 50% { opacity: 0.5; } }
        .ha-card-l { animation: ha-float 5s ease-in-out infinite; }
        .ha-card-r { animation: ha-float 5s ease-in-out infinite; animation-delay: -2.5s; }
        .ha-wave-bar { transform-origin: bottom; animation: ha-wave 1s ease-in-out infinite; }
        .ha-glow { animation: ha-glow 5s ease-in-out infinite; }
      `}</style>

      <div className="ha-glow absolute w-64 h-20 rounded-full bg-gradient-to-r from-blue-500/50 via-fuchsia-500/40 to-pink-500/50 blur-2xl" />

      <div className={`relative flex items-center justify-center ${compact ? "gap-2" : "gap-4"}`}>
        {/* بطاقة يسار — ذكر (زبون) */}
        <div
          className={`ha-card-l relative ${
            compact ? "w-24 sm:w-28" : "w-32 sm:w-40"
          } aspect-[3/4] rounded-2xl overflow-hidden border-2 border-blue-400/60 shadow-[0_16px_36px_rgba(37,99,235,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]`}
          style={{
            background: "linear-gradient(160deg, #1e3a8a 0%, #312e81 40%, #0f172a 100%)",
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 30% 20%, rgba(96,165,250,0.35), transparent 60%)",
            }}
          />
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(255,255,255,0.35) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />

          <svg
            viewBox="0 0 100 130"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMax meet"
          >
            <defs>
              <linearGradient id="haSkinM" x1="0.3" y1="0" x2="0.7" y2="1">
                <stop offset="0%" stopColor="#f5ede3" />
                <stop offset="55%" stopColor="#e5d3bf" />
                <stop offset="100%" stopColor="#c9a583" />
              </linearGradient>
              <linearGradient id="haShirtM" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#1e40af" />
              </linearGradient>
              <linearGradient id="haHairM" x1="0.3" y1="0" x2="0.7" y2="1">
                <stop offset="0%" stopColor="#3f3f46" />
                <stop offset="100%" stopColor="#18181b" />
              </linearGradient>
              <radialGradient id="haLightM" cx="35%" cy="25%" r="75%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* الكتفان */}
            <path d="M5 130 C10 96 30 83 50 83 C70 83 90 96 95 130 Z" fill="url(#haShirtM)" />
            {/* طوق القميص */}
            <path d="M35 88 L50 100 L65 88 L65 93 L50 105 L35 93 Z" fill="#1e3a8a" opacity="0.6" />
            {/* الرقبة */}
            <path d="M42 62 L42 83 C42 87 47 90 50 90 C53 90 58 87 58 83 L58 62 Z" fill="url(#haSkinM)" />
            <ellipse cx="50" cy="83" rx="8" ry="3" fill="#000" opacity="0.18" />
            {/* الرأس */}
            <ellipse cx="50" cy="44" rx="19" ry="23" fill="url(#haSkinM)" />
            <ellipse cx="50" cy="44" rx="19" ry="23" fill="url(#haLightM)" />
            {/* شعر */}
            <path
              d="M28 42 C26 22 38 12 50 12 C62 12 74 22 72 42 C72 34 64 28 50 28 C36 28 28 34 28 42 Z"
              fill="url(#haHairM)"
            />
            {/* العينان */}
            <ellipse cx="42" cy="45" rx="2.5" ry="1.8" fill="#1a1a1a" opacity="0.78" />
            <ellipse cx="58" cy="45" rx="2.5" ry="1.8" fill="#1a1a1a" opacity="0.78" />
            <circle cx="42.5" cy="44.5" r="0.55" fill="#fff" opacity="0.9" />
            <circle cx="58.5" cy="44.5" r="0.55" fill="#fff" opacity="0.9" />
            {/* الحاجبان */}
            <path d="M38 40 Q42 38 46 40" fill="none" stroke="#18181b" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
            <path d="M54 40 Q58 38 62 40" fill="none" stroke="#18181b" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
            {/* الأنف */}
            <path d="M50 48 L48.5 54 L51.5 54" fill="none" stroke="#7a5d47" strokeWidth="0.8" opacity="0.4" />
            {/* الابتسامة */}
            <path d="M44 58 Q50 61 56 58" fill="none" stroke="#8b6f5e" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />
          </svg>

          <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-blue-950/80 to-transparent pointer-events-none" />
        </div>

        {/* موجات صوتية */}
        <div className={`flex items-end ${compact ? "gap-0.5 h-5" : "gap-1 h-8"}`}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="ha-wave-bar rounded-full bg-gradient-to-t from-blue-400 via-fuchsia-400 to-pink-400"
              style={{
                width: compact ? 3 : 4,
                height: `${(compact ? 12 : 16) + (i % 3) * (compact ? 8 : 12)}px`,
                animationDelay: `${i * 0.12}s`,
              }}
            />
          ))}
        </div>

        {/* بطاقة يمين — أنثى (مضيفة) */}
        <div
          className={`ha-card-r relative ${
            compact ? "w-24 sm:w-28" : "w-32 sm:w-40"
          } aspect-[3/4] rounded-2xl overflow-hidden border-2 border-pink-400/60 shadow-[0_16px_36px_rgba(236,72,153,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]`}
          style={{
            background: "linear-gradient(160deg, #831843 0%, #4c1d95 40%, #0f172a 100%)",
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 30% 20%, rgba(244,114,182,0.35), transparent 60%)",
            }}
          />
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(255,255,255,0.35) 1px, transparent 1px)",
              backgroundSize: "18px 18px",
            }}
          />

          <svg
            viewBox="0 0 100 130"
            className="absolute inset-0 w-full h-full"
            preserveAspectRatio="xMidYMax meet"
          >
            <defs>
              <linearGradient id="haSkinF" x1="0.3" y1="0" x2="0.7" y2="1">
                <stop offset="0%" stopColor="#fff5ef" />
                <stop offset="55%" stopColor="#f5d5c5" />
                <stop offset="100%" stopColor="#d4a88a" />
              </linearGradient>
              <linearGradient id="haBlouseF" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ec4899" />
                <stop offset="100%" stopColor="#9d174d" />
              </linearGradient>
              <linearGradient id="haHairF" x1="0.3" y1="0" x2="0.7" y2="1">
                <stop offset="0%" stopColor="#7c2d12" />
                <stop offset="50%" stopColor="#431407" />
                <stop offset="100%" stopColor="#1c0703" />
              </linearGradient>
              <radialGradient id="haLightF" cx="35%" cy="25%" r="75%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* الشعر الطويل */}
            <path
              d="M25 40 C22 18 36 8 50 8 C64 8 78 18 75 40 C77 52 73 68 70 75 C68 70 66 62 65 58 C65 50 60 42 58 40 C60 36 54 28 50 28 C46 28 40 36 42 40 C40 42 35 50 35 58 C34 62 32 70 30 75 C27 68 23 52 25 40 Z"
              fill="url(#haHairF)"
            />
            {/* الكتفان */}
            <path d="M10 130 C15 99 33 87 50 87 C67 87 85 99 90 130 Z" fill="url(#haBlouseF)" />
            {/* فتحة الرقبة */}
            <path d="M40 89 L50 106 L60 89 L60 94 L50 111 L40 94 Z" fill="#831843" opacity="0.55" />
            {/* الرقبة */}
            <path d="M44 64 L44 85 C44 89 48 92 50 92 C52 92 56 89 56 85 L56 64 Z" fill="url(#haSkinF)" />
            <ellipse cx="50" cy="85" rx="7" ry="2.5" fill="#000" opacity="0.18" />
            {/* الرأس */}
            <ellipse cx="50" cy="46" rx="17" ry="21" fill="url(#haSkinF)" />
            <ellipse cx="50" cy="46" rx="17" ry="21" fill="url(#haLightF)" />
            {/* غرة أمامية */}
            <path
              d="M33 44 C33 26 40 18 50 18 C60 18 67 26 67 44 C67 38 63 32 58 34 C55 28 45 28 42 34 C37 32 33 38 33 44 Z"
              fill="url(#haHairF)"
            />
            {/* كعكة */}
            <circle cx="50" cy="14" r="5" fill="url(#haHairF)" />
            {/* العينان */}
            <ellipse cx="43" cy="47" rx="2.2" ry="1.6" fill="#1a1a1a" opacity="0.78" />
            <ellipse cx="57" cy="47" rx="2.2" ry="1.6" fill="#1a1a1a" opacity="0.78" />
            <circle cx="43.5" cy="46.5" r="0.5" fill="#fff" opacity="0.9" />
            <circle cx="57.5" cy="46.5" r="0.5" fill="#fff" opacity="0.9" />
            {/* الحاجبان */}
            <path d="M39 42 Q43 40 47 42" fill="none" stroke="#431407" strokeWidth="1" strokeLinecap="round" opacity="0.75" />
            <path d="M53 42 Q57 40 61 42" fill="none" stroke="#431407" strokeWidth="1" strokeLinecap="round" opacity="0.75" />
            {/* الأنف */}
            <path d="M50 50 L48.5 56 L51.5 56" fill="none" stroke="#a67a5e" strokeWidth="0.7" opacity="0.4" />
            {/* الابتسامة */}
            <path d="M45 60 Q50 63 55 60" fill="none" stroke="#8b3a3a" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
          </svg>

          <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-fuchsia-950/80 to-transparent pointer-events-none" />
        </div>
      </div>
    </div>
  );
}