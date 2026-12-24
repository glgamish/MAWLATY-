"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Room, RoomEvent, Track, RemoteTrack } from "livekit-client";
import { useSequentialRoomConnectDisconnect } from "@livekit/components-react";
import { supabase } from "../../utils/supabaseClient";
import AdminGateLogo from "../../components/AdminGateLogo";

export default function ClientPortal() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [username, setUsername] = useState("");
  const [isLogin, setIsLogin] = useState(true);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [wallet, setWallet] = useState<any>(null);

  const [token, setToken] = useState<string | null>(null);
  const [roomName, setRoomName] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [isMatching, setIsMatching] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);

  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [friendStatus, setFriendStatus] = useState<string>("none");

  const [isLocalMain, setIsLocalMain] = useState(false);
  const [overlayUrl, setOverlayUrl] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [showFilterHint, setShowFilterHint] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const room = useMemo(() => new Room(), []);
  const { connect, disconnect } = useSequentialRoomConnectDisconnect(room);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

  const hideOldOverlayButton = (doc: Document) => {
    const hide = () => {
      doc.querySelectorAll("a, button, [role='button'], div, span").forEach((el) => {
        const text = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
        const isBack =
          text.includes("اغلاق") || text.includes("إغلاق") || text.includes("العودة") ||
          text.includes("رجوع") || text.includes("عودة") || text.includes("close") || text.includes("back");
        if (isBack && el.children.length <= 4) {
          (el as HTMLElement).style.setProperty("display", "none", "important");
        }
      });
    };
    hide();
    const obs = new MutationObserver(hide);
    if (doc.body) obs.observe(doc.body, { childList: true, subtree: true });
    const timer = setInterval(hide, 400);
    setTimeout(() => { clearInterval(timer); obs.disconnect(); }, 8000);
  };

  const playGiftSound = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.1);
      gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) { console.error("Audio playback failed", e); }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchWallet(session.user.id);
      else setIsAuthLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) fetchWallet(session.user.id);
      else { setWallet(null); setIsAuthLoading(false); }
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchWallet = async (userId: string) => {
    const { data, error } = await supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle();
    if (data) {
      setWallet(data);
      if (data.role === "host") { router.push("/host"); return; }
      if (data.role === "admin") { router.push("/admin"); return; }
    } else if (!error) {
      const { data: newWallet } = await supabase
        .from("wallets")
        .insert([{ user_id: userId, balance_coins: 1000, role: "user" }])
        .select().single();
      if (newWallet) setWallet(newWallet);
    }
    setIsAuthLoading(false);
  };

  useEffect(() => {
    if (partnerId) {
      const fetchProfileAndStatus = async () => {
        const { data: profile } = await supabase.from("profiles").select("*").eq("id", partnerId).single();
        setPartnerProfile(profile);
        if (session?.user?.id) {
          const { data: friendship } = await supabase.from("friends").select("status")
            .or(`and(user_id.eq.${session.user.id},friend_id.eq.${partnerId}),and(user_id.eq.${partnerId},friend_id.eq.${session.user.id})`)
            .maybeSingle();
          if (friendship) setFriendStatus(friendship.status);
          else setFriendStatus("none");
        }
      };
      fetchProfileAndStatus();
    }
  }, [partnerId, session]);

  const handleAddFriend = async () => {
    if (!session?.user?.id || !partnerId) return;
    try {
      const { error } = await supabase.from("friends")
        .insert([{ user_id: session.user.id, friend_id: partnerId, status: "pending" }]);
      if (error) {
        if (error.code === "23505") alert("لقد أرسلت طلب صداقة بالفعل!");
        else throw error;
      } else {
        alert("تم إرسال طلب الصداقة بنجاح!");
        setFriendStatus("pending");
      }
    } catch { alert("حدث خطأ أثناء إرسال الطلب."); }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isWaiting && session?.user?.id) {
      interval = setInterval(async () => {
        try {
          const res = await fetch(`${API_URL}/api/status/${session.user.id}`);
          const data = await res.json();
          if (data.matched) {
            setToken(data.token); setRoomName(data.roomName); setLivekitUrl(data.url);
            setIsWaiting(false);
            if (data.partnerId) setPartnerId(data.partnerId);
          }
        } catch (err) { console.error("Polling error", err); }
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [isWaiting, session, API_URL]);

  useEffect(() => {
    if (!token || !livekitUrl) return;
    const connectToRoom = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert("متصفحك يمنع الوصول للكاميرا. يرجى استخدام HTTPS.");
          return;
        }
        await connect(livekitUrl, token);
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);
        setCameraOn(true); setMicOn(true);
        const localVideoTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
        if (localVideoTrack && localVideoRef.current) localVideoTrack.attach(localVideoRef.current);
      } catch (err: any) {
        console.error("Failed to connect or enable camera:", err);
        alert(`سبب المشكلة: ${err.name} - ${err.message}`);
      }
    };
    connectToRoom();
    return () => { disconnect(); };
  }, [token, livekitUrl, connect, disconnect, room]);

  useEffect(() => {
    const handleTrackSubscribed = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Video && remoteVideoRef.current) track.attach(remoteVideoRef.current);
      else if (track.kind === Track.Kind.Audio) track.attach();
    };
    const handleLocalTrackPublished = (pub: any) => {
      if (pub.track?.kind === Track.Kind.Video && localVideoRef.current) pub.track.attach(localVideoRef.current);
    };
    room.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    room.on(RoomEvent.LocalTrackPublished, handleLocalTrackPublished);
    return () => {
      room.off(RoomEvent.TrackSubscribed, handleTrackSubscribed);
      room.off(RoomEvent.LocalTrackPublished, handleLocalTrackPublished);
    };
  }, [room]);

  useEffect(() => {
    if (!overlayUrl) return;
    window.history.pushState({ overlay: true }, "");
    const onPop = () => setOverlayUrl(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [overlayUrl]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    if (!isLogin) {
      if (password !== confirmPassword) { setAuthError("كلمتا المرور غير متطابقتين"); return; }
      if (username.trim().length < 2) { setAuthError("الرجاء إدخال اسم مستعار"); return; }
    }
    setAuthBusy(true);
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.user) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            username: username.trim(),
            updated_at: new Date().toISOString(),
          });
        }
        alert("تم إنشاء الحساب! جاري تسجيل الدخول...");
        setIsLogin(true);
      }
    } catch (error: any) { setAuthError(error.message); }
    finally { setAuthBusy(false); }
  };

  const startMatching = async () => {
    if (!session?.user?.id) return;
    setIsMatching(true);
    try {
      const res = await fetch(`${API_URL}/api/match`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: session.user.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to match");
      if (data.matched) {
        setToken(data.token); setRoomName(data.roomName); setLivekitUrl(data.url);
        if (data.partnerId) setPartnerId(data.partnerId);
      } else { setIsWaiting(true); }
    } catch (err: any) { alert(`عذراً: ${err.message}`); }
    finally { setIsMatching(false); }
  };

  const cancelWaiting = async () => {
    if (session?.user?.id) {
      await fetch(`${API_URL}/api/cancel`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: session.user.id }),
      });
    }
    setIsWaiting(false);
  };

  const toggleCamera = async () => {
    if (!room) return;
    await room.localParticipant.setCameraEnabled(!cameraOn);
    setCameraOn(!cameraOn);
  };
  const toggleMic = async () => {
    if (!room) return;
    await room.localParticipant.setMicrophoneEnabled(!micOn);
    setMicOn(!micOn);
  };

  const sendGift = async (giftId: string, cost: number, icon: string) => {
    if (!roomName || !session?.user?.id) return;
    playGiftSound();
    try {
      const res = await fetch(`${API_URL}/api/gift`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomName, giftId, costCoins: cost, senderId: session.user.id }),
      });
      const data = await res.json();
      if (data.success) {
        const payload = JSON.stringify({ type: "gift", icon });
        room.localParticipant.publishData(new TextEncoder().encode(payload), { reliable: true });
        if (session?.user?.id) fetchWallet(session.user.id);
      } else alert(`فشل الإرسال: ${data.error}`);
    } catch { alert("حدث خطأ في الاتصال"); }
  };

  const handleDisconnect = async () => {
    if (roomName) {
      try {
        await fetch(`${API_URL}/api/leave`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roomName }),
        });
        if (session?.user?.id) fetchWallet(session.user.id);
      } catch (err) { console.error(err); }
    }
    disconnect(); setToken(null); setRoomName(null); setLivekitUrl(null);
    setPartnerId(null); setPartnerProfile(null); setFriendStatus("none");
    setIsLocalMain(false);
  };

  if (isAuthLoading) {
    return (<div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">جاري التحميل...</div>);
  }

  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white p-4">
        <div className="w-full max-w-sm flex justify-start mb-4">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="text-sm bg-gray-800 hover:bg-gray-700 border border-gray-700 px-4 py-2 rounded-lg font-bold"
          >
            ← رجوع لاختيار البوابة
          </button>
        </div>

        <AdminGateLogo text="Mawlaty | مولاتي" colorClass="text-blue-400" />

        <div className="w-full max-w-sm bg-gray-800/90 backdrop-blur rounded-2xl shadow-2xl border border-blue-500/30 overflow-hidden">
          {/* تبويبات */}
          <div className="flex">
            <button
              type="button"
              onClick={() => { setIsLogin(true); setAuthError(""); }}
              className={`flex-1 py-4 font-bold transition-colors ${
                isLogin ? "bg-blue-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"
              }`}
            >
              دخول
            </button>
            <button
              type="button"
              onClick={() => { setIsLogin(false); setAuthError(""); }}
              className={`flex-1 py-4 font-bold transition-colors ${
                !isLogin ? "bg-blue-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"
              }`}
            >
              تسجيل جديد
            </button>
          </div>

          <form onSubmit={handleAuth} className="flex flex-col gap-3 p-6">
            {authError && <p className="text-red-400 text-sm bg-red-950/50 p-2 rounded-lg">{authError}</p>}

            {!isLogin && (
              <input
                type="text"
                placeholder="الاسم المستعار"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}

            <input
              type="email" placeholder="البريد الإلكتروني" required
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500"
            />

            <input
              type="password" placeholder="كلمة المرور" required
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500"
            />

            {!isLogin && (
              <input
                type="password" placeholder="تأكيد كلمة المرور" required
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}

            {isLogin && (
              <button
                type="button"
                onClick={() => alert("ميزة استعادة كلمة المرور ستُضاف قريبًا")}
                className="text-xs text-blue-400 self-start hover:underline"
              >
                نسيت كلمة المرور؟
              </button>
            )}

            <button
              type="submit" disabled={authBusy}
              className="mt-2 p-3 bg-blue-600 rounded-xl font-black text-lg shadow-[0_5px_0_#1d4ed8] active:shadow-[0_0px_0_#1d4ed8] active:translate-y-[5px] hover:bg-blue-500 disabled:opacity-50"
            >
              {authBusy ? "جاري التنفيذ..." : isLogin ? "تسجيل الدخول" : "إنشاء الحساب"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white select-none overflow-x-hidden w-full">
      <div
        className="absolute top-0 left-0 w-full bg-gray-800/95 backdrop-blur px-3 md:px-4 pb-3 md:pb-4 flex flex-wrap justify-between items-center shadow-lg z-10 gap-2"
        style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
      >
        <div className="flex gap-3 md:gap-6 items-center">
          <div className="flex items-center gap-2 bg-gray-900 px-3 py-2 rounded-xl border border-yellow-600/40">
            <span className="text-2xl">🪙</span>
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] text-gray-400">رصيدك</span>
              <span className="text-lg md:text-xl font-black text-yellow-400">
                {wallet?.balance_coins || 0}
              </span>
            </div>
          </div>
          <button
            type="button" onClick={() => setOverlayUrl("/store")}
            className="text-xs md:text-sm bg-yellow-600 px-3 py-2 rounded-lg hover:bg-yellow-700 transition-colors font-bold text-black shadow-lg"
          >
            شحن 🛒
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:gap-4">
          <button type="button" onClick={() => setOverlayUrl("/friends")}
            className="text-xs md:text-sm bg-green-600 px-3 py-2 rounded-lg hover:bg-green-700 transition-colors">
            الأصدقاء 👥
          </button>
          <button type="button" onClick={() => setOverlayUrl("/profile")}
            className="text-xs md:text-sm bg-blue-600 px-3 py-2 rounded-lg hover:bg-blue-700 transition-colors">
            الملف
          </button>
          <button
            onClick={() => { handleDisconnect(); supabase.auth.signOut(); }}
            className="text-xs md:text-sm bg-red-600 px-3 py-2 rounded-lg hover:bg-red-700"
          >
            خروج
          </button>
        </div>
      </div>

      <h1
        className="text-2xl md:text-3xl font-black mb-6 bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent"
        style={{ marginTop: "calc(6rem + env(safe-area-inset-top, 24px))" }}
      >
        Mawlaty | مولاتي
      </h1>

      {!token ? (
        <div className="flex flex-col items-center gap-4 px-4 text-center w-full max-w-md">
          {isWaiting ? (
            <>
              <div className="w-16 h-16 border-4 border-yellow-500/40 border-t-yellow-400 rounded-full animate-spin" />
              <p className="text-yellow-400 text-base md:text-lg animate-pulse font-bold">
                ⏳ في غرفة الانتظار... جاري البحث عن شريك
              </p>
              <button
                onClick={cancelWaiting}
                className="px-6 py-3 bg-gray-700 rounded-xl hover:bg-gray-600 font-bold shadow-[0_4px_0_#374151] active:shadow-[0_0px_0_#374151] active:translate-y-[4px]"
              >
                إلغاء البحث
              </button>
            </>
          ) : (
            <>
              <p className="text-gray-400 text-sm md:text-base">
                اضغط للبحث عن شريك محادثة عشوائي
              </p>

              <button
                onClick={startMatching}
                disabled={isMatching}
                className="w-full px-10 py-5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 font-black text-xl shadow-[0_8px_0_#1e3a8a,0_12px_20px_rgba(59,130,246,0.35)] active:shadow-[0_0px_0_#1e3a8a,0_4px_8px_rgba(59,130,246,0.2)] active:translate-y-[8px] transition-all"
              >
                {isMatching ? "جاري البحث..." : "Find Match"}
              </button>

              <div className="flex items-center gap-3 mt-4">
                <button
                  type="button"
                  onClick={() => setShowFilterHint(true)}
                  className="flex flex-col items-center gap-1 bg-gray-800/80 hover:bg-gray-700 border border-gray-700 px-4 py-3 rounded-xl min-w-[86px]"
                >
                  <svg viewBox="0 0 24 24" className="w-6 h-6 text-pink-400" fill="currentColor">
                    <path d="M12 2a5 5 0 100 10 5 5 0 000-10zm0 12c-4.42 0-8 2.24-8 5v1a1 1 0 001 1h14a1 1 0 001-1v-1c0-2.76-3.58-5-8-5z"/>
                  </svg>
                  <span className="text-[10px] text-gray-300">فلتر الجنس</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFilterHint(true)}
                  className="flex flex-col items-center gap-1 bg-gray-800/80 hover:bg-gray-700 border border-gray-700 px-4 py-3 rounded-xl min-w-[86px]"
                >
                  <svg viewBox="0 0 24 24" className="w-6 h-6 text-green-400" fill="currentColor">
                    <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm6.93 6h-2.95a15.6 15.6 0 00-1.38-3.56A8.03 8.03 0 0118.93 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14a8.08 8.08 0 010-4h3.38a16.5 16.5 0 000 4H4.26zm.81 2h2.95c.32 1.25.78 2.45 1.38 3.56A7.99 7.99 0 015.07 16zm2.95-8H5.07a7.99 7.99 0 014.33-3.56A15.6 15.6 0 008.02 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66a14.6 14.6 0 010-4h4.68a14.6 14.6 0 010 4zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8.03 8.03 0 01-4.33 3.56zM16.36 14a16.5 16.5 0 000-4h3.38a8.08 8.08 0 010 4h-3.38z"/>
                  </svg>
                  <span className="text-[10px] text-gray-300">فلتر الدولة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFilterHint(true)}
                  className="flex flex-col items-center gap-1 bg-gray-800/80 hover:bg-gray-700 border border-gray-700 px-4 py-3 rounded-xl min-w-[86px]"
                >
                  <svg viewBox="0 0 24 24" className="w-6 h-6 text-blue-400" fill="currentColor">
                    <path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"/>
                  </svg>
                  <span className="text-[10px] text-gray-300">إعدادات</span>
                </button>
              </div>

              {showFilterHint && (
                <div className="fixed inset-0 z-[150] bg-black/80 flex items-center justify-center p-4">
                  <div className="bg-gray-800 rounded-2xl p-6 max-w-xs w-full border border-gray-700 text-center">
                    <p className="text-lg font-bold mb-2">قريبًا</p>
                    <p className="text-sm text-gray-400 mb-4">
                      فلاتر الجنس والدولة وإعدادات الكاميرا ستكون متاحة في تحديث قادم.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowFilterHint(false)}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-bold"
                    >
                      حسناً
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center relative w-full px-2 md:px-0">
          <p className="mb-4 text-sm md:text-base text-green-400 font-bold">
            Connected: {roomName}
          </p>

          {partnerProfile && (
            <div className="absolute top-0 right-2 md:right-0 bg-gray-800/95 p-3 md:p-4 rounded-xl flex flex-col items-end gap-2 z-20 shadow-lg border border-gray-600">
              <div className="flex items-center gap-2 md:gap-4">
                <img src={partnerProfile.avatar_url || "https://via.placeholder.com/50"} alt="Avatar"
                  className="w-10 h-10 md:w-12 md:h-12 rounded-full object-cover border-2 border-blue-500" />
                <div className="text-right">
                  <p className="font-bold text-sm md:text-lg">{partnerProfile.username || "مستخدم مجهول"}</p>
                  <p className="text-[10px] md:text-xs text-gray-400">الهوايات: {partnerProfile.hobbies || "غير محدد"}</p>
                </div>
              </div>
              <button
                onClick={handleAddFriend} disabled={friendStatus !== "none"}
                className={`w-full mt-2 px-3 py-1 text-xs md:text-sm rounded-lg border ${
                  friendStatus === "none" ? "bg-blue-600 hover:bg-blue-700 border-blue-500 text-white"
                  : friendStatus === "pending" ? "bg-yellow-600/20 text-yellow-400 border-yellow-500/50 cursor-not-allowed"
                  : "bg-green-600/20 text-green-400 border-green-500/50 cursor-not-allowed"
                }`}
              >
                {friendStatus === "none" ? "+ إضافة كصديق" : friendStatus === "pending" ? "تم إرسال الطلب" : "صديق مقرب"}
              </button>
            </div>
          )}

          <div className="relative w-full max-w-4xl h-[55vh] md:h-[65vh] bg-black rounded-2xl overflow-hidden border border-gray-700 shadow-2xl mt-12 md:mt-4">
            <div
              onClick={() => setIsLocalMain(false)}
              className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                isLocalMain ? "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-blue-500 shadow-xl"
                : "inset-0 w-full h-full z-10"
              }`}
            >
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">
                {partnerProfile?.username || "Partner"}
              </span>
            </div>

            <div
              onClick={() => setIsLocalMain(true)}
              className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                isLocalMain ? "inset-0 w-full h-full z-10"
                : "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-blue-500 shadow-xl"
              }`}
            >
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">You</span>
            </div>

            <button
              type="button" onClick={() => setIsLocalMain((prev) => !prev)}
              className="absolute top-3 left-3 z-30 bg-black/70 hover:bg-black/90 text-white text-xs md:text-sm px-3 py-2 rounded-full border border-gray-600 shadow"
            >
              🔄 تبديل
            </button>

            {/* أزرار تحكم الكاميرا/المايك السريعة */}
            <div className="absolute top-3 right-3 z-30 flex gap-2">
              <button type="button" onClick={toggleCamera}
                className={`w-10 h-10 rounded-full flex items-center justify-center shadow ${cameraOn ? "bg-gray-800/80" : "bg-red-600"}`}
                title={cameraOn ? "إيقاف الكاميرا" : "تشغيل الكاميرا"}>
                🎥
              </button>
              <button type="button" onClick={toggleMic}
                className={`w-10 h-10 rounded-full flex items-center justify-center shadow ${micOn ? "bg-gray-800/80" : "bg-red-600"}`}
                title={micOn ? "كتم المايك" : "تشغيل المايك"}>
                🎤
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 md:gap-4 mt-6 md:mt-8 bg-gray-800/90 p-2 md:p-4 rounded-2xl shadow-lg border border-gray-700 justify-center max-w-full">
            {[
              { id: "11111111-1111-1111-1111-111111111111", cost: 10, icon: "🌹", bg: "bg-yellow-500", sh: "#b45309" },
              { id: "22222222-2222-2222-2222-222222222222", cost: 50, icon: "❤️", bg: "bg-red-500", sh: "#b91c1c" },
              { id: "33333333-3333-3333-3333-333333333333", cost: 100, icon: "🧸", bg: "bg-blue-500", sh: "#1d4ed8" },
              { id: "44444444-4444-4444-4444-444444444444", cost: 500, icon: "👑", bg: "bg-purple-500", sh: "#7e22ce" },
              { id: "55555555-5555-5555-5555-555555555555", cost: 1000, icon: "💎", bg: "bg-teal-500", sh: "#0f766e" },
            ].map((g) => (
              <button key={g.id} onClick={() => sendGift(g.id, g.cost, g.icon)}
                className={`w-12 h-12 md:w-16 md:h-16 text-2xl md:text-3xl ${g.bg} rounded-xl shadow-[0_4px_0_${g.sh}] active:shadow-[0_0px_0_${g.sh}] active:translate-y-[4px]`}>
                {g.icon}
              </button>
            ))}
          </div>

          <button
            onClick={handleDisconnect}
            className="mt-6 md:mt-8 px-8 py-3 bg-red-600 rounded-xl font-bold shadow-[0_5px_0_#991b1b] active:shadow-[0_0px_0_#991b1b] active:translate-y-[5px] hover:bg-red-500 w-full md:w-auto"
          >
            Disconnect
          </button>
        </div>
      )}

      {overlayUrl && (
        <div className="fixed inset-0 z-[100] bg-gray-900 flex flex-col">
          <div
            className="bg-gray-800 px-3 pb-3 flex items-center justify-between border-b border-gray-700 shadow"
            style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
          >
            <button type="button" onClick={() => window.history.back()}
              className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-bold">
              ← رجوع للمكالمة
            </button>
            <span className="text-sm text-gray-300 font-bold">
              {overlayUrl === "/store" ? "الشحن" : overlayUrl === "/profile" ? "الملف الشخصي" : "الأصدقاء"}
            </span>
          </div>
          <iframe src={overlayUrl} className="flex-1 w-full border-0 bg-gray-900" allow="camera; microphone"
            onLoad={(e) => { try { const doc = e.currentTarget.contentDocument; if (doc) hideOldOverlayButton(doc); } catch {} }} />
        </div>
      )}
    </main>
  );
}