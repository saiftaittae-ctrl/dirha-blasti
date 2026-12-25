import { useEffect, useRef, useState } from "react";
import {
  Download,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import type { ImageCreation, ImagePreset } from "../../shared/types";
import { api } from "../api";

interface ImageStudioViewProps {
  images: ImageCreation[];
  onImagesUpdated: (next: ImageCreation[]) => void;
  onNotify: (text: string, tone?: "info" | "error" | "success") => void;
}

const PRESETS: Array<{ id: ImagePreset; label: string; needsImage?: boolean }> = [
  { id: "free", label: "صورة حرة" },
  { id: "logo", label: "شعار / لوجو" },
  { id: "avatar", label: "صورة بروفايل" },
  { id: "poster", label: "بوستر" },
  { id: "thumbnail", label: "صورة مصغرة يوتيوب" },
  { id: "edit", label: "تعديل صورة", needsImage: true },
  { id: "remove_bg", label: "عزل الخلفية", needsImage: true },
  { id: "upscale", label: "تحسين الجودة", needsImage: true },
];

const STYLES = [
  "واقعي فوتوغرافي",
  "سينمائي",
  "ثلاثي الأبعاد 3D",
  "أنمي",
  "كرتوني",
  "نيون مستقبلي",
  "رسم رقمي",
  "تصميم نظيف Minimal",
];

const RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"];

function readFileAsBase64(file: File): Promise<{ data: string; mimeType: string; preview: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve({
        data: idx >= 0 ? result.slice(idx + 1) : result,
        mimeType: file.type || "image/png",
        preview: result,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ImageStudioView({
  images,
  onImagesUpdated,
  onNotify,
}: ImageStudioViewProps) {
  const [preset, setPreset] = useState<ImagePreset>("free");
  const [style, setStyle] = useState(STYLES[0]);
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [prompt, setPrompt] = useState("");
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploadData, setUploadData] = useState<string | null>(null);
  const [uploadMime, setUploadMime] = useState<string>("image/png");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Text overlay canvas editor state
  const [editingImage, setEditingImage] = useState<ImageCreation | null>(null);
  const [overlayText, setOverlayText] = useState("");
  const [overlayColor, setOverlayColor] = useState("#FFFFFF");
  const [overlayPos, setOverlayPos] = useState<"top" | "center" | "bottom">("bottom");
  const [overlaySize, setOverlaySize] = useState(44);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset = PRESETS.find((p) => p.id === preset);

  useEffect(() => {
    if (!editingImage || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      canvas.width = img.naturalWidth || 1024;
      canvas.height = img.naturalHeight || 1024;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      if (overlayText.trim()) {
        const fontPx = Math.round((overlaySize / 720) * canvas.width);
        ctx.font = `700 ${Math.max(20, fontPx)}px "Noto Sans Arabic", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const y =
          overlayPos === "top"
            ? canvas.height * 0.14
            : overlayPos === "center"
            ? canvas.height * 0.5
            : canvas.height * 0.86;
        ctx.lineWidth = Math.max(4, Math.round(fontPx * 0.14));
        ctx.strokeStyle = "rgba(0,0,0,0.75)";
        ctx.strokeText(overlayText, canvas.width / 2, y);
        ctx.fillStyle = overlayColor;
        ctx.fillText(overlayText, canvas.width / 2, y);
      }
    };
    img.src = `/api/images/${editingImage.id}/file`;
  }, [editingImage, overlayText, overlayColor, overlayPos, overlaySize]);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("يرجى اختيار ملف صورة صالح.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("حجم الصورة يتجاوز الحد المسموح (12MB).");
      return;
    }
    try {
      const parsed = await readFileAsBase64(file);
      setUploadData(parsed.data);
      setUploadMime(parsed.mimeType);
      setUploadPreview(parsed.preview);
      setError(null);
    } catch {
      setError("تعذرت قراءة الصورة المرفوعة.");
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() && preset === "free") {
      setError("اكتب وصف الصورة أولاً بالعربية أو الدارجة أو الإنجليزية.");
      return;
    }
    if (selectedPreset?.needsImage && !uploadData) {
      setError("هذا الوضع يتطلب رفع صورة أولاً لتعديلها.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.generateImage({
        prompt: prompt.trim() || selectedPreset?.label || "تصميم احترافي",
        preset,
        style,
        aspectRatio,
        imageData: uploadData ?? undefined,
        imageMimeType: uploadData ? uploadMime : undefined,
      });
      onImagesUpdated(res.images);
      onNotify("تم إنشاء الصورة وحفظها في معرضك.", "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "فشل توليد الصورة.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.deleteImage(id);
      onImagesUpdated(res.images);
      if (editingImage?.id === id) setEditingImage(null);
      onNotify("تم حذف الصورة.", "info");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "تعذر الحذف", "error");
    }
  };

  const downloadCanvasPng = () => {
    if (!canvasRef.current || !editingImage) return;
    const link = document.createElement("a");
    link.href = canvasRef.current.toDataURL("image/png");
    link.download = `dirha-blasti-${editingImage.id}-text.png`;
    link.click();
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white sm:text-2xl">استوديو الصور AI</h2>
          <p className="mt-1 text-sm text-[#9AA3B8]">
            أنشئ صوراً وشعارات وبوسترات وصوراً مصغرة بالذكاء الاصطناعي، أو عدّل صورك وأضف نصوصاً عربية عليها مباشرة.
          </p>
        </div>

        {/* Creator form */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-[#CBD5E1]">نوع التصميم</p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className={`h-9 rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    preset === p.id
                      ? "bg-[#2563EB] text-white"
                      : "border border-white/[0.08] bg-[#0E1322] text-[#9AA3B8] hover:text-white"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-2">
              <label className="text-xs font-medium text-[#CBD5E1]">
                الوصف (عربي، دارجة مغربية، فرنسي أو إنجليزي)
              </label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="مثال: شعار عصري لتطبيق رياضي مغربي بألوان الأزرق والبنفسجي، إضاءة نيون نظيفة..."
                className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#070A12] p-3.5 text-sm leading-relaxed text-white placeholder-[#68738A] focus:border-[#3B82F6]/60 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#CBD5E1]">
                {selectedPreset?.needsImage ? "الصورة الأصلية (مطلوبة)" : "صورة مرجعية (اختياري)"}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFilePick}
              />
              {uploadPreview ? (
                <div className="relative h-28 overflow-hidden rounded-xl border border-white/[0.12] bg-[#070A12]">
                  <img src={uploadPreview} alt="upload preview" className="h-full w-full object-contain" />
                  <button
                    type="button"
                    onClick={() => {
                      setUploadPreview(null);
                      setUploadData(null);
                    }}
                    className="absolute top-2 end-2 flex h-7 w-7 items-center justify-center rounded-lg bg-black/75 text-white hover:bg-black"
                    aria-label="Remove image"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.16] bg-[#070A12] text-xs text-[#9AA3B8] hover:border-[#3B82F6]/60 hover:text-white"
                >
                  <Upload className="h-5 w-5 text-[#60A5FA]" />
                  <span>اضغط لرفع صورة من جهازك</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">الأسلوب الفني</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white focus:border-[#3B82F6]/60 focus:outline-none"
              >
                {STYLES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">الأبعاد</label>
              <div className="grid grid-cols-5 gap-1">
                {RATIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAspectRatio(r)}
                    className={`h-10 rounded-lg text-xs font-medium tabular-nums transition-colors ${
                      aspectRatio === r
                        ? "bg-[#7C3AED] text-white"
                        : "border border-white/[0.08] bg-[#070A12] text-[#9AA3B8] hover:text-white"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={busy}
                onClick={handleGenerate}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{busy ? "جارٍ الإنشاء..." : "إنشاء الصورة"}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[#EF4444]/35 bg-[#1B1014] px-4 py-2.5 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}
        </section>

        {/* Text overlay canvas editor modal */}
        {editingImage && (
          <section className="rounded-2xl border border-[#7C3AED]/40 bg-[#0B0E17] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Type className="h-4 w-4 text-[#A78BFA]" />
                <span>إضافة نص عربي / إنجليزي على الصورة</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingImage(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#070A12]">
                <canvas ref={canvasRef} className="max-h-[420px] w-full object-contain" />
              </div>
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs text-[#CBD5E1]">النص</label>
                  <input
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="اكتب عنوان البوستر أو الصورة المصغرة..."
                    className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-sm text-white focus:border-[#7C3AED]/60 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#CBD5E1]">الموضع</label>
                    <select
                      value={overlayPos}
                      onChange={(e) => setOverlayPos(e.target.value as "top" | "center" | "bottom")}
                      className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white"
                    >
                      <option value="top">الأعلى</option>
                      <option value="center">الوسط</option>
                      <option value="bottom">الأسفل</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#CBD5E1]">اللون</label>
                    <input
                      type="color"
                      value={overlayColor}
                      onChange={(e) => setOverlayColor(e.target.value)}
                      className="h-10 w-full cursor-pointer rounded-lg border border-white/[0.1] bg-[#070A12] p-1"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#CBD5E1]">
                    حجم الخط: <span className="tabular-nums text-white">{overlaySize}</span>
                  </label>
                  <input
                    type="range"
                    min={22}
                    max={96}
                    value={overlaySize}
                    onChange={(e) => setOverlaySize(Number(e.target.value))}
                    className="w-full accent-[#7C3AED]"
                  />
                </div>
                <button
                  type="button"
                  onClick={downloadCanvasPng}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#7C3AED] text-xs font-semibold text-white hover:bg-[#6D28D9]"
                >
                  <Download className="h-4 w-4" />
                  تحميل الصورة مع النص (PNG)
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Gallery */}
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-white">معرض الصور ({images.length})</h3>
          {images.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.07] bg-[#0B0E17] py-12 text-center text-xs text-[#8C98B2]">
              <ImageIcon className="h-7 w-7 text-[#4B5563]" />
              <p>لم تنشئ أي صورة بعد. اكتب وصفاً في الأعلى لتبدأ.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {images.map((img) => (
                <article
                  key={img.id}
                  className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B0E17]"
                >
                  <div className="aspect-square w-full bg-[#070A12]">
                    <img
                      src={`/api/images/${img.id}/file`}
                      alt={img.prompt}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-3.5 space-y-2.5">
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#E2E8F0]">
                      {img.prompt}
                    </p>
                    <p className="text-[11px] text-[#7A859E] tabular-nums">
                      {img.aspectRatio} · {img.style} · {Math.max(1, Math.round(img.sizeBytes / 1024))} KB
                    </p>
                    <div className="flex items-center gap-2 border-t border-white/[0.06] pt-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingImage(img);
                          setOverlayText("");
                        }}
                        className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#151C33] text-[11px] font-medium text-[#C4B5FD] hover:bg-[#1E2747]"
                      >
                        <Type className="h-3.5 w-3.5" />
                        إضافة نص
                      </button>
                      <a
                        href={`/api/images/${img.id}/file`}
                        download={`dirha-blasti-${img.id}.png`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-[#CBD5E1] hover:bg-white/[0.06]"
                        aria-label="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDelete(img.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-[#FCA5A5] hover:bg-[#EF4444]/15"
                        aria-label="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
