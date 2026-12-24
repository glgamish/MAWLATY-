"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Room, RoomEvent, Track, RemoteTrack } from "livekit-client";
import { useSequentialRoomConnectDisconnect } from "@livekit/components-react";
import { supabase } from "../../utils/supabaseClient";
import AdminGateLogo from "../../components/AdminGateLogo";
import HostFaceVerify from "../../components/HostFaceVerify";

export default function HostPortal() {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLogin, setIsLogin] = useState(true);
  const [authError, setAuthError] = useState("");

  const [wallet, setWallet] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [roomName, setRoomName] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [isMatching, setIsMatching] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);

  const [activeGift, setActiveGift] = useState<string | null>(null);

  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [friendStatus, setFriendStatus] = useState<string>("none");

  const [isLocalMain, setIsLocalMain] = useState(false);
  const [overlayUrl, setOverlayUrl] = useState<string | null>(null);
  const [showFaceVerify, setShowFaceVerify] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  // 🔹 تتبّع وقت بدء المكالمة لحساب مدة المكالمة الناجحة (مهمة يومية/أسبوعية)
  const callStartRef = useRef<number | null>(null);
  // 🔹 حتى لا نرسل حدث daily_login أكثر من مرة في نفس جلسة الصفحة
  const dailyLoginSentRef = useRef(false);

  const room = useMemo(() => new Room(), []);
  const { connect, disconnect } = useSequentialRoomConnectDisconnect(room);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

  const hideOldOverlayButton = (doc: Document) => {
    const hide = () => {
      doc
        .querySelectorAll("a, button, [role='button'], div, span")
        .forEach((el) => {
          const text = (el.textContent || "")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();
          const isBack =
            text.includes("اغلاق") ||
            text.includes("إغلاق") ||
            text.includes("العودة") ||
            text.includes("رجوع") ||
            text.includes("عودة") ||
            text.includes("close") ||
            text.includes("back");
          if (isBack && el.children.length <= 4) {
            (el as HTMLElement).style.setProperty(
              "display",
              "none",
              "important"
            );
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
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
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
    const { data } = await supabase
      .from("wallets")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (data) {
      setWallet(data);
      if (data.role === "admin") {
        router.push("/admin");
        return;
      }

      // 🔹 تسجيل حدث الحضور اليومي مرة واحدة بعد تأكيد أن المستخدمة مضيفة معتمدة
      if (
        data.role === "host" &&
        data.onboarding_status === "approved" &&
        !dailyLoginSentRef.current
      ) {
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
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", partnerId)
          .single();
        setPartnerProfile(profile);

        if (session?.user?.id) {
          const { data: friendship } = await supabase
            .from("friends")
            .select("status")
            .or(
              `and(user_id.eq.${session.user.id},friend_id.eq.${partnerId}),and(user_id.eq.${partnerId},friend_id.eq.${session.user.id})`
            )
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
        .insert([
          { user_id: session.user.id, friend_id: partnerId, status: "pending" },
        ]);
      if (error) {
        if (error.code === "23505") alert("لقد أرسلت طلب صداقة بالفعل!");
        else throw error;
      } else {
        alert("تم إرسال طلب الصداقة بنجاح!");
        setFriendStatus("pending");
      }
    } catch (err) {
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
        callStartRef.current = Date.now(); // 🔹 بدء توقيت المكالمة

        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);

        const localVideoTrack = room.localParticipant.getTrackPublication(
          Track.Source.Camera
        )?.track;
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
    const handleLocalTrackPublished = (pub: any) => {
      if (pub.track?.kind === Track.Kind.Video && localVideoRef.current) {
        pub.track.attach(localVideoRef.current);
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
            // 🔹 حدث استلام هدية (مهمة يومية/أسبوعية)
            fetch("/api/missions/event", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                hostId: session.user.id,
                event: "gift_received",
                amount: 1,
              }),
            }).catch(() => {});
          }
          setTimeout(() => setActiveGift(null), 2500);
        }
      } catch (e) {}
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
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        alert("تم إنشاء الحساب! جاري تسجيل الدخول...");
        setIsLogin(true);
      }
    } catch (error: any) {
      setAuthError(error.message);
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

  const handleDisconnect = async () => {
    // 🔹 حساب مدة المكالمة قبل قطع الاتصال، وإرسال حدث إن كانت > 60 ثانية
    if (callStartRef.current && session?.user?.id) {
      const durationSec = (Date.now() - callStartRef.current) / 1000;
      if (durationSec > 60) {
        fetch("/api/missions/event", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hostId: session.user.id,
            event: "call_completed",
            amount: 1,
          }),
        }).catch(() => {});
      }
    }
    callStartRef.current = null;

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

  if (isAuthLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">
        جاري التحميل...
      </div>
    );
  }

  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white p-4">
        <div className="w-full max-w-sm flex justify-start mb-4">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="text-sm bg-gray-700 hover:bg-gray-600 px-4 py-2 rounded-lg font-bold"
          >
            ← رجوع لاختيار البوابة
          </button>
        </div>

        <AdminGateLogo
          text={`Mawlaty | مولاتي - ${
            isLogin ? "تسجيل الدخول" : "إنشاء حساب"
          }`}
          colorClass="text-pink-400"
        />
        <form
          onSubmit={handleAuth}
          className="flex flex-col gap-4 w-full max-w-sm bg-gray-800 p-6 rounded-lg shadow-xl border border-pink-500/30"
        >
          {authError && <p className="text-red-400 text-sm">{authError}</p>}
          <input
            type="email"
            placeholder="البريد الإلكتروني"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="p-3 rounded bg-gray-700 text-white"
          />
          <input
            type="password"
            placeholder="كلمة المرور"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="p-3 rounded bg-gray-700 text-white"
          />
          <button
            type="submit"
            className="p-3 bg-pink-600 rounded font-bold hover:bg-pink-700"
          >
            {isLogin ? "دخول" : "تسجيل"}
          </button>
          <p
            className="text-sm text-center text-gray-400 cursor-pointer"
            onClick={() => setIsLogin(!isLogin)}
          >
            {isLogin
              ? "ليس لديك حساب؟ سجل الآن"
              : "لديك حساب بالفعل؟ سجل دخولك"}
          </p>
        </form>
      </main>
    );
  }

  if (wallet?.role === "user" || !wallet?.role) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white p-4">
        <div className="bg-gray-800 p-8 rounded-xl shadow-xl border border-gray-700 text-center max-w-md w-full">
          <span className="text-6xl mb-4 block">🌟</span>
          <h2 className="text-2xl font-bold mb-4">هل تريدين الانضمام كمضيفة؟</h2>
          <p className="text-gray-400 mb-6">
            انضمي إلى فريقنا، استقبلي مكالمات، وأربحي أموالاً حقيقية.
          </p>
          <button
            onClick={() => setShowFaceVerify(true)}
            disabled={isSubmitting}
            className="w-full py-3 bg-pink-600 rounded-lg font-bold hover:bg-pink-700 disabled:opacity-50"
          >
            {isSubmitting
              ? "جاري الإرسال..."
              : "التحقق من الوجه والتقديم كمضيفة"}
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
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white p-4">
        <div className="bg-gray-800 p-8 rounded-xl shadow-xl border border-yellow-500/30 text-center max-w-md w-full">
          <span className="text-6xl mb-4 block animate-pulse">⏳</span>
          <h2 className="text-2xl font-bold mb-4 text-yellow-400">
            طلبك قيد المراجعة
          </h2>
          <p className="text-gray-400 mb-6">سيتواصل معك فريق الإدارة قريباً.</p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="w-full py-3 bg-gray-700 rounded-lg font-bold hover:bg-gray-600"
          >
            تسجيل خروج
          </button>
        </div>
      </main>
    );
  }

  if (wallet?.role === "host" && wallet?.onboarding_status === "approved") {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white select-none relative overflow-x-hidden w-full">
        {activeGift && (
          <div className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none">
            <div className="text-9xl animate-bounce drop-shadow-[0_0_30px_rgba(255,255,255,0.8)]">
              {activeGift}
            </div>
          </div>
        )}

        <div
          className="absolute top-0 left-0 w-full bg-gray-800 px-3 md:px-4 pb-3 md:pb-4 flex flex-wrap justify-between items-center shadow-lg z-10 border-b border-pink-500/20 gap-2"
          style={{
            paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))",
          }}
        >
          <div className="flex flex-wrap gap-3 md:gap-6 items-center">
            <div className="flex flex-col">
              <span className="text-xs text-gray-400">الرصيد</span>
              <span className="text-base md:text-xl font-bold text-yellow-400">
                {wallet?.balance_coins || 0} 🪙
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-gray-400">الأرباح</span>
              <span className="text-base md:text-xl font-bold text-green-400">
                {wallet?.total_earned_coins || 0} 💰
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOverlayUrl("/store")}
              className="text-xs md:text-sm bg-yellow-600 px-3 py-2 rounded hover:bg-yellow-700 transition-colors font-bold text-black shadow-lg"
            >
              شحن 🛒
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:gap-4">
            <button
              type="button"
              onClick={() => setOverlayUrl("/host/missions")}
              className="text-xs md:text-sm bg-purple-600 px-3 py-2 rounded hover:bg-purple-700 transition-colors"
            >
              المهام 🎯
            </button>
            <button
              type="button"
              onClick={() => setOverlayUrl("/friends")}
              className="text-xs md:text-sm bg-green-600 px-3 py-2 rounded hover:bg-green-700 transition-colors"
            >
              الأصدقاء 👥
            </button>
            <button
              type="button"
              onClick={() => setOverlayUrl("/profile")}
              className="text-xs md:text-sm bg-pink-600 px-3 py-2 rounded hover:bg-pink-700"
            >
              الملف
            </button>
            <button
              onClick={() => {
                handleDisconnect();
                supabase.auth.signOut();
              }}
              className="text-xs md:text-sm bg-red-600 px-3 py-2 rounded hover:bg-red-700"
            >
              خروج
            </button>
          </div>
        </div>

        <h1
          className="text-2xl md:text-3xl font-bold mb-8 text-pink-400"
          style={{
            marginTop: "calc(6rem + env(safe-area-inset-top, 24px))",
          }}
        >
          Mawlaty | مولاتي
        </h1>

        {!token ? (
          <div className="flex flex-col items-center gap-4 px-4 text-center">
            {isWaiting ? (
              <>
                <p className="text-yellow-400 text-base md:text-lg animate-pulse">
                  📡 أنتِ الآن متصلة... بانتظار اتصال زبون
                </p>
                <button
                  onClick={cancelWaiting}
                  className="px-6 py-3 bg-gray-600 rounded-lg hover:bg-gray-700 font-bold"
                >
                  إيقاف الاستعداد
                </button>
              </>
            ) : (
              <button
                onClick={startMatching}
                disabled={isMatching}
                className="px-8 md:px-10 py-4 md:py-5 bg-pink-600 rounded-2xl hover:bg-pink-700 disabled:opacity-50 font-bold text-lg md:text-xl shadow-[0_6px_0_#be185d] active:shadow-[0_0px_0_#be185d] active:translate-y-[6px]"
              >
                {isMatching ? "جاري الاتصال..." : "دخول في وضع الاستعداد"}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center relative w-full px-2 md:px-0">
            <p className="mb-4 text-sm md:text-base text-green-400">
              متصل بالغرفة: {roomName}
            </p>

            {partnerProfile && (
              <div className="absolute top-0 right-2 md:right-0 bg-gray-800/90 p-3 md:p-4 rounded-xl flex flex-col items-end gap-2 z-20 shadow-lg border border-gray-600">
                <div className="flex items-center gap-2 md:gap-4">
                  <img
                    src={
                      partnerProfile.avatar_url ||
                      "https://via.placeholder.com/50"
                    }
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
                  className={`w-full mt-2 px-3 py-1 text-xs md:text-sm rounded border ${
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

            <div className="relative w-full max-w-4xl h-[55vh] md:h-[65vh] bg-black rounded-xl overflow-hidden border border-gray-700 shadow-lg mt-12 md:mt-4">
              <div
                onClick={() => setIsLocalMain(false)}
                className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                  isLocalMain
                    ? "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-pink-500 shadow-xl"
                    : "inset-0 w-full h-full z-10"
                }`}
              >
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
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
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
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

            <button
              onClick={handleDisconnect}
              className="mt-6 md:mt-8 px-8 py-3 bg-red-600 rounded-xl font-bold shadow-[0_5px_0_#991b1b] active:shadow-[0_0px_0_#991b1b] active:translate-y-[5px] hover:bg-red-500 w-full md:w-auto"
            >
              إنهاء المكالمة
            </button>
          </div>
        )}

        {overlayUrl && (
          <div className="fixed inset-0 z-[100] bg-gray-900 flex flex-col">
            <div
              className="bg-gray-800 px-3 pb-3 flex items-center justify-between border-b border-gray-700 shadow"
              style={{
                paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))",
              }}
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