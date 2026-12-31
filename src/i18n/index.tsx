"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { translations, type Locale, type TranslationKey } from "./translations";

function detectLocale(): Locale {
  if (typeof navigator === "undefined") return "ar";
  const lang = (navigator.language || "ar").toLowerCase();
  return lang.startsWith("ar") ? "ar" : "en";
}

interface LangContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  t: (key: TranslationKey | string) => string;
  translateServerError: (serverMsg: string) => string;
}

const LanguageContext = createContext<LangContextValue>({
  locale: "ar",
  dir: "rtl",
  t: (k) => k,
  translateServerError: (m) => m,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>("ar");

  useEffect(() => {
    const detected = detectLocale();
    setLocale(detected);
    document.documentElement.dir = detected === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = detected;
  }, []);

  const dir: "rtl" | "ltr" = locale === "ar" ? "rtl" : "ltr";

  const t = (key: TranslationKey | string): string => {
    const dict = translations[locale] as Record<string, string>;
    return dict[key] ?? (translations.ar as Record<string, string>)[key] ?? key;
  };

  const translateServerError = (serverMsg: string): string => {
    const map: Record<string, string> = {
      // Gifts
      "رصيدك غير كافٍ لإرسال هذه الهدية": t("srv_insufficient_for_gift"),
      "هدية غير صالحة": t("srv_invalid_gift"),
      "لا توجد جلسة نشطة": t("srv_no_active_session"),
      "المحفظة غير موجودة": t("srv_wallet_not_found"),
      "فشل إرسال الهدية": t("srv_gift_failed"),

      // Messages
      "رصيدك غير كافٍ لإرسال رسالة (تكلفة الرسالة 5 عملات)": t("srv_insufficient_for_message"),
      "Failed to send message": t("srv_message_failed"),

      // Match
      "User not found": t("srv_user_not_found"),
      "Host not approved": t("srv_host_not_approved"),
      "Insufficient balance": t("srv_insufficient_balance"),
      "Invalid role for matching": t("srv_invalid_role"),
      "Waiting for suitable match": t("srv_no_match"),
      "Waiting for suitable match based on roles": t("srv_no_match"),

      // Direct match
      "هذا الشخص غير متصل الآن": t("srv_partner_offline"),
      "هذا الشخص في مكالمة حالية": t("srv_partner_busy"),
      "يجب أن يكون الطرف الآخر من نوع مختلف": t("srv_same_role"),
      "رصيد الزبون غير كافٍ": t("srv_client_insufficient"),
      "المضيفة غير معتمدة": t("srv_host_not_approved"),
      "Invalid partner": t("srv_invalid_role"),
    };
    return map[serverMsg] ?? serverMsg;
  };

  return (
    <LanguageContext.Provider value={{ locale, dir, t, translateServerError }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}