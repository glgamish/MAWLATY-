"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Room, RoomEvent, Track, RemoteTrack } from "livekit-client";
import { useSequentialRoomConnectDisconnect } from "@livekit/components-react";
import { supabase } from "../../utils/supabaseClient";
import AdminGateLogo from "../../components/AdminGateLogo";
import HeroAnimation from "../../components/HeroAnimation";
import { authedFetch } from "../../utils/authedFetch";
import { useLang } from "../../i18n";

const COUNTRY_CHIPS = ["السعودية", "مصر", "الأردن", "سوريا", "العراق", "الإمارات"];
const LANGUAGE_CHIPS = ["العربية", "English", "Français", "Türkçe"];

const GIFT_PALETTE = [
  { bg: "bg-yellow-500", sh: "#b45309" },
  { bg: "bg-red-500",    sh: "#b91c1c" },
  { bg: "bg-blue-500",   sh: "#1d4ed8" },
  { bg: "bg-purple-500", sh: "#7e22ce" },
  { bg: "bg-teal-500",   sh: "#0f766e" },
  { bg: "bg-orange-500", sh: "#9a3412" },
  { bg: "bg-pink-600",   sh: "#9d174d" },
];

const BG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
<defs>
<linearGradient id="a" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#a78bfa"/>
</linearGradient>
<linearGradient id="b" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="#f472b6"/><stop offset="100%" stop-color="#a855f7"/>
</linearGradient>
</defs>
<g opacity="0.35">
<circle cx="130" cy="150" r="45" fill="url(#a)"/>
<path d="M40 400 C40 280 80 220 130 220 C180 220 220 280 220 400 Z" fill="url(#a)"/>
</g>
<g opacity="0.35">
<circle cx="470" cy="150" r="45" fill="url(#b)"/>
<path d="M380 400 C380 280 420 220 470 220 C520 220 560 280 560 400 Z" fill="url(#b)"/>
</g>
<g opacity="0.5">
<rect x="250" y="80" width="100" height="55" rx="22" fill="#ffffff"/>
<circle cx="280" cy="108" r="5" fill="#60a5fa"/><circle cx="300" cy="108" r="5" fill="#60a5fa"/><circle cx="320" cy="108" r="5" fill="#60a5fa"/>
</g>
<g opacity="0.45">
<rect x="260" y="160" width="85" height="50" rx="20" fill="#ffffff"/>
<rect x="278" y="175" width="50" height="5" rx="2.5" fill="#f472b6"/>
<rect x="278" y="188" width="35" height="5" rx="2.5" fill="#f472b6"/>
</g>
</svg>`;

const BG_URL = `url("data:image/svg+xml;utf8,${encodeURIComponent(BG_SVG)}")`;

interface Gift { id: string; name: string; icon: string; cost_coins: number; }
interface FeaturedHost {
  id: string; name: string; avatar: string | null;
  country: string | null; language: string | null;
  level: number; totalEarned: number; isOnline: boolean;
}
interface RecentMatch {
  partnerId: string; name: string; avatar: string | null;
  role: "user" | "host"; level: number; isOnline: boolean; lastCallAt: string;
}

export default function ClientPortal() {
  const router = useRouter();
  const { t, translateServerError, locale } = useLang();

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
  const [directConnecting, setDirectConnecting] = useState<string | null>(null);

  const [partnerId, setPartnerId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<any>(null);
  const [friendStatus, setFriendStatus] = useState<string>("none");

  const [isLocalMain, setIsLocalMain] = useState(false);
  const [overlayUrl, setOverlayUrl] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);

  const [wantCountry, setWantCountry] = useState<string>("");
  const [wantLanguage, setWantLanguage] = useState<string>("");

  const [gifts, setGifts] = useState<Gift[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [featuredHosts, setFeaturedHosts] = useState<FeaturedHost[]>([]);
  const [recentMatches, setRecentMatches] = useState<RecentMatch[]>([]);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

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

  const chipClass = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all whitespace-nowrap ${
      active
        ? "bg-blue-600 border-blue-400 text-white shadow-[0_0_12px_rgba(59,130,246,0.5)]"
        : "bg-slate-800/70 border-slate-700 text-gray-200 hover:border-blue-500/60"
    }`;

  useEffect(() => {
    if (typeof window !== "undefined") {
      setWantCountry(localStorage.getItem("mawlaty_filter_country") || "");
      setWantLanguage(localStorage.getItem("mawlaty_filter_language") || "");
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("mawlaty_filter_country", wantCountry);
      localStorage.setItem("mawlaty_filter_language", wantLanguage);
    }
  }, [wantCountry, wantLanguage]);

  useEffect(() => {
    if (!API_URL) return;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/api/gifts`);
        const data = await res.json();
        if (Array.isArray(data?.gifts)) setGifts(data.gifts);
      } catch (e) { console.error("gifts fetch error:", e); }
    })();
  }, [API_URL]);

  useEffect(() => {
    if (!session?.user?.id || token || !API_URL) return;
    let cancelled = false;
    const load = async () => {
      try {
        const res = await authedFetch(`${API_URL}/api/hosts/stats`);
        const data = await res.json();
        if (cancelled) return;
        setOnlineCount(data.onlineCount || 0);
        setFeaturedHosts(Array.isArray(data.topHosts) ? data.topHosts : []);
      } catch {}
    };
    load();
    const int = setInterval(load, 30000);
    return () => { cancelled = true; clearInterval(int); };
  }, [session, token, API_URL]);

  useEffect(() => {
    if (!session?.user?.id || token || !API_URL) return;
    (async () => {
      try {
        const res = await authedFetch(`${API_URL}/api/recent-matches`);
        const data = await res.json();
        setRecentMatches(Array.isArray(data.matches) ? data.matches : []);
      } catch (e) { console.error("recent matches error:", e); }
    })();
  }, [session, token, API_URL]);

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
      osc.connect(gainNode); gainNode.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.3);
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
        if (error.code === "23505") alert(t("add_friend_exists"));
        else throw error;
      } else { alert(t("add_friend_sent")); setFriendStatus("pending"); }
    } catch { alert(t("add_friend_error")); }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isWaiting && session?.user?.id) {
      interval = setInterval(async () => {
        try {
          const res = await authedFetch(`${API_URL}/api/status/${session.user.id}`);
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
    if (!token || !roomName || !session?.user?.id) return;
    const beat = setInterval(() => {
      authedFetch(`${API_URL}/api/call/heartbeat`, {
        method: "POST", body: JSON.stringify({ roomName }),
      }).catch(() => {});
    }, 30000);
    return () => clearInterval(beat);
  }, [token, roomName, session, API_URL]);

  useEffect(() => {
    if (!token || !livekitUrl) return;
    const connectToRoom = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          alert(t("camera_blocked"));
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
            id: data.user.id, username: username.trim(), updated_at: new Date().toISOString(),
          });
        }
        alert(t("auth_signup_success"));
        setIsLogin(true);
      }
    } catch (error: any) { setAuthError(error.message); }
    finally { setAuthBusy(false); }
  };

  const startMatching = async () => {
    if (!session?.user?.id) return;
    setIsMatching(true);
    try {
      const res = await authedFetch(`${API_URL}/api/match`, {
        method: "POST",
        body: JSON.stringify({
          wantCountry: wantCountry || undefined,
          wantLanguage: wantLanguage || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(translateServerError(data.error) || "Failed to match");
      if (data.matched) {
        setToken(data.token); setRoomName(data.roomName); setLivekitUrl(data.url);
        if (data.partnerId) setPartnerId(data.partnerId);
      } else { setIsWaiting(true); }
    } catch (err: any) { alert(`${t("error_prefix")} ${err.message}`); }
    finally { setIsMatching(false); }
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
      const data = await res.json();
      if (!res.ok) {
        alert(translateServerError(data.error) || t("error"));
        return;
      }
      if (data.matched) {
        setToken(data.token); setRoomName(data.roomName); setLivekitUrl(data.url);
        setPartnerId(targetPartnerId);
      }
    } catch (err: any) {
      alert(err.message || t("connection_error"));
    } finally {
      setDirectConnecting(null);
    }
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

  const sendGift = async (giftId: string, icon: string) => {
    if (!roomName) return;
    playGiftSound();
    try {
      const res = await authedFetch(`${API_URL}/api/gift`, {
        method: "POST", body: JSON.stringify({ roomName, giftId }),
      });
      const data = await res.json();
      if (data.success) {
        const payload = JSON.stringify({ type: "gift", icon: data.icon || icon });
        room.localParticipant.publishData(new TextEncoder().encode(payload), { reliable: true });
        if (session?.user?.id) fetchWallet(session.user.id);
      } else alert(`${t("gift_failed")} ${translateServerError(data.error) || t("error")}`);
    } catch { alert(t("connection_error")); }
  };

  const handleDisconnect = async () => {
    if (roomName) {
      try {
        await authedFetch(`${API_URL}/api/leave`, {
          method: "POST", body: JSON.stringify({ roomName }),
        });
        if (session?.user?.id) fetchWallet(session.user.id);
      } catch (err) { console.error(err); }
    }
    disconnect(); setToken(null); setRoomName(null); setLivekitUrl(null);
    setPartnerId(null); setPartnerProfile(null); setFriendStatus("none");
    setIsLocalMain(false);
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

          <AdminGateLogo text={`Mawlaty | ${t("app_arabic")}`} colorClass="text-blue-400" />
          <div className="w-full max-w-sm bg-gray-800/90 backdrop-blur rounded-2xl shadow-2xl border border-blue-500/30 overflow-hidden">
            <div className="flex">
              <button type="button" onClick={() => { setIsLogin(true); setAuthError(""); }}
                className={`flex-1 py-4 font-bold transition-colors ${isLogin ? "bg-blue-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"}`}>
                {t("login_tab")}
              </button>
              <button type="button" onClick={() => { setIsLogin(false); setAuthError(""); }}
                className={`flex-1 py-4 font-bold transition-colors ${!isLogin ? "bg-blue-600 text-white" : "bg-gray-900 text-gray-400 hover:bg-gray-800"}`}>
                {t("signup_tab")}
              </button>
            </div>
            <form onSubmit={handleAuth} className="flex flex-col gap-3 p-6">
              {authError && <p className="text-red-400 text-sm bg-red-950/50 p-2 rounded-lg">{authError}</p>}
              {!isLogin && (
                <input type="text" placeholder={t("nickname_placeholder")} required value={username} onChange={(e) => setUsername(e.target.value)}
                  className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500" />
              )}
              <input type="email" placeholder={t("email_placeholder")} required value={email} onChange={(e) => setEmail(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500" />
              <input type="password" placeholder={t("password_placeholder")} required value={password} onChange={(e) => setPassword(e.target.value)}
                className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500" />
              {!isLogin && (
                <input type="password" placeholder={t("confirm_password_placeholder")} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                  className="p-3 rounded-lg bg-gray-700 text-white outline-none focus:ring-2 focus:ring-blue-500" />
              )}
              {isLogin && (
                <button type="button" onClick={() => alert(t("forgot_password_soon"))}
                  className="text-xs text-blue-400 self-start hover:underline">
                  {t("forgot_password")}
                </button>
              )}
              <button type="submit" disabled={authBusy}
                className="mt-2 p-3 bg-blue-600 rounded-xl font-black text-lg shadow-[0_5px_0_#1d4ed8] active:shadow-[0_0px_0_#1d4ed8] active:translate-y-[5px] hover:bg-blue-500 disabled:opacity-50">
                {authBusy ? t("processing") : isLogin ? t("login_button") : t("signup_button")}
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const onlineFeaturedHosts = featuredHosts.filter((h) => h.isOnline);

  return (
    <main className="flex flex-col items-center justify-start min-h-screen text-white select-none overflow-x-hidden w-full relative">
      {/* ================ خلفية معبّرة ================ */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-0">
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-[#0a0e1a] to-slate-950" />

        <div
          className="absolute -top-40 -right-32 w-[420px] h-[420px] rounded-full bg-blue-600/30 blur-[110px] animate-pulse"
          style={{ animationDuration: "8s" }}
        />
        <div
          className="absolute top-1/3 -left-32 w-[380px] h-[380px] rounded-full bg-fuchsia-600/25 blur-[110px] animate-pulse"
          style={{ animationDuration: "10s" }}
        />
        <div className="absolute -bottom-40 left-1/2 -translate-x-1/2 w-[450px] h-[450px] rounded-full bg-purple-600/20 blur-[110px]" />

        <div
          className="absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.5) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />

        <div
          className="absolute inset-0"
          style={{
            backgroundImage: BG_URL,
            backgroundRepeat: "no-repeat",
            backgroundPosition: "center bottom",
            backgroundSize: "min(90vw, 700px) auto",
            opacity: 0.55,
          }}
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
      </div>

      {/* ================ الشريط العلوي المبسّط ================ */}
      <div
        className="relative z-20 w-full bg-slate-900/85 backdrop-blur-xl border-b border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.5)]"
        style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top, 24px))" }}
      >
        <div className="px-3 md:px-4 pb-3 md:pb-4 flex items-center justify-between gap-2">
          {/* الرصيد */}
          <div className="flex items-center gap-1.5 bg-gradient-to-br from-yellow-900/40 to-yellow-950/70 px-3 py-2 rounded-xl border border-yellow-500/50 shadow-inner">
            <span className="text-lg md:text-xl">🪙</span>
            <span className="text-sm md:text-lg font-black text-yellow-300">{wallet?.balance_coins || 0}</span>
          </div>

          {/* زر الشحن البارز */}
          <button
            type="button"
            onClick={() => setOverlayUrl("/store")}
            className="relative flex items-center gap-1.5 px-4 md:px-6 py-2 md:py-2.5 rounded-xl bg-gradient-to-br from-yellow-400 via-amber-500 to-orange-500 text-black font-black text-sm md:text-base shadow-[0_4px_0_#92400e,0_8px_18px_rgba(234,179,8,0.45)] active:translate-y-[3px] active:shadow-[0_1px_0_#92400e,0_4px_8px_rgba(234,179,8,0.3)] hover:from-yellow-300 hover:to-amber-400 transition-all"
          >
            <span className="text-base md:text-xl">🛒</span>
            <span>{t("btn_topup_label")}</span>
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse ring-2 ring-slate-900" />
          </button>
        </div>
      </div>

      {/* ================ المحتوى ================ */}
      {!token ? (
        <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4 px-4 pt-6 pb-28">
          {onlineCount > 0 && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-green-500/15 border border-green-500/50 shadow-[0_0_20px_rgba(34,197,94,0.35)]">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <span className="text-xs font-bold text-green-300">
                {onlineCount} {t("hosts_online_now")}
              </span>
            </div>
          )}

          <h1 className="text-2xl md:text-3xl font-black bg-gradient-to-r from-violet-400 via-fuchsia-400 to-blue-400 bg-clip-text text-transparent text-center drop-shadow-[0_4px_18px_rgba(139,92,246,0.4)]">
            Mawlaty | {t("app_arabic")}
          </h1>

          {isWaiting ? (
            <>
              <div className="w-16 h-16 border-4 border-yellow-500/40 border-t-yellow-400 rounded-full animate-spin mt-2" />
              <p className="text-yellow-400 text-base md:text-lg animate-pulse font-bold text-center">
                {t("waiting_title")}
              </p>
              <p className="text-xs text-gray-400 text-center">
                {wantCountry || wantLanguage
                  ? `${t("waiting_prefer")} ${wantCountry || t("waiting_any_country")}${wantLanguage ? " - " + wantLanguage : ""}`
                  : t("waiting_no_filters")}
              </p>
              <button onClick={cancelWaiting}
                className="px-6 py-3 bg-slate-700 rounded-xl hover:bg-slate-600 font-bold shadow-[0_4px_0_#1e293b] active:shadow-[0_0px_0_#1e293b] active:translate-y-[4px]">
                {t("waiting_cancel")}
              </button>

              {onlineFeaturedHosts.length > 0 && (
                <div className="w-full mt-4">
                  <h3 className="text-base font-black text-white mb-3 flex items-center gap-2">
                    <span className="text-xl">✨</span>
                    {t("featured_hosts_title")}
                  </h3>
                  <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                    {onlineFeaturedHosts.slice(0, 8).map((host) => {
                      const connecting = directConnecting === host.id;
                      return (
                        <button
                          key={host.id}
                          onClick={() => handleDirectMatch(host.id)}
                          disabled={isMatching || directConnecting !== null}
                          className="relative flex-shrink-0 w-36 rounded-2xl overflow-hidden bg-gradient-to-b from-pink-700/50 via-pink-900/60 to-slate-900 border-2 border-pink-500/60 shadow-[0_8px_20px_rgba(236,72,153,0.3)] hover:border-pink-400 active:scale-95 transition-all disabled:opacity-60"
                        >
                          <div className="relative flex justify-center pt-4 pb-2">
                            <div className="relative ring-2 ring-green-400 ring-offset-2 ring-offset-slate-900 rounded-full">
                              <img src={host.avatar || "https://via.placeholder.com/60"} alt={host.name}
                                className="w-16 h-16 rounded-full object-cover" />
                              <span className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 rounded-full border-2 border-slate-900 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                            </div>
                          </div>
                          <div className="px-2 pb-2 text-center">
                            <p className="text-xs font-black text-white truncate">{host.name}</p>
                            <p className="text-[10px] text-yellow-300 font-bold mt-0.5">
                              ✨ {t("level_short")} {host.level}
                            </p>
                          </div>
                          <div className="px-2 pb-3">
                            <div className="w-full text-[10px] font-black text-center py-1.5 rounded-lg bg-pink-600 text-white shadow-[0_2px_0_#9d174d]">
                              {connecting ? t("direct_connecting") : t("connect_now")}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* ================ تفضيلات البحث كـ Chips ================ */}
              <div className="w-full flex flex-col gap-2.5 bg-slate-900/60 backdrop-blur-sm p-3 rounded-2xl border border-blue-500/40 shadow-[0_0_30px_rgba(59,130,246,0.15)]">
                <p className="text-[10px] text-blue-200 font-black text-center">
                  {t("filters_title")}
                </p>

                {/* دولة */}
                <div>
                  <p className="flex items-center gap-1 text-[10px] text-gray-300 font-bold mb-1.5">
                    <span>🌍</span> {t("filter_country")}
                  </p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                    <button type="button" onClick={() => setWantCountry("")} className={chipClass(wantCountry === "")}>
                      {t("filter_all")}
                    </button>
                    {COUNTRY_CHIPS.map((c) => (
                      <button key={c} type="button" onClick={() => setWantCountry(c)} className={chipClass(wantCountry === c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                {/* لغة */}
                <div>
                  <p className="flex items-center gap-1 text-[10px] text-gray-300 font-bold mb-1.5">
                    <span>🗣️</span> {t("filter_language")}
                  </p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                    <button type="button" onClick={() => setWantLanguage("")} className={chipClass(wantLanguage === "")}>
                      {t("filter_all")}
                    </button>
                    {LANGUAGE_CHIPS.map((l) => (
                      <button key={l} type="button" onClick={() => setWantLanguage(l)} className={chipClass(wantLanguage === l)}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* زر المطابقة (مُعرّب) */}
              <button onClick={startMatching} disabled={isMatching}
                className="mt-3 w-full px-12 py-6 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-2xl hover:from-blue-500 hover:via-indigo-500 hover:to-purple-500 disabled:opacity-50 font-black text-2xl shadow-[0_10px_0_#1e3a8a,0_15px_40px_rgba(59,130,246,0.6)] active:shadow-[0_0px_0_#1e3a8a,0_4px_10px_rgba(59,130,246,0.25)] active:translate-y-[10px] transition-all">
                {isMatching ? t("find_match_searching") : t("find_match_btn")}
              </button>

              <p className="text-[11px] text-gray-400 -mt-2">{t("wait_time_hint")}</p>

              {onlineFeaturedHosts.length > 0 && (
                <div className="w-full mt-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <span className="text-xl">✨</span>
                      {t("featured_hosts_title")}
                    </h3>
                    <span className="text-[10px] text-gray-300 bg-slate-800/70 px-2 py-0.5 rounded-full border border-slate-700">
                      {onlineCount} {t("hosts_online_now")}
                    </span>
                  </div>
                  <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                    {onlineFeaturedHosts.slice(0, 8).map((host) => {
                      const connecting = directConnecting === host.id;
                      return (
                        <button
                          key={host.id}
                          onClick={() => handleDirectMatch(host.id)}
                          disabled={isMatching || directConnecting !== null}
                          className="relative flex-shrink-0 w-36 rounded-2xl overflow-hidden bg-gradient-to-b from-pink-700/50 via-pink-900/60 to-slate-900 border-2 border-pink-500/60 shadow-[0_8px_20px_rgba(236,72,153,0.3)] hover:border-pink-400 active:scale-95 transition-all disabled:opacity-60"
                        >
                          <div className="relative flex justify-center pt-4 pb-2">
                            <div className="relative ring-2 ring-green-400 ring-offset-2 ring-offset-slate-900 rounded-full">
                              <img src={host.avatar || "https://via.placeholder.com/60"} alt={host.name}
                                className="w-16 h-16 rounded-full object-cover" />
                              <span className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 rounded-full border-2 border-slate-900 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                            </div>
                          </div>
                          <div className="px-2 pb-2 text-center">
                            <p className="text-xs font-black text-white truncate">{host.name}</p>
                            <p className="text-[10px] text-yellow-300 font-bold mt-0.5">
                              ✨ {t("level_short")} {host.level}
                            </p>
                          </div>
                          <div className="px-2 pb-3">
                            <div className="w-full text-[10px] font-black text-center py-1.5 rounded-lg bg-pink-600 text-white shadow-[0_2px_0_#9d174d]">
                              {connecting ? t("direct_connecting") : t("connect_now")}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ================ آخر المحادثات ================ */}
              <div className="w-full mt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <span className="text-xl">💬</span>
                    {t("previous_chats_title")}
                  </h3>
                  {recentMatches.length > 0 && (
                    <span className="text-[10px] text-gray-300 bg-slate-800/70 px-2 py-0.5 rounded-full border border-slate-700">
                      {recentMatches.length}
                    </span>
                  )}
                </div>

                {recentMatches.length === 0 ? (
                  <div className="relative overflow-hidden bg-gradient-to-br from-slate-800/60 via-slate-900/50 to-black/40 border border-slate-700/60 rounded-2xl p-8 text-center">
                    <div className="text-5xl mb-3 opacity-70">💬</div>
                    <p className="text-sm text-gray-100 font-black mb-1">{t("previous_chats_empty")}</p>
                    <p className="text-xs text-gray-400">{t("previous_chats_empty_sub")}</p>
                  </div>
                ) : (
                  <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                    {recentMatches.slice(0, 6).map((m) => {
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
                              {m.role === "host" ? `✨ ${t("level_short")} ${m.level}` : `👤 ${t("client_fallback")}`}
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
            </>
          )}
        </div>
      ) : (
        <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4 px-4 pt-6 pb-10">
          <p className="text-sm md:text-base text-green-400 font-bold bg-slate-900/60 backdrop-blur px-3 py-1 rounded-full border border-green-500/30">
            {t("connected_room")} {roomName}
          </p>

          {partnerProfile && (
            <div className="absolute top-0 right-2 md:right-0 bg-slate-900/95 backdrop-blur p-3 md:p-4 rounded-xl flex flex-col items-end gap-2 z-20 shadow-lg border border-slate-600">
              <div className="flex items-center gap-2 md:gap-4">
                <img src={partnerProfile.avatar_url || "https://via.placeholder.com/50"} alt="Avatar"
                  className="w-10 h-10 md:w-12 md:h-12 rounded-full object-cover border-2 border-blue-500" />
                <div className="text-right">
                  <p className="font-bold text-sm md:text-lg">{partnerProfile.username || t("anonymous_user")}</p>
                  <p className="text-[10px] md:text-xs text-gray-400">
                    {t("hobbies_label")} {partnerProfile.hobbies || t("hobbies_unknown")}
                  </p>
                </div>
              </div>
              <button onClick={handleAddFriend} disabled={friendStatus !== "none"}
                className={`w-full mt-2 px-3 py-1 text-xs md:text-sm rounded-lg border ${
                  friendStatus === "none" ? "bg-blue-600 hover:bg-blue-700 border-blue-500 text-white"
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
                isLocalMain ? "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-blue-500 shadow-xl"
                : "inset-0 w-full h-full z-10"
              }`}>
              <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
              <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">
                {partnerProfile?.username || t("partner_fallback")}
              </span>
            </div>
            <div onClick={() => setIsLocalMain(true)}
              className={`absolute bg-black flex items-center justify-center overflow-hidden transition-all duration-200 cursor-pointer ${
                isLocalMain ? "inset-0 w-full h-full z-10"
                : "bottom-3 right-3 w-28 h-36 md:w-40 md:h-52 z-20 rounded-lg border-2 border-blue-500 shadow-xl"
              }`}>
              <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <span className="absolute bottom-2 left-2 text-xs bg-black/60 px-2 py-1 rounded pointer-events-none">{t("you_label")}</span>
            </div>
            <button type="button" onClick={() => setIsLocalMain((prev) => !prev)}
              className="absolute top-3 left-3 z-30 bg-black/70 hover:bg-black/90 text-white text-xs md:text-sm px-3 py-2 rounded-full border border-gray-600 shadow">
              {t("switch_view")}
            </button>
            <div className="absolute top-3 right-3 z-30 flex gap-2">
              <button type="button" onClick={toggleCamera}
                title={cameraOn ? t("cam_off") : t("cam_on")}
                className={`w-10 h-10 rounded-full flex items-center justify-center shadow ${cameraOn ? "bg-gray-800/80" : "bg-red-600"}`}>
                🎥
              </button>
              <button type="button" onClick={toggleMic}
                title={micOn ? t("mic_off") : t("mic_on")}
                className={`w-10 h-10 rounded-full flex items-center justify-center shadow ${micOn ? "bg-gray-800/80" : "bg-red-600"}`}>
                🎤
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 md:gap-4 mt-4 bg-slate-900/80 backdrop-blur p-2 md:p-4 rounded-2xl shadow-lg border border-slate-700 justify-center max-w-full">
            {gifts.length === 0 ? (
              <span className="text-xs text-gray-500 px-2">{t("gifts_loading")}</span>
            ) : (
              gifts.map((g, idx) => {
                const pal = GIFT_PALETTE[idx % GIFT_PALETTE.length];
                const isTop = idx === gifts.length - 1;
                const isSecond = idx === gifts.length - 2;
                return (
                  <div key={g.id} className="flex flex-col items-center">
                    <button
                      onClick={() => sendGift(g.id, g.icon)}
                      className={`relative w-12 h-12 md:w-16 md:h-16 text-2xl md:text-3xl ${pal.bg} rounded-xl shadow-[0_4px_0_${pal.sh}] active:shadow-[0_0px_0_${pal.sh}] active:translate-y-[4px] transition-all ${
                        isTop ? "ring-2 ring-yellow-400 ring-offset-2 ring-offset-slate-900 shadow-[0_0_18px_rgba(234,179,8,0.55)]"
                        : isSecond ? "ring-1 ring-yellow-500/60 shadow-[0_0_12px_rgba(234,179,8,0.35)]"
                        : ""
                      }`}
                      title={g.name}
                    >
                      {g.icon}
                    </button>
                    <span className="text-[9px] md:text-[10px] text-yellow-300/90 font-bold mt-1">
                      {g.cost_coins}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <button onClick={handleDisconnect}
            className="mt-4 px-8 py-3 bg-red-600 rounded-xl font-bold shadow-[0_5px_0_#991b1b] active:shadow-[0_0px_0_#991b1b] active:translate-y-[5px] hover:bg-red-500 w-full md:w-auto">
            {t("disconnect_btn")}
          </button>
        </div>
      )}

      {/* ================ الشريط السفلي ================ */}
      {!token && (
        <div
          className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur-xl border-t border-white/10 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]"
          style={{ paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom, 0px))" }}
        >
          <div className="flex items-center justify-around px-2 pt-2">
            <button
              type="button"
              onClick={() => setOverlayUrl(null)}
              className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${
                !overlayUrl ? "text-blue-400" : "text-gray-400 hover:text-blue-300"
              }`}
            >
              <span className="text-xl">🎯</span>
              <span className="text-[10px] font-black">{t("nav_match")}</span>
            </button>

            <button
              type="button"
              onClick={() => setOverlayUrl("/friends")}
              className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${
                overlayUrl === "/friends" ? "text-green-400" : "text-gray-400 hover:text-green-300"
              }`}
            >
              <span className="text-xl">👥</span>
              <span className="text-[10px] font-black">{t("nav_friends")}</span>
            </button>

            <button
              type="button"
              onClick={() => setOverlayUrl("/profile")}
              className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-colors ${
                overlayUrl === "/profile" ? "text-pink-400" : "text-gray-400 hover:text-pink-300"
              }`}
            >
              <span className="text-xl">👤</span>
              <span className="text-[10px] font-black">{t("nav_profile")}</span>
            </button>

            <button
              type="button"
              disabled
              className="flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl text-gray-600 opacity-50 cursor-not-allowed"
            >
              <span className="text-xl">📺</span>
              <span className="text-[10px] font-black">{t("nav_live_soon")}</span>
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
                : t("overlay_friends")}
            </span>
          </div>
          <iframe src={overlayUrl} className="flex-1 w-full border-0 bg-gray-900" allow="camera; microphone"
            onLoad={(e) => { try { const doc = e.currentTarget.contentDocument; if (doc) hideOldOverlayButton(doc); } catch {} }} />
        </div>
      )}
    </main>
  );
}