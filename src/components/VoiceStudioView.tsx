import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileAudio,
  Loader2,
  Merge,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Scissors,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import type {
  Language,
  VoiceAvailabilityReport,
  VoiceCreation,
  VoiceProviderId,
} from "../../shared/types";
import { api, VoiceClientError } from "../api";

interface VoiceStudioViewProps {
  voices: VoiceCreation[];
  language: Language;
  onVoicesUpdated: (next: VoiceCreation[]) => void;
  onNotify: (text: string, tone?: "info" | "error" | "success") => void;
}

type VoiceTab = "tts" | "stt" | "edit" | "cleanup" | "library";

const STYLE_PRESETS = [
  "أسلوب طبيعي وواضح",
  "إلقاء حماسي لمونتاج كرة القدم",
  "نبرة وثائقية هادئة",
  "أسلوب إعلاني سريع ومقنع",
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const s = String(reader.result ?? "");
      const idx = s.indexOf(",");
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}ث`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}د ${rem.toString().padStart(2, "0")}ث`;
}

function formatClock(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("ar-MA", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function VoiceStudioView({
  voices,
  language,
  onVoicesUpdated,
  onNotify,
}: VoiceStudioViewProps) {
  const [tab, setTab] = useState<VoiceTab>("tts");
  const [availability, setAvailability] = useState<VoiceAvailabilityReport | null>(null);
  const [checkingAvail, setCheckingAvail] = useState(false);

  // Selected TTS provider & cooldown tracking (exact retryAt timestamps, ZERO auto-retries!)
  const [providerId, setProviderId] = useState<VoiceProviderId>("gemini");
  const [cooldowns, setCooldowns] = useState<Record<string, { retryAtMs: number; retryAtIso: string }>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmPaid, setConfirmPaid] = useState(false);

  // TTS form
  const [ttsText, setTtsText] = useState("");
  const [ttsTitle, setTtsTitle] = useState("");
  const [ttsVoice, setTtsVoice] = useState("Kore");
  const [ttsStyle, setTtsStyle] = useState(STYLE_PRESETS[0]);
  const [ttsBusy, setTtsBusy] = useState(false);

  // Browser-native SpeechSynthesis fallback
  const speechSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [browserVoiceName, setBrowserVoiceName] = useState("");
  const [browserRate, setBrowserRate] = useState(1);
  const [browserPitch, setBrowserPitch] = useState(1);
  const [browserSpeaking, setBrowserSpeaking] = useState(false);
  const [browserPaused, setBrowserPaused] = useState(false);

  // STT / SRT state
  const [sttBusy, setSttBusy] = useState(false);
  const [sttText, setSttText] = useState("");
  const [sttSrt, setSttSrt] = useState("");
  const [withSrt, setWithSrt] = useState(true);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const sttFileRef = useRef<HTMLInputElement | null>(null);

  // Trim & Merge (FFmpeg) state
  const [trimId, setTrimId] = useState<string>("");
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(5);
  const [trimTitle, setTrimTitle] = useState("");
  const [trimBusy, setTrimBusy] = useState(false);

  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [mergeTitle, setMergeTitle] = useState("");
  const [mergeBusy, setMergeBusy] = useState(false);

  // Cleanup / Denoise state
  const [denoise, setDenoise] = useState(true);
  const [normalize, setNormalize] = useState(true);
  const [highpass, setHighpass] = useState(true);
  const [denoiseStrength, setDenoiseStrength] = useState<"light" | "medium" | "strong">("medium");
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const cleanupFileRef = useRef<HTMLInputElement | null>(null);

  // Upload state
  const [uploadBusy, setUploadBusy] = useState(false);
  const uploadFileRef = useRef<HTMLInputElement | null>(null);

  // Honest error banner (never pretends audio succeeded)
  const [errorState, setErrorState] = useState<{
    message: string;
    isRateLimit?: boolean;
    retryAtMs?: number;
    retryAtIso?: string;
    providerId?: VoiceProviderId;
  } | null>(null);

  const refreshAvailability = useCallback(async () => {
    setCheckingAvail(true);
    try {
      const report = await api.checkVoiceAvailability();
      setAvailability(report);
      setCooldowns((prev) => {
        const next = { ...prev };
        for (const p of report.providers) {
          if (p.retryAtIso) {
            const ms = Date.parse(p.retryAtIso);
            if (Number.isFinite(ms) && ms > Date.now()) {
              next[p.id] = { retryAtMs: ms, retryAtIso: p.retryAtIso };
            }
          }
        }
        return next;
      });
    } catch {
      // keep previous report
    } finally {
      setCheckingAvail(false);
    }
  }, []);

  useEffect(() => {
    void refreshAvailability();
    api
      .listVoices()
      .then((res) => onVoicesUpdated(res.voices))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load browser SpeechSynthesis voices
  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        setBrowserVoices(list);
        setBrowserVoiceName((prev) => {
          if (prev && list.some((v) => v.name === prev)) return prev;
          const ar = list.find((v) => v.lang.toLowerCase().startsWith("ar"));
          const fr = list.find((v) => v.lang.toLowerCase().startsWith("fr"));
          return (language === "fr" ? fr?.name : ar?.name) || list[0].name;
        });
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
      window.speechSynthesis.cancel();
    };
  }, [speechSupported, language]);

  // Tick every second only when an active cooldown exists
  const hasActiveCooldown = useMemo(() => {
    const anyMap = Object.values(cooldowns).some((c) => c.retryAtMs > nowMs);
    const anyErr = Boolean(errorState?.retryAtMs && errorState.retryAtMs > nowMs);
    return anyMap || anyErr;
  }, [cooldowns, errorState, nowMs]);

  useEffect(() => {
    if (!hasActiveCooldown) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasActiveCooldown]);

  const selectedProvider = useMemo(
    () => availability?.providers.find((p) => p.id === providerId) ?? null,
    [availability, providerId]
  );

  // Keep selected voice valid when switching providers
  useEffect(() => {
    setConfirmPaid(false);
    if (selectedProvider?.voices.length) {
      setTtsVoice((prev) =>
        selectedProvider.voices.some((v) => v.id === prev)
          ? prev
          : selectedProvider.voices[0].id
      );
    }
  }, [selectedProvider]);

  // Default trim selection
  useEffect(() => {
    if (voices.length > 0 && !voices.some((v) => v.id === trimId)) {
      const first = voices[0];
      setTrimId(first.id);
      setTrimStart(0);
      setTrimEnd(Math.max(1, Math.min(first.durationSeconds || 5, first.durationSeconds || 5)));
    }
  }, [voices, trimId]);

  const activeTrimItem = useMemo(
    () => voices.find((v) => v.id === trimId) ?? null,
    [voices, trimId]
  );

  const selectedCooldown = cooldowns[providerId];
  const selectedCooldownSec = selectedCooldown
    ? Math.max(0, Math.ceil((selectedCooldown.retryAtMs - nowMs) / 1000))
    : 0;

  const recordClientRateLimit = (err: VoiceClientError, fallbackPid?: VoiceProviderId) => {
    const retrySec = err.retryAfterSeconds ?? 60;
    const retryAtIso = err.retryAtIso || new Date(Date.now() + retrySec * 1000).toISOString();
    const retryAtMs = Date.parse(retryAtIso) || Date.now() + retrySec * 1000;
    const pid = err.providerId ?? fallbackPid ?? providerId;
    setNowMs(Date.now());
    setCooldowns((prev) => ({
      ...prev,
      [pid]: { retryAtMs, retryAtIso },
    }));
    setErrorState({
      message: err.message,
      isRateLimit: true,
      retryAtMs,
      retryAtIso,
      providerId: pid,
    });
    void refreshAvailability();
  };

  // Browser SpeechSynthesis controls
  const playBrowserSpeech = () => {
    if (!speechSupported) {
      setErrorState({ message: "متصفحك الحالي لا يدعم النطق المحلي (SpeechSynthesis)." });
      return;
    }
    if (!ttsText.trim()) {
      setErrorState({ message: "اكتب النص أولاً لتشغيله بقارئ المتصفح." });
      return;
    }
    setErrorState(null);
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(ttsText.trim());
    const chosen = browserVoices.find((v) => v.name === browserVoiceName);
    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    } else {
      utter.lang = language === "fr" ? "fr-FR" : language === "en" ? "en-US" : "ar-SA";
    }
    utter.rate = browserRate;
    utter.pitch = browserPitch;
    utter.onstart = () => {
      setBrowserSpeaking(true);
      setBrowserPaused(false);
    };
    utter.onend = () => {
      setBrowserSpeaking(false);
      setBrowserPaused(false);
    };
    utter.onerror = () => {
      setBrowserSpeaking(false);
      setBrowserPaused(false);
      setErrorState({ message: "تعذر تشغيل النطق عبر المتصفح لهذا الصوت. جرّب صوتاً آخر." });
    };
    window.speechSynthesis.speak(utter);
  };

  const handleGenerateTts = async () => {
    if (!ttsText.trim()) {
      setErrorState({ message: "اكتب النص الذي تريد تحويله إلى تعليق صوتي." });
      return;
    }
    if (providerId === "browser") {
      playBrowserSpeech();
      return;
    }
    if (selectedCooldownSec > 0) {
      setErrorState({
        message: `لا نعيد المحاولة تلقائياً بعد خطأ 429. أعد المحاولة بعد ${formatCountdown(selectedCooldownSec)} أو استخدم قارئ المتصفح المجاني.`,
        isRateLimit: true,
        retryAtMs: selectedCooldown.retryAtMs,
        retryAtIso: selectedCooldown.retryAtIso,
        providerId,
      });
      return;
    }
    if (selectedProvider?.billingRequired && !confirmPaid) {
      setErrorState({
        message: `هذا المزود (${selectedProvider.name}) قد يستهلك رصيداً مدفوعاً. فعّل مربع التأكيد أولاً.`,
      });
      return;
    }

    setTtsBusy(true);
    setErrorState(null);
    try {
      const res = await api.generateVoice({
        text: ttsText.trim(),
        providerId,
        voice: ttsVoice,
        style: ttsStyle,
        language,
        title: ttsTitle.trim() || undefined,
        confirmPaid: selectedProvider?.billingRequired ? confirmPaid : false,
      });
      onVoicesUpdated(res.voices);
      onNotify(`تم توليد التعليق الصوتي عبر ${res.item.providerName || providerId}.`, "success");
      setTab("library");
      void refreshAvailability();
    } catch (err) {
      if (err instanceof VoiceClientError && err.status === 429) {
        recordClientRateLimit(err, providerId);
      } else {
        setErrorState({
          message: err instanceof Error ? err.message : "فشل توليد الصوت.",
        });
      }
    } finally {
      setTtsBusy(false);
    }
  };

  const handleTranscribeBlob = async (blob: Blob, mimeType: string) => {
    setSttBusy(true);
    setErrorState(null);
    try {
      const data = await blobToBase64(blob);
      const res = await api.transcribeVoice({ data, mimeType, withSrt });
      setSttText(res.text);
      setSttSrt(res.srt ?? "");
      onNotify("تم تحويل الصوت إلى نص بنجاح.", "success");
    } catch (err) {
      if (err instanceof VoiceClientError && err.status === 429) {
        recordClientRateLimit(err, "gemini");
      } else {
        setErrorState({
          message: err instanceof Error ? err.message : "فشل تفريغ الصوت.",
        });
      }
    } finally {
      setSttBusy(false);
    }
  };

  const toggleRecord = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (chunks.length) {
          void handleTranscribeBlob(new Blob(chunks, { type: mime }), mime);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setErrorState({ message: "تعذر الوصول إلى الميكروفون." });
    }
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadBusy(true);
    setErrorState(null);
    try {
      const res = await api.uploadVoiceFile(file);
      onVoicesUpdated(res.voices);
      onNotify("تم رفع الملف الصوتي وحفظه في مكتبتك.", "success");
      setTab("library");
    } catch (err) {
      setErrorState({ message: err instanceof Error ? err.message : "تعذر رفع الملف الصوتي." });
    } finally {
      setUploadBusy(false);
    }
  };

  const handleTrim = async () => {
    if (!trimId) {
      setErrorState({ message: "اختر ملفاً صوتياً من المكتبة للقص." });
      return;
    }
    if (trimEnd <= trimStart + 0.15) {
      setErrorState({ message: "يجب أن يكون وقت النهاية أكبر من البداية بـ 0.2 ثانية على الأقل." });
      return;
    }
    setTrimBusy(true);
    setErrorState(null);
    try {
      const res = await api.trimVoice({
        id: trimId,
        startSec: trimStart,
        endSec: trimEnd,
        title: trimTitle.trim() || undefined,
      });
      onVoicesUpdated(res.voices);
      setTrimTitle("");
      onNotify("تم قص الملف الصوتي بنجاح وحفظ النسخة الجديدة.", "success");
      setTab("library");
    } catch (err) {
      setErrorState({ message: err instanceof Error ? err.message : "فشل قص الملف." });
    } finally {
      setTrimBusy(false);
    }
  };

  const toggleMergeSelection = (id: string) => {
    setMergeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 10)
    );
  };

  const handleMerge = async () => {
    if (mergeIds.length < 2) {
      setErrorState({ message: "اختر مقطعين صوتيين على الأقل للدمج." });
      return;
    }
    setMergeBusy(true);
    setErrorState(null);
    try {
      const res = await api.mergeVoices({
        ids: mergeIds,
        title: mergeTitle.trim() || undefined,
      });
      onVoicesUpdated(res.voices);
      setMergeIds([]);
      setMergeTitle("");
      onNotify("تم دمج المقاطع الصوتية بـ FFmpeg وحفظ النتيجة.", "success");
      setTab("library");
    } catch (err) {
      setErrorState({ message: err instanceof Error ? err.message : "فشل دمج المقاطع." });
    } finally {
      setMergeBusy(false);
    }
  };

  const handleCleanupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCleanupBusy(true);
    setErrorState(null);
    try {
      const res = await api.cleanupVoiceFile(file, {
        denoise,
        normalize,
        highpass,
        strength: denoiseStrength,
      });
      onVoicesUpdated(res.voices);
      onNotify("تم تنظيف وتحسين الصوت بـ FFmpeg وحفظه في المكتبة.", "success");
      setTab("library");
    } catch (err) {
      setErrorState({ message: err instanceof Error ? err.message : "فشل تحسين الملف الصوتي." });
    } finally {
      setCleanupBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.deleteVoice(id);
      onVoicesUpdated(res.voices);
      setMergeIds((prev) => prev.filter((x) => x !== id));
      onNotify("تم حذف التسجيل.", "info");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "تعذر الحذف", "error");
    }
  };

  const downloadText = (content: string, name: string) => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const errorRemainingSec = errorState?.retryAtMs
    ? Math.max(0, Math.ceil((errorState.retryAtMs - nowMs) / 1000))
    : 0;

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-white sm:text-2xl">استوديو الصوت AI</h2>
            <p className="mt-1 text-sm text-[#9AA3B8]">
              مزودو نطق متعددون مع فحص الحصة وحماية خطأ 429، قارئ متصفح مجاني، رفع، تفريغ SRT، قص ودمج وتنظيف ضوضاء بـ FFmpeg.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={uploadFileRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={handleUploadAudio}
            />
            <button
              type="button"
              disabled={uploadBusy}
              onClick={() => uploadFileRef.current?.click()}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0E1322] px-3.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06] whitespace-nowrap"
            >
              {uploadBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-[#60A5FA]" />}
              رفع ملف صوتي
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {([
            { id: "tts", label: "تعليق صوتي AI", icon: Volume2 },
            { id: "stt", label: "صوت إلى نص / SRT", icon: Mic },
            { id: "edit", label: "قص ودمج (FFmpeg)", icon: Scissors },
            { id: "cleanup", label: "تنظيف الضوضاء", icon: Wand2 },
            { id: "library", label: `مكتبتي (${voices.length})`, icon: FileAudio },
          ] as const).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setErrorState(null);
                }}
                className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? "bg-[#2563EB] text-white"
                    : "border border-white/[0.08] bg-[#0B0F1A] text-[#9AA3B8] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Honest Error / 429 Rate Limit Banner */}
        {errorState && (
          <div className="rounded-xl border border-[#EF4444]/40 bg-[#1B1014] px-4 py-3 text-xs text-[#FCA5A5] space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
              <div className="space-y-1">
                <p className="leading-relaxed">{errorState.message}</p>
                {errorState.isRateLimit && errorRemainingSec > 0 && (
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-[#FDE68A] tabular-nums">
                    <Clock className="h-3.5 w-3.5" />
                    <span>وقت المحاولة القادمة: {formatCountdown(errorRemainingSec)}</span>
                    {errorState.retryAtIso && (
                      <span className="opacity-75">({formatClock(errorState.retryAtIso)})</span>
                    )}
                  </p>
                )}
              </div>
            </div>
            {errorState.isRateLimit && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setProviderId("browser");
                    setErrorState(null);
                    setTab("tts");
                  }}
                  className="h-8 rounded-lg bg-[#10B981] px-3 text-[11px] font-semibold text-[#07130E] hover:bg-[#34D399]"
                >
                  استخدم قارئ المتصفح المجاني الآن
                </button>
                <button
                  type="button"
                  onClick={() => setTab("edit")}
                  className="h-8 rounded-lg border border-white/[0.15] px-3 text-[11px] text-white hover:bg-white/[0.06]"
                >
                  تحرير صوت مرفوع بـ FFmpeg
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab: TTS + Providers + Browser Native Fallback */}
        {tab === "tts" && (
          <div className="space-y-5">
            {/* Live Provider & Quota Strip */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">مزودو توليد الصوت والحصص المتاحة</p>
                <button
                  type="button"
                  onClick={() => void refreshAvailability()}
                  disabled={checkingAvail}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#070A12] px-2.5 text-[11px] text-[#CBD5E1] hover:bg-white/[0.06]"
                >
                  {checkingAvail ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  فحص الحصة
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {(availability?.providers ?? []).map((p) => {
                  const active = providerId === p.id;
                  const cd = cooldowns[p.id];
                  const cdSec = cd ? Math.max(0, Math.ceil((cd.retryAtMs - nowMs) / 1000)) : 0;
                  const isCooling = cdSec > 0;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProviderId(p.id);
                        setErrorState(null);
                      }}
                      className={`flex flex-col items-start rounded-xl border p-3 text-start transition-colors ${
                        active
                          ? "border-[#3B82F6] bg-[#131C36]"
                          : "border-white/[0.07] bg-[#070A12] hover:border-white/[0.2]"
                      }`}
                    >
                      <span className="text-xs font-semibold text-white truncate w-full">{p.name}</span>
                      <span className="mt-1 flex items-center gap-1 text-[11px] tabular-nums">
                        {isCooling ? (
                          <span className="text-[#FBBF24]">429 · {formatCountdown(cdSec)}</span>
                        ) : p.status === "available" ? (
                          <span className="flex items-center gap-1 text-[#34D399]">
                            <CheckCircle2 className="h-3 w-3" /> {p.id === "browser" ? "مجاني" : "متاح"}
                          </span>
                        ) : p.status === "quota_exhausted" ? (
                          <span className="text-[#FCA5A5]">نفدت الحصة</span>
                        ) : p.status === "not_configured" ? (
                          <span className="text-[#7A859E]">غير مهيأ</span>
                        ) : (
                          <span className="text-[#FCA5A5]">غير متاح</span>
                        )}
                      </span>
                      {p.quotaLabel && !isCooling && (
                        <span className="mt-1 text-[10px] text-[#8C98B2] truncate w-full">
                          {p.quotaLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedProvider && (
                <p className="text-[11px] leading-relaxed text-[#9AA3B8]">
                  {selectedProvider.tierLabelAr} · {selectedProvider.message}
                </p>
              )}
            </section>

            {/* TTS Composer */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-4">
              {providerId !== "browser" ? (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">عنوان المقطع (اختياري)</label>
                      <input
                        value={ttsTitle}
                        onChange={(e) => setTtsTitle(e.target.value)}
                        placeholder="مثال: تعليق صوتي لفيديو ريلز"
                        className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white focus:border-[#3B82F6]/60 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">اختيار الصوت</label>
                      <select
                        value={ttsVoice}
                        onChange={(e) => setTtsVoice(e.target.value)}
                        className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white focus:border-[#3B82F6]/60 focus:outline-none"
                      >
                        {(selectedProvider?.voices ?? []).map((v) => (
                          <option key={v.id} value={v.id}>{v.labelAr}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">أسلوب الإلقاء</label>
                    <div className="flex flex-wrap gap-2">
                      {STYLE_PRESETS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setTtsStyle(s)}
                          className={`rounded-lg px-3 py-1.5 text-xs transition-colors ${
                            ttsStyle === s
                              ? "bg-[#7C3AED] text-white"
                              : "border border-white/[0.08] bg-[#070A12] text-[#9AA3B8] hover:text-white"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#10B981]/25 bg-[#091813] p-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-[#A7F3D0]">صوت الجهاز / المتصفح</label>
                    <select
                      value={browserVoiceName}
                      onChange={(e) => setBrowserVoiceName(e.target.value)}
                      className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-2.5 text-xs text-white"
                    >
                      {browserVoices.length === 0 && <option value="">الصوت الافتراضي للمتصفح</option>}
                      {browserVoices.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A7F3D0]">
                      السرعة: <span className="tabular-nums">{browserRate.toFixed(1)}×</span>
                    </label>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.1}
                      value={browserRate}
                      onChange={(e) => setBrowserRate(Number(e.target.value))}
                      className="mt-2.5 w-full accent-[#10B981]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#A7F3D0]">
                      طبقة الصوت: <span className="tabular-nums">{browserPitch.toFixed(1)}</span>
                    </label>
                    <input
                      type="range"
                      min={0.7}
                      max={1.4}
                      step={0.1}
                      value={browserPitch}
                      onChange={(e) => setBrowserPitch(Number(e.target.value))}
                      className="mt-2.5 w-full accent-[#10B981]"
                    />
                  </div>
                  <p className="sm:col-span-3 text-[11px] text-[#6EE7B7]">
                    يعمل مباشرة داخل متصفحك مجاناً وبدون أي مفتاح API أو حد طلبات (تشغيل فوري دون توليد ملف WAV للتحميل).
                  </p>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#CBD5E1]">النص المراد تحويله إلى صوت</label>
                <textarea
                  rows={5}
                  value={ttsText}
                  onChange={(e) => setTtsText(e.target.value)}
                  placeholder="مرحباً بكم في قناة ديرها بلاصتي! اليوم غادي نشوفو كيفاش نصاوبو محتوى احترافي..."
                  className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#070A12] p-3.5 text-sm leading-relaxed text-white placeholder-[#68738A] focus:border-[#3B82F6]/60 focus:outline-none"
                />
              </div>

              {providerId !== "browser" && selectedProvider?.billingRequired && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#F59E0B]/35 bg-[#1B150A] p-3 text-xs text-[#FDE68A]">
                  <input
                    type="checkbox"
                    checked={confirmPaid}
                    onChange={(e) => setConfirmPaid(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#F59E0B]"
                  />
                  <span>
                    <ShieldAlert className="me-1 inline h-3.5 w-3.5" />
                    أؤكد رغبتي في إرسال هذا الطلب باستخدام رصيد حساب {selectedProvider.name}.
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {providerId === "browser" ? (
                  <>
                    <button
                      type="button"
                      onClick={playBrowserSpeech}
                      className="flex h-10 items-center gap-2 rounded-lg bg-[#10B981] px-5 text-xs font-semibold text-[#06150E] hover:bg-[#34D399]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>قراءة مجانية بالمتصفح</span>
                    </button>
                    {browserSpeaking && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (browserPaused) {
                              window.speechSynthesis.resume();
                              setBrowserPaused(false);
                            } else {
                              window.speechSynthesis.pause();
                              setBrowserPaused(true);
                            }
                          }}
                          className="flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.12] px-4 text-xs text-white hover:bg-white/[0.06]"
                        >
                          {browserPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                          {browserPaused ? "متابعة" : "إيقاف مؤقت"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            window.speechSynthesis.cancel();
                            setBrowserSpeaking(false);
                            setBrowserPaused(false);
                          }}
                          className="flex h-10 items-center gap-1.5 rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white"
                        >
                          <Square className="h-3.5 w-3.5 fill-current" /> إيقاف
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={ttsBusy || selectedCooldownSec > 0 || (selectedProvider?.status === "not_configured")}
                      onClick={() => void handleGenerateTts()}
                      className="flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                    >
                      {ttsBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
                      <span>
                        {ttsBusy
                          ? "جارٍ التوليد..."
                          : selectedCooldownSec > 0
                          ? `انتظر ${formatCountdown(selectedCooldownSec)}`
                          : "توليد التعليق الصوتي"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProviderId("browser")}
                      className="h-10 rounded-lg border border-[#10B981]/35 bg-[#091813] px-4 text-xs font-medium text-[#6EE7B7] hover:bg-[#0F261E]"
                    >
                      أو استخدم البديل المجاني بالمتصفح
                    </button>
                  </>
                )}
              </div>
            </section>
          </div>
        )}

        {/* Tab: STT / SRT */}
        {tab === "stt" && (
          <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={sttBusy}
                  onClick={toggleRecord}
                  className={`flex h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold text-white transition-colors ${
                    recording ? "bg-[#DC2626] hover:bg-[#B91C1C]" : "bg-[#2563EB] hover:bg-[#1D4ED8]"
                  }`}
                >
                  {recording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
                  {recording ? "إيقاف وتفريغ" : "تسجيل من الميكروفون"}
                </button>
                <input
                  ref={sttFileRef}
                  type="file"
                  accept="audio/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleTranscribeBlob(file, file.type || "audio/mpeg");
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  disabled={sttBusy}
                  onClick={() => sttFileRef.current?.click()}
                  className="flex h-10 items-center gap-2 rounded-lg border border-white/[0.12] bg-[#0E1322] px-4 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06]"
                >
                  <Upload className="h-4 w-4 text-[#60A5FA]" />
                  رفع ملف صوتي للتفريغ
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={withSrt}
                  onChange={(e) => setWithSrt(e.target.checked)}
                  className="h-4 w-4 accent-[#2563EB]"
                />
                توليد ملف ترجمة SRT
              </label>
            </div>

            {sttBusy && (
              <div className="flex items-center gap-2 text-xs text-[#BFDBFE]">
                <Loader2 className="h-4 w-4 animate-spin" />
                جارٍ تحويل الصوت إلى نص بدقة عالية...
              </div>
            )}

            {sttText && (
              <div className="space-y-3 border-t border-white/[0.07] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">النص المفرّغ (قابل للتعديل)</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(sttText);
                        onNotify("تم نسخ النص.", "success");
                      }}
                      className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-[11px] text-[#CBD5E1] hover:bg-white/[0.06]"
                    >
                      <Copy className="h-3.5 w-3.5" /> نسخ
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadText(sttText, "transcript.txt")}
                      className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-[11px] text-[#CBD5E1] hover:bg-white/[0.06]"
                    >
                      <Download className="h-3.5 w-3.5" /> TXT
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  value={sttText}
                  onChange={(e) => setSttText(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.09] bg-[#070A12] p-3 text-sm leading-relaxed text-[#E2E8F0]"
                />
              </div>
            )}

            {sttSrt && (
              <div className="space-y-2 border-t border-white/[0.07] pt-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-white">ملف الترجمة (SRT — قابل للتعديل والتحميل)</p>
                  <button
                    type="button"
                    onClick={() => downloadText(sttSrt, "subtitles.srt")}
                    className="flex h-8 items-center gap-1 rounded-lg bg-[#7C3AED] px-3 text-[11px] font-semibold text-white hover:bg-[#6D28D9]"
                  >
                    <Download className="h-3.5 w-3.5" /> تحميل SRT
                  </button>
                </div>
                <textarea
                  dir="ltr"
                  rows={6}
                  value={sttSrt}
                  onChange={(e) => setSttSrt(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#070A12] p-3 font-mono text-xs text-[#CBD5E1]"
                />
              </div>
            )}
          </section>
        )}

        {/* Tab: Trim & Merge (REAL FFmpeg) */}
        {tab === "edit" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Trim */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Scissors className="h-4 w-4 text-[#60A5FA]" />
                <span>قص ملف صوتي (FFmpeg)</span>
              </div>
              {voices.length === 0 ? (
                <p className="text-xs text-[#8C98B2]">
                  ارفع ملفاً صوتياً أو ولّد تسجيلاً أولاً ليظهر هنا للقص.
                </p>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-xs text-[#CBD5E1]">اختر الملف الصوتي</label>
                    <select
                      value={trimId}
                      onChange={(e) => {
                        setTrimId(e.target.value);
                        const found = voices.find((v) => v.id === e.target.value);
                        setTrimStart(0);
                        setTrimEnd(found?.durationSeconds || 5);
                      }}
                      className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.title} ({v.durationSeconds ?? "?"}s)
                        </option>
                      ))}
                    </select>
                  </div>
                  {activeTrimItem && (
                    <audio controls src={`/api/voice/${activeTrimItem.id}/file`} className="h-9 w-full" />
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs text-[#CBD5E1]">البداية (ثانية)</label>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={trimStart}
                        onChange={(e) => setTrimStart(Math.max(0, Number(e.target.value) || 0))}
                        className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[#CBD5E1]">النهاية (ثانية)</label>
                      <input
                        type="number"
                        min={0.2}
                        step={0.1}
                        value={trimEnd}
                        onChange={(e) => setTrimEnd(Math.max(0.2, Number(e.target.value) || 0.2))}
                        className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white tabular-nums"
                      />
                    </div>
                  </div>
                  <input
                    value={trimTitle}
                    onChange={(e) => setTrimTitle(e.target.value)}
                    placeholder="عنوان المقطع المقصوص (اختياري)"
                    className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={trimBusy}
                    onClick={() => void handleTrim()}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                  >
                    {trimBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
                    قص وحفظ نسخة جديدة (WAV)
                  </button>
                </>
              )}
            </section>

            {/* Merge */}
            <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Merge className="h-4 w-4 text-[#A78BFA]" />
                <span>دمج مقاطع صوتية (FFmpeg)</span>
              </div>
              {voices.length < 2 ? (
                <p className="text-xs text-[#8C98B2]">
                  تحتاج إلى مقطعين صوتيين على الأقل في المكتبة لدمجهما معاً.
                </p>
              ) : (
                <>
                  <p className="text-xs text-[#9AA3B8]">
                    اضغط على المقاطع بالترتيب المطلوب للدمج ({mergeIds.length} محدّد):
                  </p>
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
                    {voices.map((v) => {
                      const orderIdx = mergeIds.indexOf(v.id);
                      const selected = orderIdx >= 0;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => toggleMergeSelection(v.id)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                            selected
                              ? "border-[#7C3AED] bg-[#1A1433] text-white"
                              : "border-white/[0.07] bg-[#070A12] text-[#CBD5E1] hover:border-white/[0.2]"
                          }`}
                        >
                          <span className="truncate">{v.title}</span>
                          <span className="tabular-nums text-[11px] text-[#A78BFA]">
                            {selected ? `#${orderIdx + 1}` : `${v.durationSeconds ?? "?"}s`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={mergeTitle}
                    onChange={(e) => setMergeTitle(e.target.value)}
                    placeholder="عنوان الملف المدموج (اختياري)"
                    className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={mergeBusy || mergeIds.length < 2}
                    onClick={() => void handleMerge()}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#7C3AED] text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-50"
                  >
                    {mergeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Merge className="h-4 w-4" />}
                    دمج {mergeIds.length} مقاطع وحفظ (WAV)
                  </button>
                </>
              )}
            </section>
          </div>
        )}

        {/* Tab: FFmpeg Audio Cleanup */}
        {tab === "cleanup" && (
          <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-5">
            <div className="flex items-start gap-3">
              <AudioWaveform className="mt-0.5 h-5 w-5 text-[#60A5FA]" />
              <div>
                <h3 className="text-sm font-bold text-white">إزالة ضوضاء الخلفية وتحسين الصوت بـ FFmpeg</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9AA3B8]">
                  معالجة حقيقية عبر فلاتر highpass و afftdn و loudnorm لإخراج ملف WAV ستيريو نقي 48kHz جاهز للمونتاج أو البودكاست.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.09] bg-[#070A12] p-3.5 text-xs text-[#E2E8F0]">
                <input type="checkbox" checked={denoise} onChange={(e) => setDenoise(e.target.checked)} className="h-4 w-4 accent-[#2563EB]" />
                <span>إزالة الضوضاء (afftdn)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.09] bg-[#070A12] p-3.5 text-xs text-[#E2E8F0]">
                <input type="checkbox" checked={normalize} onChange={(e) => setNormalize(e.target.checked)} className="h-4 w-4 accent-[#2563EB]" />
                <span>موازنة الصوت (loudnorm)</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/[0.09] bg-[#070A12] p-3.5 text-xs text-[#E2E8F0]">
                <input type="checkbox" checked={highpass} onChange={(e) => setHighpass(e.target.checked)} className="h-4 w-4 accent-[#2563EB]" />
                <span>فلتر ترددات منخفضة</span>
              </label>
            </div>

            {denoise && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#9AA3B8]">قوة العزل:</span>
                {([
                  { id: "light", label: "خفيفة" },
                  { id: "medium", label: "متوسطة" },
                  { id: "strong", label: "قوية" },
                ] as const).map((lv) => (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => setDenoiseStrength(lv.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs ${
                      denoiseStrength === lv.id
                        ? "bg-[#7C3AED] text-white"
                        : "border border-white/[0.08] bg-[#070A12] text-[#9AA3B8]"
                    }`}
                  >
                    {lv.label}
                  </button>
                ))}
              </div>
            )}

            <input
              ref={cleanupFileRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={handleCleanupFile}
            />
            <button
              type="button"
              disabled={cleanupBusy}
              onClick={() => cleanupFileRef.current?.click()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#3B82F6]/50 bg-[#0D1426] text-xs font-semibold text-white hover:bg-[#141E38] disabled:opacity-50"
            >
              {cleanupBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4 text-[#60A5FA]" />}
              <span>{cleanupBusy ? "جارٍ المعالجة بـ FFmpeg..." : "اختر ملف صوتي أو فيديو لتنظيف صوته"}</span>
            </button>
          </section>
        )}

        {/* Tab: Library */}
        {tab === "library" && (
          <section className="space-y-3">
            {voices.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.07] bg-[#0B0E17] py-12 text-center text-xs text-[#8C98B2]">
                مكتبة الصوت فارغة حالياً. ولّد تعليقاً صوتياً أو ارفع ملفاً ليظهر هنا.
              </div>
            ) : (
              <div className="space-y-3">
                {voices.map((item) => {
                  const ext = item.fileName.split(".").pop() || "wav";
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-white">{item.title}</h4>
                          <p className="mt-0.5 text-[11px] text-[#7A859E] tabular-nums">
                            {item.providerName ||
                              (item.kind === "tts"
                                ? "تعليق صوتي AI"
                                : item.kind === "upload"
                                ? "رفع محلي"
                                : item.kind === "trim"
                                ? "قص FFmpeg"
                                : item.kind === "merge"
                                ? "دمج FFmpeg"
                                : "تحسين FFmpeg")}
                            {item.voice ? ` · ${item.voice}` : ""}
                            {item.durationSeconds ? ` · ${item.durationSeconds}s` : ""}
                            {` · ${Math.max(1, Math.round(item.sizeBytes / 1024))} KB`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <a
                            href={`/api/voice/${item.id}/file?download=1`}
                            download={`dirha-blasti-${item.id}.${ext}`}
                            className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] px-2.5 text-[11px] text-[#CBD5E1] hover:bg-white/[0.06]"
                          >
                            <Download className="h-3.5 w-3.5" /> تحميل
                          </a>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-[#FCA5A5] hover:bg-[#EF4444]/15"
                            aria-label="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <audio controls src={`/api/voice/${item.id}/file`} className="h-9 w-full" />
                      {item.text && (
                        <p className="line-clamp-2 text-xs text-[#9AA3B8]">{item.text}</p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
