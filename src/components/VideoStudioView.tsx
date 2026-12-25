import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Coins,
  Download,
  Film,
  ImagePlus,
  Loader2,
  Play,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Wand2,
  X,
} from "lucide-react";
import type {
  Language,
  MultiProviderAvailabilityReport,
  VideoAspectRatio,
  VideoBillingMode,
  VideoJob,
  VideoProviderId,
  VideoProviderReport,
  VideoProviderStatus,
  VideoStyle,
} from "../../shared/types";
import { api } from "../api";
import { formatDateTime } from "../i18n";
import { VideoEditorView } from "./VideoEditorView";

interface VideoStudioViewProps {
  videos: VideoJob[];
  language: Language;
  onVideosUpdated: (nextVideos: VideoJob[]) => void;
  onNotify: (text: string, tone?: "info" | "error" | "success") => void;
}

const STYLES: Array<{ id: VideoStyle; labelAr: string; labelFr: string; labelEn: string }> = [
  { id: "cinematic", labelAr: "سينمائي", labelFr: "Cinématique", labelEn: "Cinematic" },
  { id: "realistic", labelAr: "واقعي", labelFr: "Réaliste", labelEn: "Realistic" },
  { id: "anime", labelAr: "أنمي", labelFr: "Anime", labelEn: "Anime" },
  { id: "3d", labelAr: "ثلاثي الأبعاد 3D", labelFr: "3D", labelEn: "3D" },
  { id: "cartoon", labelAr: "كرتون", labelFr: "Cartoon", labelEn: "Cartoon" },
];

const ASPECT_RATIOS: Array<{ id: VideoAspectRatio; label: string }> = [
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
  { id: "1:1", label: "1:1" },
];

const DURATIONS = [4, 5, 6, 8];
const RESOLUTIONS: Array<"360p" | "720p" | "1080p"> = ["720p", "1080p"];

const CAMERA_PRESETS = [
  { ar: "تحرك بطيء للأمام (Dolly In)", value: "Slow smooth dolly-in toward the main subject" },
  { ar: "لقطة جوية بالدرون", value: "Sweeping aerial drone orbit shot" },
  { ar: "تتبع جانبي (Tracking)", value: "Smooth lateral tracking shot following motion" },
  { ar: "دوران سينمائي (Pan)", value: "Gentle horizontal panoramic pan across the scene" },
  { ar: "كاميرا ثابتة", value: "Locked-off tripod camera with subtle ambient motion" },
];

const SCENARIO_PRESETS: Array<{
  label: string;
  style: VideoStyle;
  ratio: VideoAspectRatio;
  camera: string;
  promptHint: string;
}> = [
  {
    label: "إعلان منتج",
    style: "realistic",
    ratio: "9:16",
    camera: "Smooth studio macro orbit with glossy lighting sweep",
    promptHint: "إعلان احترافي فاخر لمنتج في استوديو بإضاءة ناعمة وخلفية داكنة أنيقة",
  },
  {
    label: "مونتاج كرة قدم",
    style: "cinematic",
    ratio: "9:16",
    camera: "Dynamic low-angle tracking shot in stadium floodlights",
    promptHint: "لقطة سينمائية للاعب كرة قدم يسجل هدفاً حاسماً وسط أضواء الملعب وهتاف الجماهير",
  },
  {
    label: "مونتاج ألعاب",
    style: "3d",
    ratio: "16:9",
    camera: "Fast sweeping FPV camera with dramatic motion blur",
    promptHint: "مشهد ألعاب إلكترونية ثلاثي الأبعاد بحركة سريعة وإضاءة زرقاء وبنفسجية حماسية",
  },
  {
    label: "فيديو تاريخي",
    style: "cinematic",
    ratio: "16:9",
    camera: "Slow epic aerial reveal over golden hour architecture",
    promptHint: "مشهد تاريخي مهيب في المغرب القديم وقت الغروب بألوان ذهبية وتفاصيل معمارية أصيلة",
  },
  {
    label: "سوشيال ميديا",
    style: "realistic",
    ratio: "9:16",
    camera: "Handheld energetic gimbal follow shot",
    promptHint: "مقطع ريلز عمودي جذاب وسريع مناسب لـ TikTok وInstagram Reels",
  },
];

