"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  onVerified: () => void | Promise<void>;
  onCancel: () => void;
}

export default function HostFaceVerify({ onVerified, onCancel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const humanRef = useRef<any>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const onVerifiedRef = useRef(onVerified);

  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<
    "loading" | "detecting" | "verified" | "failed"
  >("loading");
  const [message, setMessage] = useState("جاري تشغيل الكاميرا...");

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);

  useEffect(() => {
    let mounted = true;

    const cleanup = () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (humanRef.current?.dispose) {
        try {
          humanRef.current.dispose();
        } catch {}
      }
      humanRef.current = null;
    };

    const run = async () => {
      try {
        setStatus("loading");
        setMessage("جاري تشغيل الكاميرا...");

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("المتصفح لا يدعم الكاميرا");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 640, height: 480 },
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setMessage("جاري تحميل نموذج التحقق بالذكاء الاصطناعي...");

        const mod = await import("@vladmandic/human");
        const Human = mod.default;

        const human = new Human({
          modelBasePath:
            "https://cdn.jsdelivr.net/npm/@vladmandic/human/models/",
          face: {
            enabled: true,
            detector: { rotation: true, maxDetected: 1 },
            mesh: { enabled: false },
            iris: { enabled: false },
            emotion: { enabled: false },
            age: { enabled: false },
            gender: { enabled: true },
          },
          body: { enabled: false },
          hand: { enabled: false },
          object: { enabled: false },
        });

        humanRef.current = human;
        await human.load();

        if (!mounted) return;

        setStatus("detecting");
        setMessage("أظهري وجهك للكاميرا بإضاءة جيدة...");

        let femaleStreak = 0;
        const startTime = Date.now();

        intervalRef.current = setInterval(async () => {
          if (!mounted || !videoRef.current) return;

          if (Date.now() - startTime > 25000) {
            if (intervalRef.current) clearInterval(intervalRef.current);
            setStatus("failed");
            setMessage("انتهت المهلة. حاولي مرة أخرى بإضاءة أفضل.");
            return;
          }

          try {
            const result = await human.detect(videoRef.current);

            if (result.face && result.face.length > 0) {
              const face = result.face[0];
              const gender = face.gender;
              const score = face.genderScore ?? 0;

              if (gender === "female" && score >= 0.55) {
                femaleStreak++;
                setMessage(`جاري التحقق... (${Math.min(femaleStreak, 4)}/4)`);

                if (femaleStreak >= 4) {
                  if (intervalRef.current) clearInterval(intervalRef.current);
                  setStatus("verified");
                  setMessage("تم التحقق المبدئي بنجاح ✅");
                  if (streamRef.current) {
                    streamRef.current.getTracks().forEach((t) => t.stop());
                    streamRef.current = null;
                  }
                  await onVerifiedRef.current();
                }
              } else {
                femaleStreak = 0;
                setMessage("لم يتم التعرف على وجه أنثوي واضح، اقتربي من الكاميرا...");
              }
            } else {
              femaleStreak = 0;
              setMessage("لم يتم اكتشاف وجه. أظهري وجهك للكاميرا.");
            }
          } catch (e) {
            console.error(e);
          }
        }, 700);
      } catch (err: any) {
        console.error(err);
        if (!mounted) return;
        setStatus("failed");
        setMessage(err?.message || "فشل تشغيل الكاميرا أو نموذج التحقق");
      }
    };

    run();

    return () => {
      mounted = false;
      cleanup();
    };
  }, [attempt]);

  return (
    <div className="fixed inset-0 z-[250] bg-black/85 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-gray-900 rounded-xl border border-gray-700 p-4">
        <h3 className="text-lg font-bold text-pink-400 mb-3 text-center">
          التحقق المبدئي من الوجه
        </h3>

        <div className="relative w-full h-64 bg-black rounded-lg overflow-hidden mb-3">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
        </div>

        <p className="text-center text-sm text-gray-300 mb-4">{message}</p>

        {status === "failed" && (
          <button
            type="button"
            onClick={() => {
              setAttempt((a) => a + 1);
              setStatus("loading");
              setMessage("جاري إعادة المحاولة...");
            }}
            className="w-full py-2 bg-yellow-600 hover:bg-yellow-700 rounded font-bold mb-2"
          >
            إعادة المحاولة
          </button>
        )}

        <button
          type="button"
          onClick={onCancel}
          className="w-full py-2 bg-gray-700 hover:bg-gray-600 rounded font-bold"
        >
          إلغاء
        </button>

        <p className="text-[11px] text-gray-500 mt-3 text-center">
          تتم المعالجة داخل جهازك ولا يُرسل الفيديو إلى أي خادم. هذه موافقة
          مبدئية فقط وتحتاج موافقة الإدارة النهائية.
        </p>
      </div>
    </div>
  );
}