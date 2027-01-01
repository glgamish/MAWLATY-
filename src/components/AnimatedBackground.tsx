"use client";

export default function AnimatedBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      {/* تدرج أساسي */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-[#0a0e1a] to-slate-950" />

      {/* هالات ملونة */}
      <div
        className="absolute -top-40 -right-32 w-[420px] h-[420px] rounded-full bg-blue-600/30 blur-[110px] animate-pulse"
        style={{ animationDuration: "8s" }}
      />
      <div
        className="absolute top-1/3 -left-32 w-[380px] h-[380px] rounded-full bg-fuchsia-600/25 blur-[110px] animate-pulse"
        style={{ animationDuration: "10s" }}
      />
      <div className="absolute -bottom-40 left-1/2 -translate-x-1/2 w-[450px] h-[450px] rounded-full bg-purple-600/20 blur-[110px]" />

      {/* نقش نقاط */}
      <div
        className="absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.5) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      {/* رسم متحرك: شخصان + فقاعات دردشة */}
      <div className="absolute inset-0">
        <style>{`
          @keyframes bg-float-a { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
          @keyframes bg-float-b { 0%,100% { transform: translateY(0); } 50% { transform: translateY(8px); } }
          @keyframes bg-bubble-drift { 0% { transform: translate(0,0) scale(1); opacity: 0; } 20% { opacity: 0.6; } 80% { opacity: 0.6; } 100% { transform: translate(-10px,-30px) scale(1.1); opacity: 0; } }
          .bg-person-a { animation: bg-float-a 6s ease-in-out infinite; transform-origin: center; }
          .bg-person-b { animation: bg-float-b 6s ease-in-out infinite; transform-origin: center; }
          .bg-bubble-1 { animation: bg-bubble-drift 5s ease-out infinite; }
          .bg-bubble-2 { animation: bg-bubble-drift 5s ease-out infinite; animation-delay: -2.5s; }
          .bg-bubble-3 { animation: bg-bubble-drift 6s ease-out infinite; animation-delay: -1.2s; }
        `}</style>

        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 600 400"
          preserveAspectRatio="xMidYMax meet"
          className="absolute inset-0 w-full h-full opacity-55"
        >
          <defs>
            <linearGradient id="bg-a" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#a78bfa" />
            </linearGradient>
            <linearGradient id="bg-b" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f472b6" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>

          {/* شخص يسار */}
          <g className="bg-person-a" opacity="0.35">
            <circle cx="130" cy="150" r="45" fill="url(#bg-a)" />
            <path d="M40 400 C40 280 80 220 130 220 C180 220 220 280 220 400 Z" fill="url(#bg-a)" />
          </g>

          {/* شخص يمين */}
          <g className="bg-person-b" opacity="0.35">
            <circle cx="470" cy="150" r="45" fill="url(#bg-b)" />
            <path d="M380 400 C380 280 420 220 470 220 C520 220 560 280 560 400 Z" fill="url(#bg-b)" />
          </g>

          {/* فقاعة دردشة 1 */}
          <g className="bg-bubble-1" opacity="0.5">
            <rect x="250" y="80" width="100" height="55" rx="22" fill="#ffffff" />
            <circle cx="280" cy="108" r="5" fill="#60a5fa" />
            <circle cx="300" cy="108" r="5" fill="#60a5fa" />
            <circle cx="320" cy="108" r="5" fill="#60a5fa" />
          </g>

          {/* فقاعة دردشة 2 */}
          <g className="bg-bubble-2" opacity="0.45">
            <rect x="260" y="160" width="85" height="50" rx="20" fill="#ffffff" />
            <rect x="278" y="175" width="50" height="5" rx="2.5" fill="#f472b6" />
            <rect x="278" y="188" width="35" height="5" rx="2.5" fill="#f472b6" />
          </g>

          {/* فقاعة 3 صغيرة */}
          <g className="bg-bubble-3" opacity="0.4">
            <circle cx="410" cy="100" r="18" fill="#ffffff" />
            <path d="M395 118 L390 130 L405 122 Z" fill="#ffffff" />
          </g>
        </svg>
      </div>

      {/* تعتيم سفلي */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
    </div>
  );
}