function formatBytes(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileToBase64(file: File): Promise<{ data: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? "");
      const commaIdx = result.indexOf(",");
      resolve({
        data: commaIdx >= 0 ? result.slice(commaIdx + 1) : result,
        mimeType: file.type || "image/jpeg",
        previewUrl: result,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getStatusMeta(status: VideoProviderStatus): {
  label: string;
  dotClass: string;
  textClass: string;
  borderClass: string;
} {
  switch (status) {
    case "available_free":
      return {
        label: "متاح مجاناً",
        dotClass: "bg-[#10B981]",
        textClass: "text-[#6EE7B7]",
        borderClass: "border-[#10B981]/35 bg-[#0C1915]",
      };
    case "available_paid":
      return {
        label: "متاح مدفوع",
        dotClass: "bg-[#3B82F6]",
        textClass: "text-[#93C5FD]",
        borderClass: "border-[#3B82F6]/35 bg-[#0C1324]",
      };
    case "quota_exhausted":
      return {
        label: "انتهت الحصة",
        dotClass: "bg-[#F59E0B]",
        textClass: "text-[#FCD34D]",
        borderClass: "border-[#F59E0B]/30 bg-[#19140B]",
      };
    case "no_model":
      return {
        label: "النموذج غير متاح",
        dotClass: "bg-[#F59E0B]",
        textClass: "text-[#FCD34D]",
        borderClass: "border-[#F59E0B]/30 bg-[#19140B]",
      };
    case "error":
      return {
        label: "خطأ بالتحقق",
        dotClass: "bg-[#EF4444]",
        textClass: "text-[#FCA5A5]",
        borderClass: "border-[#EF4444]/30 bg-[#1A1014]",
      };
    default:
      return {
        label: "غير مهيأ",
        dotClass: "bg-[#64748B]",
        textClass: "text-[#94A3B8]",
        borderClass: "border-white/[0.08] bg-[#07090F]",
      };
  }
}

export function VideoStudioView({
  videos,
  language,
  onVideosUpdated,
  onNotify,
}: VideoStudioViewProps) {
  const isFr = language === "fr";
  const isEn = language === "en";
  const isDarija = language === "ary";

  const [studioTab, setStudioTab] = useState<"editor" | "generate">("editor");
  const [pendingImportMediaId, setPendingImportMediaId] = useState<string | null>(null);

  // Generator state
  const [mode, setMode] = useState<"text" | "image">("text");
  const [prompt, setPrompt] = useState("");
  const [enhancedPrompt, setEnhancedPrompt] = useState("");
  const [enhancing, setEnhancing] = useState(false);

  const [style, setStyle] = useState<VideoStyle>("cinematic");
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>("16:9");
  const [durationSeconds, setDurationSeconds] = useState<number>(6);
  const [resolution, setResolution] = useState<"360p" | "720p" | "1080p">("720p");
  const [cameraMovement, setCameraMovement] = useState("");

  const [imageData, setImageData] = useState<string | undefined>();
  const [imageMimeType, setImageMimeType] = useState<string | undefined>();
  const [imagePreview, setImagePreview] = useState<string | undefined>();

  // Multi-provider + Free/Paid safety mode (Free Mode ON by default so no paid calls fire automatically)
  const [billingMode, setBillingMode] = useState<VideoBillingMode>("free");
  const [selectedProviderId, setSelectedProviderId] = useState<VideoProviderId | "auto">("auto");
  const [availability, setAvailability] = useState<MultiProviderAvailabilityReport | null>(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [showPaidConfirm, setShowPaidConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [dailyUsed, setDailyUsed] = useState(0);
  const [dailyLimit, setDailyLimit] = useState(10);
  const [selectedId, setSelectedId] = useState<string | null>(videos[0]?.id ?? null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sendingToEditorId, setSendingToEditorId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selected = videos.find((v) => v.id === selectedId) ?? videos[0] ?? null;
  const activeJobs = videos.filter((v) => v.status === "generating");

  const resolvedProvider: VideoProviderReport | null = (() => {
    if (!availability) return null;
    if (selectedProviderId !== "auto") {
      return availability.providers.find((p) => p.id === selectedProviderId) ?? null;
    }
    const targetId =
      billingMode === "free"
        ? availability.recommendedFreeProviderId
        : availability.recommendedPaidProviderId;
    return targetId ? availability.providers.find((p) => p.id === targetId) ?? null : null;
  })();

  const canGenerateNow = (() => {
    if (!resolvedProvider) return false;
    if (billingMode === "free") return resolvedProvider.status === "available_free";
    return (
      resolvedProvider.status === "available_free" || resolvedProvider.status === "available_paid"
    );
  })();

  const requiresPaidConfirm =
    billingMode === "paid" && resolvedProvider?.status === "available_paid";

  const needsEditorFallback =
    Boolean(availability) &&
    ((billingMode === "free" && !availability?.freeGenerationAvailable) ||
      (billingMode === "paid" && !availability?.paidGenerationAvailable));

  const copy = {
    title: isEn ? "AI Video Studio" : isFr ? "Studio Vidéo IA" : "استوديو الفيديو AI",
    subtitle: isEn
      ? "Edit videos with FFmpeg + AI, or generate clips across multiple verified AI video providers."
      : isFr
      ? "Montez vos vidéos avec FFmpeg + IA, ou générez via plusieurs fournisseurs IA vérifiés."
      : isDarija
      ? "عدّل الفيديوهات ديالك بمحرك FFmpeg الحقيقي والذكاء الاصطناعي، ولا ولّد فيديوهات عبر مزوّدين موثوقين (Google Veo وغيره)."
      : "حرّر فيديوهاتك بمحرك FFmpeg الحقيقي والذكاء الاصطناعي، أو أنشئ لقطات عبر عدة مزوّدين موثوقين مع فحص التوفر والحصة.",
    editorTab: isEn ? "AI Video Editor" : isFr ? "Montage Vidéo IA" : "تحرير الفيديو AI",
    generateTab: isEn ? "Create Video AI" : isFr ? "Création Vidéo IA" : "إنشاء الفيديوهات AI",
    textMode: isEn ? "Text to video" : isFr ? "Texte vers vidéo" : "من النص إلى فيديو",
    imageMode: isEn ? "Image to video" : isFr ? "Image vers vidéo" : "من صورة إلى فيديو",
    promptLabel: isEn ? "Scene description" : isFr ? "Description de la scène" : "وصف المشهد والفيديو",
    promptPlaceholder: isDarija
      ? "كتب الوصف بالدارجة أو العربية... مثلاً: شاطئ أكادير وقت الغروب والأمواج كتلمع بضوء ذهبي..."
      : isEn
      ? "Describe the scene, lighting, and camera motion..."
      : isFr
      ? "Décrivez la scène, la lumière et la caméra..."
      : "اكتب وصفاً بالعربية أو الدارجة المغربية... مثلاً: شاطئ أكادير وقت الغروب والأمواج تلمع بضوء ذهبي...",
    enhanceBtn: isDarija ? "حسّن الوصف بالذكاء (مجاني)" : "تحسين الوصف بالذكاء (مجاني)",
    enhancedLabel: "الوصف المحسّن لتوليد الفيديو",
    uploadLabel: "الصورة المرجعية (PNG / JPG / WebP)",
    uploadHint: isDarija ? "كليكي باش تختار صورة وتحولها لفيديو" : "اضغط لرفع صورة وتحويلها إلى فيديو",
    styleLabel: "الأسلوب البصري",
    aspectLabel: "الأبعاد",
    durationLabel: "المدة",
    resolutionLabel: "الجودة",
    cameraLabel: "حركة الكاميرا وإخراج المشهد",
    cameraPlaceholder: "مثلاً: تقريب بطيء نحو الشخصية...",
    usageNote: "الاستخدام اليومي",
    libraryTitle: "مكتبة الفيديوهات المولّدة",
    libraryEmpty: isDarija
      ? "الفيديوهات اللي تولّد عبر المزوّدين الموثوقين غادي تبان هنا."
      : "ستظهر الفيديوهات المولّدة عبر المزوّدين الموثوقين هنا لتشغيلها أو تحميلها أو تعديلها في المحرر.",
    download: "تحميل الفيديو",
    openInEditor: "تعديل في المحرر",
    delete: "حذف",
    confirmDelete: "تأكيد الحذف",
    cancel: "إلغاء",
    previewEmpty: isDarija
      ? "ختار شي فيديو ولا عدّل الفيديوهات ديالك في المحرر باش تشوف المعاينة هنا."
      : "اختر فيديو أو أنشئ واحداً لمعاينته هنا.",
    statusGenerating: "قيد التوليد",
    statusCompleted: "جاهز",
    statusFailed: "فشل التوليد",
    squareNote: "النسبة 1:1 تُضبط بإطار مربع متوازن في المنتصف.",
  };

  const refreshAvailability = async () => {
    setCheckingAvail(true);
    try {
      const report = await api.checkVideoAvailability();
      setAvailability(report);
    } catch (err) {
      setAvailability({
        checkedAt: new Date().toISOString(),
        providers: [],
        anyConfigured: false,
        freeGenerationAvailable: false,
        paidGenerationAvailable: false,
        recommendedFreeProviderId: null,
        recommendedPaidProviderId: null,
        editorFallbackRecommended: true,
        summaryMessage:
          err instanceof Error ? err.message : "تعذر التحقق من توفر مزوّدي توليد الفيديو.",
        veoStatus: "error",
        selectedModel: "veo-3.1-generate-001",
      });
    } finally {
      setCheckingAvail(false);
    }
  };

  useEffect(() => {
    api
      .listVideos()
      .then((res) => {
        setDailyUsed(res.dailyUsed);
        setDailyLimit(res.dailyLimit);
        onVideosUpdated(res.videos);
      })
      .catch(() => {});
    void refreshAvailability();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeJobs.length === 0) {
      setElapsedSec(0);
      return;
    }
    const tickTimer = window.setInterval(() => {
      const oldest = activeJobs[activeJobs.length - 1];
      if (oldest) {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - new Date(oldest.createdAt).getTime()) / 1000)));
      }
    }, 1000);
    const pollTimer = window.setInterval(async () => {
      try {
        const res = await api.listVideos();
        setDailyUsed(res.dailyUsed);
        setDailyLimit(res.dailyLimit);
        onVideosUpdated(res.videos);
      } catch {
        // Ignore transient network error
      }
    }, 4000);
    return () => {
      window.clearInterval(tickTimer);
      window.clearInterval(pollTimer);
    };
  }, [activeJobs.length, activeJobs[0]?.id, onVideosUpdated]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) {
      setFormError("يرجى اختيار صورة PNG أو JPG أو WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFormError("يجب ألا يتجاوز حجم الصورة 10 ميغابايت.");
      return;
    }
    setFormError(null);
    const encoded = await fileToBase64(file);
    setImageData(encoded.data);
    setImageMimeType(encoded.mimeType);
    setImagePreview(encoded.previewUrl);
  };

  const handleEnhance = async () => {
    if (!prompt.trim()) return;
    setEnhancing(true);
    setFormError(null);
    try {
      const res = await api.enhanceVideoPrompt({
        prompt: prompt.trim(),
        style,
        cameraMovement: cameraMovement.trim() || undefined,
      });
      setEnhancedPrompt(res.enhanced);
      onNotify("تم تحسين الوصف بنجاح (مجاني).", "success");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to enhance prompt");
    } finally {
      setEnhancing(false);
    }
  };

  const executeGenerate = async (confirmPaid: boolean) => {
    setShowPaidConfirm(false);
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await api.generateVideo({
        mode,
        prompt: prompt.trim(),
        enhancedPrompt: enhancedPrompt.trim() || undefined,
        cameraMovement: cameraMovement.trim() || undefined,
        style,
        aspectRatio,
        durationSeconds,
        resolution,
        imageData: mode === "image" ? imageData : undefined,
        imageMimeType: mode === "image" ? imageMimeType : undefined,
        providerId: selectedProviderId,
        billingMode,
        confirmPaid,
      });
      setDailyUsed(res.dailyUsed);
      setDailyLimit(res.dailyLimit);
      onVideosUpdated(res.state.videos);
      setSelectedId(res.job.id);
      onNotify(
        `بدأ التوليد الحقيقي عبر ${res.providerName ?? res.model ?? "المزوّد المحدد"}.`,
        "info"
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "تعذر بدء توليد الفيديو.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!prompt.trim()) return;
    if (mode === "image" && !imageData) {
      setFormError("يرجى رفع صورة مرجعية أولاً.");
      return;
    }
    if (!resolvedProvider || !canGenerateNow) {
      setFormError(
        billingMode === "free"
          ? isDarija
            ? "ما كاين حالياً حتى مزوّد بحصة مجانية متاحة. ما تم إرسال حتى طلب مدفوع! تقدر تبدّل للوضع المدفوع أو تعدّل الفيديوهات ديالك فابور في «تحرير الفيديو AI»."
            : "لا يوجد حالياً مزوّد بحصة مجانية متاحة. لم يُرسل أي طلب مدفوع. يمكنك التبديل إلى الوضع المدفوع أو فتح «تحرير الفيديو AI» للعمل مجاناً."
          : resolvedProvider?.message ||
              "لا يتوفر مزوّد نشط حالياً. يمكنك رفع وتعديل فيديوهاتك في «تحرير الفيديو AI»."
      );
      return;
    }
    if (requiresPaidConfirm) {
      setShowPaidConfirm(true);
      return;
    }
    void executeGenerate(false);
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.deleteVideo(id);
      setDailyUsed(res.dailyUsed);
      setDailyLimit(res.dailyLimit);
      onVideosUpdated(res.state.videos);
      if (selectedId === id) setSelectedId(res.state.videos[0]?.id ?? null);
      setConfirmDeleteId(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const sendGeneratedToEditor = async (videoId: string) => {
    setSendingToEditorId(videoId);
    try {
      const res = await api.importGeneratedToEditor(videoId);
      setPendingImportMediaId(res.asset.id);
      setStudioTab("editor");
      onNotify("تم إرسال الفيديو إلى الجدول الزمني في المحرر!", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to send to editor", "error");
    } finally {
      setSendingToEditorId(null);
    }
  };

  const getStyleLabel = (id: VideoStyle) => {
    const found = STYLES.find((s) => s.id === id);
    if (!found) return id;
    return isEn ? found.labelEn : isFr ? found.labelFr : found.labelAr;
  };

  const generateButtonLabel = (() => {
    if (!availability) return "جارٍ فحص المزوّدين...";
    if (!canGenerateNow) {
      return billingMode === "free"
        ? "لا توجد حصة مجانية حالياً"
        : "لا يوجد مزوّد متاح في الوضع المدفوع";
    }
    if (resolvedProvider?.status === "available_free") {
      return `إنشاء الفيديو مجاناً عبر ${resolvedProvider.name}`;
    }
    return `مراجعة وتأكيد الطلب المدفوع (${resolvedProvider?.name})`;
  })();

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-7">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Studio Header + Primary Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div>
            <h2 className="text-xl font-semibold text-white sm:text-2xl">{copy.title}</h2>
            <p className="mt-1 text-sm text-[#8F9BB3]">{copy.subtitle}</p>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0B0E17] p-1">
            <button
              type="button"
              onClick={() => setStudioTab("editor")}
              className={`flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                studioTab === "editor"
                  ? "bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white"
                  : "text-[#9AA3B8] hover:text-white"
              }`}
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>{copy.editorTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioTab("generate")}
              className={`flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                studioTab === "generate"
                  ? "bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white"
                  : "text-[#9AA3B8] hover:text-white"
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>{copy.generateTab}</span>
            </button>
          </div>
        </div>

        {/* AI VIDEO EDITOR TAB */}
        {studioTab === "editor" ? (
          <VideoEditorView
            language={language}
            pendingImportMediaId={pendingImportMediaId}
            onClearPendingImport={() => setPendingImportMediaId(null)}
            onNotify={onNotify}
          />
        ) : (
          /* MULTI-PROVIDER AI VIDEO GENERATOR TAB */
          <div className="space-y-6">
            {/* Free vs Paid Mode Bar + Provider Matrix */}
            <section className="space-y-4 rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {billingMode === "free" ? (
                    <ShieldCheck className="h-5 w-5 text-[#10B981]" />
                  ) : (
                    <Coins className="h-5 w-5 text-[#60A5FA]" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {billingMode === "free"
                        ? "الوضع المجاني مفعّل — حماية كاملة ضد أي تكلفة"
                        : "الوضع المدفوع — يطلب تأكيدك الصريح قبل كل عملية"}
                    </p>
                    <p className="text-[11px] text-[#8F9BB3] tabular-nums">
                      {copy.usageNote}: <span className="text-white">{dailyUsed}/{dailyLimit}</span>
                      {availability?.checkedAt && (
                        <>
                          <span className="mx-1.5">·</span>
                          <span>آخر فحص: {formatDateTime(availability.checkedAt, language)}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Clear Free / Paid Segmented Mode Switch */}
                  <div className="flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#07080D] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setBillingMode("free");
                        setFormError(null);
                      }}
                      className={`h-8 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        billingMode === "free"
                          ? "bg-[#10B981]/20 text-[#6EE7B7] border border-[#10B981]/40"
                          : "text-[#8F9BB3] hover:text-white border border-transparent"
                      }`}
                    >
                      مجاني فقط
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBillingMode("paid");
                        setFormError(null);
                      }}
                      className={`h-8 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                        billingMode === "paid"
                          ? "bg-[#2563EB]/25 text-[#93C5FD] border border-[#3B82F6]/40"
                          : "text-[#8F9BB3] hover:text-white border border-transparent"
                      }`}
                    >
                      مدفوع (بتأكيد)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void refreshAvailability()}
                    disabled={checkingAvail}
                    className="flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs text-[#CBD5E1] hover:text-white disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingAvail ? "animate-spin" : ""}`} />
                    <span>فحص التوفر والحصة</span>
                  </button>
                </div>
              </div>

              {/* Honest Summary + Fallback CTA to AI Video Editor */}
              {availability && needsEditorFallback && (
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#F59E0B]/30 bg-[#18130B] p-4">
                  <div className="flex items-start gap-2.5 max-w-3xl">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" />
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-[#FDE68A]">
                        {isDarija
                          ? "توليد الفيديو غير متاح حالياً في هاد الوضع — ما كاين حتى توليد وهمي!"
                          : "توليد الفيديو بالذكاء الاصطناعي غير متاح حالياً في هذا الوضع"}
                      </p>
                      <p className="text-xs leading-relaxed text-[#E7D3A3]">
                        {availability.summaryMessage}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStudioTab("editor")}
                    className="flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7C3AED] px-4 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap shrink-0"
                  >
                    <Scissors className="h-4 w-4" />
                    <span>
                      {isDarija ? "عدّل الفيديوهات ديالك الآن (فابور)" : "تعديل فيديوهاتك بالذكاء الاصطناعي"}
                    </span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {availability && !needsEditorFallback && (
                <div className="flex items-start gap-2 rounded-xl border border-[#10B981]/30 bg-[#0C1915] px-3.5 py-2.5 text-xs text-[#A7F3D0]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                  <span>{availability.summaryMessage}</span>
                </div>
              )}

              {/* Provider Matrix */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#CBD5E1]">
                    مزوّدو توليد الفيديو المدعومون (تُدار المفاتيح بأمان على الخادم في Settings &gt; Secrets)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProviderId("auto")}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedProviderId === "auto"
                        ? "border-[#7C3AED] bg-[#7C3AED]/20 text-white"
                        : "border-white/[0.08] text-[#9AA3B8] hover:text-white"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>اختيار تلقائي ذكي</span>
                  </button>
                </div>

                {!availability ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-24 animate-pulse rounded-xl border border-white/[0.06] bg-[#07080D]"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {availability.providers.map((provider) => {
                      const meta = getStatusMeta(provider.status);
                      const isSelected =
                        selectedProviderId === provider.id ||
                        (selectedProviderId === "auto" && resolvedProvider?.id === provider.id);
                      const blockedInFree =
                        billingMode === "free" && provider.status !== "available_free";
                      return (
                        <button
                          key={provider.id}
                          type="button"
                          onClick={() => {
                            setSelectedProviderId(provider.id);
                            setFormError(null);
                          }}
                          className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-start transition-colors ${
                            isSelected
                              ? "border-[#3B82F6] ring-1 ring-[#3B82F6]/40 bg-[#10172A]"
                              : `${meta.borderClass} hover:border-white/25`
                          } ${blockedInFree && !isSelected ? "opacity-75" : ""}`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white truncate">
                              {provider.name}
                            </span>
                            <span className={`flex items-center gap-1.5 text-[10px] font-semibold shrink-0 ${meta.textClass}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                              {meta.label}
                            </span>
                          </div>

                          <div className="flex w-full items-center justify-between gap-2 text-[10px] text-[#8F9BB3]">
                            <span className="font-mono truncate">{provider.selectedModel}</span>
                            {provider.balanceLabel ? (
                              <span className="font-semibold text-[#E2E8F0] tabular-nums shrink-0">
                                {provider.balanceLabel}
                              </span>
                            ) : (
                              <span className="shrink-0">{provider.tierLabelAr}</span>
                            )}
                          </div>

                          <p className="line-clamp-2 text-[11px] leading-snug text-[#94A3B8]">
                            {provider.message}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Creation Form + Preview */}
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleRequestGenerate}
                className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 lg:col-span-6"
              >
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#07080D] p-1">
                  <button
                    type="button"
                    onClick={() => setMode("text")}
                    className={`flex h-9 items-center justify-center gap-2 rounded-md text-xs font-medium ${
                      mode === "text" ? "bg-[#1A2138] text-white" : "text-[#8F9BB3] hover:text-white"
                    }`}
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>{copy.textMode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("image")}
                    className={`flex h-9 items-center justify-center gap-2 rounded-md text-xs font-medium ${
                      mode === "image" ? "bg-[#1A2138] text-white" : "text-[#8F9BB3] hover:text-white"
                    }`}
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{copy.imageMode}</span>
                  </button>
                </div>

                {mode === "image" && (
                  <div>
                    <label className="mb-2 block text-xs font-medium text-[#CBD5E1]">{copy.uploadLabel}</label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImagePick}
                      className="hidden"
                    />
                    {imagePreview ? (
                      <div className="relative overflow-hidden rounded-xl border border-white/[0.1] bg-[#07080D]">
                        <img src={imagePreview} alt="Reference" className="h-44 w-full object-contain" />
                        <button
                          type="button"
                          onClick={() => {
                            setImageData(undefined);
                            setImageMimeType(undefined);
                            setImagePreview(undefined);
                          }}
                          className="absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/75 text-white hover:bg-[#DC2626]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.16] bg-[#07080D] text-xs text-[#8F9BB3] hover:border-[#3B82F6]/60 hover:text-white"
                      >
                        <ImagePlus className="h-6 w-6 text-[#60A5FA]" />
                        <span>{copy.uploadHint}</span>
                      </button>
                    )}
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label htmlFor="video-prompt" className="text-xs font-medium text-[#CBD5E1]">
                      {copy.promptLabel}
                    </label>
                    <button
                      type="button"
                      disabled={enhancing || !prompt.trim()}
                      onClick={handleEnhance}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A78BFA] hover:text-[#C4B5FD] disabled:opacity-40 whitespace-nowrap"
                    >
                      {enhancing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                      <span>{copy.enhanceBtn}</span>
                    </button>
                  </div>
                  <textarea
                    id="video-prompt"
                    rows={4}
                    required
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={copy.promptPlaceholder}
                    className="w-full resize-y rounded-xl border border-white/[0.09] bg-[#07080D] p-3.5 text-sm leading-relaxed text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>

                {enhancedPrompt && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-medium text-[#A78BFA]">{copy.enhancedLabel}</label>
                      <button type="button" onClick={() => setEnhancedPrompt("")} className="text-[#7E89A1] hover:text-white">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      dir="ltr"
                      value={enhancedPrompt}
                      onChange={(e) => setEnhancedPrompt(e.target.value)}
                      className="w-full rounded-xl border border-[#7C3AED]/30 bg-[#0D0A18] p-3 text-xs leading-relaxed text-[#E2E8F0] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <span className="mb-2 block text-xs font-medium text-[#CBD5E1]">قوالب جاهزة للمشهد</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SCENARIO_PRESETS.map((sc) => (
                      <button
                        key={sc.label}
                        type="button"
                        onClick={() => {
                          setStyle(sc.style);
                          setAspectRatio(sc.ratio);
                          setCameraMovement(sc.camera);
                          setPrompt((prev) => (prev.trim() ? prev : sc.promptHint));
                        }}
                        className="rounded-lg border border-white/[0.08] bg-[#07080D] px-2.5 py-1.5 text-[11px] font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white whitespace-nowrap"
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-xs font-medium text-[#CBD5E1]">{copy.styleLabel}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {STYLES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStyle(s.id)}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                          style === s.id
                            ? "border-[#7C3AED] bg-[#7C3AED]/20 text-white"
                            : "border-white/[0.08] bg-[#07080D] text-[#9AA3B8] hover:text-white"
                        }`}
                      >
                        {isEn ? s.labelEn : isFr ? s.labelFr : s.labelAr}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <span className="mb-2 block text-xs font-medium text-[#CBD5E1]">{copy.aspectLabel}</span>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#07080D] p-1">
                      {ASPECT_RATIOS.map((ar) => (
                        <button
                          key={ar.id}
                          type="button"
                          onClick={() => setAspectRatio(ar.id)}
                          className={`rounded-md py-1.5 text-xs font-medium tabular-nums ${
                            aspectRatio === ar.id ? "bg-[#1A223B] text-white" : "text-[#8F9BB3] hover:text-white"
                          }`}
                        >
                          {ar.label}
                        </button>
                      ))}
                    </div>
                    {aspectRatio === "1:1" && <p className="mt-1 text-[11px] text-[#7E89A1]">{copy.squareNote}</p>}
                  </div>

                  <div>
                    <label htmlFor="video-duration" className="mb-2 block text-xs font-medium text-[#CBD5E1]">
                      {copy.durationLabel}
                    </label>
                    <select
                      id="video-duration"
                      value={durationSeconds}
                      onChange={(e) => setDurationSeconds(Number(e.target.value))}
                      className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-xs text-white tabular-nums"
                    >
                      {DURATIONS.map((d) => (
                        <option key={d} value={d}>{d}s</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="video-resolution" className="mb-2 block text-xs font-medium text-[#CBD5E1]">
                      {copy.resolutionLabel}
                    </label>
                    <select
                      id="video-resolution"
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as "360p" | "720p" | "1080p")}
                      className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-xs text-white tabular-nums"
                    >
                      {RESOLUTIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="video-camera" className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
                    <Camera className="h-3.5 w-3.5 text-[#60A5FA]" />
                    <span>{copy.cameraLabel}</span>
                  </label>
                  <input
                    id="video-camera"
                    type="text"
                    value={cameraMovement}
                    onChange={(e) => setCameraMovement(e.target.value)}
                    placeholder={copy.cameraPlaceholder}
                    className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white placeholder-[#68738A]"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CAMERA_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setCameraMovement(preset.value)}
                        className="rounded-md border border-white/[0.07] px-2 py-1 text-[11px] text-[#9AA3B8] hover:border-[#3B82F6]/40 hover:text-white"
                      >
                        {preset.ar}
                      </button>
                    ))}
                  </div>
                </div>

                {formError && (
                  <div className="rounded-lg border border-[#EF4444]/40 bg-[#1B1014] px-3.5 py-2.5 text-xs leading-relaxed text-[#FCA5A5]">
                    {formError}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    disabled={submitting || !prompt.trim() || dailyUsed >= dailyLimit || !canGenerateNow}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7C3AED] px-4 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-45"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
                    <span>{generateButtonLabel}</span>
                  </button>

                  {needsEditorFallback && (
                    <button
                      type="button"
                      onClick={() => setStudioTab("editor")}
                      className="flex h-11 items-center justify-center gap-2 rounded-xl border border-[#7C3AED]/50 bg-[#17112B] px-4 text-xs font-semibold text-[#DDD6FE] hover:bg-[#221740] whitespace-nowrap"
                    >
                      <Scissors className="h-4 w-4" />
                      <span>افتح المحرر</span>
                    </button>
                  )}
                </div>
              </form>

              {/* Preview Stage */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 lg:col-span-6">
                {!selected ? (
                  <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.06] bg-[#07080D] px-6 text-center text-sm text-[#68738A]">
                    <Film className="h-8 w-8 text-[#3B82F6]/50" />
                    <p>{copy.previewEmpty}</p>
                    <button
                      type="button"
                      onClick={() => setStudioTab("editor")}
                      className="mt-1 flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 text-xs font-medium text-[#CBD5E1] hover:border-[#7C3AED]/60 hover:text-white"
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      <span>{isDarija ? "ارفع فيديو وعدّلو بالذكاء الاصطناعي" : "ارفع فيديو لتعديله بالذكاء الاصطناعي"}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {selected.status === "completed" && selected.hasFile ? (
                      <video
                        key={selected.id}
                        src={`/api/videos/${selected.id}/file`}
                        controls
                        playsInline
                        className="max-h-[420px] w-full rounded-xl bg-black object-contain"
                      />
                    ) : selected.status === "generating" ? (
                      <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl border border-[#3B82F6]/30 bg-[#07080D] px-6 text-center">
                        <Loader2 className="h-7 w-7 animate-spin text-[#60A5FA]" />
                        <p className="text-sm font-medium text-white">
                          جارٍ التوليد عبر {selected.providerName ?? "مزوّد الفيديو"}...
                        </p>
                        <p className="text-xs text-[#8F9BB3] tabular-nums">{elapsedSec}s</p>
                      </div>
                    ) : (
                      <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl border border-[#EF4444]/35 bg-[#160D12] px-6 text-center">
                        <AlertCircle className="h-7 w-7 text-[#F87171]" />
                        <p className="text-sm font-semibold text-white">{copy.statusFailed}</p>
                        <p className="max-w-md text-xs leading-relaxed text-[#FCA5A5]">
                          {selected.errorMessage || "تعذر توليد الفيديو عبر هذا المزوّد."}
                        </p>
                      </div>
                    )}

                    <div className="space-y-2 border-t border-white/[0.07] pt-4">
                      <p className="text-sm font-medium leading-relaxed text-white">{selected.prompt}</p>
                      <p className="text-xs text-[#8F9BB3] tabular-nums">
                        {selected.providerName ? `${selected.providerName} · ` : ""}
                        {selected.billingMode ? `${selected.billingMode === "free" ? "مجاني" : "مدفوع"} · ` : ""}
                        {getStyleLabel(selected.style)} · {selected.aspectRatio} · {selected.durationSeconds}s · {selected.resolution}
                        {selected.fileSizeBytes ? ` · ${formatBytes(selected.fileSizeBytes)}` : ""}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        {selected.status === "completed" && selected.hasFile && (
                          <>
                            <button
                              type="button"
                              disabled={sendingToEditorId === selected.id}
                              onClick={() => void sendGeneratedToEditor(selected.id)}
                              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#7C3AED] px-4 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                            >
                              {sendingToEditorId === selected.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Scissors className="h-3.5 w-3.5" />
                              )}
                              <span>{copy.openInEditor}</span>
                            </button>
                            <a
                              href={`/api/videos/${selected.id}/file?download=1`}
                              download={`dirha-blasti-${selected.id}.mp4`}
                              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>{copy.download}</span>
                            </a>
                          </>
                        )}
                        {confirmDeleteId === selected.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDelete(selected.id)}
                              className="h-9 rounded-lg bg-[#DC2626] px-3 text-xs font-semibold text-white"
                            >
                              {copy.confirmDelete}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-9 px-2 text-xs text-[#8F9BB3] hover:text-white"
                            >
                              {copy.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(selected.id)}
                            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs text-[#9AA3B8] hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{copy.delete}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Library */}
            <section>
              <h3 className="text-sm font-semibold text-white">
                {copy.libraryTitle} ({videos.length})
              </h3>
              {videos.length === 0 ? (
                <div className="mt-3 rounded-xl border border-white/[0.07] bg-[#0B0E17] py-10 text-center text-sm text-[#68738A]">
                  {copy.libraryEmpty}
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {videos.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedId(v.id)}
                      className={`overflow-hidden rounded-xl border text-start transition-colors ${
                        selected?.id === v.id
                          ? "border-[#3B82F6] bg-[#11172A]"
                          : "border-white/[0.07] bg-[#0B0E17] hover:border-white/20"
                      }`}
                    >
                      <div className="flex aspect-video items-center justify-center bg-[#07080D]">
                        {v.thumbnailDataUrl ? (
                          <img src={v.thumbnailDataUrl} alt="" className="h-full w-full object-cover opacity-75" />
                        ) : v.status === "completed" ? (
                          <Play className="h-7 w-7 text-[#60A5FA]" />
                        ) : v.status === "generating" ? (
                          <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" />
                        ) : (
                          <AlertCircle className="h-6 w-6 text-[#F87171]" />
                        )}
                      </div>
                      <div className="p-3">
                        <p className="truncate text-xs font-medium text-white">{v.prompt}</p>
                        <p className="mt-1 text-[11px] text-[#7E89A1] tabular-nums">
                          {v.status === "completed" ? copy.statusCompleted : v.status === "generating" ? copy.statusGenerating : copy.statusFailed}
                          {v.providerName ? ` · ${v.providerName}` : ""}
                          {" · "}
                          {v.aspectRatio} · {v.durationSeconds}s · {formatDateTime(v.createdAt, language)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Explicit Paid Request Confirmation Modal */}
      {showPaidConfirm && resolvedProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/[0.12] bg-[#0B0E17] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-white">تأكيد إرسال طلب مدفوع</h3>
            <p className="text-xs leading-relaxed text-[#CBD5E1]">
              {isDarija
                ? "هاد العملية غادي ترسل طلب مدفوع من الحساب ديالك عبر المزوّد:"
                : "سيؤدي هذا الإجراء إلى إرسال طلب مدفوع عبر المزوّد المفعّل لديك:"}
            </p>
            <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-[#07080D] p-3 text-xs text-[#CBD5E1]">
              <div className="flex justify-between gap-2">
                <span className="text-[#8F9BB3]">المزوّد</span>
                <span className="font-semibold text-white">{resolvedProvider.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#8F9BB3]">النموذج</span>
                <span className="font-mono text-white">{resolvedProvider.selectedModel}</span>
              </div>
              {resolvedProvider.quotaDetail && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#8F9BB3]">الحصة / الرصيد</span>
                  <span className="text-white">{resolvedProvider.quotaDetail}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-[#8F9BB3]">الإعدادات</span>
                <span className="tabular-nums text-white">
                  {durationSeconds}s · {aspectRatio} · {mode === "image" ? "صورة إلى فيديو" : "نص إلى فيديو"}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPaidConfirm(false)}
                className="h-9 rounded-lg border border-white/[0.12] px-4 text-xs text-[#CBD5E1] hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => void executeGenerate(true)}
                className="h-9 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#7C3AED] px-4 text-xs font-semibold text-white"
              >
                تأكيد وإرسال الطلب المدفوع
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
