import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Captions,
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  EditorAiPlan,
  EditorCaptionAnimation,
  EditorCaptionStyle,
  EditorColorEffect,
  EditorExportJob,
  EditorFitMode,
  EditorMediaAsset,
  EditorMusicTrack,
  EditorPosition,
  EditorProject,
  EditorSubtitleLang,
  EditorTargetFormat,
  EditorTransitionType,
  Language,
  SubtitleCue,
  TimelineClip,
  TitleOverlay,
} from "../../shared/types";
import { api } from "../api";

interface VideoEditorViewProps {
  language: Language;
  pendingImportMediaId?: string | null;
  onClearPendingImport?: () => void;
  onNotify: (text: string, tone?: "info" | "error" | "success") => void;
}

type InspectorTab = "media" | "templates" | "clip" | "subtitles" | "titles" | "audio";

interface ProTemplate {
  id: string;
  category: "gaming" | "football";
  name: string;
  desc: string;
  format: EditorTargetFormat;
  colorEffect: EditorColorEffect;
  brightness: number;
  contrast: number;
  saturation: number;
  transitionOut: EditorTransitionType;
  transitionDuration: number;
  speed: number;
  musicTrackId: string;
  defaultIntro: string;
  defaultScore: string;
  defaultOutro: string;
  accentColor: string;
}

const PRO_TEMPLATES: ProTemplate[] = [
  {
    id: "free_fire",
    category: "gaming",
    name: "Free Fire Montage",
    desc: "ألوان حادة وانتقالات Zoom سريعة مع إيقاع حماسي.",
    format: "reels",
    colorEffect: "vivid",
    brightness: 0.04,
    contrast: 1.24,
    saturation: 1.32,
    transitionOut: "zoomin",
    transitionDuration: 0.35,
    speed: 1.0,
    musicTrackId: "mus_reels_pulse",
    defaultIntro: "BOOYAH! · FREE FIRE",
    defaultScore: "HEADSHOT STREAK x4",
    defaultOutro: "اشترك للمزيد من اللقطات",
    accentColor: "#F59E0B",
  },
  {
    id: "efootball",
    category: "football",
    name: "eFootball Edit",
    desc: "لون سينمائي مع لوحة نتيجة أنيقة وإعادة بطيئة للأهداف.",
    format: "reels",
    colorEffect: "cinematic",
    brightness: 0.02,
    contrast: 1.18,
    saturation: 1.2,
    transitionOut: "fade",
    transitionDuration: 0.45,
    speed: 0.75,
    musicTrackId: "mus_cinematic_horizon",
    defaultIntro: "eFOOTBALL HIGHLIGHTS",
    defaultScore: "RMA 2 - 1 FCB",
    defaultOutro: "هدف عالمي!",
    accentColor: "#3B82F6",
  },
  {
    id: "ea_fc",
    category: "football",
    name: "FIFA / EA Sports FC",
    desc: "مظهر بث تلفزيوني مع ألوان ملعب مشرقة ولوحة نتيجة.",
    format: "youtube",
    colorEffect: "vivid",
    brightness: 0.03,
    contrast: 1.16,
    saturation: 1.26,
    transitionOut: "slideleft",
    transitionDuration: 0.4,
    speed: 1.0,
    musicTrackId: "mus_reels_pulse",
    defaultIntro: "MATCHDAY · EA SPORTS FC",
    defaultScore: "MA 3 - 0 OPP",
    defaultOutro: "HIGHLIGHT OF THE MATCH",
    accentColor: "#10B981",
  },
  {
    id: "football_highlights",
    category: "football",
    name: "ملخصات كرة القدم",
    desc: "تلوين دافئ للملعب، انتقالات انسيابية، وبطاقة بداية ونهاية.",
    format: "youtube",
    colorEffect: "warm",
    brightness: 0.03,
    contrast: 1.14,
    saturation: 1.22,
    transitionOut: "smoothleft",
    transitionDuration: 0.5,
    speed: 1.0,
    musicTrackId: "mus_modern_corp",
    defaultIntro: "أفضل لحظات المباراة",
    defaultScore: "FT · 2 - 1",
    defaultOutro: "تابعنا لأقوى الملخصات",
    accentColor: "#22C55E",
  },
  {
    id: "goal_celebration",
    category: "football",
    name: "الأهداف والاحتفالات (Slow-Mo)",
    desc: "حركة بطيئة سينمائية 0.5x لإبراز الهدف والاحتفال.",
    format: "reels",
    colorEffect: "cinematic",
    brightness: 0.04,
    contrast: 1.22,
    saturation: 1.28,
    transitionOut: "circleopen",
    transitionDuration: 0.45,
    speed: 0.5,
    musicTrackId: "mus_cinematic_horizon",
    defaultIntro: "GOOOAL!",
    defaultScore: "90+2' · WINNER",
    defaultOutro: "لحظة لا تُنسى",
    accentColor: "#EF4444",
  },
  {
    id: "player_intro",
    category: "football",
    name: "تقديم لاعب / نجم",
    desc: "بطاقة تقديم احترافية باسم اللاعب ورقمه وألوان سينمائية.",
    format: "reels",
    colorEffect: "cinematic",
    brightness: -0.02,
    contrast: 1.28,
    saturation: 1.15,
    transitionOut: "dissolve",
    transitionDuration: 0.55,
    speed: 0.75,
    musicTrackId: "mus_cinematic_horizon",
    defaultIntro: "PLAYER SPOTLIGHT",
    defaultScore: "#10 · CAPTAIN",
    defaultOutro: "READY FOR GLORY",
    accentColor: "#8B5CF6",
  },
  {
    id: "gaming_montage",
    category: "gaming",
    name: "مونتاج ألعاب حماسي",
    desc: "حدة عالية وانتقالات Wipe خاطفة وإيقاع سريع.",
    format: "youtube",
    colorEffect: "sharpen",
    brightness: 0.02,
    contrast: 1.22,
    saturation: 1.25,
    transitionOut: "wipeleft",
    transitionDuration: 0.3,
    speed: 1.15,
    musicTrackId: "mus_reels_pulse",
    defaultIntro: "PRO GAMING MONTAGE",
    defaultScore: "RANK #1 · CLUTCH",
    defaultOutro: "لايك + سبسكرايب",
    accentColor: "#7C3AED",
  },
  {
    id: "gaming_intro_outro",
    category: "gaming",
    name: "مقدمة وخاتمة Gaming",
    desc: "شعار نصي متحرك في البداية والنهاية مع خفض الموسيقى تلقائياً.",
    format: "youtube",
    colorEffect: "cool",
    brightness: 0.01,
    contrast: 1.16,
    saturation: 1.18,
    transitionOut: "fade",
    transitionDuration: 0.5,
    speed: 1.0,
    musicTrackId: "mus_lofi_velvet",
    defaultIntro: "WELCOME TO MY CHANNEL",
    defaultScore: "NEW EPISODE",
    defaultOutro: "شكراً على المشاهدة!",
    accentColor: "#60A5FA",
  },
];

const FORMAT_OPTIONS: Array<{ id: EditorTargetFormat; label: string; ratio: string }> = [
  { id: "original", label: "أصلي", ratio: "Auto" },
  { id: "tiktok", label: "TikTok", ratio: "9:16" },
  { id: "reels", label: "Reels", ratio: "9:16" },
  { id: "shorts", label: "Shorts", ratio: "9:16" },
  { id: "youtube", label: "YouTube", ratio: "16:9" },
  { id: "square", label: "مربع", ratio: "1:1" },
];

const TRANSITIONS: Array<{ id: EditorTransitionType; label: string }> = [
  { id: "none", label: "بدون انتقال" },
  { id: "fade", label: "تلاشي (Fade)" },
  { id: "dissolve", label: "ذوبان (Dissolve)" },
  { id: "wipeleft", label: "مسح لليسار" },
  { id: "wiperight", label: "مسح لليمين" },
  { id: "slideleft", label: "انزلاق لليسار" },
  { id: "slideright", label: "انزلاق لليمين" },
  { id: "circleopen", label: "دائرة متفتحة" },
  { id: "smoothleft", label: "انتقال ناعم" },
  { id: "zoomin", label: "تقريب (Zoom)" },
];

const COLOR_EFFECTS: Array<{ id: EditorColorEffect; label: string }> = [
  { id: "none", label: "أصلي" },
  { id: "cinematic", label: "سينمائي" },
  { id: "vivid", label: "ألوان حية" },
  { id: "warm", label: "دافئ" },
  { id: "cool", label: "بارد" },
  { id: "vintage", label: "فينتاج" },
  { id: "bw", label: "أبيض وأسود" },
  { id: "vignette", label: "تظليل الحواف" },
  { id: "sharpen", label: "حدة عالية" },
];

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

