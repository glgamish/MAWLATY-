"use client";

import { useState, useEffect } from "react";
import { supabase } from "../../utils/supabaseClient";

const COUNTRIES = [
  "السعودية","مصر","الأردن","سوريا","العراق","الإمارات","الكويت","قطر","البحرين","عُمان",
  "اليمن","لبنان","فلسطين","ليبيا","تونس","الجزائر","المغرب","السودان","موريتانيا","الصومال","أخرى",
];
const LANGUAGES = ["العربية","English","Français","Türkçe","أخرى"];

export default function ProfilePage() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [hobbies, setHobbies] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const isEmbedded = typeof window !== "undefined" && window.self !== window.top;

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchProfile(session.user.id);
      else setLoading(false);
    });
  }, []);

  const fetchProfile = async (userId: string) => {
    const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    if (data) {
      setUsername(data.username || "");
      setBio(data.bio || "");
      setHobbies(data.hobbies || "");
      setCountry(data.country || "");
      setLanguage(data.language || "");
      setAvatarUrl(data.avatar_url || null);
    }
    setLoading(false);
  };

  const handleUploadAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setUploading(true);
      if (!event.target.files || event.target.files.length === 0) return;
      const file = event.target.files[0];
      const fileExt = file.name.split(".").pop();
      const fileName = `${session.user.id}-${Math.random()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage.from("avatars").upload(fileName, file);
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("avatars").getPublicUrl(fileName);
      setAvatarUrl(data.publicUrl);
      alert("تم رفع الصورة بنجاح! لا تنسَ حفظ التغييرات.");
    } catch (error: any) {
      alert(error.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!session?.user?.id) return;
    setSaving(true);
    try {
      const updates = {
        id: session.user.id,
        username,
        bio,
        hobbies,
        country,
        language,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("profiles").upsert(updates);
      if (error) throw error;
      alert("تم حفظ الملف الشخصي بنجاح!");
    } catch (error: any) {
      alert(`خطأ أثناء الحفظ: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  // 🔹 تسجيل الخروج — يغلق الجلسة ويعيد المستخدم إلى الصفحة الرئيسية
  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.error("signOut error:", e);
    }
    try {
      // إن كان داخل iframe (Overlay) نوجّه النافذة الأم
      const target: any = window.self !== window.top ? window.top : window;
      target.location.href = "/";
    } catch {
      window.location.href = "/";
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen bg-gray-900 text-white">جاري التحميل...</div>;
  }

  if (!session) {
    return (
      <main className="flex flex-col items-center justify-center min-h-screen bg-gray-900 text-white">
        <p>يجب تسجيل الدخول أولاً للوصول إلى الملف الشخصي.</p>
        {!isEmbedded && (
          <button onClick={() => window.history.back()} className="mt-4 text-blue-400 hover:underline">رجوع</button>
        )}
      </main>
    );
  }

  return (
    <main className="flex flex-col items-center min-h-screen bg-gray-900 text-white p-8">
      <div className="w-full max-w-2xl bg-gray-800 p-8 rounded-2xl shadow-xl border border-gray-700">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-2xl font-bold text-blue-400">ملفي الشخصي</h1>
          {!isEmbedded && (
            <button onClick={() => window.history.back()} className="text-sm bg-red-600 px-4 py-2 rounded hover:bg-red-700 transition font-bold">
              رجوع ✖
            </button>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-8">
          <div className="flex flex-col items-center gap-4">
            <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-gray-600 bg-gray-700 flex items-center justify-center relative">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-4xl text-gray-400">👤</span>
              )}
            </div>
            <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-sm px-4 py-2 rounded transition text-center">
              {uploading ? "جاري الرفع..." : "تغيير الصورة"}
              <input type="file" accept="image/*" onChange={handleUploadAvatar} className="hidden" disabled={uploading} />
            </label>
          </div>

          <div className="flex-1 flex flex-col gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">الاسم المستعار</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="مثال: أحمد أو سارة"
                className="w-full p-3 rounded bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-1">نبذة عنك</label>
              <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="اكتب شيئاً قصيراً عن نفسك..." rows={3}
                className="w-full p-3 rounded bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
            </div>

            <div>
              <label className="block text-sm text-gray-400 mb-1">الهوايات</label>
              <input type="text" value={hobbies} onChange={(e) => setHobbies(e.target.value)} placeholder="مثال: القراءة، السفر، الموسيقى"
                className="w-full p-3 rounded bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm text-gray-400 mb-1">الدولة</label>
                <select value={country} onChange={(e) => setCountry(e.target.value)}
                  className="w-full p-3 rounded bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">-- اختر --</option>
                  {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">اللغة</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value)}
                  className="w-full p-3 rounded bg-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">-- اختر --</option>
                  {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
            </div>

            <p className="text-xs text-gray-500">
              💡 تُستخدم الدولة واللغة لتحسين نتائج المطابقة الذكية. اخترهما بدقة.
            </p>

            <button onClick={handleSaveProfile} disabled={saving}
              className="mt-4 w-full py-3 bg-green-600 rounded-lg font-bold hover:bg-green-700 transition-colors disabled:opacity-50">
              {saving ? "جاري الحفظ..." : "حفظ التغييرات"}
            </button>

            {/* 🔹 زر الخروج */}
            <div className="mt-2 pt-4 border-t border-gray-700">
              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="w-full py-3 bg-red-600 hover:bg-red-700 rounded-lg font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <span>🚪</span>
                <span>{loggingOut ? "جاري تسجيل الخروج..." : "تسجيل الخروج"}</span>
              </button>
              <p className="text-[11px] text-gray-500 text-center mt-2">
                سيتم إنهاء جميع المكالمات النشطة تلقائيًا عند الخروج
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}