"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { Room, RoomEvent, Track, RemoteTrack } from "livekit-client";
import { useSequentialRoomConnectDisconnect } from "@livekit/components-react";
import { supabase } from "../../utils/supabaseClient";
import AdminGateLogo from "../../components/AdminGateLogo";
import { authedFetch } from "../../utils/authedFetch";
import { useLang } from "../../i18n";

const COUNTRIES = [
  "السعودية","مصر","الأردن","سوريا","العراق","الإمارات","الكويت","قطر","البحرين","عُمان",
  "اليمن","لبنان","فلسطين","ليبيا","تونس","الجزائر","المغرب","السودان","أخرى",
];
const LANGUAGES = ["العربية","English","Français","Türkçe"];

const GIFT_PALETTE = [
  { bg: "bg-yellow-500", sh: "#b45309" },
  { bg: "bg-red-500",    sh: "#b91c1c" },
  { bg: "bg-blue-500",   sh: "#1d4ed8" },
  { bg: "bg-purple-500", sh: "#7e22ce" },
  { bg: "bg-teal-500",   sh: "#0f766e" },
  { bg: "bg-orange-500", sh: "#9a3412" },
  { bg: "bg-pink-600",   sh: "#9d174d" },
];

interface Gift {
  id: string;
  name: string;
  icon: string;
  cost_coins: number;
}

export default function ClientPortal() {
  const router = useRouter();
  const { t, translateServerError } = useLang();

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

  const [wantCountry, setWantCountry] = useState<string>("");
  const [wantLanguage, setWantLanguage] = useState<string>("");

  const [gifts, setGifts] = useState<Gift[]>([]);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);

  const room = useMemo(() => new Room(), []);
  const { connect, disconnect } = useSequentialRoomConnectDisconnect(room);
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";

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
      <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-black via-slate-950 to-neutral-950 text-white p-4">
        <div className="w-full max-w-sm flex justify-start mb-4">
          <button type="button" onClick={() => router.push("/")}
            className="text-sm bg-gray-800 hover:bg-gray-700 border border-gray-700 px-4 py-2 rounded-lg font-bold">
            {t("back_to_portal")}
          </button>
        </div>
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
              <span className="text-[10px] text-gray-400">{t("balance_label")}</span>
              <span className="text-lg md:text-xl font-black text-yellow-400">{wallet?.balance_coins || 0}</span>
            </div>
          </div>
          <button type="button" onClick={() => setOverlayUrl("/store")}
            className="text-xs md:text-sm bg-yellow-600 px-3 py-2 rounded-lg hover:bg-yellow-700 font-bold text-black shadow-lg">
            {t("topup_btn")}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:gap-4">
          <button type="button" onClick={() => setOverlayUrl("/friends")}
            className="text-xs md:text-sm bg-green-600 px-3 py-2 rounded-lg hover:bg-green-700 transition-colors">
            {t("friends_btn")}
          </button>
          <button type="button" onClick={() => setOverlayUrl("/profile")}
            className="text-xs md:text-sm bg-blue-600 px-3 py-2 rounded-lg hover:bg-blue-700 transition-colors">
            {t("profile_btn")}
          </button>
          <button onClick={() => { handleDisconnect(); supabase.auth.signOut(); }}
            className="text-xs md:text-sm bg-red-600 px-3 py-2 rounded-lg hover:bg-red-700">
            {t("logout_btn")}
          </button>
        </div>
      </div>

      <h1
        className="text-2xl md:text-3xl font-black mb-6 bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent"
        style={{ marginTop: "calc(6rem + env(safe-area-inset-top, 24px))" }}
      >
        Mawlaty | {t("app_arabic")}
      </h1>

      {!token ? (
        <div className="flex flex-col items-center gap-4 px-4 text-center w-full max-w-md">
          {isWaiting ? (
            <>
              <div className="w-16 h-16 border-4 border-yellow-500/40 border-t-yellow-400 rounded-full animate-spin" />
              <p className="text-yellow-400 text-base md:text-lg animate-pulse font-bold">
                {t("waiting_title")}
              </p>
              <p className="text-xs text-gray-500">
                {wantCountry || wantLanguage
                  ? `${t("waiting_prefer")} ${wantCountry || t("waiting_any_country")}${wantLanguage ? " - " + wantLanguage : ""}`
                  : t("waiting_no_filters")}
              </p>
              <button onClick={cancelWaiting}
                className="px-6 py-3 bg-gray-700 rounded-xl hover:bg-gray-600 font-bold shadow-[0_4px_0_#374151] active:shadow-[0_0px_0_#374151] active:translate-y-[4px]">
                {t("waiting_cancel")}
              </button>
            </>
          ) : (
            <>
              <p className="text-gray-400 text-sm md:text-base">{t("find_match_hint")}</p>

              <div className="w-full flex flex-col gap-3 bg-gray-800/60 p-4 rounded-2xl border border-gray-700">
                <p className="text-xs text-gray-400 text-center">{t("filters_hint")}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">{t("filter_country")}</label>
                    <select value={wantCountry} onChange={(e) => setWantCountry(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-gray-700 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">{t("filter_all")}</option>
                      {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-gray-400 mb-1">{t("filter_language")}</label>
                    <select value={wantLanguage} onChange={(e) => setWantLanguage(e.target.value)}
                      className="w-full p-2.5 rounded-lg bg-gray-700 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500">
                      <option value="">{t("filter_all")}</option>
                      {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <button onClick={startMatching} disabled={isMatching}
                className="w-full px-10 py-5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 font-black text-xl shadow-[0_8px_0_#1e3a8a,0_12px_20px_rgba(59,130,246,0.35)] active:shadow-[0_0px_0_#1e3a8a,0_4px_8px_rgba(59,130,246,0.2)] active:translate-y-[8px] transition-all">
                {isMatching ? t("find_match_searching") : t("find_match_btn")}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center relative w-full px-2 md:px-0">
          <p className="mb-4 text-sm md:text-base text-green-400 font-bold">
            {t("connected_room")} {roomName}
          </p>

          {partnerProfile && (
            <div className="absolute top-0 right-2 md:right-0 bg-gray-800/95 p-3 md:p-4 rounded-xl flex flex-col items-end gap-2 z-20 shadow-lg border border-gray-600">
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

          <div className="relative w-full max-w-4xl h-[55vh] md:h-[65vh] bg-black rounded-2xl overflow-hidden border border-gray-700 shadow-2xl mt-12 md:mt-4">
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

          <div className="flex flex-wrap gap-2 md:gap-4 mt-6 md:mt-8 bg-gray-800/90 p-2 md:p-4 rounded-2xl shadow-lg border border-gray-700 justify-center max-w-full">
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
                        isTop ? "ring-2 ring-yellow-400 ring-offset-2 ring-offset-gray-800 shadow-[0_0_18px_rgba(234,179,8,0.55)]"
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
            className="mt-6 md:mt-8 px-8 py-3 bg-red-600 rounded-xl font-bold shadow-[0_5px_0_#991b1b] active:shadow-[0_0px_0_#991b1b] active:translate-y-[5px] hover:bg-red-500 w-full md:w-auto">
            {t("disconnect_btn")}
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