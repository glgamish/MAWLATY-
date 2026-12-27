"use client";

import { useRef, useState, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../utils/supabaseClient";

interface Props {
  text?: string;
  colorClass?: string;
  className?: string;
  children?: ReactNode;
}

export default function AdminGateLogo({
  text,
  colorClass = "text-white",
  className = "mb-8 text-center",
  children,
}: Props) {
  const router = useRouter();
  const pressTimer = useRef<NodeJS.Timeout | null>(null);

  const [gateOpen, setGateOpen] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const startPress = () => {
    pressTimer.current = setTimeout(() => {
      setGateOpen(true);
      setAdminMode(false);
      setCode("");
      setError("");
    }, 2500);
  };

  const cancelPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
  };

  const verifyCode = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/verify-gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        if (res.status === 429) {
          setError("محاولات كثيرة. حاول بعد دقيقة.");
        } else {
          setError("رمز الدخول غير صحيح");
        }
        return;
      }

      setAdminMode(true);
      setGateOpen(false);
      setCode("");
      setError("");
    } catch {
      setError("فشل الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;

      const { data: wallet } = await supabase
        .from("wallets")
        .select("role")
        .eq("user_id", data.user.id)
        .maybeSingle();

      const role = wallet?.role;
      if (!["admin", "supervisor", "moderator"].includes(role)) {
        await supabase.auth.signOut();
        throw new Error("هذا الحساب لا يملك صلاحية دخول الإدارة");
      }

      setAdminMode(false);
      router.push("/admin");
    } catch (err: any) {
      setError(err?.message || "فشل تسجيل الدخول");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(e) => e.preventDefault()}
        className={`select-none cursor-pointer ${className}`}
      >
        {children ? children : (
          <h1 className={`text-2xl sm:text-3xl md:text-4xl font-bold px-3 leading-tight break-words ${colorClass}`}>
            {text}
          </h1>
        )}
      </div>

      {gateOpen && (
        <div className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-sm border border-gray-600 shadow-2xl">
            <h2 className="text-lg font-bold mb-4 text-red-400 text-center">بوابة دخول الإدارة</h2>
            <input
              type="password"
              placeholder="رمز الدخول السري"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full p-3 rounded bg-gray-700 text-white mb-4 outline-none focus:ring-2 focus:ring-red-500"
              disabled={loading}
            />
            {error && <p className="text-red-400 text-sm mb-2">{error}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={verifyCode}
                disabled={loading}
                className="flex-1 bg-red-600 hover:bg-red-700 py-2 rounded font-bold disabled:opacity-50"
              >
                {loading ? "جاري التحقق..." : "تحقق"}
              </button>
              <button
                type="button"
                onClick={() => { setGateOpen(false); setCode(""); setError(""); }}
                className="flex-1 bg-gray-600 hover:bg-gray-500 py-2 rounded font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {adminMode && (
        <div className="fixed inset-0 z-[300] bg-black/80 flex items-center justify-center p-4">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-sm border border-gray-600 shadow-2xl">
            <h2 className="text-lg font-bold mb-4 text-red-400 text-center">دخول الإدارة والمشرفين</h2>
            <form onSubmit={handleAdminLogin} className="flex flex-col gap-3">
              <input
                type="email" placeholder="البريد الإلكتروني" required
                value={email} onChange={(e) => setEmail(e.target.value)}
                className="p-3 rounded bg-gray-700 text-white outline-none focus:ring-2 focus:ring-red-500"
              />
              <input
                type="password" placeholder="كلمة المرور" required
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="p-3 rounded bg-gray-700 text-white outline-none focus:ring-2 focus:ring-red-500"
              />
              {error && <p className="text-red-400 text-sm">{error}</p>}
              <button
                type="submit" disabled={loading}
                className="p-3 bg-red-600 hover:bg-red-700 rounded font-bold disabled:opacity-50"
              >
                {loading ? "جاري الدخول..." : "دخول"}
              </button>
              <button
                type="button"
                onClick={() => { setAdminMode(false); setError(""); }}
                className="p-2 bg-gray-600 hover:bg-gray-500 rounded font-bold"
              >
                إلغاء
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}