"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../utils/supabaseClient";

interface Mission {
  id: string;
  code: string;
  title: string;
  description: string;
  type: "daily" | "weekly" | "streak";
  target: number;
  reward_coins: number;
  current: number;
  completed: boolean;
  claimed: boolean;
}

export default function HostMissionsPage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const isEmbedded =
    typeof window !== "undefined" && window.self !== window.top;

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.push("/host");
        return;
      }
      setSession(session);
      fetchMissions(session.user.id);
    });
  }, [router]);

  const fetchMissions = async (hostId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/missions/list?hostId=${hostId}`);
      const data = await res.json();
      setMissions(data.missions || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleClaim = async (m: Mission) => {
    if (!session?.user?.id || !m.completed || m.claimed) return;
    setClaimingId(m.id);
    try {
      const now = new Date();
      let period = now.toISOString().slice(0, 10);
      if (m.type !== "daily") {
        const start = new Date(now);
        const day = start.getUTCDay() || 7;
        start.setUTCDate(start.getUTCDate() - day + 1);
        period = start.toISOString().slice(0, 10);
      }

      const res = await fetch("/api/missions/list", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hostId: session.user.id,
          missionId: m.id,
          periodKey: period,
          rewardCoins: m.reward_coins,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        alert(`تمت إضافة ${data.added} عملة إلى رصيدك 🎉`);
        fetchMissions(session.user.id);
      } else {
        alert(data.error || "تعذر المطالبة");
      }
    } finally {
      setClaimingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">
        جاري التحميل...
      </div>
    );
  }

  const daily = missions.filter((m) => m.type === "daily");
  const weekly = missions.filter((m) => m.type === "weekly");

  return (
    <main className="min-h-screen bg-gray-900 text-white p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-pink-400">
            🎯 مهام المضيفة
          </h1>
          {!isEmbedded && (
            <button
              onClick={() => router.back()}
              className="bg-gray-700 hover:bg-gray-600 px-4 py-2 rounded-lg font-bold"
            >
              ← رجوع
            </button>
          )}
        </div>

        <h2 className="text-xl font-bold mb-3 text-yellow-400">
          المهام اليومية
        </h2>
        <div className="flex flex-col gap-3 mb-8">
          {daily.map((m) => (
            <MissionCard
              key={m.id}
              m={m}
              onClaim={handleClaim}
              claimingId={claimingId}
            />
          ))}
        </div>

        <h2 className="text-xl font-bold mb-3 text-blue-400">
          المهام الأسبوعية
        </h2>
        <div className="flex flex-col gap-3">
          {weekly.map((m) => (
            <MissionCard
              key={m.id}
              m={m}
              onClaim={handleClaim}
              claimingId={claimingId}
            />
          ))}
        </div>
      </div>
    </main>
  );
}

function MissionCard({
  m,
  onClaim,
  claimingId,
}: {
  m: Mission;
  onClaim: (m: Mission) => void;
  claimingId: string | null;
}) {
  const pct = Math.min(100, Math.round((m.current / m.target) * 100));
  return (
    <div className="bg-gray-800 rounded-xl p-4 border border-gray-700 flex flex-col gap-2">
      <div className="flex justify-between items-center">
        <div>
          <p className="font-bold">{m.title}</p>
          <p className="text-xs text-gray-400">{m.description}</p>
        </div>
        <span className="text-yellow-400 font-bold whitespace-nowrap">
          +{m.reward_coins} 🪙
        </span>
      </div>

      <div className="w-full bg-gray-700 rounded-full h-2 overflow-hidden">
        <div
          className={`h-full ${m.completed ? "bg-green-500" : "bg-pink-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-gray-400">
        <span>
          {m.current} / {m.target}
        </span>
        <span>{pct}%</span>
      </div>

      {m.completed && !m.claimed && (
        <button
          onClick={() => onClaim(m)}
          disabled={claimingId === m.id}
          className="mt-2 py-2 bg-green-600 hover:bg-green-700 rounded-lg font-bold disabled:opacity-50"
        >
          {claimingId === m.id ? "جاري المطالبة..." : "استلام المكافأة"}
        </button>
      )}
      {m.claimed && (
        <p className="text-green-400 text-sm text-center">تم الاستلام ✅</p>
      )}
    </div>
  );
}