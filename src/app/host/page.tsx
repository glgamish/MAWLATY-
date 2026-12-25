"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Room, RoomEvent, Track, RemoteTrack } from "livekit-client";
import { useSequentialRoomConnectDisconnect } from "@livekit/components-react";
import { supabase } from "../../utils/supabaseClient";
import AdminGateLogo from "../../components/AdminGateLogo";
import HostFaceVerify from "../../components/HostFaceVerify";
import { BeautyVideoProcessor, BeautyPreset } from "../../utils/beautyProcessor";

const BEAUTY_PRESETS: { value: BeautyPreset; label: string }[] = [
  { value: "none", label: "بدون" },
  { value: "soft", label: "تنعيم" },
  { value: "glow", label: "إشراق" },
];

export default function HostPortal() {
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
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [roomName, setRoomName] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [isMatching, setIsMatching] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [standbySeconds, setStandbySeconds] = useState(0);

  const [activeGift, setActiveGift] = useState<string | null>(null);

  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [friendStatus, setFriendStatus] = useState<string>("none");

  const [isLocalMain, setIsLocalMain] = useState(false);
  const [overlayUrl, setOverlayUrl] = useState<string | null>(null);
  const [showFaceVerify, setShowFaceVerify] = useState(false);

  // 🔹 فلتر تجميلي خفيف
  const [beautyPreset, setBeautyPreset] = useState<BeautyPreset>("none");
  const beautyPresetRef = useRef<BeautyPreset>("none");
  const beautyRef = useRef<BeautyVideoProcessor | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const callStartRef = useRef<number | null>(null);
  const dailyLoginSentRef = useRef(false);

  const room = useMemo(() => new Room(), []);
  const { connect, disconnect } = useSequentialRoomConnectDisconnect(room);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

  const hideOldOverlayButton = (doc: Document) => {
    const hide = () => {
      doc.querySelectorAll("a, button, [role='button'], div, span").forEach((el) => {
        const text = (el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
        const isBack =
          text.includes("اغلاق") ||
          text.includes("إغلاق") ||
          text.includes("العودة") ||
          text.includes("رجوع") ||
          text.includes("عودة") ||
          text.includes("close") ||
          text.includes("back");
        if (isBack && el.children.length <= 4) {
          (el as HTMLElement).style.setProperty("display", "none", "important");
        }
      });
    };
    hide();
    const obs = new MutationObserver(hide);
    if (doc.body) obs.observe(doc.body, { childList: true, subtree: true });
    const timer = setInterval(hide, 400);
    setTimeout(() => {
      clearInterval(timer);
      obs.disconnect();
    }, 8000);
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
      else {
        setWallet(null);
        setIsAuthLoading(false);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchWallet = async (userId: string) => {
    const { data } = await supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle();
    if (data) {
      setWallet(data);
      if (data.role === "admin") {
        router.push("/admin");
        return;
      }
      if (data.role === "host" && data.onboarding_status === "approved" && !dailyLoginSentRef.current) {
        dailyLoginSentRef.current = true;
        fetch("/api/missions/event", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hostId: userId, event: "daily_login" }),
        }).catch(() => {});
      }
    } else {
      const { data: created } = await supabase
        .from("wallets")
        .insert([{ user_id: userId, balance_coins: 1000, role: "user" }])
        .select()
        .single();
      if (created) setWallet(created);
    }
    setIsAuthLoading(false);
  };

  useEffect(() => {
    if (partnerId) {
      const fetchProfileAndStatus = async () => {
        const { data: profile } = await supabase.from("profiles").select("*").eq("id", partnerId).single();
        setPartnerProfile(profile);

        if (session?.user?.id) {
          const { data: friendship } = await supabase
            .from("friends")
            .select("status")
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
      const { error } = await supabase
        .from("friends")
        .insert([{ user_id: session.user.id, friend_id: partnerId, status: "pending" }]);
      if (error) {
        if (error.code === "23505") alert("لقد أرسلت طلب صداقة بالفعل!");
        else throw error;
      } else {
        alert("تم إرسال طلب الصداقة بنجاح!");
        setFriendStatus("pending");
      }
    } catch {
      alert("حدث خطأ أثناء إرسال الطلب.");
    }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isWaiting && session?.user?.id) {
      interval = setInterval(async () => {
        try {
          const res = await fetch(`${API_URL}/api/status/${session.user.id}`);
          const data = await res.json();
          if (data.matched) {
            setToken(data.token);
            setRoomName(data.roomName);
            setLivekitUrl(data.url);
            setIsWaiting(false);
            if (data.partnerId) setPartnerId(data.partnerId);
          }
        } catch (err) {
          console.error("Polling error", err);
        }
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [isWaiting, session, API_URL]);

  useEffect(() => {
    if (!isWaiting) {
      setStandbySeconds(0);
      return;
    }
    setStandbySeconds(0);
    const t = setInterval(() => setStandbySeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isWaiting]);

  useEffect(() => {
    let walletInterval: NodeJS.Timeout;
    if (token && session?.user?.id) {
      walletInterval = setInterval(() => {
        fetchWallet(session.user.id);
      }, 3000);
    }
    return () => clearInterval(walletInterval);
  }, [token, session]);

  useEffect(() => {
    if (!token || !livekitUrl) return;
    const connectToRoom = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert("متصفحك يمنع الوصول للكاميرا. يرجى استخدام HTTPS.");
          return;
        }
        await connect(livekitUrl, token);
        callStartRef.current = Date.now();
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);

        const localVideoTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
        if (localVideoTrack && localVideoRef.current) {
          localVideoTrack.attach(localVideoRef.current);
        }
      } catch (err: any) {
        console.error("Failed to connect or enable camera:", err);
        alert(`سبب المشكلة: ${err.name} - ${err.message}`);
      }
    };
    connectToRoom();
    return () => {
      disconnect();
    };
  }, [token, livekitUrl, connect, disconnect, room]);

  useEffect(() => {
    const handleTrackSubscribed = (track: RemoteTrack) => {
      if (track.kind === Track.Kind.Video && remoteVideoRef.current) {
        track.attach(remoteVideoRef.current);
      } else if (track.kind === Track.Kind.Audio) {
        track.attach();
      }
    };

    const handleLocalTrackPublished = async (pub: any) => {
      if (!pub.track || pub.track.kind !== Track.Kind.Video) return;

      if (localVideoRef.current) {
        pub.track.attach(localVideoRef.current);
      }

      // 🔹 تطبيق فلتر التجميل على كاميرا المضيفة فقط
      if (pub.source === Track.Source.Camera && typeof pub.track.setProcessor === "function") {
        try {
          const processor = new BeautyVideoProcessor();
          processor.setPreset(beautyPresetRef.current);
          beautyRef.current = processor;
          await pub.track.setProcessor(processor);

          // إعادة ربط الفيديو المحلي ليُظهر الإطارات المُعالَجة
          if (localVideoRef.current) {
            pub.track.detach(localVideoRef.current);
            pub.track.attach(localVideoRef.current);
          }
        } catch (e) {
          console.error("[Beauty] processor apply failed:", e);
        }
      }
    };

    room.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    room.on(RoomEvent.LocalTrackPublished, handleLocalTrackPublished);
    return () => {
      room.off(RoomEvent.TrackSubscribed, handleTrackSubscribed);
      room.off(RoomEvent.LocalTrackPublished, handleLocalTrackPublished);
    };
  }, [room]);

  useEffect(() => {
    const handleDataReceived = (payload: Uint8Array) => {
      const str = new TextDecoder().decode(payload);
      try {
        const data = JSON.parse(str);
        if (data.type === "gift") {
          setActiveGift(data.icon);
          if (session?.user?.id) {
            fetchWallet(session.user.id);
            fetch("/api/missions/event", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ hostId: session.user.id, event: "gift_received", amount: 1 }),
            }).catch(() => {});
          }
          setTimeout(() => setActiveGift(null), 2500);
        }
      } catch {}
    };
    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room, session]);

  useEffect(() => {
    if (!overlayUrl) return;
    window.history.pushState({ overlay: true }, "");
    const onPop = () => setOverlayUrl(null);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
    };
  }, [overlayUrl]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    if (!isLogin) {
      if (password !== confirmPassword) {
        setAuthError("كلمتا المرور غير متطابقتين");
        return;
      }
      if (username.trim().length < 2) {
        setAuthError("الرجاء إدخال اسم مستعار");
        return;
      }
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
    } catch (error: any) {
      setAuthError(error.message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleApply = async () => {
    if (!session?.user?.id) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/onboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: session.user.id }),
      });
      if (res.ok) {
        alert("تم إرسال طلبك للإدارة بنجاح!");
        fetchWallet(session.user.id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const startMatching = async () => {
    if (!session?.user?.id) return;
    setIsMatching(true);
    try {
      const res = await fetch(`${API_URL}/api/match`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: session.user.id }),
      });
      if (!res.ok) throw new Error("Failed to match");
      const data = await res.json();
      if (data.matched) {
        setToken(data.token);
        setRoomName(data.roomName);
        setLivekitUrl(data.url);
        if (data.partnerId) setPartnerId(data.partnerId);
      } else {
        setIsWaiting(true);
      }
    } catch (err: any) {
      alert(`حدث خطأ: ${err.message}`);
    } finally {
      setIsMatching(false);
    }
  };

  const cancelWaiting = async () => {
    if (session?.user?.id) {
      await fetch(`${API_URL}/api/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: session.user.id }),
      });
    }
    setIsWaiting(false);
  };

  // 🔹 تبديل فلتر التجميل
  const changeBeauty = (preset: BeautyPreset) => {
    setBeautyPreset(preset);
    beautyPresetRef.current = preset;
    if (beautyRef.current) {
      beautyRef.current.setPreset(preset);
    }
  };

  const handleDisconnect = async () => {
    // 🎯 حدث مدة المكالمة قبل القطع
    if (callStartRef.current && session?.user?.id) {
      const durationSec = (Date.now() - callStartRef.current) / 1000;
      if (durationSec > 60) {
        fetch("/api/missions/event", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hostId: session.user.id, event: "call_completed", amount: 1 }),
        }).catch(() => {});
      }
    }
    callStartRef.current = null;

    // 🔹 إيقاف معالج الفلتر قبل القطع
    try {
      const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
      const camTrack: any = camPub?.track;
      if (camTrack?.stopProcessor) {
        await camTrack.stopProcessor();
      }
    } catch (e) {
      console.warn("[Beauty] stopProcessor failed:", e);
    }
    beautyRef.current = null;

    if (roomName) {
      try {
        await fetch(`${API_URL}/api/leave`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ roomName }),
        });
        if (session?.user?.id) fetchWallet(session.user.id);
      } catch (err) {
        console.error(err);
      }
    }
    disconnect();
    setToken(null);
    setRoomName(null);
    setLivekitUrl(null);
    setPartnerId(null);
    setPartnerProfile(null);
    setFriendStatus("none");
    setIsLocalMain(false);
  };

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  };

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">
        جاري التحميل...
      </div>
    );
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

        <AdminGateLogo text="Mawlaty | مولاتي" colorClass="text-pink-400" />

        <div className="w-full max-w-sm bg-gray-800/90 backdrop-blur rounded-2xl shadow-2xl border border-pink-500/30 overflow-hidden">
          <div className="flex">
            <button
              type="button"
              onClick={() => {
                setIsLogin(true);
                setAuthError("");
              }}
              className={`flex-1 py-4 font-bold transition-colors ${
                isLogin ? "bg-pink-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"
              }`}
            >
              دخول
            </button>
            <button
              type="button"
              onClick={() => {
                setIsLogin(false);
                setAuthError("");
              }}
              className={`flex-1 py-4 font-bold transition-colors ${
                !isLogin ? "bg-pink-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"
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
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500"
              />
            )}

            <input
              type="email"
              placeholder="البريد الإلكتروني"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500"
            />

            <input
              type="password"
              placeholder="كلمة المرور"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500"
            />

            {!isLogin && (
              <input
                type="password"
                placeholder="تأكيد كلمة المرور"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500"
              />
            )}

            {isLogin && (
              <button
                type="button"
                onClick={() => alert("ميزة استعادة كلمة المرور ستُضاف قريبًا")}
                className="text-xs text-pink-400 self-start hover:underline"
              >
                نسيت كلمة المرور؟
              </button>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="mt-2 p-3 bg-pink-600 rounded-xl font-black text-lg shadow-[0_5px_0_#be185d] active:shadow-[0_0px_0_#be185d] active:translate-y-[5px] hover:bg-pink-500 disabled:opacity-50"
            >
              {authBusy ? "جاري التنفيذ..." : isLogin ? "تسجيل الدخول" : "إنشاء الحساب"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (wallet?.role === "user" || !wallet?.role) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white p-4">
        <div className="bg-gray-800 p-8 rounded-2xl shadow-xl border border-gray-700 text-center max-w-md w-full">
          <span className="text-6xl mb-4 block">🌟</span>
          <h2 className="text-2xl font-bold mb-4">هل تريدين الانضمام كمضيفة؟</h2>
          <p className="text-gray-400 mb-6">انضمي إلى فريقنا، استقبلي مكالمات، وأربحي أموالاً حقيقية.</p>
          <button
            onClick={() => setShowFaceVerify(true)}
            disabled={isSubmitting}
            className="w-full py-3 bg-pink-600 rounded-xl font-bold hover:bg-pink-700 disabled:opacity-50 shadow-[0_5px_0_#be185d] active:shadow-[0_0px_0_#be185d] active:translate-y-[5px]"
          >
            {isSubmitting ? "جاري الإرسال..." : "التحقق من الوجه والتقديم كمضيفة"}
          </button>

          {showFaceVerify && (
            <HostFaceVerify
              onCancel={() => setShowFaceVerify(false)}
              onVerified={async () => {
                setShowFaceVerify(false);
                await handleApply();
              }}
            />
          )}

          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-4 text-sm text-gray-400 hover:text-white"
          >
            تسجيل خروج
          </button>
        </div>
      </main>
    );
  }

  if (wallet?.role === "host" && wallet?.onboarding_status === "pending") {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white p-4">
        <div className="bg-gray-800 p-8 rounded-2xl shadow-xl border border-yellow-500/30 text-center max-w-md w-full">
          <span className="text-6xl mb-4 block animate-pulse">⏳</span>
          <h2 className="text-2xl font-bold mb-4 text-yellow-400">طلبك قيد المراجعة</h2>
          <p className="text-gray-400 mb-6">سيتواصل معك فريق الإدارة قريباً.</p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="w-full py-3 bg-gray-700 rounded-xl font-bold hover:bg-gray-600"
          >
            تسجيل خروج
          </button>
        </div>
      </main>
    );
  }

  if (wallet?.role === "host" && wallet?.onboarding_status === "approved") {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white select-none relative overflow-x-hidden w-full">
        {activeGift && (
          <div className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none">
            <div className="text-9xl animate-bounce drop-shadow-[0_0_30px_rgba(255,255,255,0.8)]">
              {activeGift}
            </div>
          </div>
        )}

        <div
          className="absolute top-0 left-0 w-full bg-gray-800/95 backdrop-blur px-3 md:px-4 pb-3 md:pb-4 flex flex-wrap justify-between items-center shadow-lg z-10 border-b border-pink-500/20 gap-2"
          style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
        >
          <div className="flex flex-wrap gap-3 md:gap-5 items-center">
            <div className="flex items-center gap-2 bg-gray-900 px-3 py-2 rounded-xl border border-yellow-600/40">
              <span className="text-2xl">🪙</span>
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] text-gray-400">قابل للسحب</span>
                <span className="text-lg md:text-xl font-black text-yellow-400">
                  {wallet?.balance_coins || 0}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-gray-900 px-3 py-2 rounded-xl border border-green-600/40">
              <span className="text-2xl">💰</span>
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] text-gray-400">إجمالي الأرباح</span>
                <span className="text-lg md:text-xl font-black text-green-400">
                  {wallet?.total_earned_coins || 0}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOverlayUrl("/store")}
              className="text-xs md:text-sm bg-yellow-600 px-3 py-2 rounded-lg hover:bg-yellow-700 font-bold text-black shadow-lg"
            >
              شحن 🛒
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-3">
            <button
              type="button"
              onClick={() => setOverlayUrl("/host/missions")}
              className="text-xs md:text-sm bg-purple-600 px-3 py-2 rounded-lg hover:bg-purple-700 transition-colors"
            >
              المهام 🎯
            </button>
            <button
              type="button"
              onClick={() => setOverlayUrl("/friends")}
              className="text-xs md:text-sm bg-green-600 px-3 py-2 rounded-lg hover:bg-green-700 transition-colors"
            >
              الأصدقاء 👥
            </button>
            <button
              type="button"
              onClick={() => setOverlayUrl("/profile")}
              className="text-xs md:text-sm bg-pink-600 px-3 py-2 rounded-lg hover:bg-pink-700"
            >
              الملف
            </button>
            <button
              onClick={() => {
                handleDisconnect();
                supabase.auth.signOut();
              }}
              className="text-xs md:text-sm bg-red-600 px-3 py-2 rounded-lg hover:bg-red-700"
            >
              خروج
            </button>
          </div>
        </div>

        <h1
          className="text-2xl md:text-3xl font-black mb-6 bg-gradient-to-r from-pink-400 to-fuchsia-400 bg-clip-text text-transparent"
          style={{ marginTop: "calc(6rem + env(safe-area-inset-top, 24px))" }}
        >
          Mawlaty | مولاتي
        </h1>

        {!token ? (
          <div className="flex flex-col items-center gap-4 px-4 text-center w-full max-w-md">
            {isWaiting ? (
              <>
                <div className="flex flex-col items-center gap-2 w-full bg-gray-800/70 border border-yellow-500/40 rounded-2xl p-5">
                  <span className="text-xs text-gray-400">وضع الاستعداد</span>
                  <p className="text-yellow-400 text-base md:text-lg font-bold animate-pulse">
                    📡 أنتِ متصلة... بانتظار اتصال زبون
                  </p>
                  <div className="text-3xl font-black text-yellow-300 tracking-widest font-mono">
                    {fmtTime(standbySeconds)}
                  </div>
                </div>
                <button
                  onClick={cancelWaiting}
                  className="px-6 py-3 bg-gray-700 rounded-xl hover:bg-gray-600 font-bold shadow-[0_4px_0_#374151] active:shadow-[0_0px_0_#374151] active:translate-y-[4px]"
                >
                  إيقاف الاستعداد
                </button>
              </>
            ) : (
              <>
                <div className="flex flex-col items-center gap-2 w-full bg-gray-800/60 border border-gray-700 rounded-2xl p-4">
                  <span className="flex items-center gap-2 text-sm text-gray-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    أنتِ الآن غير متصلة
                  </span>
                  <span className="text-[11px] text-gray-500">
                    اضغطي الزر أدناه للدخول في وضع الاستعداد
                  </span>
                </div>

                <button
                  onClick={startMatching}
                  disabled={isMatching}
                  className="w-full px-8 py-5 bg-gradient-to-r from-pink-600 to-fuchsia-600 rounded-2xl hover:from-pink-500 hover:to-fuchsia-500 disabled:opacity-50 font-black text-lg md:text-xl shadow-[0_8px_0_#9d174d,0_12px_20px_rgba(236,72,153,0.35)] active:shadow-[0_0px_0_#9d174d,0_4px_8px_rgba(236,72,153,0.2)] active:translate-y-[8px] transition-all"
                >
                  {isMatching ? "جاري الاتصال..." : "دخول في وضع الاستعداد"}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center relative w-full px-2 md:px-0">
            <p className="mb-4 text-sm md:text-base text-green-400 font-bold">
              متصل بالغرفة: {roomName}
            </p>

            {partnerProfile && (
              <div className="absolute top-0 right-2 md:right-0 bg-gray-800/95 p-3 md:p-4 rounded-xl flex flex-col items-end gap-2 z-20 shadow-lg border border-gray-600">
                <div className="flex items-center gap-2 md:gap-4">
                  <img
                    src={partnerProfile.avatar_url || "https://via.placeholder.com/50"}
                    alt="Avatar"
                    className="w-10 h-10 md:w-12 md:h-12 rounded-full object-cover border-2 border-pink-500"
                  />
                  <div className="text-right">
                    <p className="font-bold text-sm md:text-lg">
                      {partnerProfile.username || "مستخدم مجهول"}
                    </p>
                    <p className="text-[10px] md:text-xs text-gray-400">
                      الهوايات: {partnerProfile.hobbies || "غير محدد"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handleAddFriend}
                  disabled={friendStatus !== "none"}
                  className={`w-full mt-2 px-3 py-1 text-xs md:text-sm rounded-lg border ${
                    friendStatus === "none"
                      ? "bg-pink-600 hover:bg-pink-700 border-pink-500 text-white"
                      : friendStatus === "pending"
                      ? "bg-yellow-600/20 text-yellow-400 border-yellow-500/50 cursor-not-allowed"
                      : "bg-green-600/20 text-green-400 border-green-500/50 cursor-not-allowed"
                  }`}
                >
                  {friendStatus === "none"
                    ? "+ إضافة كصديق"
                    : friendStatus === "pending"
                    ? "تم إرسال الطلب"
                    : "صديق مقرب"}
                </button>
              </div>
            )}

            <div className="relative w-full max-w-4xl h-[55vh] md:h-[65vh] bg-black rounded-2xl overflow-hidden border border-gray-700 shadow-2xl mt-12 md:mt-4">
              <div
                onClick={() => setIsLocalMain(false)}
                className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                  isLocalMain
                    ? "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-pink-500 shadow-xl"
                    : "inset-0 w-full h-full z-10"
                }`}
              >
                <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">
                  {partnerProfile?.username || "Client"}
                </span>
              </div>

              <div
                onClick={() => setIsLocalMain(true)}
                className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                  isLocalMain
                    ? "inset-0 w-full h-full z-10"
                    : "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-pink-500 shadow-xl"
                }`}
              >
                <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">
                  You
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsLocalMain((prev) => !prev)}
                className="absolute top-3 left-3 z-30 bg-black/70 hover:bg-black/90 text-white text-xs md:text-sm px-3 py-2 rounded-full border border-gray-600 shadow"
                title="تبديل حجم الشاشة"
              >
                🔄 تبديل
              </button>
            </div>

            {/* 🔹 شريط فلاتر التجميل */}
            <div className="flex items-center gap-1.5 mt-4 bg-gray-800/80 rounded-full p-1.5 border border-gray-700">
              <span className="text-[11px] text-gray-400 px-2">✨ فلتر</span>
              {BEAUTY_PRESETS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeBeauty(value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    beautyPreset === value
                      ? "bg-pink-600 text-white"
                      : "bg-transparent text-gray-300 hover:bg-gray-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={handleDisconnect}
              className="mt-5 md:mt-6 px-8 py-3 bg-red-600 rounded-xl font-bold shadow-[0_5px_0_#991b1b] active:shadow-[0_0px_0_#991b1b] active:translate-y-[5px] hover:bg-red-500 w-full md:w-auto"
            >
              إنهاء المكالمة
            </button>
          </div>
        )}

        {overlayUrl && (
          <div className="fixed inset-0 z-[100] bg-gray-900 flex flex-col">
            <div
              className="bg-gray-800 px-3 pb-3 flex items-center justify-between border-b border-gray-700 shadow"
              style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
            >
              <button
                type="button"
                onClick={() => window.history.back()}
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-bold"
              >
                ← رجوع للمكالمة
              </button>
              <span className="text-sm text-gray-300 font-bold">
                {overlayUrl === "/store"
                  ? "الشحن"
                  : overlayUrl === "/profile"
                  ? "الملف الشخصي"
                  : overlayUrl === "/friends"
                  ? "الأصدقاء"
                  : overlayUrl === "/host/missions"
                  ? "المهام"
                  : ""}
              </span>
            </div>
            <iframe
              src={overlayUrl}
              className="flex-1 w-full border-0 bg-gray-900"
              allow="camera; microphone"
              onLoad={(e) => {
                try {
                  const doc = e.currentTarget.contentDocument;
                  if (doc) hideOldOverlayButton(doc);
                } catch {}
              }}
            />
          </div>
        )}
      </main>
    );
  }

  return null;
}