import { Track, VideoProcessorOptions } from "livekit-client";

export type BeautyPreset = "none" | "soft" | "glow";

/**
 * BeautyVideoProcessor: يلتقط إطارات كاميرا المضيفة، يرسمها على Canvas،
 * يطبّق فلترًا خفيفًا (تنعيم/إشراق)، ثم يعيد بثّها كـ MediaStreamTrack.
 * يعمل بالكامل داخل المتصفح/WebView بدون أي مكتبة خارجية.
 */
export class BeautyVideoProcessor {
  name = "mawlaty-beauty";
  processedTrack?: MediaStreamTrack;

  private preset: BeautyPreset = "none";
  private sourceVideo: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private outStream: MediaStream | null = null;
  private rafId: number | null = null;
  private running = false;
  private lastDraw = 0;

  setPreset(preset: BeautyPreset) {
    this.preset = preset;
  }

  async init(opts: VideoProcessorOptions): Promise<MediaStreamTrack> {
    const { track } = opts;

    // 1) فيديو مخفي لقراءة الإطارات من الكاميرا
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;

    // انتظار تحميل البيانات (مع مهلة أمان 2 ثانية)
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        video.removeEventListener("loadedmetadata", finish);
        resolve();
      };
      video.addEventListener("loadedmetadata", finish);
      setTimeout(finish, 2000);
      video.srcObject = new MediaStream([track]);
    });

    try {
      await video.play();
    } catch {
      // بعض المتصفحات ترفض التشغيل التلقائي؛ muted+playsInline عادةً يتجاوزها
    }

    this.sourceVideo = video;

    // 2) كانفاس الإخراج
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    if (!this.ctx) throw new Error("Canvas 2D not available");

    // 3) تيار من الكانفاس بمعدل ~24 إطارًا/ثانية
    const outStream = (canvas as any).captureStream(24) as MediaStream;
    this.outStream = outStream;

    const processedTrack = outStream.getVideoTracks()[0];
    if (!processedTrack) throw new Error("Failed to create processed track");

    this.processedTrack = processedTrack;
    this.running = true;
    this.lastDraw = 0;
    this.rafId = requestAnimationFrame(this.loop);

    return processedTrack;
  }

  async restart(opts: VideoProcessorOptions): Promise<MediaStreamTrack> {
    await this.destroy();
    return await this.init(opts);
  }

  async destroy(): Promise<void> {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.outStream) {
      this.outStream.getTracks().forEach((t) => t.stop());
      this.outStream = null;
    }
    if (this.sourceVideo) {
      this.sourceVideo.pause();
      this.sourceVideo.srcObject = null;
      this.sourceVideo = null;
    }
    this.canvas = null;
    this.ctx = null;
    this.processedTrack = undefined;
  }

  async onPublish() {}
  async onUnpublish() {}

  // ===== حلقة الرسم =====
  private loop = (ts: number) => {
    if (!this.running) return;

    // تحديد ~30 إطارًا/ثانية لتفادي إرهاق المعالج على الهاتف
    if (ts - this.lastDraw < 30) {
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    this.lastDraw = ts;

    const video = this.sourceVideo;
    const canvas = this.canvas;
    const ctx = this.ctx;

    if (!video || !canvas || !ctx || !video.videoWidth || !video.videoHeight) {
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    // 1) ارسم الإطار الأصلي
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // 2) طبّق الفلتر المختار
    if (this.preset === "soft") {
      // تنعيم خفيف: نسخة مموّهة شفافة فوق الأصل
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.filter = "blur(3px)";
      ctx.drawImage(canvas, 0, 0);
      ctx.restore();
      ctx.filter = "none";
    } else if (this.preset === "glow") {
      // إشراق دافئ: طبقة soft-light + لمسة screen خفيفة
      ctx.save();
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = "rgba(255, 220, 190, 0.22)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}