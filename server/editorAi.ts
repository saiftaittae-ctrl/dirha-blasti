import fs from "fs";
import path from "path";
import type {
  EditorAiPlan,
  EditorColorEffect,
  EditorFitMode,
  EditorMediaAsset,
  EditorMusicTrack,
  EditorProject,
  EditorSubtitleLang,
  EditorTargetFormat,
  EditorTransitionType,
  SubtitleCue,
  TimelineClip,
  TitleOverlay,
} from "../shared/types.ts";
import { AGENT_MODEL, ai, hasApiKey } from "./ai.ts";
import {
  extractAudioClipForAi,
  extractKeyframesForAi,
} from "./editorEngine.ts";
import {
  EDITOR_JOBS_DIR,
  EDITOR_MEDIA_DIR,
  ensureEditorDirs,
  makeId,
  safeResolveInside,
} from "./store.ts";

const LANG_NAMES: Record<EditorSubtitleLang, string> = {
  ar: "Modern Standard Arabic (العربية الفصحى)",
  ary: "Moroccan Darija written clearly in Arabic script (الدارجة المغربية)",
  fr: "French (Français)",
  en: "English",
};

function sanitizeJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (fenced ? fenced[1] : trimmed).trim();
}

export function sliceClipRemovingSilences(
  clip: TimelineClip,
  asset: EditorMediaAsset,
  paddingSec = 0.14
): TimelineClip[] {
  if (!asset.silences || asset.silences.length === 0) return [clip];

  const relevant = asset.silences
    .filter((s) => s.end > clip.trimStart + 0.1 && s.start < clip.trimEnd - 0.1)
    .map((s) => ({
      start: Math.max(clip.trimStart, s.start + paddingSec),
      end: Math.min(clip.trimEnd, s.end - paddingSec),
    }))
    .filter((s) => s.end - s.start >= 0.35)
    .sort((a, b) => a.start - b.start);

  if (relevant.length === 0) return [clip];

  const result: TimelineClip[] = [];
  let cursor = clip.trimStart;
  for (const sil of relevant) {
    if (sil.start - cursor >= 0.35) {
      result.push({
        ...clip,
        id: result.length === 0 ? clip.id : makeId("clp"),
        trimStart: Math.round(cursor * 100) / 100,
        trimEnd: Math.round(sil.start * 100) / 100,
      });
    }
    cursor = Math.max(cursor, sil.end);
  }
  if (clip.trimEnd - cursor >= 0.35) {
    result.push({
      ...clip,
      id: result.length === 0 ? clip.id : makeId("clp"),
      trimStart: Math.round(cursor * 100) / 100,
      trimEnd: Math.round(clip.trimEnd * 100) / 100,
    });
  }

  return result.length > 0 ? result : [clip];
}

