"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../utils/supabaseClient";

export default function ChatPage() {
  const params = useParams();
  const friendId = params.friendId as string;
  const router = useRouter();

  const [session, setSession] = useState<any>(null);
  const [friendProfile, setFriendProfile] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [wallet, setWallet] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
  const isHost = wallet?.role === "host";
  const messageCost = 5;

  const fetchFriendProfile = async () => {
    const { data } = await supabase.from("profiles").select("*").eq("id", friendId).single();
    if (data) setFriendProfile(data);
  };

  const fetchWallet = async (userId: string) => {
    const { data } = await supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle();
    if (data) setWallet(data);
  };

  const fetchMessages = async (userId: string) => {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .or(`and(sender_id.eq.${userId},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${userId})`)
      .order("created_at", { ascending: true });

    if (data) {
      setMessages(data);
      scrollToBottom();
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  useEffect(() => {
    let isMounted = true;
    let channel: any = null;

    const initChat = async () => {
      const { data: { session: currentSession } } = await supabase.auth.getSession();

      if (!currentSession) {
        router.push("/client");
        return;
      }

      if (!isMounted) return;

      setSession(currentSession);
      fetchFriendProfile();
      fetchWallet(currentSession.user.id);
      await fetchMessages(currentSession.user.id);

      channel = supabase
        .channel(`chat_${currentSession.user.id}_${friendId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages" },
          (payload) => {
            const newMsg = payload.new;
            if (
              (newMsg.sender_id === currentSession.user.id && newMsg.receiver_id === friendId) ||
              (newMsg.sender_id === friendId && newMsg.receiver_id === currentSession.user.id)
            ) {
              setMessages((prev) => [...prev, newMsg]);
              scrollToBottom();

              if (newMsg.receiver_id === currentSession.user.id) {
                fetchWallet(currentSession.user.id);
              }
            }
          }
        )
        .subscribe();
    };

    initChat();

    return () => {
      isMounted = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [friendId, router]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !session?.user?.id || isSending) return;

    // فحص الرصيد للزبائن فقط
    if (!isHost && wallet && wallet.balance_coins < messageCost) {
      alert(`رصيدك غير كافٍ. تكلفة الرسالة ${messageCost} عملات.`);
      return;
    }

    const messageContent = newMessage;
    setNewMessage("");
    setIsSending(true);

    try {
      const url = API_URL ? `${API_URL}/api/message/send` : `/api/message/send`;

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "ngrok-skip-browser-warning": "true",
        },
        body: JSON.stringify({
          senderId: session.user.id,
          receiverId: friendId,
          content: messageContent,
        }),
      });

      // فحص نوع الاستجابة قبل قراءة JSON
      const contentType = res.headers.get("content-type") || "";
      let data: any = null;

      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        console.error("Non-JSON response:", res.status, text.slice(0, 300));
        if (res.status === 404) {
          throw new Error("خدمة الرسائل غير متوفرة حاليًا. حاول لاحقًا.");
        }
        throw new Error("الخادم لم يُرجع استجابة صالحة (قد يكون نائمًا، حاول مرة أخرى).");
      }

      if (!res.ok) throw new Error(data?.error || `خطأ في الخادم (${res.status})`);

      fetchWallet(session.user.id);
    } catch (err: any) {
      alert(err.message);
      setNewMessage(messageContent);
    } finally {
      setIsSending(false);
    }
  };

  if (!session || !friendProfile) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">
        جاري التحميل...
      </div>
    );
  }

  return (
    <main className="flex flex-col h-screen bg-gray-900 text-white">
      <div className="bg-gray-800 p-4 flex justify-between items-center border-b border-gray-700 shadow-lg z-10">
        <div className="flex items-center gap-4">
          <Link href="/friends" className="text-gray-400 hover:text-white font-bold text-xl px-2">←</Link>
          <img
            src={friendProfile.avatar_url || "https://via.placeholder.com/40"}
            className="w-10 h-10 rounded-full object-cover border-2 border-blue-500"
            alt="avatar"
          />
          <div>
            <h2 className="font-bold">{friendProfile.username || "صديق"}</h2>
            <p className="text-xs text-gray-400">
              {isHost
                ? "محادثة مجانية (حساب مضيفة)"
                : `محادثة مدفوعة (${messageCost} عملات للرسالة)`}
            </p>
          </div>
        </div>
        <div className="bg-gray-900 px-4 py-2 rounded-lg border border-gray-700">
          <span className="text-yellow-400 font-bold">{wallet?.balance_coins || 0} 🪙</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500">
            ابدأ المحادثة بإرسال رسالة...
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender_id === session.user.id;
            return (
              <div
                key={msg.id}
                className={`max-w-[75%] p-3 rounded-xl ${
                  isMe ? "bg-blue-600 self-end rounded-tr-sm" : "bg-gray-700 self-start rounded-tl-sm"
                }`}
              >
                <p>{msg.content}</p>
                <span
                  className={`text-[10px] mt-1 block ${
                    isMe ? "text-blue-200 text-left" : "text-gray-400 text-right"
                  }`}
                >
                  {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={sendMessage} className="p-4 bg-gray-800 border-t border-gray-700 flex gap-2">
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="اكتب رسالتك هنا..."
          className="flex-1 bg-gray-700 text-white p-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          disabled={isSending}
        />
        <button
          type="submit"
          disabled={isSending || !newMessage.trim()}
          className="bg-blue-600 hover:bg-blue-700 px-6 py-3 rounded-lg font-bold transition-colors disabled:opacity-50"
        >
          {isSending ? "جاري الإرسال..." : isHost ? "إرسال" : `إرسال (-${messageCost} 🪙)`}
        </button>
      </form>
    </main>
  );
}