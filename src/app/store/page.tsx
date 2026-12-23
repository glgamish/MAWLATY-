"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../utils/supabaseClient";

export default function StorePage() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [wallet, setWallet] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const isEmbedded =
    typeof window !== "undefined" && window.self !== window.top;

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        router.push("/client");
        return;
      }
      setSession(session);
      fetchWallet(session.user.id);
    });
  }, [router]);

  const fetchWallet = async (userId: string) => {
    const { data } = await supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle();
    if (data) setWallet(data);
  };

  const handleBuy = async (amountUsd: number, coins: number) => {
    if (!session?.user?.id) return;
    setIsProcessing(true);

    try {
      const res = await fetch(`/api/topup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({ userId: session.user.id, amountUsd, coins }),
      });

      const data = await res.json();
      if (data.success) {
        alert(`تم شحن ${coins} عملة بنجاح! 🎉`);
        fetchWallet(session.user.id);
      } else {
        alert(data.error);
      }
    } catch (err) {
      alert("حدث خطأ في الاتصال بالخادم");
    } finally {
      setIsProcessing(false);
    }
  };

  if (!session || !wallet) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">
        جاري التحميل...
      </div>
    );
  }

  const packages = [
    { usd: 1, coins: 100, popular: false },
    { usd: 4, coins: 500, popular: false },
    { usd: 7, coins: 1000, popular: true },
    { usd: 15, coins: 2500, popular: false },
    { usd: 25, coins: 5000, popular: false },
  ];

  return (
    <main className="flex flex-col items-center min-h-screen bg-gray-900 text-white p-4 md:p-8">
      <div className="w-full max-w-4xl">
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700 gap-4">
          <h1 className="text-xl md:text-2xl font-bold text-yellow-400">🛒 متجر العملات</h1>
          <div className="flex flex-col md:flex-row gap-3 md:gap-4 items-center w-full md:w-auto">
            <div className="bg-gray-900 px-4 py-2 rounded-lg border border-gray-700 w-full md:w-auto text-center">
              <span className="text-sm text-gray-400">رصيدك: </span>
              <span className="font-bold text-yellow-400">{wallet.balance_coins} 🪙</span>
            </div>
            {!isEmbedded && (
              <button
                onClick={() => router.back()}
                className="w-full md:w-auto text-sm bg-red-600 px-4 py-2 rounded hover:bg-red-700 transition-colors font-bold"
              >
                رجوع ✖
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          {packages.map((pkg, index) => (
            <div
              key={index}
              className={`bg-gray-800 rounded-2xl p-6 flex flex-col items-center border-2 transition-transform hover:scale-105 ${
                pkg.popular
                  ? "border-yellow-500 shadow-[0_0_15px_rgba(234,179,8,0.3)]"
                  : "border-gray-700"
              }`}
            >
              {pkg.popular && (
                <span className="bg-yellow-500 text-black text-xs font-bold px-3 py-1 rounded-full mb-4">
                  الأكثر مبيعاً 🔥
                </span>
              )}
              <span className="text-5xl mb-4">🪙</span>
              <h2 className="text-2xl font-bold text-yellow-400 mb-2">{pkg.coins} عملة</h2>
              <p className="text-gray-400 mb-6">${pkg.usd} دولار</p>
              <button
                onClick={() => handleBuy(pkg.usd, pkg.coins)}
                disabled={isProcessing}
                className="w-full py-3 bg-blue-600 rounded-lg font-bold hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {isProcessing ? "جاري المعالجة..." : `شراء بـ $${pkg.usd}`}
              </button>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}