const SUBTITLE_LANGS: Array<{ id: EditorSubtitleLang; label: string }> = [
  { id: "ary", label: "الدارجة المغربية" },
  { id: "ar", label: "العربية" },
  { id: "fr", label: "Français" },
  { id: "en", label: "English" },
];

const CAPTION_STYLES: Array<{ id: EditorCaptionStyle; label: string }> = [
  { id: "bold_box", label: "صندوق بارز" },
  { id: "clean", label: "نظيف بظل" },
  { id: "cinematic_bar", label: "شريط سينمائي" },
  { id: "accent", label: "أصفر ديناميكي" },
];

const CAPTION_ANIMS: Array<{ id: EditorCaptionAnimation; label: string }> = [
  { id: "pop", label: "بروز (Pop)" },
  { id: "fade", label: "تلاشي" },
  { id: "slide_up", label: "انزلاق للأعلى" },
  { id: "none", label: "ثابت" },
];

const AI_QUICK_PROMPTS = [
  "عدّل ليا هاد الفيديو وخليه احترافي",
  "حوّلو لـ Reels عمودي سريع مع ترجمة بالدارجة",
  "احذف الصمت وزيد موسيقى هادئة وألوان سينمائية",
  "خلّي الصوت صافي وزيد عنوان افتتاحي جذاب",
];