export async function generateAutoSubtitles(params: {
  asset: EditorMediaAsset;
  language: EditorSubtitleLang;
  timeOffsetSec?: number;
  trimStart?: number;
  trimEnd?: number;
  speed?: number;
}): Promise<SubtitleCue[]> {
  if (!hasApiKey()) {
    throw new Error("مفتاح GEMINI_API_KEY غير مهيأ على الخادم.");
  }
  if (!params.asset.hasAudio) {
    throw new Error("هذا الفيديو لا يحتوي على مسار صوتي لاستخراج الترجمات منه.");
  }

  ensureEditorDirs();
  const videoPath = safeResolveInside(EDITOR_MEDIA_DIR, params.asset.fileName);
  if (!fs.existsSync(videoPath)) {
    throw new Error("ملف الفيديو غير موجود على الخادم.");
  }

  const workDir = path.join(EDITOR_JOBS_DIR, makeId("sub"));
  fs.mkdirSync(workDir, { recursive: true });
  const mp3Path = path.join(workDir, "audio.mp3");

  try {
    const ok = await extractAudioClipForAi(videoPath, mp3Path, 240);
    if (!ok) {
      throw new Error("تعذر استخراج الصوت من الفيديو لإنشاء الترجمات.");
    }
    const audioB64 = fs.readFileSync(mp3Path).toString("base64");
    const targetLang = LANG_NAMES[params.language];
    const duration = params.asset.duration;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = (await ai.interactions.create({
      model: AGENT_MODEL,
      input: [
        {
          type: "audio",
          mime_type: "audio/mp3",
          data: audioB64,
        },
        {
          type: "text",
          text: [
            `Listen carefully to this audio (duration ${duration.toFixed(1)}s) and generate accurate, well-timed subtitle cues in ${targetLang}.`,
            "If the audio is spoken in another language, translate accurately into the requested subtitle language.",
            "Keep each subtitle cue short (max 8–10 words), readable for short-form social video captions, with non-overlapping start and end timestamps in seconds.",
            "If there is no speech at all, return an empty array [].",
            "Return ONLY a JSON array of objects with { start: number, end: number, text: string }.",
          ].join("\n"),
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "array",
          items: {
            type: "object",
            properties: {
              start: { type: "number" },
              end: { type: "number" },
              text: { type: "string" },
            },
            required: ["start", "end", "text"],
          },
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    } as any)) as unknown as { output_text?: string };

    const rawText = sanitizeJsonText(interaction.output_text || "[]");
    const parsed = JSON.parse(rawText) as Array<{ start?: number; end?: number; text?: string }>;
    if (!Array.isArray(parsed)) return [];

    const trimStart = params.trimStart ?? 0;
    const trimEnd = params.trimEnd ?? duration;
    const speed = Math.max(0.25, Math.min(4, params.speed ?? 1));
    const offset = params.timeOffsetSec ?? 0;

    return parsed
      .map((item) => {
        const s = Number(item.start);
        const e = Number(item.end);
        const txt = String(item.text ?? "").trim();
        if (!Number.isFinite(s) || !Number.isFinite(e) || !txt || e <= s) return null;
        if (e <= trimStart || s >= trimEnd) return null;
        const localStart = (Math.max(s, trimStart) - trimStart) / speed + offset;
        const localEnd = (Math.min(e, trimEnd) - trimStart) / speed + offset;
        if (localEnd - localStart < 0.2) return null;
        return {
          id: makeId("cue"),
          start: Math.round(localStart * 100) / 100,
          end: Math.round(localEnd * 100) / 100,
          text: txt,
        };
      })
      .filter((x): x is SubtitleCue => x !== null)
      .slice(0, 120);
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  }
}

interface AiEditResponse {
  summary: string;
  planSteps: Array<{ label: string; detail: string }>;
  targetFormat?: EditorTargetFormat;
  fitMode?: EditorFitMode;
  removeSilence?: boolean;
  colorEffect?: EditorColorEffect;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  enhanceQuality?: boolean;
  stabilize?: boolean;
  normalizeAudio?: boolean;
  denoiseAudio?: boolean;
  transitionOut?: EditorTransitionType;
  speed?: number;
  musicTrackId?: string | null;
  musicVolume?: number;
  generateSubtitles?: boolean;
  subtitleLang?: EditorSubtitleLang;
  addTitle?: {
    text: string;
    subtitle?: string;
    position?: "top" | "center" | "bottom";
    duration?: number;
  } | null;
  trimStartSec?: number | null;
  trimEndSec?: number | null;
}

export async function analyzeAndPlanVideoEdit(params: {
  project: EditorProject;
  assets: EditorMediaAsset[];
  musicTracks: EditorMusicTrack[];
  instruction: string;
  uiLanguage: string;
}): Promise<{ plan: EditorAiPlan; nextProject: EditorProject; warning?: string }> {
  if (!hasApiKey()) {
    throw new Error("مفتاح GEMINI_API_KEY غير مهيأ على الخادم.");
  }

  const { project, assets, musicTracks, instruction, uiLanguage } = params;
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const primaryClip = project.clips.find((c) => assetMap.has(c.mediaId));
  if (!primaryClip) {
    throw new Error("يرجى رفع فيديو وإضافته إلى الجدول الزمني أولاً.");
  }
  const primaryAsset = assetMap.get(primaryClip.mediaId)!;

  ensureEditorDirs();
  const workDir = path.join(EDITOR_JOBS_DIR, makeId("aiedit"));
  fs.mkdirSync(workDir, { recursive: true });

  try {
    const videoPath = safeResolveInside(EDITOR_MEDIA_DIR, primaryAsset.fileName);
    const keyframes = await extractKeyframesForAi(videoPath, workDir, primaryAsset.duration, 4);

    let audioB64: string | null = null;
    if (primaryAsset.hasAudio) {
      const mp3Path = path.join(workDir, "audio.mp3");
      const ok = await extractAudioClipForAi(videoPath, mp3Path, 120);
      if (ok) {
        audioB64 = fs.readFileSync(mp3Path).toString("base64");
      }
    }

    const inputParts: Array<Record<string, unknown>> = [];
    for (const kf of keyframes) {
      inputParts.push({
        type: "image",
        mime_type: "image/jpeg",
        data: kf.dataBase64,
      });
    }
    if (audioB64) {
      inputParts.push({
        type: "audio",
        mime_type: "audio/mp3",
        data: audioB64,
      });
    }

    const musicCatalog = musicTracks
      .map((m) => `- ${m.id}: ${m.name} (${m.mood})`)
      .join("\n");

    const clipSummary = project.clips
      .map((c, idx) => {
        const a = assetMap.get(c.mediaId);
        return `Clip ${idx + 1}: "${c.label}" | sourceDuration=${a?.duration ?? 0}s | trim=${c.trimStart}..${c.trimEnd}s | ${a?.width ?? 0}x${a?.height ?? 0} | hasAudio=${a?.hasAudio ?? false} | detectedSilences=${a?.silences.length ?? 0}`;
      })
      .join("\n");

    const promptText = [
      "You are the AI Senior Video Editor inside DIRHA BLASTI – ديرها بلاصتي.",
      `User instruction (UI lang=${uiLanguage}): "${instruction}"`,
      "Analyze the provided keyframes, audio (if any), and video technical info below, then create a concrete, realistic professional editing plan using ONLY the supported parameters.",
      "Reply in the SAME language/dialect as the user instruction (Arabic, Moroccan Darija, French, or English) for `summary` and `planSteps`.",
      "",
      "Current timeline clips:",
      clipSummary,
      "",
      `Primary clip detected silences: ${JSON.stringify(primaryAsset.silences.slice(0, 20))}`,
      "",
      "Available royalty-free music tracks:",
      musicCatalog || "(none)",
      "",
      "Valid enums:",
      "- targetFormat: original | youtube | tiktok | reels | shorts | square",
      "- fitMode: crop | blur",
      "- colorEffect: none | cinematic | vivid | warm | cool | vintage | bw | vignette | sharpen",
      "- transitionOut: none | fade | dissolve | wipeleft | wiperight | slideleft | slideright | circleopen | smoothleft | zoomin",
      "- subtitleLang: ar | ary | fr | en",
      "- speed: 0.5 to 2.0 (keep 1.0 unless user asks slow motion or faster pacing)",
      "- musicVolume: 0.08 to 0.35 when voice exists, up to 0.55 if no speech",
      "If the user says something broad like \"عدّل ليا هاد الفيديو وخليه احترافي\" (make it professional), apply tasteful real improvements: colorEffect=\"cinematic\" or \"vivid\", enhanceQuality=true, normalizeAudio=true, removeSilence=true (if silences exist), smooth transitions, a subtle musicTrackId, a short opening title, and generateSubtitles=true (if the clip has speech!).",
      "Only trim start/end if clearly warranted by silence/dead frames. Leave trimStartSec/trimEndSec null if unsure.",
    ].join("\n");

    inputParts.push({ type: "text", text: promptText });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = (await ai.interactions.create({
      model: AGENT_MODEL,
      input: inputParts,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            summary: { type: "string" },
            planSteps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: { type: "string" },
                  detail: { type: "string" },
                },
                required: ["label", "detail"],
              },
            },
            targetFormat: { type: "string" },
            fitMode: { type: "string" },
            removeSilence: { type: "boolean" },
            colorEffect: { type: "string" },
            brightness: { type: "number" },
            contrast: { type: "number" },
            saturation: { type: "number" },
            enhanceQuality: { type: "boolean" },
            stabilize: { type: "boolean" },
            normalizeAudio: { type: "boolean" },
            denoiseAudio: { type: "boolean" },
            transitionOut: { type: "string" },
            speed: { type: "number" },
            musicTrackId: { type: "string" },
            musicVolume: { type: "number" },
            generateSubtitles: { type: "boolean" },
            subtitleLang: { type: "string" },
            addTitle: {
              type: "object",
              properties: {
                text: { type: "string" },
                subtitle: { type: "string" },
                position: { type: "string" },
                duration: { type: "number" },
              },
            },
            trimStartSec: { type: "number" },
            trimEndSec: { type: "number" },
          },
          required: ["summary", "planSteps"],
        },
      },
      generation_config: { thinking_level: "low" },
      store: false,
    } as any)) as unknown as { output_text?: string };

    const raw = sanitizeJsonText(interaction.output_text || "{}");
    const parsed = JSON.parse(raw) as AiEditResponse;

    const validFormats: EditorTargetFormat[] = ["original", "youtube", "tiktok", "reels", "shorts", "square"];
    const validEffects: EditorColorEffect[] = ["none", "cinematic", "vivid", "warm", "cool", "vintage", "bw", "vignette", "sharpen"];
    const validTransitions: EditorTransitionType[] = [
      "none", "fade", "dissolve", "wipeleft", "wiperight", "slideleft", "slideright", "circleopen", "smoothleft", "zoomin",
    ];
    const validLangs: EditorSubtitleLang[] = ["ar", "ary", "fr", "en"];

    const nextSettings = { ...project.settings };
    if (parsed.targetFormat && validFormats.includes(parsed.targetFormat)) {
      nextSettings.targetFormat = parsed.targetFormat;
    }
    if (parsed.fitMode === "crop" || parsed.fitMode === "blur") {
      nextSettings.fitMode = parsed.fitMode;
    }
    if (typeof parsed.normalizeAudio === "boolean") {
      nextSettings.normalizeAudio = parsed.normalizeAudio;
    }
    if (typeof parsed.denoiseAudio === "boolean") {
      nextSettings.denoiseAudio = parsed.denoiseAudio;
    }
    if (parsed.subtitleLang && validLangs.includes(parsed.subtitleLang)) {
      nextSettings.subtitleLang = parsed.subtitleLang;
    }
    if (parsed.musicTrackId && musicTracks.some((m) => m.id === parsed.musicTrackId)) {
      nextSettings.musicTrackId = parsed.musicTrackId;
      nextSettings.musicVolume = Math.max(0.08, Math.min(0.6, Number(parsed.musicVolume ?? 0.22)));
      nextSettings.musicDucking = primaryAsset.hasAudio;
      nextSettings.musicFadeOut = true;
    }

    let nextClips: TimelineClip[] = project.clips.map((c, idx) => {
      const a = assetMap.get(c.mediaId);
      const updated: TimelineClip = { ...c };
      if (parsed.colorEffect && validEffects.includes(parsed.colorEffect)) {
        updated.colorEffect = parsed.colorEffect;
      }
      if (typeof parsed.brightness === "number" && Number.isFinite(parsed.brightness)) {
        updated.brightness = Math.max(-0.3, Math.min(0.3, parsed.brightness));
      }
      if (typeof parsed.contrast === "number" && Number.isFinite(parsed.contrast)) {
        updated.contrast = Math.max(0.7, Math.min(1.5, parsed.contrast));
      }
      if (typeof parsed.saturation === "number" && Number.isFinite(parsed.saturation)) {
        updated.saturation = Math.max(0.4, Math.min(1.6, parsed.saturation));
      }
      if (typeof parsed.enhanceQuality === "boolean") {
        updated.enhanceQuality = parsed.enhanceQuality;
      }
      if (typeof parsed.stabilize === "boolean") {
        updated.stabilize = parsed.stabilize;
      }
      if (parsed.transitionOut && validTransitions.includes(parsed.transitionOut)) {
        updated.transitionOut = parsed.transitionOut;
      }
      if (typeof parsed.speed === "number" && Number.isFinite(parsed.speed)) {
        updated.speed = Math.max(0.5, Math.min(2.0, Math.round(parsed.speed * 100) / 100));
      }
      if (idx === 0 && a) {
        if (typeof parsed.trimStartSec === "number" && parsed.trimStartSec > 0 && parsed.trimStartSec < a.duration * 0.4) {
          updated.trimStart = Math.round(parsed.trimStartSec * 100) / 100;
        }
        if (
          typeof parsed.trimEndSec === "number" &&
          parsed.trimEndSec > updated.trimStart + 1 &&
          parsed.trimEndSec <= a.duration
        ) {
          updated.trimEnd = Math.round(parsed.trimEndSec * 100) / 100;
        }
      }
      return updated;
    });

    if (parsed.removeSilence) {
      const sliced: TimelineClip[] = [];
      for (const c of nextClips) {
        const a = assetMap.get(c.mediaId);
        if (a && a.hasAudio && a.silences.length > 0) {
          sliced.push(...sliceClipRemovingSilences(c, a, 0.14));
        } else {
          sliced.push(c);
        }
      }
      nextClips = sliced;
    }

    const nextTitles: TitleOverlay[] = [...project.titles];
    if (parsed.addTitle?.text && parsed.addTitle.text.trim()) {
      const pos =
        parsed.addTitle.position === "top" ||
        parsed.addTitle.position === "center" ||
        parsed.addTitle.position === "bottom"
          ? parsed.addTitle.position
          : "top";
      nextTitles.push({
        id: makeId("ttl"),
        start: 0.2,
        end: Math.max(2.0, Math.min(6.0, Number(parsed.addTitle.duration) || 3.2)),
        text: parsed.addTitle.text.trim().slice(0, 60),
        subtitle: parsed.addTitle.subtitle?.trim().slice(0, 80) || undefined,
        position: pos,
        style: "bold_box",
        animation: "slide_up",
        color: "#FFFFFF",
        fontSize: 56,
      });
    }

    let nextSubtitles = [...project.subtitles];
    let warning: string | undefined;
    if (parsed.generateSubtitles && primaryAsset.hasAudio) {
      try {
        const subLang = validLangs.includes(parsed.subtitleLang as EditorSubtitleLang)
          ? (parsed.subtitleLang as EditorSubtitleLang)
          : nextSettings.subtitleLang;
        const generated = await generateAutoSubtitles({
          asset: primaryAsset,
          language: subLang,
          trimStart: primaryClip.trimStart,
          trimEnd: primaryClip.trimEnd,
          speed: parsed.speed ?? primaryClip.speed,
        });
        if (generated.length > 0) {
          nextSubtitles = generated;
        }
      } catch (err) {
        warning = err instanceof Error ? err.message : "تعذر توليد الترجمات تلقائياً.";
      }
    }

    const nextProject: EditorProject = {
      clips: nextClips,
      subtitles: nextSubtitles,
      titles: nextTitles,
      settings: nextSettings,
      updatedAt: new Date().toISOString(),
    };

    const plan: EditorAiPlan = {
      summary: parsed.summary || "تم تحليل الفيديو وتطبيق خطة المونتاج المقترحة.",
      instruction,
      steps: (parsed.planSteps ?? []).map((s) => ({
        id: makeId("step"),
        label: s.label,
        detail: s.detail,
        applied: true,
      })),
      createdAt: new Date().toISOString(),
    };

    return { plan, nextProject, warning };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  }
}
