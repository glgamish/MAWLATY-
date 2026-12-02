"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../utils/supabaseClient";

export default function AdminPortal() {
  const [session, setSession] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [pendingHosts, setPendingHosts] = useState<any[]>([]);
  const [allHosts, setAllHosts] = useState<any[]>([]);
  const [financials, setFinancials] = useState<any>(null); 
  
  const [isLoading, setIsLoading] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setIsAuthLoading(false);
      if (session) fetchData();
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) fetchData();
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const res1 = await fetch(`http://${window.location.hostname}:3001/api/admin/pending`);
      const data1 = await res1.json();
      if (data1.hosts) setPendingHosts(data1.hosts);

      const { data: hosts } = await supabase.from('wallets').select('user_id, level, commission_rate, total_earned_coins').eq('role', 'host').eq('onboarding_status', 'approved');
      if (hosts) setAllHosts(hosts);

      const res2 = await fetch(`http://${window.location.hostname}:3001/api/admin/financials`);
      const data2 = await res2.json();
      if (!data2.error) setFinancials(data2);

    } catch (err) { console.error(err); } finally { setIsLoading(false); }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault(); setAuthError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (error: any) { setAuthError(error.message); }
  };

  const handleEvaluateOnboard = async (hostId: string, status: 'approved' | 'rejected') => {
    if (!session?.user?.id) return;
    try {
      const res = await fetch(`http://${window.location.hostname}:3001/api/admin/evaluate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostId, adminId: session.user.id, status, notes: status === 'approved' ? 'تم الاعتماد' : 'مرفوضة' }),
      });
      if (res.ok) { alert('تم التحديث!'); fetchData(); }
    } catch (err) { alert("حدث خطأ"); }
  };

  const runLevelEvaluation = async () => {
    setIsEvaluating(true);
    try {
      const res = await fetch(`http://${window.location.hostname}:3001/api/admin/evaluate-levels`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        fetchData();
      } else {
        alert(data.error);
      }
    } catch (err) { alert("فشل الاتصال بالخادم"); } finally { setIsEvaluating(false); }
  };

  if (isAuthLoading) return <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">جاري التحميل...</div>;

  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white p-4">
        <h1 className="text-2xl md:text-3xl font-bold mb-8 text-green-400 text-center">لوحة الإدارة</h1>
        <form onSubmit={handleAuth} className="flex flex-col gap-4 w-full max-w-sm bg-gray-800 p-6 rounded-lg shadow-xl border border-green-500/30">
          {authError && <p className="text-red-400 text-sm">{authError}</p>}
          <input type="email" placeholder="البريد الإلكتروني" required value={email} onChange={(e) => setEmail(e.target.value)} className="p-3 rounded bg-gray-700 text-white" />
          <input type="password" placeholder="كلمة المرور" required value={password} onChange={(e) => setPassword(e.target.value)} className="p-3 rounded bg-gray-700 text-white" />
          <button type="submit" className="p-3 bg-green-600 rounded font-bold hover:bg-green-700">دخول الإدارة</button>
        </form>
      </main>
    );
  }

  return (
    <main className="flex flex-col items-center min-h-screen bg-gray-900 text-white p-4 md:p-8">
      <div className="w-full max-w-6xl">
        
        {/* 🔹 شريط علوي متجاوب */}
        <div className="flex flex-col md:flex-row justify-between items-center mb-8 bg-gray-800 p-4 rounded-xl border border-gray-700 shadow-lg gap-4">
          <h1 className="text-xl md:text-2xl font-bold text-green-400">🛡️ لوحة تحكم الإدارة</h1>
          <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end">
            <button onClick={fetchData} className="text-sm bg-blue-600 px-4 py-2 rounded hover:bg-blue-700">تحديث 🔄</button>
            <button onClick={() => supabase.auth.signOut()} className="text-sm bg-red-600 px-4 py-2 rounded hover:bg-red-700">خروج</button>
          </div>
        </div>

        {/* 🔹 الإحصائيات المالية متجاوبة */}
        {financials && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-gray-800 p-6 rounded-xl border border-green-500/30">
              <h3 className="text-sm text-gray-400 mb-1">أرباح المنصة</h3>
              <p className="text-2xl md:text-3xl font-bold text-green-400">{financials.totalPlatformRevenue} 🪙</p>
              <div className="text-[10px] md:text-xs text-gray-500 mt-2 space-y-1">
                <p>مكالمات: {financials.callPlatformRevenue}</p>
                <p>هدايا: {financials.giftPlatformRevenue}</p>
                <p>رسائل: {financials.msgPlatformRevenue}</p>
              </div>
            </div>

            <div className="bg-gray-800 p-6 rounded-xl border border-yellow-500/30">
              <h3 className="text-sm text-gray-400 mb-1">مبيعات الشحن</h3>
              <p className="text-2xl md:text-3xl font-bold text-yellow-400">${financials.totalTopupUsd}</p>
            </div>

            <div className="bg-gray-800 p-6 rounded-xl border border-blue-500/30">
              <h3 className="text-sm text-gray-400 mb-1">أموال المستخدمين</h3>
              <p className="text-2xl md:text-3xl font-bold text-blue-400">{financials.totalWalletBalance} 🪙</p>
            </div>

            <div className="bg-gray-800 p-6 rounded-xl border border-purple-500/30">
              <h3 className="text-sm text-gray-400 mb-1">أرباح المضيفات</h3>
              <p className="text-2xl md:text-3xl font-bold text-purple-400">{financials.totalHostEarnings} 🪙</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div>
            <div className="bg-gray-800 p-6 rounded-xl border border-green-500/30 mb-8 flex flex-col justify-between">
              <div className="mb-4">
                <h2 className="text-lg md:text-xl font-bold mb-2">تقييم مستويات المضيفات</h2>
                <p className="text-xs md:text-sm text-gray-400">يقوم بفحص الأرباح والساعات وترقية المضيفات تلقائياً.</p>
              </div>
              <button 
                onClick={runLevelEvaluation} 
                disabled={isEvaluating}
                className="w-full py-3 bg-green-600 hover:bg-green-700 rounded-lg font-bold transition-colors disabled:opacity-50 text-sm md:text-base"
              >
                {isEvaluating ? "جاري التقييم..." : "تشغيل التقييم الآن ⚙️"}
              </button>
            </div>

            <h2 className="text-lg md:text-xl font-bold mb-4">المضيفات المعتمدات</h2>
            <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs md:text-sm min-w-[400px]">
                <thead className="bg-gray-900 text-gray-400 sticky top-0">
                  <tr>
                    <th className="p-3">المعرف</th>
                    <th className="p-3">المستوى</th>
                    <th className="p-3">العمولة</th>
                    <th className="p-3">الأرباح</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {allHosts.map(h => (
                    <tr key={h.user_id}>
                      <td className="p-3 font-mono">{h.user_id.split('-')[0]}...</td>
                      <td className="p-3"><span className={`px-2 py-1 rounded text-xs whitespace-nowrap ${h.level === 4 ? 'bg-purple-600' : h.level === 3 ? 'bg-blue-600' : h.level === 2 ? 'bg-green-600' : 'bg-gray-600'}`}>Lvl {h.level}</span></td>
                      <td className="p-3 text-yellow-400 whitespace-nowrap">{(h.commission_rate * 100).toFixed(0)}%</td>
                      <td className="p-3 text-green-400">{h.total_earned_coins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h2 className="text-lg md:text-xl font-bold mb-4">طلبات الانضمام</h2>
            <div className="flex flex-col gap-4">
              {pendingHosts.map(host => (
                <div key={host.user_id} className="bg-gray-800 p-4 rounded-xl border border-yellow-500/30">
                  <p className="font-bold mb-3 text-xs md:text-sm break-all">معرف: <span className="font-mono text-gray-400">{host.user_id}</span></p>
                  <div className="flex gap-2">
                    <button onClick={() => handleEvaluateOnboard(host.user_id, 'rejected')} className="flex-1 py-2 text-sm bg-red-600/20 text-red-400 border border-red-500/50 rounded hover:bg-red-600 hover:text-white transition-colors">رفض</button>
                    <button onClick={() => handleEvaluateOnboard(host.user_id, 'approved')} className="flex-1 py-2 text-sm bg-green-600/20 text-green-400 border border-green-500/50 rounded hover:bg-green-600 hover:text-white transition-colors">اعتماد</button>
                  </div>
                </div>
              ))}
              {pendingHosts.length === 0 && <p className="text-gray-500 text-sm">لا توجد طلبات جديدة.</p>}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}