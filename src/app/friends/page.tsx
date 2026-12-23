"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { supabase } from "../../utils/supabaseClient";

export default function FriendsPage() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string>("user");

  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [friends, setFriends] = useState<any[]>([]);

  const isEmbedded =
    typeof window !== "undefined" && window.self !== window.top;

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      if (session) {
        const { data: wallet } = await supabase
          .from("wallets")
          .select("role")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (wallet) setUserRole(wallet.role);

        fetchFriendsData(session.user.id);
      }
      setLoading(false);
    });
  }, []);

  const fetchFriendsData = async (userId: string) => {
    const { data: requests } = await supabase
      .from("friends")
      .select("id, user_id")
      .eq("friend_id", userId)
      .eq("status", "pending");

    const { data: friendsList } = await supabase
      .from("friends")
      .select("id, user_id, friend_id")
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .eq("status", "accepted");

    const allRelatedIds = new Set<string>();
    requests?.forEach((r) => allRelatedIds.add(r.user_id));
    friendsList?.forEach((f) => {
      allRelatedIds.add(f.user_id);
      allRelatedIds.add(f.friend_id);
    });

    if (allRelatedIds.size > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, avatar_url")
        .in("id", Array.from(allRelatedIds));

      const profileMap = new Map(profiles?.map((p) => [p.id, p]));

      if (requests) {
        const formattedRequests = requests.map((r) => ({
          ...r,
          profile: profileMap.get(r.user_id),
        }));
        setPendingRequests(formattedRequests);
      }

      if (friendsList) {
        const formattedFriends = friendsList.map((f) => {
          const isMeSender = f.user_id === userId;
          const friendId = isMeSender ? f.friend_id : f.user_id;
          return {
            friendship_id: f.id,
            friend_id: friendId,
            profile: profileMap.get(friendId),
          };
        });
        setFriends(formattedFriends);
      }
    }
  };

  const handleRespond = async (requestId: string, status: "accepted" | "rejected") => {
    await supabase.from("friends").update({ status }).eq("id", requestId);
    if (session?.user?.id) fetchFriendsData(session.user.id);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">
        جاري التحميل...
      </div>
    );
  }

  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white">
        <p>يجب تسجيل الدخول أولاً.</p>
        {!isEmbedded && (
          <button
            onClick={() => window.history.back()}
            className="mt-4 text-blue-400 hover:underline"
          >
            رجوع
          </button>
        )}
      </main>
    );
  }

  return (
    <main className="flex flex-col items-center min-h-screen bg-gray-900 text-white p-8">
      <div className="w-full max-w-4xl">
        <div className="flex justify-between items-center mb-8 bg-gray-800 p-4 rounded-xl shadow-lg border border-gray-700">
          <h1 className="text-2xl font-bold text-blue-400">👥 أصدقائي</h1>
          {!isEmbedded && (
            <button
              onClick={() => window.history.back()}
              className="text-sm bg-red-600 px-4 py-2 rounded hover:bg-red-700 transition-colors font-bold"
            >
              رجوع ✖
            </button>
          )}
        </div>

        {pendingRequests.length > 0 && (
          <div className="mb-8">
            <h2 className="text-xl font-bold mb-4 text-yellow-400">طلبات الصداقة الواردة</h2>
            <div className="flex flex-col gap-3">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-gray-800 p-4 rounded-xl flex justify-between items-center border border-yellow-500/30"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={req.profile?.avatar_url || "https://via.placeholder.com/40"}
                      className="w-10 h-10 rounded-full object-cover"
                      alt="avatar"
                    />
                    <p className="font-bold">{req.profile?.username || "مستخدم"}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleRespond(req.id, "rejected")}
                      className="px-4 py-1 bg-red-600/20 text-red-400 border border-red-600/50 rounded hover:bg-red-600 hover:text-white"
                    >
                      رفض
                    </button>
                    <button
                      onClick={() => handleRespond(req.id, "accepted")}
                      className="px-4 py-1 bg-green-600/20 text-green-400 border border-green-600/50 rounded hover:bg-green-600 hover:text-white"
                    >
                      قبول
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <h2 className="text-xl font-bold mb-4">قائمة الأصدقاء</h2>
        {friends.length === 0 ? (
          <div className="bg-gray-800 p-8 rounded-xl text-center border border-gray-700">
            <span className="text-4xl block mb-4">🫂</span>
            <p className="text-gray-400">ليس لديك أصدقاء بعد. أضف أصدقاء من خلال المكالمات!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {friends.map((f) => (
              <div
                key={f.friendship_id}
                className="bg-gray-800 p-4 rounded-xl flex items-center gap-4 border border-gray-700 hover:border-blue-500/50 transition-colors"
              >
                <img
                  src={f.profile?.avatar_url || "https://via.placeholder.com/50"}
                  className="w-14 h-14 rounded-full object-cover border-2 border-blue-500"
                  alt="avatar"
                />
                <div>
                  <p className="font-bold text-lg">{f.profile?.username || "مستخدم"}</p>
                  <p className="text-xs text-green-400">متصل الآن 🟢</p>
                </div>
                <Link
                  href={`/chat/${f.friend_id}`}
                  className="ml-auto text-sm bg-blue-600 px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors text-center"
                >
                  مراسلة
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}