function makeClientId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const tenths = Math.floor((s - Math.floor(s)) * 10);
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}.${tenths}`;
}

function fmtBytes(bytes?: number): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function emptyProject(): EditorProject {
  return {
    clips: [],
    subtitles: [],
    titles: [],
    settings: {
      targetFormat: "original",
      fitMode: "blur",
      resolution: "1080p",
      subtitleLang: "ary",
      subtitleStyle: "bold_box",
      subtitleAnimation: "pop",
      subtitlePosition: "bottom",
      subtitleFontSize: 46,
      subtitleColor: "#FFFFFF",
      normalizeAudio: true,
      denoiseAudio: false,
      musicTrackId: null,
      musicVolume: 0.22,
      musicDucking: true,
      musicFadeOut: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

function clipEffectiveDuration(clip: TimelineClip): number {
  return Math.max(0.1, (clip.trimEnd - clip.trimStart) / Math.max(0.25, clip.speed || 1));
}

function cssFilterForClip(clip?: TimelineClip): string {
  if (!clip) return "none";
  const parts: string[] = [];
  const bright = 1 + (clip.brightness || 0) * 1.4;
  const contrast = clip.contrast || 1;
  const sat = clip.saturation ?? 1;
  parts.push(`brightness(${bright.toFixed(2)})`, `contrast(${contrast.toFixed(2)})`, `saturate(${sat.toFixed(2)})`);
  switch (clip.colorEffect) {
    case "cinematic":
      parts.push("contrast(1.12)", "saturate(0.92)");
      break;
    case "vivid":
      parts.push("saturate(1.32)", "contrast(1.1)");
      break;
    case "warm":
      parts.push("sepia(0.18)", "saturate(1.12)");
      break;
    case "cool":
      parts.push("hue-rotate(12deg)", "saturate(0.95)");
      break;
    case "vintage":
      parts.push("sepia(0.38)", "contrast(0.94)");
      break;
    case "bw":
      parts.push("grayscale(1)", "contrast(1.16)");
      break;
    case "sharpen":
      parts.push("contrast(1.08)");
      break;
  }
  return parts.join(" ");
}

function aspectClassForFormat(format: EditorTargetFormat): string {
  switch (format) {
    case "tiktok":
    case "reels":
    case "shorts":
      return "aspect-[9/16] max-h-[430px] mx-auto";
    case "square":
      return "aspect-square max-h-[400px] mx-auto";
    case "youtube":
      return "aspect-video w-full max-h-[400px]";
    case "original":
    default:
      return "aspect-video w-full max-h-[400px]";
  }
}

export function VideoEditorView({
  language,
  pendingImportMediaId,
  onClearPendingImport,
  onNotify,
}: VideoEditorViewProps) {
  const [loading, setLoading] = useState(true);
  const [media, setMedia] = useState<EditorMediaAsset[]>([]);
  const [music, setMusic] = useState<EditorMusicTrack[]>([]);
  const [exportsList, setExportsList] = useState<EditorExportJob[]>([]);
  const [project, setProject] = useState<EditorProject>(emptyProject);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<EditorProject[]>([]);
  const [redoStack, setRedoStack] = useState<EditorProject[]>([]);

  const [tab, setTab] = useState<InspectorTab>("media");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  // Upload / processing states
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removingSilence, setRemovingSilence] = useState(false);
  const [generatingSubs, setGeneratingSubs] = useState(false);
  const [autoEditing, setAutoEditing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // AI Auto-Edit command
  const [aiPrompt, setAiPrompt] = useState("عدّل ليا هاد الفيديو وخليه احترافي");
  const [aiPlan, setAiPlan] = useState<EditorAiPlan | null>(null);

  // Football & Gaming Template customizer
  const [tplPlayerName, setTplPlayerName] = useState("");
  const [tplScoreboard, setTplScoreboard] = useState("MA 2 - 1 OPP");
  const [tplIntro, setTplIntro] = useState("");
  const [tplOutro, setTplOutro] = useState("");
  const [tplFilter, setTplFilter] = useState<"all" | "football" | "gaming">("all");

  // Playback state
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [previewMusicId, setPreviewMusicId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const videoUploadRef = useRef<HTMLInputElement | null>(null);
  const musicUploadRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const assetMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);

  // Calculate timeline clip offsets
  const timelineLayout = useMemo(() => {
    let cursor = 0;
    const entries = project.clips.map((clip, index) => {
      const dur = clipEffectiveDuration(clip);
      const start = cursor;
      const end = start + dur;
      cursor = end;
      if (index < project.clips.length - 1 && clip.transitionOut !== "none") {
        cursor -= Math.min(clip.transitionDuration || 0.5, dur * 0.35);
      }
      return { clip, index, start, end, dur };
    });
    return { entries, totalDuration: Math.max(0, cursor) };
  }, [project.clips]);

  const activeEntry = useMemo(() => {
    if (timelineLayout.entries.length === 0) return null;
    const found = timelineLayout.entries.find((e) => playhead >= e.start && playhead < e.end);
    return found ?? timelineLayout.entries[timelineLayout.entries.length - 1];
  }, [timelineLayout.entries, playhead]);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) ?? activeEntry?.clip ?? project.clips[0] ?? null,
    [project.clips, selectedClipId, activeEntry]
  );

  const selectedAsset = selectedClip ? assetMap.get(selectedClip.mediaId) : undefined;
  const activeSubtitle = project.subtitles.find((s) => playhead >= s.start && playhead <= s.end) ?? null;
  const activeTitle = project.titles.find((t) => playhead >= t.start && playhead <= t.end) ?? null;
  const activeExports = exportsList.filter((j) => j.status === "queued" || j.status === "processing");
  const activeMusicTrack = project.settings.musicTrackId
    ? music.find((m) => m.id === project.settings.musicTrackId) ?? null
    : null;

  const scheduleSave = useCallback((next: EditorProject) => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      setSaving(true);
      try {
        await api.saveEditorProject(next);
      } catch {
        // Keep editing smoothly; user can retry on export
      } finally {
        setSaving(false);
      }
    }, 550);
  }, []);

  const commitProject = useCallback(
    (updater: (prev: EditorProject) => EditorProject, pushHistory = true) => {
      setProject((prev) => {
        const next = { ...updater(prev), updatedAt: new Date().toISOString() };
        if (pushHistory) {
          setUndoStack((s) => [...s.slice(-24), prev]);
          setRedoStack([]);
        }
        scheduleSave(next);
        return next;
      });
    },
    [scheduleSave]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setProject((curr) => {
        setRedoStack((r) => [...r.slice(-24), curr]);
        scheduleSave(previous);
        return previous;
      });
      return stack.slice(0, -1);
    });
  }, [scheduleSave]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setProject((curr) => {
        setUndoStack((u) => [...u.slice(-24), curr]);
        scheduleSave(next);
        return next;
      });
      return stack.slice(0, -1);
    });
  }, [scheduleSave]);

  // Initial load
  useEffect(() => {
    api
      .getEditorState()
      .then((res) => {
        setMedia(res.media);
        setMusic(res.music);
        setProject(res.project);
        setExportsList(res.exports);
        if (res.project.clips[0]) {
          setSelectedClipId(res.project.clips[0].id);
        }
      })
      .catch((err) => {
        setErrorBanner(err instanceof Error ? err.message : "تعذر تحميل المحرر.");
      })
      .finally(() => setLoading(false));
  }, []);

  // Auto-add generated video sent from Generator tab
  useEffect(() => {
    if (!pendingImportMediaId || loading) return;
    api
      .getEditorState()
      .then((res) => {
        setMedia(res.media);
        const imported = res.media.find((m) => m.id === pendingImportMediaId);
        if (imported) {
          addAssetToTimeline(imported);
          setTab("clip");
        }
      })
      .finally(() => onClearPendingImport?.());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingImportMediaId, loading]);

  // Keyboard shortcuts (Ctrl+Z / Ctrl+Shift+Z / Space)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (typing) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleUndo, handleRedo]);

  // Poll active FFmpeg exports for real progress
  useEffect(() => {
    if (activeExports.length === 0) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await api.listEditorExports();
        setExportsList(res.exports);
      } catch {
        // Ignore transient network error
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [activeExports.length]);

  // Keep preview <video> synced with active timeline clip & playhead
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeEntry) return;
    const asset = assetMap.get(activeEntry.clip.mediaId);
    if (!asset) return;
    const targetSrc = `/api/editor/media/${asset.id}/file`;
    if (vid.dataset.mediaId !== asset.id) {
      vid.dataset.mediaId = asset.id;
      vid.src = targetSrc;
      vid.load();
    }
    vid.playbackRate = Math.max(0.25, Math.min(4, activeEntry.clip.speed || 1));
    vid.volume = Math.max(0, Math.min(1, activeEntry.clip.volume ?? 1));
    vid.muted = muted;
  }, [activeEntry?.clip.id, activeEntry?.clip.mediaId, activeEntry?.clip.speed, activeEntry?.clip.volume, assetMap, muted]);

  const seekTimeline = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, Math.min(timelineLayout.totalDuration || 0, timeSec));
      setPlayhead(clamped);
      const entry =
        timelineLayout.entries.find((e) => clamped >= e.start && clamped < e.end) ??
        timelineLayout.entries[timelineLayout.entries.length - 1];
      const vid = videoRef.current;
      if (vid && entry) {
        const local = entry.clip.trimStart + (clamped - entry.start) * (entry.clip.speed || 1);
        try {
          vid.currentTime = Math.max(entry.clip.trimStart, Math.min(entry.clip.trimEnd, local));
        } catch {
          // Ignore seek before metadata loaded
        }
      }
    },
    [timelineLayout]
  );

  const togglePlayback = () => {
    const vid = videoRef.current;
    if (!vid || !activeEntry) return;
    if (isPlaying) {
      vid.pause();
      setIsPlaying(false);
    } else {
      if (playhead >= timelineLayout.totalDuration - 0.1) {
        seekTimeline(0);
      }
      vid.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !activeEntry) return;
    if (vid.currentTime >= activeEntry.clip.trimEnd - 0.04) {
      const next = timelineLayout.entries[activeEntry.index + 1];
      if (next && isPlaying) {
        seekTimeline(next.start);
        vid.play().catch(() => {});
      } else {
        vid.pause();
        setIsPlaying(false);
        setPlayhead(activeEntry.end);
      }
      return;
    }
    const elapsedInClip = Math.max(0, vid.currentTime - activeEntry.clip.trimStart);
    const tlTime = activeEntry.start + elapsedInClip / Math.max(0.25, activeEntry.clip.speed || 1);
    setPlayhead(Math.min(timelineLayout.totalDuration, tlTime));
  };

  const addAssetToTimeline = (asset: EditorMediaAsset) => {
    const newClip: TimelineClip = {
      id: makeClientId("clp"),
      mediaId: asset.id,
      label: asset.originalName,
      trimStart: 0,
      trimEnd: asset.duration,
      speed: 1,
      volume: 1,
      transitionOut: "fade",
      transitionDuration: 0.45,
      colorEffect: "none",
      brightness: 0,
      contrast: 1,
      saturation: 1,
      stabilize: false,
      enhanceQuality: false,
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
    setSelectedClipId(newClip.id);
    onNotify(`تمت إضافة «${asset.originalName}» إلى الجدول الزمني.`, "success");
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingVideo(true);
    setErrorBanner(null);
    try {
      const res = await api.uploadEditorVideo(file);
      setMedia(res.media);
      addAssetToTimeline(res.asset);
      setTab("clip");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "تعذر رفع الفيديو.");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleMusicUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingMusic(true);
    setErrorBanner(null);
    try {
      const res = await api.uploadEditorMusic(file);
      setMusic(res.music);
      commitProject((prev) => ({
        ...prev,
        settings: { ...prev.settings, musicTrackId: res.track.id },
      }));
      onNotify(`تم رفع الموسيقى: ${res.track.name}`, "success");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "تعذر رفع الموسيقى.");
    } finally {
      setUploadingMusic(false);
    }
  };

  const handleDeleteMedia = async (id: string) => {
    try {
      const res = await api.deleteEditorMedia(id);
      setMedia(res.media);
      setProject(res.project);
      if (selectedClip && selectedClip.mediaId === id) {
        setSelectedClipId(res.project.clips[0]?.id ?? null);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "تعذر حذف الملف.");
    }
  };

  const updateSelectedClip = (patch: Partial<TimelineClip>) => {
    if (!selectedClip) return;
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === selectedClip.id ? { ...c, ...patch } : c)),
    }));
  };

  const splitAtPlayhead = () => {
    if (!activeEntry) return;
    const { clip, start, dur } = activeEntry;
    const offset = playhead - start;
    if (offset < 0.35 || dur - offset < 0.35) {
      onNotify("ضع مؤشر التشغيل داخل منتصف المقطع للتقسيم.", "info");
      return;
    }
    const splitPoint = Math.round((clip.trimStart + offset * (clip.speed || 1)) * 100) / 100;
    const left: TimelineClip = { ...clip, trimEnd: splitPoint };
    const right: TimelineClip = {
      ...clip,
      id: makeClientId("clp"),
      trimStart: splitPoint,
    };
    commitProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === clip.id);
      if (idx === -1) return prev;
      const nextClips = [...prev.clips];
      nextClips.splice(idx, 1, left, right);
      return { ...prev, clips: nextClips };
    });
    setSelectedClipId(right.id);
    onNotify("تم تقسيم المقطع عند مؤشر التشغيل.", "success");
  };

  const moveClip = (clipId: string, dir: -1 | 1) => {
    commitProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === clipId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.clips.length) return prev;
      const next = [...prev.clips];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, clips: next };
    });
  };

  const deleteClip = (clipId: string) => {
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.filter((c) => c.id !== clipId),
    }));
    if (selectedClipId === clipId) setSelectedClipId(null);
  };

  const handleRemoveSilence = async () => {
    if (project.clips.length === 0) return;
    setRemovingSilence(true);
    setErrorBanner(null);
    try {
      setUndoStack((s) => [...s.slice(-24), project]);
      const res = await api.editorRemoveSilence(project, 0.14);
      setProject(res.project);
      if (res.savedSeconds > 0) {
        onNotify(`تم حذف فترات الصمت واختصار ${res.savedSeconds} ثانية!`, "success");
      } else {
        onNotify("لم يتم العثور على فترات صمت طويلة قابلة للحذف.", "info");
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "تعذر حذف الصمت.");
    } finally {
      setRemovingSilence(false);
    }
  };

  const handleGenerateSubtitles = async () => {
    if (project.clips.length === 0) return;
    setGeneratingSubs(true);
    setErrorBanner(null);
    try {
      setUndoStack((s) => [...s.slice(-24), project]);
      const res = await api.editorGenerateSubtitles(project, project.settings.subtitleLang);
      setProject(res.project);
      onNotify(`تم إنشاء ${res.subtitles.length} جملة ترجمة بنجاح.`, "success");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "تعذر توليد الترجمات.");
    } finally {
      setGeneratingSubs(false);
    }
  };

  const handleAutoEdit = async () => {
    if (project.clips.length === 0) {
      setErrorBanner("ارفع فيديو وأضفه إلى الجدول الزمني أولاً ليحلله الذكاء الاصطناعي.");
      return;
    }
    if (!aiPrompt.trim()) return;
    setAutoEditing(true);
    setErrorBanner(null);
    try {
      setUndoStack((s) => [...s.slice(-24), project]);
      setRedoStack([]);
      const res = await api.editorAutoEdit({
        project,
        instruction: aiPrompt.trim(),
        language,
      });
      setProject(res.project);
      setAiPlan(res.plan);
      if (res.warning) {
        onNotify(res.warning, "info");
      } else {
        onNotify("تم تحليل الفيديو وتطبيق خطة المونتاج الاحترافية!", "success");
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "تعذر تنفيذ المونتاج التلقائي.");
    } finally {
      setAutoEditing(false);
    }
  };

  const handleExport = async () => {
    if (project.clips.length === 0) {
      setErrorBanner("أضف مقطع فيديو إلى الجدول الزمني قبل التصدير.");
      return;
    }
    setExporting(true);
    setErrorBanner(null);
    try {
      const res = await api.editorExport(project);
      setExportsList(res.exports);
      onNotify("بدأ تصدير الفيديو النهائي بجودة HD عبر FFmpeg...", "info");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "فشل بدء التصدير.");
    } finally {
      setExporting(false);
    }
  };

  const addSubtitleCue = () => {
    const start = Math.round(playhead * 10) / 10;
    const cue: SubtitleCue = {
      id: makeClientId("cue"),
      start,
      end: Math.round((start + 2.5) * 10) / 10,
      text: "اكتب النص هنا...",
    };
    commitProject((prev) => ({
      ...prev,
      subtitles: [...prev.subtitles, cue].sort((a, b) => a.start - b.start),
    }));
  };

  const addTitleOverlay = () => {
    const start = Math.round(playhead * 10) / 10;
    const item: TitleOverlay = {
      id: makeClientId("ttl"),
      start,
      end: Math.round((start + 3.2) * 10) / 10,
      text: "عنوان جذاب",
      subtitle: "DIRHA BLASTI Studio",
      position: "top",
      style: "bold_box",
      animation: "slide_up",
      color: "#FFFFFF",
      fontSize: 56,
    };
    commitProject((prev) => ({ ...prev, titles: [...prev.titles, item] }));
  };

  const toggleMusicPreview = (trackId: string) => {
    const audio = musicAudioRef.current;
    if (!audio) return;
    if (previewMusicId === trackId) {
      audio.pause();
      setPreviewMusicId(null);
      return;
    }
    audio.src = `/api/editor/music/${trackId}/file`;
    audio.volume = 0.5;
    audio.play().catch(() => {});
    setPreviewMusicId(trackId);
  };

  const timelineTotal = Math.max(timelineLayout.totalDuration, 1);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-[#8F9BB3]">
        <Loader2 className="h-5 w-5 animate-spin text-[#3B82F6]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <audio
        ref={musicAudioRef}
        onEnded={() => setPreviewMusicId(null)}
        className="hidden"
      />
      <input
        ref={videoUploadRef}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*"
        onChange={handleVideoUpload}
        className="hidden"
      />
      <input
        ref={musicUploadRef}
        type="file"
        accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/*"
        onChange={handleMusicUpload}
        className="hidden"
      />

      {/* Top Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0B0E17] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={uploadingVideo}
            onClick={() => videoUploadRef.current?.click()}
            className="flex h-9 items-center gap-2 rounded-lg bg-[#1A223B] px-3.5 text-xs font-semibold text-white hover:bg-[#243054] disabled:opacity-50 whitespace-nowrap"
          >
            {uploadingVideo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-[#60A5FA]" />}
            <span>{uploadingVideo ? "جارٍ الرفع والتحليل..." : "رفع فيديو"}</span>
          </button>

          <div className="flex items-center gap-1 border-s border-white/[0.08] ps-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
              title="تراجع (Ctrl+Z)"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white disabled:opacity-30"
              title="إعادة (Ctrl+Shift+Z)"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden items-center gap-1 rounded-lg bg-[#07080D] p-1 md:flex">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  commitProject((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, targetFormat: opt.id },
                  }))
                }
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  project.settings.targetFormat === opt.id
                    ? "bg-[#1A223B] text-white"
                    : "text-[#8F9BB3] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={project.settings.resolution}
            onChange={(e) =>
              commitProject((prev) => ({
                ...prev,
                settings: { ...prev.settings, resolution: e.target.value as "720p" | "1080p" },
              }))
            }
            className="h-9 rounded-lg border border-white/[0.09] bg-[#07080D] px-2.5 text-xs text-white tabular-nums focus:border-[#3B82F6] focus:outline-none"
          >
            <option value="1080p">1080p HD</option>
            <option value="720p">720p HD</option>
          </select>

          <select
            value={project.settings.fitMode}
            onChange={(e) =>
              commitProject((prev) => ({
                ...prev,
                settings: { ...prev.settings, fitMode: e.target.value as EditorFitMode },
              }))
            }
            className="h-9 rounded-lg border border-white/[0.09] bg-[#07080D] px-2.5 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
          >
            <option value="blur">خلفية مموهة</option>
            <option value="crop">ملء الإطار</option>
          </select>

          {saving && <span className="text-[11px] text-[#7E89A1]">حفظ...</span>}

          <button
            type="button"
            disabled={exporting || project.clips.length === 0 || activeExports.length > 0}
            onClick={handleExport}
            className="flex h-9 items-center gap-2 rounded-lg bg-gradient-to-r from-[#2563EB] to-[#7C3AED] px-4 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
          >
            {exporting || activeExports.length > 0 ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>تصدير HD</span>
          </button>
        </div>
      </div>

      {/* AI Automatic Editing Command Bar */}
      <div className="rounded-2xl border border-[#7C3AED]/30 bg-[#0F0C1C] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex-1">
            <label htmlFor="ai-edit-prompt" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD]">
              <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" />
              <span>المونتاج التلقائي بالذكاء الاصطناعي — صف التعديل المطلوب بالعربية أو الدارجة أو الفرنسية</span>
            </label>
            <input
              id="ai-edit-prompt"
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAutoEdit();
                }
              }}
              placeholder="عدّل ليا هاد الفيديو وخليه احترافي..."
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#07080D] px-3.5 text-sm text-white placeholder-[#68738A] focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={autoEditing || project.clips.length === 0}
            onClick={handleAutoEdit}
            className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-45 lg:mt-6 whitespace-nowrap"
          >
            {autoEditing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            <span>{autoEditing ? "جارٍ التحليل والتعديل..." : "تحليل وتطبيق تلقائي"}</span>
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {AI_QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setAiPrompt(q)}
              className="rounded-md border border-white/[0.08] bg-[#07080D]/80 px-2.5 py-1 text-[11px] text-[#9AA3B8] hover:border-[#8B5CF6]/50 hover:text-white"
            >
              {q}
            </button>
          ))}
        </div>

        {aiPlan && (
          <div className="mt-3 border-t border-white/[0.08] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-white">{aiPlan.summary}</p>
              <button
                type="button"
                onClick={() => setAiPlan(null)}
                className="text-[11px] text-[#8F9BB3] hover:text-white"
              >
                إخفاء الخطة
              </button>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {aiPlan.steps.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-[#07080D]/70 px-3 py-2 text-[11px]"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                  <div>
                    <p className="font-semibold text-white">{s.label}</p>
                    <p className="text-[#8F9BB3]">{s.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {errorBanner && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-[#EF4444]/40 bg-[#1B1014] px-4 py-3 text-xs text-[#FCA5A5]">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
            <p>{errorBanner}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-[#FCA5A5] hover:text-white"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Main 2-Column Stage: Preview + Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Preview Stage */}
        <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4 lg:col-span-7">
          <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl bg-[#05060A] p-3">
            {!activeEntry ? (
              <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 text-center text-sm text-[#68738A]">
                <Film className="h-9 w-9 text-[#3B82F6]/45" />
                <p>ارفع فيديو من جهازك للبدء في المونتاج والتحليل بالذكاء الاصطناعي.</p>
                <button
                  type="button"
                  onClick={() => videoUploadRef.current?.click()}
                  className="flex h-9 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>اختيار فيديو MP4 / MOV / WebM</span>
                </button>
              </div>
            ) : (
              <div className={`relative overflow-hidden rounded-lg bg-black ${aspectClassForFormat(project.settings.targetFormat)}`}>
                <video
                  ref={videoRef}
                  playsInline
                  onTimeUpdate={handleVideoTimeUpdate}
                  onEnded={() => setIsPlaying(false)}
                  style={{ filter: cssFilterForClip(activeEntry.clip) }}
                  className={`h-full w-full ${
                    project.settings.fitMode === "crop" ? "object-cover" : "object-contain"
                  }`}
                />

                {/* Live Title Overlay */}
                {activeTitle && (
                  <div
                    className={`pointer-events-none absolute inset-x-4 text-center ${
                      activeTitle.position === "top"
                        ? "top-4"
                        : activeTitle.position === "center"
                        ? "top-1/2 -translate-y-1/2"
                        : "bottom-14"
                    }`}
                  >
                    <div
                      className={`inline-block rounded-lg px-3 py-1.5 ${
                        activeTitle.style === "bold_box" || activeTitle.style === "cinematic_bar"
                          ? "bg-black/75"
                          : ""
                      }`}
                    >
                      <p
                        style={{ color: activeTitle.color || "#FFFFFF" }}
                        className="text-sm font-bold leading-snug drop-shadow sm:text-base"
                      >
                        {activeTitle.text}
                      </p>
                      {activeTitle.subtitle && (
                        <p className="text-[11px] text-[#CBD5E1]">{activeTitle.subtitle}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Live Subtitle Overlay */}
                {activeSubtitle && (
                  <div
                    className={`pointer-events-none absolute inset-x-4 text-center ${
                      project.settings.subtitlePosition === "top"
                        ? "top-4"
                        : project.settings.subtitlePosition === "center"
                        ? "top-1/2 -translate-y-1/2"
                        : "bottom-4"
                    }`}
                  >
                    <span
                      style={{
                        color:
                          project.settings.subtitleStyle === "accent"
                            ? "#FDE047"
                            : project.settings.subtitleColor || "#FFFFFF",
                      }}
                      className={`inline-block rounded-md px-3 py-1 text-xs font-semibold leading-relaxed sm:text-sm ${
                        project.settings.subtitleStyle === "bold_box"
                          ? "bg-black/80"
                          : project.settings.subtitleStyle === "cinematic_bar"
                          ? "bg-[#07080D]/90"
                          : "drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
                      }`}
                    >
                      {activeSubtitle.text}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Transport Controls */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!activeEntry}
                onClick={togglePlayback}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white hover:bg-[#1D4ED8] disabled:opacity-40"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.09] text-[#CBD5E1] hover:text-white"
                aria-label="Toggle mute"
              >
                {muted ? <VolumeX className="h-4 w-4 text-[#F87171]" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <span className="text-xs font-medium text-white tabular-nums">
                {fmtTime(playhead)} / {fmtTime(timelineLayout.totalDuration)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[#8F9BB3] tabular-nums">
              {selectedClip && selectedClip.speed !== 1 && (
                <span>{selectedClip.speed}x</span>
              )}
              {activeMusicTrack && (
                <span className="flex items-center gap-1 text-[#A78BFA]">
                  <Music className="h-3 w-3" />
                  <span>{activeMusicTrack.name}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0B0E17] lg:col-span-5">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-6 border-b border-white/[0.07] p-1.5 gap-1">
            {(
              [
                { id: "media", label: "الوسائط", icon: Film },
                { id: "templates", label: "القوالب", icon: Trophy },
                { id: "clip", label: "المقطع", icon: Sliders },
                { id: "subtitles", label: "الترجمة", icon: Captions },
                { id: "titles", label: "العناوين", icon: Type },
                { id: "audio", label: "الصوت", icon: Music },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10px] font-medium transition-colors ${
                    tab === item.id
                      ? "bg-[#1A223B] text-white"
                      : "text-[#8F9BB3] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="max-h-[430px] flex-1 space-y-4 overflow-y-auto p-4 text-xs">
            {/* FOOTBALL & GAMING TEMPLATES TAB */}
            {tab === "templates" && (
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                  قوالب حقيقية تطبق الألوان والانتقالات والسرعة والموسيقى ولوحة النتيجة والمقدمة/الخاتمة مباشرة على التصدير.
                </p>

                <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#07080D] p-1">
                  {(
                    [
                      { id: "all", label: "الكل" },
                      { id: "football", label: "كرة القدم" },
                      { id: "gaming", label: "الألعاب" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTplFilter(f.id)}
                      className={`rounded-md py-1.5 text-[11px] font-medium ${
                        tplFilter === f.id ? "bg-[#1A223B] text-white" : "text-[#8F9BB3] hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 rounded-xl border border-white/[0.07] bg-[#07080D] p-2.5">
                  <input
                    type="text"
                    value={tplPlayerName}
                    onChange={(e) => setTplPlayerName(e.target.value)}
                    placeholder="اسم اللاعب / الجيمر (اختياري)"
                    className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#0B0E17] px-2.5 text-[11px] text-white placeholder-[#68738A]"
                  />
                  <input
                    type="text"
                    value={tplScoreboard}
                    onChange={(e) => setTplScoreboard(e.target.value)}
                    placeholder="لوحة النتيجة (مثلاً: MA 2 - 1 ES)"
                    className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#0B0E17] px-2.5 text-[11px] text-white placeholder-[#68738A]"
                  />
                  <input
                    type="text"
                    value={tplIntro}
                    onChange={(e) => setTplIntro(e.target.value)}
                    placeholder="عنوان المقدمة (اختياري)"
                    className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#0B0E17] px-2.5 text-[11px] text-white placeholder-[#68738A]"
                  />
                  <input
                    type="text"
                    value={tplOutro}
                    onChange={(e) => setTplOutro(e.target.value)}
                    placeholder="نص الخاتمة (اختياري)"
                    className="h-8 w-full rounded-lg border border-white/[0.09] bg-[#0B0E17] px-2.5 text-[11px] text-white placeholder-[#68738A]"
                  />
                </div>

                <div className="space-y-2">
                  {PRO_TEMPLATES.filter((t) => tplFilter === "all" || t.category === tplFilter).map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-white/[0.08] bg-[#07080D] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">{tpl.name}</p>
                          <p className="mt-0.5 text-[11px] text-[#8F9BB3] leading-snug">{tpl.desc}</p>
                        </div>
                        <span className="text-[10px] text-[#94A3B8] shrink-0">
                          {tpl.speed !== 1 ? `${tpl.speed}x · ` : ""}
                          {tpl.format === "reels" ? "9:16" : "16:9"}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={project.clips.length === 0}
                        onClick={() => {
                          const total = Math.max(2, timelineLayout.totalDuration || 6);
                          const introText = (tplIntro || tplPlayerName || tpl.defaultIntro).trim();
                          const scoreText = (tplScoreboard || tpl.defaultScore).trim();
                          const outroText = (tplOutro || tpl.defaultOutro).trim();
                          const titles: TitleOverlay[] = [
                            {
                              id: `ttl_intro_${Date.now()}`,
                              start: 0,
                              end: Math.min(2.6, total * 0.4),
                              text: introText,
                              subtitle: tplPlayerName ? `★ ${tplPlayerName}` : undefined,
                              position: "center",
                              style: "bold_box",
                              animation: "pop",
                              color: tpl.accentColor,
                              fontSize: 58,
                            },
                            {
                              id: `ttl_score_${Date.now() + 1}`,
                              start: 0.2,
                              end: Math.max(1.5, total - 1.2),
                              text: scoreText,
                              position: "top",
                              style: "cinematic_bar",
                              animation: "fade",
                              color: "#FFFFFF",
                              fontSize: 38,
                            },
                          ];
                          if (total > 3.2) {
                            titles.push({
                              id: `ttl_outro_${Date.now() + 2}`,
                              start: Math.max(0, total - 2.2),
                              end: total,
                              text: outroText,
                              position: "center",
                              style: "accent",
                              animation: "slide_up",
                              color: "#FFFFFF",
                              fontSize: 50,
                            });
                          }
                          commitProject((prev) => ({
                            ...prev,
                            clips: prev.clips.map((c) => ({
                              ...c,
                              colorEffect: tpl.colorEffect,
                              brightness: tpl.brightness,
                              contrast: tpl.contrast,
                              saturation: tpl.saturation,
                              transitionOut: tpl.transitionOut,
                              transitionDuration: tpl.transitionDuration,
                              speed: tpl.speed,
                              enhanceQuality: true,
                            })),
                            titles,
                            settings: {
                              ...prev.settings,
                              targetFormat: tpl.format,
                              fitMode: "blur",
                              normalizeAudio: true,
                              musicTrackId: music.some((m) => m.id === tpl.musicTrackId)
                                ? tpl.musicTrackId
                                : prev.settings.musicTrackId,
                              musicVolume: 0.28,
                              musicDucking: true,
                              musicFadeOut: true,
                            },
                          }));
                          onNotify(`تم تطبيق قالب "${tpl.name}" بنجاح!`, "success");
                        }}
                        className="h-8 w-full rounded-lg bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-[11px] font-semibold text-white hover:opacity-95 disabled:opacity-40"
                      >
                        تطبيق القالب على الفيديو
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MEDIA TAB */}
            {tab === "media" && (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={uploadingVideo}
                  onClick={() => videoUploadRef.current?.click()}
                  className="flex h-16 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/[0.16] bg-[#07080D] text-[#9AA3B8] hover:border-[#3B82F6]/60 hover:text-white"
                >
                  {uploadingVideo ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#60A5FA]" />
                  ) : (
                    <Upload className="h-4 w-4 text-[#60A5FA]" />
                  )}
                  <span>رفع فيديو جديد (MP4 / MOV / WebM حتى 200 MB)</span>
                </button>

                {media.length === 0 ? (
                  <p className="py-8 text-center text-[#68738A]">
                    لا توجد فيديوهات مرفوعة بعد. ارفع فيديو أو أكثر لدمجها وتحريرها.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {media.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#07080D] p-2"
                      >
                        <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black">
                          {m.thumbnailFile ? (
                            <img
                              src={`/api/editor/thumbs/${m.thumbnailFile}`}
                              alt={m.originalName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center">
                              <Film className="h-4 w-4 text-[#68738A]" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-white">{m.originalName}</p>
                          <p className="mt-0.5 text-[10px] text-[#7E89A1] tabular-nums">
                            {m.duration}s · {m.width}×{m.height} · {m.silences.length} صمت
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => addAssetToTimeline(m)}
                            className="flex h-8 items-center gap-1 rounded-md bg-[#1A223B] px-2.5 text-[11px] text-white hover:bg-[#2563EB]"
                            title="إضافة للتيملاين"
                          >
                            <Plus className="h-3 w-3" />
                            <span>إضافة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMedia(m.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[#7E89A1] hover:bg-[#1B1014] hover:text-[#F87171]"
                            aria-label="Delete media"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* CLIP TAB */}
            {tab === "clip" && (
              !selectedClip || !selectedAsset ? (
                <p className="py-10 text-center text-[#68738A]">اختر مقطعاً من الجدول الزمني لتعديله.</p>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                    <span className="truncate font-semibold text-white">{selectedClip.label}</span>
                    <button
                      type="button"
                      disabled={removingSilence}
                      onClick={handleRemoveSilence}
                      className="flex h-7 items-center gap-1 rounded-md bg-[#1E1B4B] px-2.5 text-[11px] text-[#C4B5FD] hover:bg-[#312E81] whitespace-nowrap"
                    >
                      {removingSilence ? <Loader2 className="h-3 w-3 animate-spin" /> : <Scissors className="h-3 w-3" />}
                      <span>حذف الصمت</span>
                    </button>
                  </div>

                  {/* Trim */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>بداية القص</span>
                        <span className="tabular-nums text-white">{selectedClip.trimStart.toFixed(1)}s</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.1, selectedClip.trimEnd - 0.3)}
                        step={0.1}
                        value={selectedClip.trimStart}
                        onChange={(e) => updateSelectedClip({ trimStart: Number(e.target.value) })}
                        className="w-full accent-[#3B82F6]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>نهاية القص</span>
                        <span className="tabular-nums text-white">{selectedClip.trimEnd.toFixed(1)}s</span>
                      </span>
                      <input
                        type="range"
                        min={Math.min(selectedAsset.duration, selectedClip.trimStart + 0.3)}
                        max={selectedAsset.duration}
                        step={0.1}
                        value={selectedClip.trimEnd}
                        onChange={(e) => updateSelectedClip({ trimEnd: Number(e.target.value) })}
                        className="w-full accent-[#3B82F6]"
                      />
                    </label>
                  </div>

                  {/* Speed & Volume */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[#9AA3B8]">السرعة / Slow-Mo</span>
                      <select
                        value={selectedClip.speed}
                        onChange={(e) => updateSelectedClip({ speed: Number(e.target.value) })}
                        className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-2.5 text-white tabular-nums"
                      >
                        {SPEEDS.map((sp) => (
                          <option key={sp} value={sp}>
                            {sp}x {sp < 1 ? "(بطيء)" : sp > 1 ? "(سريع)" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>صوت المقطع</span>
                        <span className="tabular-nums text-white">{Math.round(selectedClip.volume * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selectedClip.volume}
                        onChange={(e) => updateSelectedClip({ volume: Number(e.target.value) })}
                        className="mt-2 w-full accent-[#7C3AED]"
                      />
                    </label>
                  </div>

                  {/* Transition & Color Effect */}
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[#9AA3B8]">الانتقال للمقطع التالي</span>
                      <select
                        value={selectedClip.transitionOut}
                        onChange={(e) => updateSelectedClip({ transitionOut: e.target.value as EditorTransitionType })}
                        className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-2.5 text-white"
                      >
                        {TRANSITIONS.map((tr) => (
                          <option key={tr.id} value={tr.id}>{tr.label}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#9AA3B8]">تأثير الألوان</span>
                      <select
                        value={selectedClip.colorEffect}
                        onChange={(e) => updateSelectedClip({ colorEffect: e.target.value as EditorColorEffect })}
                        className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-2.5 text-white"
                      >
                        {COLOR_EFFECTS.map((ef) => (
                          <option key={ef.id} value={ef.id}>{ef.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Brightness / Contrast / Saturation */}
                  <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#07080D] p-3">
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>السطوع (Brightness)</span>
                        <span className="tabular-nums text-white">{selectedClip.brightness.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={-0.35}
                        max={0.35}
                        step={0.02}
                        value={selectedClip.brightness}
                        onChange={(e) => updateSelectedClip({ brightness: Number(e.target.value) })}
                        className="w-full accent-[#3B82F6]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>التباين (Contrast)</span>
                        <span className="tabular-nums text-white">{selectedClip.contrast.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={0.6}
                        max={1.6}
                        step={0.05}
                        value={selectedClip.contrast}
                        onChange={(e) => updateSelectedClip({ contrast: Number(e.target.value) })}
                        className="w-full accent-[#3B82F6]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>تشبع الألوان (Saturation)</span>
                        <span className="tabular-nums text-white">{selectedClip.saturation.toFixed(2)}</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selectedClip.saturation}
                        onChange={(e) => updateSelectedClip({ saturation: Number(e.target.value) })}
                        className="w-full accent-[#7C3AED]"
                      />
                    </label>
                  </div>

                  {/* Quality & Stabilization */}
                  <div className="space-y-2">
                    <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.07] bg-[#07080D] px-3 py-2.5">
                      <span>تحسين الجودة (تقليل الضوضاء + حدة)</span>
                      <input
                        type="checkbox"
                        checked={selectedClip.enhanceQuality}
                        onChange={(e) => updateSelectedClip({ enhanceQuality: e.target.checked })}
                        className="accent-[#3B82F6]"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.07] bg-[#07080D] px-3 py-2.5">
                      <span>تثبيت اهتزاز الفيديو (vidstab 2-pass)</span>
                      <input
                        type="checkbox"
                        checked={selectedClip.stabilize}
                        onChange={(e) => updateSelectedClip({ stabilize: e.target.checked })}
                        className="accent-[#7C3AED]"
                      />
                    </label>
                  </div>
                </div>
              )
            )}

            {/* SUBTITLES TAB */}
            {tab === "subtitles" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={project.settings.subtitleLang}
                    onChange={(e) =>
                      commitProject((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, subtitleLang: e.target.value as EditorSubtitleLang },
                      }))
                    }
                    className="h-9 rounded-lg border border-white/[0.09] bg-[#07080D] px-2.5 text-white"
                  >
                    {SUBTITLE_LANGS.map((l) => (
                      <option key={l.id} value={l.id}>{l.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={generatingSubs || project.clips.length === 0}
                    onClick={handleGenerateSubtitles}
                    className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#7C3AED] px-3 font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-45"
                  >
                    {generatingSubs ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Captions className="h-3.5 w-3.5" />}
                    <span>توليد تلقائي AI</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={project.settings.subtitleStyle}
                    onChange={(e) =>
                      commitProject((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, subtitleStyle: e.target.value as EditorCaptionStyle },
                      }))
                    }
                    className="h-8 rounded-lg border border-white/[0.08] bg-[#07080D] px-2 text-[11px] text-white"
                  >
                    {CAPTION_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                  <select
                    value={project.settings.subtitleAnimation}
                    onChange={(e) =>
                      commitProject((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, subtitleAnimation: e.target.value as EditorCaptionAnimation },
                      }))
                    }
                    className="h-8 rounded-lg border border-white/[0.08] bg-[#07080D] px-2 text-[11px] text-white"
                  >
                    {CAPTION_ANIMS.map((a) => (
                      <option key={a.id} value={a.id}>{a.label}</option>
                    ))}
                  </select>
                  <select
                    value={project.settings.subtitlePosition}
                    onChange={(e) =>
                      commitProject((prev) => ({
                        ...prev,
                        settings: { ...prev.settings, subtitlePosition: e.target.value as EditorPosition },
                      }))
                    }
                    className="h-8 rounded-lg border border-white/[0.08] bg-[#07080D] px-2 text-[11px] text-white"
                  >
                    <option value="bottom">أسفل</option>
                    <option value="center">وسط</option>
                    <option value="top">أعلى</option>
                  </select>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#9AA3B8]">الجمل ({project.subtitles.length})</span>
                  <button
                    type="button"
                    onClick={addSubtitleCue}
                    className="flex items-center gap-1 text-[#60A5FA] hover:text-white"
                  >
                    <Plus className="h-3 w-3" />
                    <span>إضافة جملة</span>
                  </button>
                </div>

                {project.subtitles.length === 0 ? (
                  <p className="py-6 text-center text-[#68738A]">
                    اضغط «توليد تلقائي AI» لاستخراج الترجمة من الصوت بالدارجة أو العربية أو الفرنسية أو الإنجليزية.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {project.subtitles.map((cue) => (
                      <div key={cue.id} className="space-y-1.5 rounded-lg border border-white/[0.07] bg-[#07080D] p-2.5">
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#7E89A1] tabular-nums">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              step={0.1}
                              value={cue.start}
                              onChange={(e) =>
                                commitProject((prev) => ({
                                  ...prev,
                                  subtitles: prev.subtitles.map((s) =>
                                    s.id === cue.id ? { ...s, start: Number(e.target.value) } : s
                                  ),
                                }))
                              }
                              className="w-14 rounded bg-[#0B0E17] px-1.5 py-0.5 text-white"
                            />
                            <span>→</span>
                            <input
                              type="number"
                              step={0.1}
                              value={cue.end}
                              onChange={(e) =>
                                commitProject((prev) => ({
                                  ...prev,
                                  subtitles: prev.subtitles.map((s) =>
                                    s.id === cue.id ? { ...s, end: Number(e.target.value) } : s
                                  ),
                                }))
                              }
                              className="w-14 rounded bg-[#0B0E17] px-1.5 py-0.5 text-white"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              commitProject((prev) => ({
                                ...prev,
                                subtitles: prev.subtitles.filter((s) => s.id !== cue.id),
                              }))
                            }
                            className="text-[#7E89A1] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={cue.text}
                          onChange={(e) =>
                            commitProject((prev) => ({
                              ...prev,
                              subtitles: prev.subtitles.map((s) =>
                                s.id === cue.id ? { ...s, text: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full rounded bg-[#0B0E17] px-2 py-1 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TITLES TAB */}
            {tab === "titles" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={addTitleOverlay}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A223B] font-medium text-white hover:bg-[#2563EB]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>إضافة عنوان أو نص متحرك</span>
                </button>

                {project.titles.length === 0 ? (
                  <p className="py-6 text-center text-[#68738A]">
                    أضف عناوين افتتاحية أو نصوصاً متحركة تظهر في الفيديو النهائي.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {project.titles.map((t) => (
                      <div key={t.id} className="space-y-2 rounded-xl border border-white/[0.07] bg-[#07080D] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[#7E89A1] tabular-nums">
                            {t.start}s – {t.end}s
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              commitProject((prev) => ({
                                ...prev,
                                titles: prev.titles.filter((x) => x.id !== t.id),
                              }))
                            }
                            className="text-[#7E89A1] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={t.text}
                          onChange={(e) =>
                            commitProject((prev) => ({
                              ...prev,
                              titles: prev.titles.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)),
                            }))
                          }
                          placeholder="العنوان الرئيسي"
                          className="h-8 w-full rounded bg-[#0B0E17] px-2.5 text-white"
                        />
                        <input
                          type="text"
                          value={t.subtitle ?? ""}
                          onChange={(e) =>
                            commitProject((prev) => ({
                              ...prev,
                              titles: prev.titles.map((x) => (x.id === t.id ? { ...x, subtitle: e.target.value } : x)),
                            }))
                          }
                          placeholder="عنوان فرعي اختياري"
                          className="h-8 w-full rounded bg-[#0B0E17] px-2.5 text-[#CBD5E1]"
                        />
                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            value={t.position}
                            onChange={(e) =>
                              commitProject((prev) => ({
                                ...prev,
                                titles: prev.titles.map((x) =>
                                  x.id === t.id ? { ...x, position: e.target.value as EditorPosition } : x
                                ),
                              }))
                            }
                            className="h-7 rounded bg-[#0B0E17] px-1.5 text-[10px] text-white"
                          >
                            <option value="top">أعلى</option>
                            <option value="center">وسط</option>
                            <option value="bottom">أسفل</option>
                          </select>
                          <select
                            value={t.animation}
                            onChange={(e) =>
                              commitProject((prev) => ({
                                ...prev,
                                titles: prev.titles.map((x) =>
                                  x.id === t.id ? { ...x, animation: e.target.value as EditorCaptionAnimation } : x
                                ),
                              }))
                            }
                            className="h-7 rounded bg-[#0B0E17] px-1.5 text-[10px] text-white"
                          >
                            {CAPTION_ANIMS.map((a) => (
                              <option key={a.id} value={a.id}>{a.label}</option>
                            ))}
                          </select>
                          <input
                            type="color"
                            value={t.color}
                            onChange={(e) =>
                              commitProject((prev) => ({
                                ...prev,
                                titles: prev.titles.map((x) => (x.id === t.id ? { ...x, color: e.target.value } : x)),
                              }))
                            }
                            className="h-7 w-full cursor-pointer rounded bg-[#0B0E17]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="number"
                            step={0.1}
                            value={t.start}
                            onChange={(e) =>
                              commitProject((prev) => ({
                                ...prev,
                                titles: prev.titles.map((x) => (x.id === t.id ? { ...x, start: Number(e.target.value) } : x)),
                              }))
                            }
                            className="h-7 rounded bg-[#0B0E17] px-2 text-[10px] text-white tabular-nums"
                          />
                          <input
                            type="number"
                            step={0.1}
                            value={t.end}
                            onChange={(e) =>
                              commitProject((prev) => ({
                                ...prev,
                                titles: prev.titles.map((x) => (x.id === t.id ? { ...x, end: Number(e.target.value) } : x)),
                              }))
                            }
                            className="h-7 rounded bg-[#0B0E17] px-2 text-[10px] text-white tabular-nums"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* AUDIO & MUSIC TAB */}
            {tab === "audio" && (
              <div className="space-y-3">
                <div className="space-y-2">
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.07] bg-[#07080D] px-3 py-2.5">
                    <span>موازنة مستوى الصوت (Loudnorm)</span>
                    <input
                      type="checkbox"
                      checked={project.settings.normalizeAudio}
                      onChange={(e) =>
                        commitProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, normalizeAudio: e.target.checked },
                        }))
                      }
                      className="accent-[#3B82F6]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/[0.07] bg-[#07080D] px-3 py-2.5">
                    <span>عزل الضجيج عن الصوت (Denoise)</span>
                    <input
                      type="checkbox"
                      checked={project.settings.denoiseAudio}
                      onChange={(e) =>
                        commitProject((prev) => ({
                          ...prev,
                          settings: { ...prev.settings, denoiseAudio: e.target.checked },
                        }))
                      }
                      className="accent-[#3B82F6]"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="font-semibold text-white">الموسيقى الخلفية</span>
                  <button
                    type="button"
                    disabled={uploadingMusic}
                    onClick={() => musicUploadRef.current?.click()}
                    className="flex items-center gap-1 text-[#60A5FA] hover:text-white"
                  >
                    {uploadingMusic ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                    <span>رفع موسيقى</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    commitProject((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, musicTrackId: null },
                    }))
                  }
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-start ${
                    !project.settings.musicTrackId
                      ? "border-[#3B82F6] bg-[#11172A] text-white"
                      : "border-white/[0.07] bg-[#07080D] text-[#9AA3B8]"
                  }`}
                >
                  <span>بدون موسيقى خلفية</span>
                </button>

                <div className="space-y-1.5">
                  {music.map((tr) => {
                    const selected = project.settings.musicTrackId === tr.id;
                    return (
                      <div
                        key={tr.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                          selected
                            ? "border-[#7C3AED] bg-[#17122B] text-white"
                            : "border-white/[0.07] bg-[#07080D] text-[#CBD5E1]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleMusicPreview(tr.id)}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.08] hover:bg-[#3B82F6]"
                          aria-label="Preview track"
                        >
                          {previewMusicId === tr.id ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitProject((prev) => ({
                              ...prev,
                              settings: { ...prev.settings, musicTrackId: tr.id },
                            }))
                          }
                          className="min-w-0 flex-1 text-start"
                        >
                          <p className="truncate font-medium">{tr.name}</p>
                          <p className="text-[10px] text-[#7E89A1]">{tr.mood} · {tr.duration}s</p>
                        </button>
                        {tr.source === "upload" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await api.deleteEditorMusic(tr.id);
                              setMusic(res.music);
                              setProject(res.project);
                            }}
                            className="text-[#7E89A1] hover:text-[#F87171]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {project.settings.musicTrackId && (
                  <div className="space-y-2 rounded-xl border border-white/[0.06] bg-[#07080D] p-3">
                    <label className="block space-y-1">
                      <span className="flex justify-between text-[#9AA3B8]">
                        <span>مستوى صوت الموسيقى</span>
                        <span className="tabular-nums text-white">{Math.round(project.settings.musicVolume * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.02}
                        value={project.settings.musicVolume}
                        onChange={(e) =>
                          commitProject((prev) => ({
                            ...prev,
                            settings: { ...prev.settings, musicVolume: Number(e.target.value) },
                          }))
                        }
                        className="w-full accent-[#7C3AED]"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between">
                      <span>خفض الموسيقى تلقائياً أثناء الكلام</span>
                      <input
                        type="checkbox"
                        checked={project.settings.musicDucking}
                        onChange={(e) =>
                          commitProject((prev) => ({
                            ...prev,
                            settings: { ...prev.settings, musicDucking: e.target.checked },
                          }))
                        }
                        className="accent-[#7C3AED]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Track Interactive Timeline */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B0E17]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white">الجدول الزمني (Timeline)</span>
            <button
              type="button"
              disabled={!activeEntry}
              onClick={splitAtPlayhead}
              className="flex h-7 items-center gap-1 rounded-md border border-white/[0.09] px-2.5 text-[11px] text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white disabled:opacity-40"
            >
              <Scissors className="h-3 w-3" />
              <span>تقسيم</span>
            </button>
            <button
              type="button"
              disabled={removingSilence || project.clips.length === 0}
              onClick={handleRemoveSilence}
              className="flex h-7 items-center gap-1 rounded-md border border-white/[0.09] px-2.5 text-[11px] text-[#C4B5FD] hover:border-[#7C3AED]/60 hover:text-white disabled:opacity-40"
            >
              <span>حذف الصمت</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="text-[11px] text-[#7E89A1] tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto px-4 py-3" dir="ltr">
          <div style={{ width: `${Math.max(100, zoom * 100)}%` }} className="relative min-w-[640px] space-y-2">
            {/* Scrubber Ruler */}
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekTimeline(ratio * timelineTotal);
              }}
              className="relative flex h-6 cursor-pointer items-center justify-between border-b border-white/[0.07] text-[10px] text-[#68738A] tabular-nums"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((r) => (
                <span key={r}>{fmtTime(r * timelineTotal)}</span>
              ))}
            </div>

            {/* Playhead line */}
            {timelineLayout.totalDuration > 0 && (
              <div
                style={{ left: `${(playhead / timelineTotal) * 100}%` }}
                className="pointer-events-none absolute bottom-0 top-0 z-20 w-[2px] bg-[#60A5FA]"
              >
                <div className="h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#60A5FA]" />
              </div>
            )}

            {/* Video Lane */}
            <div className="relative flex h-14 items-center overflow-hidden rounded-lg bg-[#07080D]">
              {timelineLayout.entries.length === 0 ? (
                <span className="px-4 text-[11px] text-[#68738A]">مسار الفيديو — اسحب أو ارفع مقاطع هنا</span>
              ) : (
                timelineLayout.entries.map(({ clip, index, dur }) => {
                  const a = assetMap.get(clip.mediaId);
                  const isSel = selectedClip?.id === clip.id;
                  const pct = Math.max(6, (dur / timelineTotal) * 100);
                  return (
                    <div
                      key={clip.id}
                      onClick={() => {
                        setSelectedClipId(clip.id);
                        setTab("clip");
                      }}
                      style={{ width: `${pct}%` }}
                      className={`group relative flex h-full shrink-0 cursor-pointer items-center overflow-hidden border-r border-black/80 px-2 transition-colors ${
                        isSel
                          ? "bg-[#1A2954] ring-1 ring-inset ring-[#3B82F6]"
                          : "bg-[#13192B] hover:bg-[#19223B]"
                      }`}
                    >
                      {a?.thumbnailFile && (
                        <img
                          src={`/api/editor/thumbs/${a.thumbnailFile}`}
                          alt=""
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
                        />
                      )}
                      <div className="relative z-10 flex w-full items-center justify-between gap-1 text-[10px]">
                        <span className="truncate font-semibold text-white">
                          {clip.label} ({dur.toFixed(1)}s)
                        </span>
                        <div className="hidden items-center gap-0.5 group-hover:flex">
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveClip(clip.id, -1);
                              }}
                              className="rounded bg-black/70 p-0.5 text-white hover:bg-[#2563EB]"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                          )}
                          {index < timelineLayout.entries.length - 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveClip(clip.id, 1);
                              }}
                              className="rounded bg-black/70 p-0.5 text-white hover:bg-[#2563EB]"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteClip(clip.id);
                            }}
                            className="rounded bg-black/70 p-0.5 text-[#FCA5A5] hover:bg-[#DC2626] hover:text-white"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Audio Waveform + Silence Markers */}
            <div className="relative flex h-9 items-center overflow-hidden rounded-lg bg-[#07080D]">
              {timelineLayout.entries.length === 0 ? (
                <span className="px-4 text-[10px] text-[#68738A]">مسار الصوت والموجة</span>
              ) : (
                timelineLayout.entries.map(({ clip, dur }) => {
                  const a = assetMap.get(clip.mediaId);
                  const pct = Math.max(6, (dur / timelineTotal) * 100);
                  const rawSpan = Math.max(0.1, (a?.duration ?? dur));
                  const bars = a?.waveform ?? [];
                  return (
                    <div
                      key={`aud_${clip.id}`}
                      style={{ width: `${pct}%` }}
                      className="relative flex h-full items-center gap-[1px] overflow-hidden border-r border-black/70 px-1"
                    >
                      {bars.map((amp, bi) => (
                        <div
                          key={bi}
                          style={{ height: `${Math.round(amp * 82)}%` }}
                          className="flex-1 rounded-[1px] bg-[#3B82F6]/55"
                        />
                      ))}
                      {(a?.silences ?? [])
                        .filter((s) => s.end > clip.trimStart && s.start < clip.trimEnd)
                        .map((s, si) => {
                          const leftPct = ((Math.max(s.start, clip.trimStart) - clip.trimStart) / Math.max(0.1, clip.trimEnd - clip.trimStart)) * 100;
                          const wPct = ((Math.min(s.end, clip.trimEnd) - Math.max(s.start, clip.trimStart)) / Math.max(0.1, clip.trimEnd - clip.trimStart)) * 100;
                          if (rawSpan <= 0 || wPct <= 0) return null;
                          return (
                            <div
                              key={si}
                              style={{ left: `${leftPct}%`, width: `${wPct}%` }}
                              title="فترة صمت مكتشفة"
                              className="pointer-events-none absolute inset-y-0 bg-[#EF4444]/30"
                            />
                          );
                        })}
                    </div>
                  );
                })
              )}
            </div>

            {/* Subtitles Track */}
            {project.subtitles.length > 0 && (
              <div className="relative h-7 rounded-lg bg-[#07080D]">
                {project.subtitles.map((cue) => {
                  const left = (cue.start / timelineTotal) * 100;
                  const width = Math.max(2, ((cue.end - cue.start) / timelineTotal) * 100);
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => {
                        seekTimeline(cue.start);
                        setTab("subtitles");
                      }}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className="absolute inset-y-1 truncate rounded bg-[#7C3AED]/70 px-1.5 text-[10px] text-white hover:bg-[#7C3AED]"
                    >
                      {cue.text}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Titles Track */}
            {project.titles.length > 0 && (
              <div className="relative h-6 rounded-lg bg-[#07080D]">
                {project.titles.map((t) => {
                  const left = (t.start / timelineTotal) * 100;
                  const width = Math.max(3, ((t.end - t.start) / timelineTotal) * 100);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        seekTimeline(t.start);
                        setTab("titles");
                      }}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className="absolute inset-y-0.5 truncate rounded bg-[#0EA5E9]/70 px-1.5 text-[10px] text-white"
                    >
                      {t.text}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Background Music Ribbon */}
            {activeMusicTrack && (
              <div className="flex h-6 items-center justify-between rounded-lg bg-[#1E1B4B]/70 px-3 text-[10px] text-[#C4B5FD]">
                <span className="flex items-center gap-1.5">
                  <Music className="h-3 w-3" />
                  <span>{activeMusicTrack.name}</span>
                </span>
                <span className="tabular-nums">{Math.round(project.settings.musicVolume * 100)}%</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Export Queue & Completed HD Videos */}
      {exportsList.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-white">
            الفيديوهات المصدّرة بجودة HD ({exportsList.length})
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {exportsList.map((job) => (
              <div
                key={job.id}
                className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0E17] p-4"
              >
                {job.status === "completed" && job.fileName ? (
                  <div className="space-y-3">
                    <video
                      src={`/api/editor/exports/${job.id}/file`}
                      controls
                      playsInline
                      className="max-h-56 w-full rounded-lg bg-black object-contain"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#9AA3B8] tabular-nums">
                        {job.format} · {job.resolution} · {job.durationSeconds ?? 0}s · {fmtBytes(job.fileSizeBytes)}
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={`/api/editor/exports/${job.id}/file?download=1`}
                          download={job.fileName}
                          className="flex h-8 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>تحميل HD MP4</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await api.deleteEditorExport(job.id);
                            setExportsList(res.exports);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] text-[#8F9BB3] hover:text-[#F87171]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : job.status === "failed" ? (
                  <div className="flex items-start justify-between gap-2 text-xs text-[#FCA5A5]">
                    <div>
                      <p className="font-semibold">فشل التصدير</p>
                      <p className="mt-1 opacity-85">{job.errorMessage}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.deleteEditorExport(job.id);
                        setExportsList(res.exports);
                      }}
                      className="text-[#FCA5A5] hover:text-white"
                    >
                      حذف
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-white">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#60A5FA]" />
                        <span>{job.stage}</span>
                      </span>
                      <span className="font-semibold text-[#60A5FA] tabular-nums">{job.progress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#07080D]">
                      <div
                        style={{ width: `${job.progress}%` }}
                        className="h-full bg-gradient-to-r from-[#2563EB] to-[#7C3AED] transition-all"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
