"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Room, RoomEvent, Track, RemoteTrack } from "livekit-client";
import { useSequentialRoomConnectDisconnect } from "@livekit/components-react";
import { supabase } from "../../utils/supabaseClient";
import AdminGateLogo from "../../components/AdminGateLogo";
import HeroAnimation from "../../components/HeroAnimation";
import AnimatedBackground from "../../components/AnimatedBackground";
import HostFaceVerify from "../../components/HostFaceVerify";
import { BeautyVideoProcessor, BeautyPreset } from "../../utils/beautyProcessor";
import { authedFetch } from "../../utils/authedFetch";
import { useLang } from "../../i18n";

interface RecentCall {
  partnerId: string; name: string; avatar: string | null;
  role: "user" | "host"; level: number; isOnline: boolean; lastCallAt: string;
}

export default function HostPortal() {
  const router = useRouter();
  const { t, translateServerError, locale } = useLang();

  const beautyPresets = useMemo<{ value: BeautyPreset; label: string }[]>(
    () => [
      { value: "none", label: t("beauty_none") },
      { value: "soft", label: t("beauty_soft") },
      { value: "glow", label: t("beauty_glow") },
    ],
    [t]
  );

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
  const [directConnecting, setDirectConnecting] = useState<string | null>(null);

  const [activeGift, setActiveGift] = useState<string | null>(null);
  const [recentCalls, setRecentCalls] = useState<RecentCall[]>([]);

  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [friendStatus, setFriendStatus] = useState<string>("none");

  const [isLocalMain, setIsLocalMain] = useState(false);
  const [overlayUrl, setOverlayUrl] = useState<string | null>(null);
  const [showFaceVerify, setShowFaceVerify] = useState(false);

  const [beautyPreset, setBeautyPreset] = useState<BeautyPreset>("none");
  const beautyPresetRef = useRef<BeautyPreset>("none");
  const beautyRef = useRef<BeautyVideoProcessor | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const callStartRef = useRef<number | null>(null);

  const room = useMemo(() => new Room(), []);
  const { connect, disconnect } = useSequentialRoomConnectDisconnect(room);
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

  const formatRelativeTime = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return locale === "ar" ? "الآن" : "just now";
    if (mins < 60) return locale === "ar" ? `منذ ${mins} د` : `${mins}m ago`;
    const h = Math.floor(mins / 60);
    if (h < 24) return locale === "ar" ? `منذ ${h} س` : `${h}h ago`;
    const d = Math.floor(h / 24);
    return locale === "ar" ? `منذ ${d} ي` : `${d}d ago`;
  };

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
    try {
      const { data, error } = await supabase
        .from("wallets")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();

      if (data) {
        setWallet(data);
        if (data.role === "admin") { router.push("/admin"); return; }
        if (data.role === "host" && data.onboarding_status === "approved") {
          // ✅ منع تكرار daily_login عبر localStorage + التاريخ
          if (typeof window !== "undefined") {
            const today = new Date().toISOString().slice(0, 10);
            const key = `mawlaty_daily_login_${today}`;
            if (!localStorage.getItem(key)) {
              localStorage.setItem(key, "1");
              authedFetch(`${API_URL}/api/missions/event`, {
                method: "POST",
                body: JSON.stringify({ event: "daily_login" }),
              }).catch(() => {});
            }
          }
        }
      } else if (!error) {
        const { data: created } = await supabase
          .from("wallets")
          .insert([{ user_id: userId, balance_coins: 1000, role: "user" }])
          .select()
          .single();
        if (created) setWallet(created);
      }
    } catch (e) {
      console.error("[fetchWallet] failed:", e);
    } finally {
      setIsAuthLoading(false);
    }
  };

  useEffect(() => {
    if (!partnerId) return;
    const fetchProfileAndStatus = async () => {
      try {
        const { data: profile } = await supabase
          .from("profiles").select("*").eq("id", partnerId).single();
        setPartnerProfile(profile);
        if (session?.user?.id) {
          const { data: friendship } = await supabase
            .from("friends").select("status")
            .or(`and(user_id.eq.${session.user.id},friend_id.eq.${partnerId}),and(user_id.eq.${partnerId},friend_id.eq.${session.user.id})`)
            .maybeSingle();
          setFriendStatus(friendship ? friendship.status : "none");
        }
      } catch (e) { console.error("[partner profile] failed:", e); }
    };
    fetchProfileAndStatus();
  }, [partnerId, session?.user?.id]);

  const handleAddFriend = async () => {
    if (!session?.user?.id || !partnerId) return;
    try {
      const { error } = await supabase
        .from("friends")
        .insert([{ user_id: session.user.id, friend_id: partnerId, status: "pending" }]);
      if (error) {
        if (error.code === "23505") alert(t("add_friend_exists"));
        else throw error;
      } else {
        alert(t("add_friend_sent"));
        setFriendStatus("pending");
      }
    } catch {
      alert(t("add_friend_error"));
    }
  };

  // ✅ Polling مع إلغاء
  useEffect(() => {
    if (!isWaiting || !session?.user?.id) return;
    let cancelled = false;
    const userId = session.user.id;
    const interval = setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await authedFetch(`${API_URL}/api/status/${userId}`);
        if (cancelled) return;
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data.matched) {
          setToken(data.token);
          setRoomName(data.roomName);
          setLivekitUrl(data.url);
          setIsWaiting(false);
          if (data.partnerId) setPartnerId(data.partnerId);
        }
      } catch (err) { console.error("Polling error", err); }
    }, 3000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [isWaiting, session?.user?.id, API_URL]);

  useEffect(() => {
    if (!isWaiting) { setStandbySeconds(0); return; }
    setStandbySeconds(0);
    const tt = setInterval(() => setStandbySeconds((s) => s + 1), 1000);
    return () => clearInterval(tt);
  }, [isWaiting]);

  useEffect(() => {
    if (!token || !roomName || !session?.user?.id) return;
    const beat = setInterval(() => {
      authedFetch(`${API_URL}/api/call/heartbeat`, {
        method: "POST", body: JSON.stringify({ roomName }),
      }).catch(() => {});
    }, 30000);
    return () => clearInterval(beat);
  }, [token, roomName, session?.user?.id, API_URL]);

  useEffect(() => {
    if (!token || !session?.user?.id) return;
    const id = session.user.id;
    const walletInterval = setInterval(() => { fetchWallet(id); }, 3000);
    return () => clearInterval(walletInterval);
  }, [token, session?.user?.id]);

  // جلب آخر المكالمات
  useEffect(() => {
    if (!session?.user?.id || token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authedFetch(`${API_URL}/api/recent-matches`);
        if (cancelled) return;
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        setRecentCalls(Array.isArray(data.matches) ? data.matches : []);
      } catch (e) { console.error("recent calls error:", e); }
    })();
    return () => { cancelled = true; };
  }, [session?.user?.id, token, API_URL]);

  useEffect(() => {
    if (!token || !livekitUrl) return;
    const connectToRoom = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert(t("camera_blocked"));
          return;
        }
        await connect(livekitUrl, token);
        callStartRef.current = Date.now();
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);
        const localVideoTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
        if (localVideoTrack && localVideoRef.current) localVideoTrack.attach(localVideoRef.current);
      } catch (err: any) {
        console.error("Failed to connect or enable camera:", err);
        alert(`${t("problem_reason")} ${err.name} - ${err.message}`);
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
    const handleLocalTrackPublished = async (pub: any) => {
      if (!pub.track || pub.track.kind !== Track.Kind.Video) return;
      if (localVideoRef.current) pub.track.attach(localVideoRef.current);
      if (pub.source === Track.Source.Camera && typeof pub.track.setProcessor === "function") {
        try {
          const processor = new BeautyVideoProcessor();
          processor.setPreset(beautyPresetRef.current);
          beautyRef.current = processor;
          await pub.track.setProcessor(processor);
          if (localVideoRef.current) {
            pub.track.detach(localVideoRef.current);
            pub.track.attach(localVideoRef.current);
          }
        } catch (e) { console.error("[Beauty] processor apply failed:", e); }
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
            authedFetch(`${API_URL}/api/missions/event`, {
              method: "POST", body: JSON.stringify({ event: "gift_received", amount: 1 }),
            }).catch(() => {});
          }
          setTimeout(() => setActiveGift(null), 2500);
        }
      } catch {}
    };
    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => { room.off(RoomEvent.DataReceived, handleDataReceived); };
  }, [room, session?.user?.id, API_URL]);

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
      if (password !== confirmPassword) { setAuthError(t("auth_passwords_mismatch")); return; }
      if (username.trim().length < 2) { setAuthError(t("auth_nickname_short")); return; }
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
        alert(t("auth_signup_success"));
        setIsLogin(true);
      }
    } catch (error: any) { setAuthError(error.message); }
    finally { setAuthBusy(false); }
  };

  // ✅ معالجة أخطاء handleApply
  const handleApply = async () => {
    if (!session?.user?.id) return;
    setIsSubmitting(true);
    try {
      const res = await authedFetch(`${API_URL}/api/onboard`, {
        method: "POST", body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        alert(t("host_apply_success"));
        fetchWallet(session.user.id);
      } else {
        alert(translateServerError(data?.error) || t("error"));
      }
    } catch (err: any) {
      console.error("[handleApply] failed:", err);
      alert(err?.message || t("connection_error"));
    } finally {
      setIsSubmitting(false);
    }
  };

  // ✅ startMatching يستخدم رسالة الخادم
  const startMatching = async () => {
    if (!session?.user?.id) return;
    setIsMatching(true);
    try {
      const res = await authedFetch(`${API_URL}/api/match`, {
        method: "POST", body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(translateServerError(data?.error) || "Failed to match");
      }
      if (data.matched) {
        setToken(data.token);
        setRoomName(data.roomName);
        setLivekitUrl(data.url);
        if (data.partnerId) setPartnerId(data.partnerId);
      } else {
        setIsWaiting(true);
      }
    } catch (err: any) {
      alert(`${t("error_prefix")} ${err.message}`);
    } finally {
      setIsMatching(false);
    }
  };

  const cancelWaiting = async () => {
    if (session?.user?.id) {
      await authedFetch(`${API_URL}/api/cancel`, {
        method: "POST", body: JSON.stringify({}),
      }).catch(() => {});
    }
    setIsWaiting(false);
  };

  const handleDirectMatch = async (targetPartnerId: string) => {
    if (isMatching || directConnecting) return;
    setDirectConnecting(targetPartnerId);
    try {
      if (isWaiting) {
        await authedFetch(`${API_URL}/api/cancel`, {
          method: "POST", body: JSON.stringify({}),
        }).catch(() => {});
        setIsWaiting(false);
      }
      const res = await authedFetch(`${API_URL}/api/match/direct`, {
        method: "POST", body: JSON.stringify({ partnerId: targetPartnerId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(translateServerError(data?.error) || t("error"));
        return;
      }
      if (data.matched) {
        setToken(data.token);
        setRoomName(data.roomName);
        setLivekitUrl(data.url);
        setPartnerId(targetPartnerId);
      }
    } catch (err: any) {
      alert(err.message || t("connection_error"));
    } finally {
      setDirectConnecting(null);
    }
  };

  const changeBeauty = (preset: BeautyPreset) => {
    setBeautyPreset(preset);
    beautyPresetRef.current = preset;
    if (beautyRef.current) beautyRef.current.setPreset(preset);
  };

  const handleDisconnect = async () => {
    if (callStartRef.current && session?.user?.id) {
      const durationSec = (Date.now() - callStartRef.current) / 1000;
      if (durationSec > 60) {
        authedFetch(`${API_URL}/api/missions/event`, {
          method: "POST", body: JSON.stringify({ event: "call_completed", amount: 1 }),
        }).catch(() => {});
      }
    }
    callStartRef.current = null;

    try {
      const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
      const camTrack: any = camPub?.track;
      if (camTrack?.stopProcessor) await camTrack.stopProcessor();
    } catch (e) { console.warn("[Beauty] stopProcessor failed:", e); }
    beautyRef.current = null;

    if (roomName) {
      try {
        await authedFetch(`${API_URL}/api/leave`, {
          method: "POST", body: JSON.stringify({ roomName }),
        });
        if (session?.user?.id) fetchWallet(session.user.id);
      } catch (err) { console.error(err); }
    }

    disconnect();
    setToken(null); setRoomName(null); setLivekitUrl(null);
    setPartnerId(null); setPartnerProfile(null); setFriendStatus("none");
    setIsLocalMain(false);
    // recentCalls effect سيعاد تشغيله تلقائيًا لأن token أصبح null
  };

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = (s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  };

  if (isAuthLoading) {
    return (<div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">{t("loading")}</div>);
  }

  if (!session) {
    return (
      <main
        className="min-h-screen flex flex-col items-center px-4 bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white"
        style={{
          paddingTop: "calc(1rem + env(safe-area-inset-top, 24px))",
          paddingBottom: "1rem",
        }}
      >
        <div className="w-full max-w-sm my-auto flex flex-col items-center">
          <div className="w-full flex justify-start mb-2">
            <button type="button" onClick={() => router.push("/")}
              className="text-sm bg-gray-800 hover:bg-gray-700 border border-gray-700 px-4 py-2 rounded-lg font-bold">
              {t("back_to_portal")}
            </button>
          </div>

          <HeroAnimation compact />

          <AdminGateLogo text={`Mawlaty | ${t("app_arabic")}`} colorClass="text-pink-400" />
          <div className="w-full max-w-sm bg-gray-800/90 backdrop-blur rounded-2xl shadow-2xl border border-pink-500/30 overflow-hidden">
            <div className="flex">
              <button type="button" onClick={() => { setIsLogin(true); setAuthError(""); }}
                className={`flex-1 py-4 font-bold transition-colors ${isLogin ? "bg-pink-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"}`}>
                {t("login_tab")}
              </button>
              <button type="button" onClick={() => { setIsLogin(false); setAuthError(""); }}
                className={`flex-1 py-4 font-bold transition-colors ${!isLogin ? "bg-pink-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"}`}>
                {t("signup_tab")}
              </button>
            </div>
            <form onSubmit={handleAuth} className="flex flex-col gap-3 p-6">
              {authError && <p className="text-red-400 text-sm bg-red-950/50 p-2 rounded-lg">{authError}</p>}
              {!isLogin && (
                <input type="text" placeholder={t("nickname_placeholder")} required value={username} onChange={(e) => setUsername(e.target.value)}
                  className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500" />
              )}
              <input type="email" placeholder={t("email_placeholder")} required value={email} onChange={(e) => setEmail(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500" />
              <input type="password" placeholder={t("password_placeholder")} required value={password} onChange={(e) => setPassword(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500" />
              {!isLogin && (
                <input type="password" placeholder={t("confirm_password_placeholder")} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                  className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-pink-500" />
              )}
              {isLogin && (
                <button type="button" onClick={() => alert(t("forgot_password_soon"))}
                  className="text-xs text-pink-400 self-start hover:underline">
                  {t("forgot_password")}
                </button>
              )}
              <button type="submit" disabled={authBusy}
                className="mt-2 p-3 bg-pink-600 rounded-xl font-black text-lg shadow-[0_5px_0_#be185d] active:shadow-[0_0px_0_#be185d] active:translate-y-[5px] hover:bg-pink-500 disabled:opacity-50">
                {authBusy ? t("processing") : isLogin ? t("login_button") : t("signup_button")}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  if (wallet?.role === "user" || !wallet?.role) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white p-4">
        <div className="bg-gray-800 p-8 rounded-2xl shadow-xl border border-gray-700 text-center max-w-md w-full">
          <span className="text-6xl mb-4 block">🌟</span>
          <h2 className="text-2xl font-bold mb-4">{t("host_apply_title")}</h2>
          <p className="text-gray-400 mb-6">{t("host_apply_desc")}</p>
          <button onClick={() => setShowFaceVerify(true)} disabled={isSubmitting}
            className="w-full py-3 bg-pink-600 rounded-xl font-bold hover:bg-pink-700 disabled:opacity-50 shadow-[0_5px_0_#be185d] active:shadow-[0_0px_0_#be185d] active:translate-y-[5px]">
            {isSubmitting ? t("processing") : t("host_apply_btn")}
          </button>

          {showFaceVerify && (
            <HostFaceVerify onCancel={() => setShowFaceVerify(false)}
              onVerified={async () => { setShowFaceVerify(false); await handleApply(); }} />
          )}

          <button onClick={() => supabase.auth.signOut()} className="mt-4 text-sm text-gray-400 hover:text-white">
            {t("host_logout_btn")}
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
          <h2 className="text-2xl font-bold mb-4 text-yellow-400">{t("host_pending_title")}</h2>
          <p className="text-gray-400 mb-6">{t("host_pending_desc")}</p>
          <button onClick={() => supabase.auth.signOut()}
            className="w-full py-3 bg-gray-700 rounded-xl font-bold hover:bg-gray-600">
            {t("host_logout_btn")}
          </button>
        </div>
      </main>
    );
  }

  if (wallet?.role === "host" && wallet?.onboarding_status === "approved") {
    return (
      <main className="flex flex-col items-center justify-start min-h-screen text-white select-none overflow-x-hidden w-full relative">
        <AnimatedBackground />

        {activeGift && (
          <div className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none">
            <div className="text-9xl animate-bounce drop-shadow-[0_0_30px_rgba(255,255,255,0.8)]">{activeGift}</div>
          </div>
        )}

        {/* الشريط العلوي */}
        <div
          className="relative z-20 w-full bg-slate-900/85 backdrop-blur-xl border-b border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.5)]"
          style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
        >
          <div className="px-3 md:px-4 pb-3 md:pb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 bg-gradient-to-br from-yellow-900/40 to-yellow-950/70 px-2.5 py-1.5 rounded-xl border border-yellow-500/50">
                <span className="text-base">🪙</span>
                <span className="text-sm md:text-base font-black text-yellow-300">{wallet?.balance_coins || 0}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-gradient-to-br from-green-900/40 to-green-950/70 px-2.5 py-1.5 rounded-xl border border-green-500/50">
                <span className="text-base">💰</span>
                <span className="text-sm md:text-base font-black text-green-300">{wallet?.total_earned_coins || 0}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOverlayUrl("/store")}
              className="relative flex items-center gap-1.5 px-3 md:px-5 py-2 md:py-2.5 rounded-xl bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-500 text-black font-black text-xs md:text-sm shadow-[0_4px_0_#92400e,0_8px_18px_rgba(234,179,8,0.45)] active:translate-y-[3px] active:shadow-[0_1px_0_#92400e,0_4px_8px_rgba(234,179,8,0.3)] hover:from-yellow-300 hover:to-amber-400 transition-all"
            >
              <span className="text-base md:text-lg">🛒</span>
              <span>{t("btn_topup_label")}</span>
            </button>
          </div>
        </div>

        {/* المحتوى */}
        {!token ? (
          <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4 px-4 pt-6 pb-28">
            <h1 className="text-2xl md:text-3xl font-black bg-gradient-to-r from-pink-400 via-fuchsia-400 to-purple-400 bg-clip-text text-transparent text-center">
              Mawlaty | {t("app_arabic")}
            </h1>

            {isWaiting ? (
              <>
                <div className="flex flex-col items-center gap-2 w-full bg-slate-900/60 backdrop-blur border border-yellow-500/40 rounded-2xl p-5">
                  <span className="text-xs text-gray-400">{t("standby_online_label")}</span>
                  <p className="text-yellow-400 text-base md:text-lg font-bold animate-pulse text-center">
                    {t("standby_online_msg")}
                  </p>
                  <div className="text-3xl font-black text-yellow-300 tracking-widest font-mono">
                    {fmtTime(standbySeconds)}
                  </div>
                </div>
                <button onClick={cancelWaiting}
                  className="px-6 py-3 bg-slate-700 rounded-xl hover:bg-slate-600 font-bold shadow-[0_4px_0_#1e293b] active:shadow-[0_0px_0_#1e293b] active:translate-y-[4px]">
                  {t("standby_cancel")}
                </button>
              </>
            ) : (
              <>
                <div className="flex flex-col items-center gap-2 w-full bg-slate-900/60 backdrop-blur border border-slate-700 rounded-2xl p-4">
                  <span className="flex items-center gap-2 text-sm text-gray-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    {t("standby_offline")}
                  </span>
                  <span className="text-[11px] text-gray-500">{t("standby_hint")}</span>
                </div>

                <button onClick={startMatching} disabled={isMatching}
                  className="w-full px-8 py-5 bg-gradient-to-r from-pink-600 via-fuchsia-600 to-purple-600 rounded-2xl hover:from-pink-500 hover:via-fuchsia-500 hover:to-purple-500 disabled:opacity-50 font-black text-lg md:text-xl shadow-[0_8px_0_#9d174d,0_12px_20px_rgba(236,72,153,0.35)] active:shadow-[0_0px_0_#9d174d,0_4px_8px_rgba(236,72,153,0.2)] active:translate-y-[8px] transition-all">
                  {isMatching ? t("standby_btn_connecting") : t("standby_btn")}
                </button>
              </>
            )}

            {/* آخر المكالمات */}
            <div className="w-full mt-2">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <span className="text-xl">📞</span>
                  {t("host_recent_calls_title")}
                </h3>
                {recentCalls.length > 0 && (
                  <span className="text-[10px] text-gray-300 bg-slate-800/70 px-2 py-0.5 rounded-full border border-slate-700">
                    {recentCalls.length}
                  </span>
                )}
              </div>

              {recentCalls.length === 0 ? (
                <div className="relative overflow-hidden bg-gradient-to-br from-slate-800/60 via-slate-900/50 to-black/40 border border-slate-700/60 rounded-2xl p-8 text-center">
                  <div className="text-5xl mb-3 opacity-70">📞</div>
                  <p className="text-sm text-gray-100 font-black mb-1">{t("host_recent_calls_empty")}</p>
                  <p className="text-xs text-gray-400">{t("host_recent_calls_empty_sub")}</p>
                </div>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                  {recentCalls.slice(0, 6).map((m) => {
                    const connecting = directConnecting === m.partnerId;
                    const canReconnect = m.isOnline && !isMatching && directConnecting === null;
                    return (
                      <button
                        key={m.partnerId}
                        onClick={() => handleDirectMatch(m.partnerId)}
                        disabled={!canReconnect}
                        className={`relative flex-shrink-0 w-36 rounded-2xl overflow-hidden border-2 transition-all ${
                          canReconnect
                            ? "bg-gradient-to-b from-blue-700/50 via-blue-900/60 to-slate-900 border-blue-500/60 shadow-[0_8px_20px_rgba(59,130,246,0.3)] hover:border-blue-400 active:scale-95"
                            : "bg-slate-800/50 border-slate-700/50 opacity-70"
                        }`}
                      >
                        <div className="relative flex justify-center pt-4 pb-2">
                          <div
                            className={`relative rounded-full ${
                              m.isOnline
                                ? "ring-2 ring-green-400 ring-offset-2 ring-offset-slate-900"
                                : "ring-2 ring-slate-700 ring-offset-2 ring-offset-slate-900"
                            }`}
                          >
                            <img src={m.avatar || "https://via.placeholder.com/60"} alt={m.name}
                              className="w-16 h-16 rounded-full object-cover" />
                            {m.isOnline && (
                              <span className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 rounded-full border-2 border-slate-900 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                            )}
                          </div>
                        </div>
                        <div className="px-2 pb-2 text-center">
                          <p className="text-xs font-black text-white truncate">{m.name}</p>
                          <p className="text-[10px] text-gray-300 font-bold mt-0.5">
                            👤 {t("client_fallback")}
                          </p>
                          <p className="text-[9px] text-gray-400 mt-0.5">{formatRelativeTime(m.lastCallAt)}</p>
                        </div>
                        <div className="px-2 pb-3">
                          <div
                            className={`w-full text-[10px] font-black text-center py-1.5 rounded-lg ${
                              canReconnect
                                ? "bg-blue-600 text-white shadow-[0_2px_0_#1d4ed8]"
                                : "bg-slate-700/60 text-gray-400"
                            }`}
                          >
                            {connecting ? t("direct_connecting") : canReconnect ? t("reconnect_now") : t("offline")}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col items-center w-full max-w-md px-4 pt-6 pb-10">
            <p className="mb-4 text-sm md:text-base text-green-400 font-bold bg-slate-900/60 backdrop-blur px-3 py-1 rounded-full border border-green-500/30">
              {t("connected_room")} {roomName}
            </p>

            {partnerProfile && (
              <div className="absolute top-0 right-2 md:right-0 bg-slate-900/95 backdrop-blur p-3 md:p-4 rounded-xl flex flex-col items-end gap-2 z-20 shadow-lg border border-slate-600">
                <div className="flex items-center gap-2 md:gap-4">
                  <img src={partnerProfile.avatar_url || "https://via.placeholder.com/50"} alt="Avatar"
                    className="w-10 h-10 md:w-12 md:h-12 rounded-full object-cover border-2 border-pink-500" />
                  <div className="text-right">
                    <p className="font-bold text-sm md:text-lg">{partnerProfile.username || t("anonymous_user")}</p>
                    <p className="text-[10px] md:text-xs text-gray-400">
                      {t("hobbies_label")} {partnerProfile.hobbies || t("hobbies_unknown")}
                    </p>
                  </div>
                </div>
                <button onClick={handleAddFriend} disabled={friendStatus !== "none"}
                  className={`w-full mt-2 px-3 py-1 text-xs md:text-sm rounded-lg border ${
                    friendStatus === "none" ? "bg-pink-600 hover:bg-pink-700 border-pink-500 text-white"
                    : friendStatus === "pending" ? "bg-yellow-600/20 text-yellow-400 border-yellow-500/50 cursor-not-allowed"
                    : "bg-green-600/20 text-green-400 border-green-500/50 cursor-not-allowed"
                  }`}>
                  {friendStatus === "none" ? t("add_friend") : friendStatus === "pending" ? t("add_friend_requested") : t("friend_close")}
                </button>
              </div>
            )}

            <div className="relative w-full h-[55vh] md:h-[65vh] bg-black rounded-2xl overflow-hidden border border-gray-700 shadow-2xl">
              <div onClick={() => setIsLocalMain(false)}
                className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                  isLocalMain ? "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-pink-500 shadow-xl"
                  : "inset-0 w-full h-full z-10"
                }`}>
                <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">
                  {partnerProfile?.username || t("client_fallback")}
                </span>
              </div>

              <div onClick={() => setIsLocalMain(true)}
                className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                  isLocalMain ? "inset-0 w-full h-full z-10"
                  : "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-pink-500 shadow-xl"
                }`}>
                <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">{t("you_label")}</span>
              </div>

              <button type="button" onClick={() => setIsLocalMain((prev) => !prev)}
                className="absolute top-3 left-3 z-30 bg-black/70 hover:bg-black/90 text-white text-xs md:text-sm px-3 py-2 rounded-full border border-gray-600 shadow">
                {t("switch_view")}
              </button>
            </div>

            <div className="flex items-center gap-1.5 mt-4 bg-slate-900/80 backdrop-blur rounded-full p-1.5 border border-slate-700">
              <span className="text-[11px] text-gray-400 px-2">{t("beauty_filter_label")}</span>
              {beautyPresets.map(({ value, label }) => (
                <button key={value} type="button" onClick={() => changeBeauty(value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    beautyPreset === value ? "bg-pink-600 text-white" : "bg-transparent text-gray-300 hover:bg-gray-700"
                  }`}>
                  {label}
                </button>
              ))}
            </div>

            <button onClick={handleDisconnect}
              className="mt-5 md:mt-6 px-8 py-3 bg-red-600 rounded-xl font-bold shadow-[0_5px_0_#991b1b] active:shadow-[0_0px_0_#991b1b] active:translate-y-[5px] hover:bg-red-500 w-full md:w-auto">
              {t("end_call")}
            </button>
          </div>
        )}

        {/* الشريط السفلي */}
        {!token && (
          <div
            className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur-xl border-t border-white/10 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]"
            style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom, 0px))" }}
          >
            <div className="flex items-center justify-around px-2 pt-2">
              <button
                type="button"
                onClick={() => setOverlayUrl(null)}
                className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl transition-colors ${
                  !overlayUrl ? "text-pink-400" : "text-gray-400 hover:text-pink-300"
                }`}
              >
                <span className="text-lg">🎯</span>
                <span className="text-[9px] font-black whitespace-nowrap">{t("nav_standby")}</span>
              </button>

              <button
                type="button"
                onClick={() => setOverlayUrl("/host/missions")}
                className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl transition-colors ${
                  overlayUrl === "/host/missions" ? "text-purple-400" : "text-gray-400 hover:text-purple-300"
                }`}
              >
                <span className="text-lg">🏆</span>
                <span className="text-[9px] font-black whitespace-nowrap">{t("nav_missions")}</span>
              </button>

              <button
                type="button"
                onClick={() => setOverlayUrl("/friends")}
                className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl transition-colors ${
                  overlayUrl === "/friends" ? "text-green-400" : "text-gray-400 hover:text-green-300"
                }`}
              >
                <span className="text-lg">👥</span>
                <span className="text-[9px] font-black whitespace-nowrap">{t("nav_friends")}</span>
              </button>

              <button
                type="button"
                onClick={() => setOverlayUrl("/profile")}
                className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl transition-colors ${
                  overlayUrl === "/profile" ? "text-pink-400" : "text-gray-400 hover:text-pink-300"
                }`}
              >
                <span className="text-lg">👤</span>
                <span className="text-[9px] font-black whitespace-nowrap">{t("nav_profile")}</span>
              </button>

              <button
                type="button"
                onClick={() => setOverlayUrl("/live")}
                className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl transition-colors ${
                  overlayUrl === "/live" ? "text-purple-400" : "text-gray-400 hover:text-purple-300"
                }`}
              >
                <span className="text-lg">📺</span>
                <span className="text-[9px] font-black whitespace-nowrap">{t("nav_live")}</span>
              </button>
            </div>
          </div>
        )}

        {overlayUrl && (
          <div className="fixed inset-0 z-[100] bg-gray-900 flex flex-col">
            <div
              className="bg-slate-800 px-3 pb-3 flex items-center justify-between border-b border-slate-700 shadow"
              style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
            >
              <button type="button" onClick={() => window.history.back()}
                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-bold">
                {t("back_to_call")}
              </button>
              <span className="text-sm text-gray-300 font-bold">
                {overlayUrl === "/store" ? t("overlay_store")
                  : overlayUrl === "/profile" ? t("overlay_profile")
                  : overlayUrl === "/friends" ? t("overlay_friends")
                  : overlayUrl === "/host/missions" ? t("overlay_missions")
                  : overlayUrl === "/live" ? t("overlay_live")
                  : ""}
              </span>
            </div>
            <iframe src={overlayUrl} className="flex-1 w-full border-0 bg-gray-900" allow="camera; microphone"
              onLoad={(e) => { try { const doc = e.currentTarget.contentDocument; if (doc) hideOldOverlayButton(doc); } catch {} }} />
          </div>
        )}
      </main>
    );
  }

  return null;
}