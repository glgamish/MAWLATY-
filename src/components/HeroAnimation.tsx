"use client";

import { useState } from "react";

interface Props {
  compact?: boolean;
}

// ================= صور Unsplash =================
// الصور الحالية: ذكر (زبون) + أنثى (مضيفة)
const CLIENT_PHOTO =
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&auto=format&fit=crop&q=80";
const HOST_PHOTO =
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=600&auto=format&fit=crop&q=80";

/* ============================================================
   بدائل جاهزة — انسخ أي رابط واستبدله في المتغيرات أعلاه:
   
   ذكور:
   - https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=600&auto=format&fit=crop&q=80
   - https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=600&auto=format&fit=crop&q=80
   - https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=600&auto=format&fit=crop&q=80
   - https://images.unsplash.com/photo-1568602471122-7832951cc4c5?w=600&auto=format&fit=crop&q=80
   
   إناث:
   - https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=600&auto=format&fit=crop&q=80
   - https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=600&auto=format&fit=crop&q=80
   - https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=600&auto=format&fit=crop&q=80
   - https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=600&auto=format&fit=crop&q=80
   ============================================================ */

export default function HeroAnimation({ compact = false }: Props) {
  const [clientErr, setClientErr] = useState(false);
  const [hostErr, setHostErr] = useState(false);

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

      {/* هالة خلفية */}
      <div className="ha-glow absolute w-64 h-20 rounded-full bg-gradient-to-r from-blue-500/50 via-fuchsia-500/40 to-pink-500/50 blur-2xl" />

      <div className={`relative flex items-center justify-center ${compact ? "gap-2" : "gap-4"}`}>
        {/* ============ بطاقة يسار — الزبون ============ */}
        <div
          className={`ha-card-l relative ${
            compact ? "w-24 sm:w-28" : "w-32 sm:w-40"
          } aspect-[3/4] rounded-2xl overflow-hidden border-2 border-blue-400/60 shadow-[0_16px_36px_rgba(37,99,235,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]`}
          style={{
            background: "linear-gradient(160deg, #1e3a8a 0%, #312e81 40%, #0f172a 100%)",
          }}
        >
          {!clientErr ? (
            <img
              src={CLIENT_PHOTO}
              alt="Client"
              className="absolute inset-0 w-full h-full object-cover"
              loading="eager"
              onError={() => setClientErr(true)}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-6xl opacity-50">👤</span>
            </div>
          )}

          {/* تدرج فوق الصورة */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/15 to-transparent pointer-events-none" />

          {/* شارة */}
          <span className="absolute top-2 left-2 text-[9px] font-black bg-blue-600/90 text-white px-2 py-0.5 rounded-full shadow-lg backdrop-blur">
            👤
          </span>
        </div>

        {/* ============ موجات صوتية ============ */}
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

        {/* ============ بطاقة يمين — المضيفة ============ */}
        <div
          className={`ha-card-r relative ${
            compact ? "w-24 sm:w-28" : "w-32 sm:w-40"
          } aspect-[3/4] rounded-2xl overflow-hidden border-2 border-pink-400/60 shadow-[0_16px_36px_rgba(236,72,153,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]`}
          style={{
            background: "linear-gradient(160deg, #831843 0%, #4c1d95 40%, #0f172a 100%)",
          }}
        >
          {!hostErr ? (
            <img
              src={HOST_PHOTO}
              alt="Host"
              className="absolute inset-0 w-full h-full object-cover"
              loading="eager"
              onError={() => setHostErr(true)}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-6xl opacity-50">🎙️</span>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-br from-pink-500/15 to-transparent pointer-events-none" />

          <span className="absolute top-2 right-2 text-[9px] font-black bg-pink-600/90 text-white px-2 py-0.5 rounded-full shadow-lg backdrop-blur">
            🎙️
          </span>
        </div>
      </div>
    </div>
  );
}