import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { promisify } from "util";
import type { ImagePreset, Language } from "../shared/types.ts";
import {
  AGENT_MODEL,
  ai,
  audioAi,
  hasApiKey,
  IMAGE_MODEL,
  TRANSCRIBE_MODEL,
  TTS_MODEL,
} from "./ai.ts";

const execFileAsync = promisify(execFile);

const ALLOWED_ASPECT_RATIOS = new Set([
  "1:1",
  "2:3",
  "3:2",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "9:16",
  "16:9",
]);

const STYLE_DESC: Record<string, string> = {
  photorealistic: "photorealistic photography, natural dramatic lighting, crisp focus, high detail",
  cinematic: "cinematic film aesthetic, moody blue-violet atmosphere, anamorphic depth, dramatic lighting",
  logo_minimal: "clean modern minimalist vector brand logo, balanced geometric icon, crisp solid background",
  anime: "high-quality Japanese anime illustration, vibrant cel shading, clean line art, dynamic framing",
  "3d": "stylized 3D studio render, physically based lighting, sleek modern materials, sharp silhouette",
  poster: "bold graphic poster composition, high-contrast editorial layout, dramatic central subject",
  cartoon: "charming modern cartoon illustration, vibrant harmonious palette, clean rounded shapes",
  digital_art: "polished digital concept art, expressive brushstrokes, rich color depth, balanced lighting",
};

const PRESET_INSTRUCTIONS: Record<ImagePreset, string> = {
  free: "",
  logo: "Design a crisp, professional, scalable brand logo emblem centered on a clean solid background with no messy clutter.",
  avatar: "Create a striking centered profile portrait avatar with flattering studio rim lighting and clean depth separation.",
  poster: "Design a dramatic vertical/editorial poster composition with strong focal hierarchy and clean negative space for titles.",
  thumbnail: "Design a high-contrast, eye-catching YouTube/gaming video thumbnail with vivid focal subject and clean readable space.",
  remove_bg: "Isolate the main foreground subject cleanly and replace the entire background with a pure flat neutral white background with crisp edges.",
  upscale: "Enhance sharpness, clarity, micro-textures, lighting balance, and detail fidelity while faithfully preserving the exact subject and composition.",
  edit: "Apply the requested edit seamlessly while preserving natural lighting, perspective, and unchanged elements of the original image.",
};

export async function generateOrEditImage(params: {
  prompt: string;
  preset: ImagePreset;
  style: string;
  aspectRatio: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; aspectRatio: string }> {
  if (!hasApiKey()) {
    throw new Error("مفتاح GEMINI_API_KEY غير مهيأ على الخادم (Settings > Secrets).");
  }

  const aspectRatio = ALLOWED_ASPECT_RATIOS.has(params.aspectRatio)
    ? params.aspectRatio
    : "1:1";
  const styleText = STYLE_DESC[params.style] ?? STYLE_DESC.digital_art;
  const presetText = PRESET_INSTRUCTIONS[params.preset] ?? "";

  const composedPrompt = [
    params.prompt.trim(),
    presetText,
    params.preset !== "remove_bg" && params.preset !== "upscale" ? `Style: ${styleText}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const hasSourceImage = Boolean(params.imageDataBase64 && params.imageMimeType);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const input: any = hasSourceImage
    ? [
        {
          type: "image",
          data: params.imageDataBase64,
          mime_type: params.imageMimeType,
        },
        {
          type: "text",
          text: composedPrompt || presetText || "Enhance this image.",
        },
      ]
    : composedPrompt;

  const interaction = (await ai.interactions.create({
    model: IMAGE_MODEL,
    input,
    response_format: {
      type: "image",
      aspect_ratio: aspectRatio,
    },
    store: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any)) as unknown as {
    output_image?: { data?: string; mime_type?: string };
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };

  let imgData = interaction.output_image?.data;
  let mimeType = interaction.output_image?.mime_type || "image/png";

  if (!imgData && Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (step.type === "model_output") {
        for (const block of step.content ?? []) {
          if (block.type === "image" && block.data) {
            imgData = block.data;
            mimeType = block.mime_type || "image/png";
            break;
          }
        }
      }
      if (imgData) break;
    }
  }

  if (!imgData) {
    throw new Error("لم يُرجع نموذج الصور أي نتيجة صالحة. جرّب تعديل الوصف أو اختيار أسلوب آخر.");
  }

  return {
    buffer: Buffer.from(imgData, "base64"),
    mimeType,
    aspectRatio,
  };
}

export class VoiceApiError extends Error {
  statusCode: number;
  code: "rate_limited" | "quota_exhausted" | "not_configured" | "paid_confirmation_required" | "provider_error";
  retryAfterSeconds?: number;
  retryAtIso?: string;
  providerId?: import("../shared/types.ts").VoiceProviderId;

  constructor(params: {
    message: string;
    statusCode: number;
    code: VoiceApiError["code"];
    retryAfterSeconds?: number;
    retryAtIso?: string;
    providerId?: import("../shared/types.ts").VoiceProviderId;
  }) {
    super(params.message);
    this.name = "VoiceApiError";
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.retryAfterSeconds = params.retryAfterSeconds;
    this.retryAtIso = params.retryAtIso;
    this.providerId = params.providerId;
  }
}

export const AUTHORIZED_VOICES = [
  { id: "Kore", labelAr: "كوري — أنثوي واضح وهادئ", tone: "Clear & warm" },
  { id: "Puck", labelAr: "باك — رجالي شبابي وحماسي", tone: "Energetic & friendly" },
  { id: "Charon", labelAr: "شارون — رجالي عميق وسردي", tone: "Deep documentary" },
  { id: "Zephyr", labelAr: "زيفير — أنثوي ناعم وإعلامي", tone: "Smooth & bright" },
  { id: "Fenrir", labelAr: "فنرير — رجالي قوي وإعلاني", tone: "Bold promo voice" },
] as const;

export const ELEVENLABS_VOICES = [
  { id: "21m00Tcm4TlvDq8ikWAM", labelAr: "Rachel — دافئ وطبيعي", tone: "Warm narrator" },
  { id: "pNInz6obpgDQGcFmaJgB", labelAr: "Adam — رجالي عميق", tone: "Deep voice" },
  { id: "EXAVITQu4vr4xnSDxMaL", labelAr: "Bella — ناعم وواضح", tone: "Soft & clear" },
  { id: "ErXwobaYiN019PkySvjV", labelAr: "Antoni — متوازن واحترافي", tone: "Balanced" },
] as const;

export const OPENAI_VOICES = [
  { id: "alloy", labelAr: "Alloy — متوازن وواضح", tone: "Balanced" },
  { id: "nova", labelAr: "Nova — حيوي ومشرق", tone: "Bright" },
  { id: "echo", labelAr: "Echo — هادئ ومهني", tone: "Calm" },
  { id: "onyx", labelAr: "Onyx — عميق وإعلاني", tone: "Deep" },
  { id: "shimmer", labelAr: "Shimmer — لطيف وسلس", tone: "Warm" },
] as const;

export const HF_TTS_VOICES = [
  { id: "facebook/mms-tts-ara", labelAr: "MMS Arabic — نموذج عربي مفتوح", tone: "Arabic open model" },
  { id: "facebook/mms-tts-fra", labelAr: "MMS French — نموذج فرنسي مفتوح", tone: "French open model" },
  { id: "facebook/mms-tts-eng", labelAr: "MMS English — نموذج إنجليزي مفتوح", tone: "English open model" },
] as const;

type CooldownEntry = { untilMs: number; message: string; reason: "rate_limited" | "quota_exhausted" };
const providerCooldowns = new Map<string, CooldownEntry>();

function getCooldownRemaining(key: string): { remainingSec: number; retryAtIso: string; entry: CooldownEntry } | null {
  const entry = providerCooldowns.get(key);
  if (!entry) return null;
  const remainingMs = entry.untilMs - Date.now();
  if (remainingMs <= 0) {
    providerCooldowns.delete(key);
    return null;
  }
  const remainingSec = Math.max(1, Math.ceil(remainingMs / 1000));
  return { remainingSec, retryAtIso: new Date(entry.untilMs).toISOString(), entry };
}

function recordCooldown(key: string, retryAfterSeconds: number, message: string, reason: "rate_limited" | "quota_exhausted" = "rate_limited"): { retryAfterSeconds: number; retryAtIso: string } {
  const clamped = Math.max(5, Math.min(3600, Math.ceil(retryAfterSeconds)));
  const untilMs = Date.now() + clamped * 1000;
  providerCooldowns.set(key, { untilMs, message, reason });
  return { retryAfterSeconds: clamped, retryAtIso: new Date(untilMs).toISOString() };
}

function formatRetryArabic(seconds: number): string {
  if (seconds < 60) return `${seconds} ثانية`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins} دقيقة و ${secs} ثانية` : `${mins} دقيقة`;
}

export function parseRateLimitFromError(err: unknown, retryAfterHeader?: string | null): {
  isRateLimit: boolean;
  isQuotaExhausted: boolean;
  retryAfterSeconds: number;
  detail: string;
} {
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : JSON.stringify(err ?? "");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const status = (err as any)?.status ?? (err as any)?.statusCode ?? (err as any)?.response?.status;
  const lower = rawMsg.toLowerCase();

  const isRateLimit =
    status === 429 ||
    lower.includes("429") ||
    lower.includes("rate limit") ||
    lower.includes("rate_limit") ||
    lower.includes("too many requests") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota exceeded");

  const isQuotaExhausted =
    lower.includes("exceeded your current quota") ||
    lower.includes("insufficient_quota") ||
    lower.includes("billing") ||
    lower.includes("quota_exceeded") ||
    (isRateLimit && lower.includes("daily"));

  let retrySeconds = 60;
  if (retryAfterHeader) {
    const num = Number(retryAfterHeader);
    if (Number.isFinite(num) && num > 0) {
      retrySeconds = Math.ceil(num);
    } else {
      const dateMs = Date.parse(retryAfterHeader);
      if (Number.isFinite(dateMs) && dateMs > Date.now()) {
        retrySeconds = Math.ceil((dateMs - Date.now()) / 1000);
      }
    }
  } else {
    const matchSec =
      rawMsg.match(/retry\s+in\s+([\d.]+)\s*s/i) ||
      rawMsg.match(/retryDelay["']?\s*[:=]\s*["']?([\d.]+)\s*s/i) ||
      rawMsg.match(/retry\s+after\s+([\d.]+)\s*(?:sec|seconds|s)/i);
    const matchMin = rawMsg.match(/retry\s+in\s+([\d.]+)\s*m(?:in)?/i);
    if (matchSec) {
      const parsed = Number.parseFloat(matchSec[1]);
      if (Number.isFinite(parsed) && parsed > 0) retrySeconds = Math.ceil(parsed);
    } else if (matchMin) {
      const parsed = Number.parseFloat(matchMin[1]);
      if (Number.isFinite(parsed) && parsed > 0) retrySeconds = Math.ceil(parsed * 60);
    }
  }

  return { isRateLimit, isQuotaExhausted, retryAfterSeconds: Math.max(5, Math.min(3600, retrySeconds)), detail: rawMsg };
}

function throwIfCoolingDown(cooldownKey: string, providerName: string, providerId?: import("../shared/types.ts").VoiceProviderId): void {
  const active = getCooldownRemaining(cooldownKey);
  if (!active) return;
  throw new VoiceApiError({
    statusCode: 429,
    code: active.entry.reason,
    providerId,
    retryAfterSeconds: active.remainingSec,
    retryAtIso: active.retryAtIso,
    message: `تم بلوغ حد الطلبات المؤقت (429) في ${providerName}. لا نعيد المحاولة تلقائياً — يمكنك المحاولة مجدداً بعد ${formatRetryArabic(active.remainingSec)} أو استخدام قارئ المتصفح المجاني فوراً.`,
  });
}

function handleCloudVoiceError(err: unknown, providerId: import("../shared/types.ts").VoiceProviderId, providerName: string, cooldownKey: string, retryAfterHeader?: string | null): never {
  if (err instanceof VoiceApiError) throw err;
  const parsed = parseRateLimitFromError(err, retryAfterHeader);
  if (parsed.isRateLimit) {
    const cd = recordCooldown(
      cooldownKey,
      parsed.retryAfterSeconds,
      parsed.detail,
      parsed.isQuotaExhausted ? "quota_exhausted" : "rate_limited"
    );
    throw new VoiceApiError({
      statusCode: 429,
      code: parsed.isQuotaExhausted ? "quota_exhausted" : "rate_limited",
      providerId,
      retryAfterSeconds: cd.retryAfterSeconds,
      retryAtIso: cd.retryAtIso,
      message: parsed.isQuotaExhausted
        ? `نفدت حصة ${providerName} مؤقتاً (429). لم تتم إعادة المحاولة تلقائياً — حاول بعد ${formatRetryArabic(cd.retryAfterSeconds)} أو استخدم قارئ المتصفح المجاني.`
        : `تجاوز ${providerName} حد الطلبات (429). لم تتم إعادة المحاولة تلقائياً — يمكنك المحاولة بعد ${formatRetryArabic(cd.retryAfterSeconds)} أو استخدام مزود آخر / قارئ المتصفح المجاني.`,
    });
  }
  const msg = err instanceof Error ? err.message : "تعذر تنفيذ طلب الصوت.";
  throw new VoiceApiError({
    statusCode: 502,
    code: "provider_error",
    providerId,
    message: `${providerName}: ${msg}`,
  });
}

export async function checkVoiceProvidersAvailability(): Promise<import("../shared/types.ts").VoiceAvailabilityReport> {
  const checkedAt = new Date().toISOString();
  const providers: import("../shared/types.ts").VoiceProviderReport[] = [];

  // 1. Gemini TTS
  const geminiCd = getCooldownRemaining("gemini");
  if (!hasApiKey()) {
    providers.push({
      id: "gemini",
      name: "Google Gemini TTS",
      envVarName: "GEMINI_API_KEY",
      tier: "free_quota",
      tierLabelAr: "حصة مجانية / API",
      configured: false,
      status: "not_configured",
      billingRequired: false,
      message: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم.",
      voices: [...AUTHORIZED_VOICES],
      checkedAt,
    });
  } else if (geminiCd) {
    providers.push({
      id: "gemini",
      name: "Google Gemini TTS",
      envVarName: "GEMINI_API_KEY",
      tier: "free_quota",
      tierLabelAr: "حصة مجانية / API",
      configured: true,
      status: geminiCd.entry.reason,
      billingRequired: false,
      retryAfterSeconds: geminiCd.remainingSec,
      retryAtIso: geminiCd.retryAtIso,
      message: `توقف مؤقت بسبب حد الطلبات (429) — أعد المحاولة بعد ${formatRetryArabic(geminiCd.remainingSec)}.`,
      voices: [...AUTHORIZED_VOICES],
      checkedAt,
    });
  } else {
    providers.push({
      id: "gemini",
      name: "Google Gemini TTS",
      envVarName: "GEMINI_API_KEY",
      tier: "free_quota",
      tierLabelAr: "حصة مجانية / API",
      configured: true,
      status: "available",
      billingRequired: false,
      quotaLabel: "جاهز (gemini-3.8-flash-lite-tts)",
      message: "مهيأ وجاهز لتوليد تعليق صوتي WAV. لا يتم إرسال أي إعادة محاولة تلقائية عند خطأ 429.",
      voices: [...AUTHORIZED_VOICES],
      checkedAt,
    });
  }

  // 2. ElevenLabs (real subscription quota check)
  const elKey = process.env.ELEVENLABS_API_KEY?.trim();
  const elCd = getCooldownRemaining("elevenlabs");
  if (!elKey) {
    providers.push({
      id: "elevenlabs",
      name: "ElevenLabs",
      envVarName: "ELEVENLABS_API_KEY",
      tier: "paid_or_quota",
      tierLabelAr: "يتطلب تأكيد الرصيد",
      configured: false,
      status: "not_configured",
      billingRequired: true,
      message: "أضف ELEVENLABS_API_KEY في أسرار الخادم لتفعيل فحص الحصة المباشر.",
      voices: [...ELEVENLABS_VOICES],
      checkedAt,
    });
  } else if (elCd) {
    providers.push({
      id: "elevenlabs",
      name: "ElevenLabs",
      envVarName: "ELEVENLABS_API_KEY",
      tier: "paid_or_quota",
      tierLabelAr: "يتطلب تأكيد الرصيد",
      configured: true,
      status: elCd.entry.reason,
      billingRequired: true,
      retryAfterSeconds: elCd.remainingSec,
      retryAtIso: elCd.retryAtIso,
      message: `توقف مؤقت بسبب حد الطلبات (429) — أعد المحاولة بعد ${formatRetryArabic(elCd.remainingSec)}.`,
      voices: [...ELEVENLABS_VOICES],
      checkedAt,
    });
  } else {
    try {
      const resp = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
        headers: { "xi-api-key": elKey },
        signal: AbortSignal.timeout(7000),
      });
      if (resp.status === 429) {
        const parsed = parseRateLimitFromError("429", resp.headers.get("retry-after"));
        const cd = recordCooldown("elevenlabs", parsed.retryAfterSeconds, "429", "rate_limited");
        providers.push({
          id: "elevenlabs",
          name: "ElevenLabs",
          envVarName: "ELEVENLABS_API_KEY",
          tier: "paid_or_quota",
          tierLabelAr: "يتطلب تأكيد الرصيد",
          configured: true,
          status: "rate_limited",
          billingRequired: true,
          retryAfterSeconds: cd.retryAfterSeconds,
          retryAtIso: cd.retryAtIso,
          message: `تجاوز حد الطلبات (429) — أعد المحاولة بعد ${formatRetryArabic(cd.retryAfterSeconds)}.`,
          voices: [...ELEVENLABS_VOICES],
          checkedAt,
        });
      } else if (!resp.ok) {
        providers.push({
          id: "elevenlabs",
          name: "ElevenLabs",
          envVarName: "ELEVENLABS_API_KEY",
          tier: "paid_or_quota",
          tierLabelAr: "يتطلب تأكيد الرصيد",
          configured: true,
          status: "error",
          billingRequired: true,
          message: `تعذر التحقق من رصيد ElevenLabs (HTTP ${resp.status}).`,
          voices: [...ELEVENLABS_VOICES],
          checkedAt,
        });
      } else {
        const data = (await resp.json()) as { character_count?: number; character_limit?: number };
        const used = Number(data.character_count ?? 0);
        const limit = Number(data.character_limit ?? 0);
        const remaining = Math.max(0, limit - used);
        providers.push({
          id: "elevenlabs",
          name: "ElevenLabs",
          envVarName: "ELEVENLABS_API_KEY",
          tier: "paid_or_quota",
          tierLabelAr: "يتطلب تأكيد الرصيد",
          configured: true,
          status: remaining > 0 ? "available" : "quota_exhausted",
          billingRequired: true,
          quotaLabel: limit > 0 ? `المتبقي: ${remaining.toLocaleString("en-US")} / ${limit.toLocaleString("en-US")} حرف` : undefined,
          message: remaining > 0
            ? `الحصة متاحة (${remaining.toLocaleString("en-US")} حرف متبقٍ). يتطلب تأكيدك قبل الاستهلاك.`
            : "نفدت حصة الأحرف في حساب ElevenLabs.",
          voices: [...ELEVENLABS_VOICES],
          checkedAt,
        });
      }
    } catch {
      providers.push({
        id: "elevenlabs",
        name: "ElevenLabs",
        envVarName: "ELEVENLABS_API_KEY",
        tier: "paid_or_quota",
        tierLabelAr: "يتطلب تأكيد الرصيد",
        configured: true,
        status: "error",
        billingRequired: true,
        message: "تعذر الاتصال بـ ElevenLabs لفحص الحصة.",
        voices: [...ELEVENLABS_VOICES],
        checkedAt,
      });
    }
  }

  // 3. OpenAI Audio Speech
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const openaiCd = getCooldownRemaining("openai");
  if (!openaiKey) {
    providers.push({
      id: "openai",
      name: "OpenAI Speech",
      envVarName: "OPENAI_API_KEY",
      tier: "paid_or_quota",
      tierLabelAr: "مدفوع — يتطلب تأكيد",
      configured: false,
      status: "not_configured",
      billingRequired: true,
      message: "أضف OPENAI_API_KEY في أسرار الخادم لتفعيل توليد الصوت عبر OpenAI.",
      voices: [...OPENAI_VOICES],
      checkedAt,
    });
  } else if (openaiCd) {
    providers.push({
      id: "openai",
      name: "OpenAI Speech",
      envVarName: "OPENAI_API_KEY",
      tier: "paid_or_quota",
      tierLabelAr: "مدفوع — يتطلب تأكيد",
      configured: true,
      status: openaiCd.entry.reason,
      billingRequired: true,
      retryAfterSeconds: openaiCd.remainingSec,
      retryAtIso: openaiCd.retryAtIso,
      message: `توقف مؤقت بسبب حد الطلبات (429) — أعد المحاولة بعد ${formatRetryArabic(openaiCd.remainingSec)}.`,
      voices: [...OPENAI_VOICES],
      checkedAt,
    });
  } else {
    providers.push({
      id: "openai",
      name: "OpenAI Speech",
      envVarName: "OPENAI_API_KEY",
      tier: "paid_or_quota",
      tierLabelAr: "مدفوع — يتطلب تأكيد",
      configured: true,
      status: "available",
      billingRequired: true,
      quotaLabel: "tts-1 (يتطلب تأكيد الاستخدام)",
      message: "مهيأ. لن يتم إرسال أي طلب مدفوع دون تأكيد صريح منك.",
      voices: [...OPENAI_VOICES],
      checkedAt,
    });
  }

  // 4. Hugging Face Inference TTS
  const hfKey = process.env.HF_TOKEN?.trim();
  const hfCd = getCooldownRemaining("huggingface_tts");
  if (!hfKey) {
    providers.push({
      id: "huggingface_tts",
      name: "Hugging Face TTS",
      envVarName: "HF_TOKEN",
      tier: "free_quota",
      tierLabelAr: "حصة مجانية / API",
      configured: false,
      status: "not_configured",
      billingRequired: false,
      message: "أضف HF_TOKEN في أسرار الخادم لاستخدام نماذج MMS المفتوحة.",
      voices: [...HF_TTS_VOICES],
      checkedAt,
    });
  } else if (hfCd) {
    providers.push({
      id: "huggingface_tts",
      name: "Hugging Face TTS",
      envVarName: "HF_TOKEN",
      tier: "free_quota",
      tierLabelAr: "حصة مجانية / API",
      configured: true,
      status: hfCd.entry.reason,
      billingRequired: false,
      retryAfterSeconds: hfCd.remainingSec,
      retryAtIso: hfCd.retryAtIso,
      message: `توقف مؤقت بسبب حد الطلبات (429) — أعد المحاولة بعد ${formatRetryArabic(hfCd.remainingSec)}.`,
      voices: [...HF_TTS_VOICES],
      checkedAt,
    });
  } else {
    try {
      const resp = await fetch("https://huggingface.co/api/whoami-v2", {
        headers: { Authorization: `Bearer ${hfKey}` },
        signal: AbortSignal.timeout(7000),
      });
      if (resp.ok) {
        const who = (await resp.json()) as { name?: string };
        providers.push({
          id: "huggingface_tts",
          name: "Hugging Face TTS",
          envVarName: "HF_TOKEN",
          tier: "free_quota",
          tierLabelAr: "حصة مجانية / API",
          configured: true,
          status: "available",
          billingRequired: false,
          quotaLabel: who.name ? `حساب: ${who.name}` : "متصل",
          message: "جاهز عبر نماذج MMS المفتوحة (العربية، الفرنسية، الإنجليزية).",
          voices: [...HF_TTS_VOICES],
          checkedAt,
        });
      } else {
        providers.push({
          id: "huggingface_tts",
          name: "Hugging Face TTS",
          envVarName: "HF_TOKEN",
          tier: "free_quota",
          tierLabelAr: "حصة مجانية / API",
          configured: true,
          status: "error",
          billingRequired: false,
          message: `مفتاح HF_TOKEN غير صالح أو يفتقر لصلاحية Inference (HTTP ${resp.status}).`,
          voices: [...HF_TTS_VOICES],
          checkedAt,
        });
      }
    } catch {
      providers.push({
        id: "huggingface_tts",
        name: "Hugging Face TTS",
        envVarName: "HF_TOKEN",
        tier: "free_quota",
        tierLabelAr: "حصة مجانية / API",
        configured: true,
        status: "error",
        billingRequired: false,
        message: "تعذر الاتصال بـ Hugging Face للتحقق من الحالة.",
        voices: [...HF_TTS_VOICES],
        checkedAt,
      });
    }
  }

  // 5. Browser Native SpeechSynthesis (Always free fallback)
  providers.push({
    id: "browser",
    name: "قارئ المتصفح المحلي",
    envVarName: "مدمج في المتصفح",
    tier: "free_native",
    tierLabelAr: "مجاني 100% بدون حدود",
    configured: true,
    status: "available",
    billingRequired: false,
    quotaLabel: "غير محدود · بدون API",
    message: "بديل مجاني فوري يعمل داخل متصفحك مباشرة حتى عند استنفاد جميع الحصص أو حد 429.",
    voices: [],
    checkedAt,
  });

  const anyCloudAvailable = providers.some(
    (p) => p.id !== "browser" && p.status === "available"
  );
  const recommendedProviderId: import("../shared/types.ts").VoiceProviderId =
    providers.find((p) => p.id === "gemini" && p.status === "available")?.id ??
    providers.find((p) => p.id === "huggingface_tts" && p.status === "available")?.id ??
    "browser";

  return { checkedAt, providers, recommendedProviderId, anyCloudAvailable };
}

export async function generateVoiceOverWav(params: {
  text: string;
  voice: string;
  style?: string;
  language?: Language;
}): Promise<{ buffer: Buffer; mimeType: string; voiceUsed: string; providerName: string }> {
  if (!hasApiKey()) {
    throw new VoiceApiError({
      statusCode: 503,
      code: "not_configured",
      providerId: "gemini",
      message: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم.",
    });
  }
  throwIfCoolingDown("gemini", "Google Gemini TTS", "gemini");

  const validVoice = AUTHORIZED_VOICES.some((v) => v.id === params.voice)
    ? params.voice
    : "Kore";

  const langCode =
    params.language === "fr"
      ? "fr-FR"
      : params.language === "en"
      ? "en-US"
      : "ar-MA";

  try {
    const interaction = (await audioAi.interactions.create({
      model: TTS_MODEL,
      input: [
        {
          type: "text",
          text: params.text.trim(),
          annotations: [
            {
              type: "speech_metadata",
              style: params.style?.trim() || "Clear, natural, expressive narrator",
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: langCode,
            voice: validVoice,
          },
        ],
      },
      store: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any)) as unknown as {
      output_audio?: { data?: string; mime_type?: string };
    };

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error("لم يتم توليد الملف الصوتي. حاول بنص أقصر أو صوت آخر.");
    }

    return {
      buffer: Buffer.from(audio.data, "base64"),
      mimeType: audio.mime_type || "audio/wav",
      voiceUsed: validVoice,
      providerName: "Google Gemini TTS",
    };
  } catch (err) {
    handleCloudVoiceError(err, "gemini", "Google Gemini TTS", "gemini");
  }
}

export async function generateVoiceWithProvider(params: {
  providerId: import("../shared/types.ts").VoiceProviderId;
  text: string;
  voice: string;
  style?: string;
  language?: Language;
  confirmPaid?: boolean;
}): Promise<{ buffer: Buffer; mimeType: string; ext: string; voiceUsed: string; providerName: string }> {
  const pid = params.providerId || "gemini";

  if (pid === "browser") {
    throw new VoiceApiError({
      statusCode: 400,
      code: "provider_error",
      providerId: "browser",
      message: "قارئ المتصفح يعمل محلياً داخل المتصفح مباشرة.",
    });
  }

  if (pid === "gemini") {
    const out = await generateVoiceOverWav(params);
    return { ...out, ext: "wav" };
  }

  if (pid === "elevenlabs") {
    const elKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!elKey) {
      throw new VoiceApiError({
        statusCode: 503,
        code: "not_configured",
        providerId: "elevenlabs",
        message: "مفتاح ELEVENLABS_API_KEY غير مهيأ على الخادم.",
      });
    }
    if (!params.confirmPaid) {
      throw new VoiceApiError({
        statusCode: 403,
        code: "paid_confirmation_required",
        providerId: "elevenlabs",
        message: "يرجى تأكيد استخدام رصيد ElevenLabs قبل إرسال الطلب.",
      });
    }
    throwIfCoolingDown("elevenlabs", "ElevenLabs", "elevenlabs");
    const voiceId = ELEVENLABS_VOICES.some((v) => v.id === params.voice)
      ? params.voice
      : ELEVENLABS_VOICES[0].id;
    const resp = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: {
        "xi-api-key": elKey,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: params.text.trim(),
        model_id: "eleven_multilingual_v2",
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => "");
      handleCloudVoiceError(
        Object.assign(new Error(bodyText || `HTTP ${resp.status}`), { status: resp.status }),
        "elevenlabs",
        "ElevenLabs",
        "elevenlabs",
        resp.headers.get("retry-after")
      );
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    const label = ELEVENLABS_VOICES.find((v) => v.id === voiceId)?.labelAr.split("—")[0].trim() ?? voiceId;
    return { buffer: buf, mimeType: "audio/mpeg", ext: "mp3", voiceUsed: label, providerName: "ElevenLabs" };
  }

  if (pid === "openai") {
    const key = process.env.OPENAI_API_KEY?.trim();
    if (!key) {
      throw new VoiceApiError({
        statusCode: 503,
        code: "not_configured",
        providerId: "openai",
        message: "مفتاح OPENAI_API_KEY غير مهيأ على الخادم.",
      });
    }
    if (!params.confirmPaid) {
      throw new VoiceApiError({
        statusCode: 403,
        code: "paid_confirmation_required",
        providerId: "openai",
        message: "لن يتم إرسال طلب مدفوع إلى OpenAI دون تأكيد صريح منك.",
      });
    }
    throwIfCoolingDown("openai", "OpenAI Speech", "openai");
    const voiceId = OPENAI_VOICES.some((v) => v.id === params.voice) ? params.voice : "alloy";
    const resp = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "tts-1",
        voice: voiceId,
        input: params.text.trim(),
        response_format: "wav",
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => "");
      handleCloudVoiceError(
        Object.assign(new Error(bodyText || `HTTP ${resp.status}`), { status: resp.status }),
        "openai",
        "OpenAI Speech",
        "openai",
        resp.headers.get("retry-after")
      );
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    return { buffer: buf, mimeType: "audio/wav", ext: "wav", voiceUsed: voiceId, providerName: "OpenAI Speech" };
  }

  // huggingface_tts
  const hfKey = process.env.HF_TOKEN?.trim();
  if (!hfKey) {
    throw new VoiceApiError({
      statusCode: 503,
      code: "not_configured",
      providerId: "huggingface_tts",
      message: "مفتاح HF_TOKEN غير مهيأ على الخادم.",
    });
  }
  throwIfCoolingDown("huggingface_tts", "Hugging Face TTS", "huggingface_tts");
  const model = HF_TTS_VOICES.some((v) => v.id === params.voice)
    ? params.voice
    : params.language === "fr"
    ? "facebook/mms-tts-fra"
    : params.language === "en"
    ? "facebook/mms-tts-eng"
    : "facebook/mms-tts-ara";
  const resp = await fetch(`https://router.huggingface.co/hf-inference/models/${model}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${hfKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ inputs: params.text.trim() }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!resp.ok) {
    const bodyText = await resp.text().catch(() => "");
    handleCloudVoiceError(
      Object.assign(new Error(bodyText || `HTTP ${resp.status}`), { status: resp.status }),
      "huggingface_tts",
      "Hugging Face TTS",
      "huggingface_tts",
      resp.headers.get("retry-after")
    );
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  const ct = resp.headers.get("content-type") || "audio/flac";
  const ext = ct.includes("wav") ? "wav" : ct.includes("mpeg") || ct.includes("mp3") ? "mp3" : "flac";
  return { buffer: buf, mimeType: ct, ext, voiceUsed: model.split("/").pop() || model, providerName: "Hugging Face TTS" };
}

export async function transcribeAudioBuffer(params: {
  dataBase64: string;
  mimeType: string;
  withSrt?: boolean;
}): Promise<{ text: string; srt?: string }> {
  if (!hasApiKey()) {
    throw new VoiceApiError({
      statusCode: 503,
      code: "not_configured",
      providerId: "gemini",
      message: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم.",
    });
  }
  throwIfCoolingDown("gemini_stt", "Gemini Transcribe", "gemini");

  const normalizedMime = params.mimeType.split(";")[0] || "audio/webm";
  const prompt = params.withSrt
    ? "Transcribe this audio accurately in its original language (Arabic, Moroccan Darija, French, or English) and return ONLY valid SRT subtitle format with timestamps (00:00:00,000 --> 00:00:03,000) and concise lines."
    : "Transcribe this audio accurately in its original language (Arabic, Moroccan Darija, French, or English). Return ONLY the transcript text.";

  try {
    const interaction = (await audioAi.interactions.create({
      model: TRANSCRIBE_MODEL,
      input: [
        {
          type: "audio",
          data: params.dataBase64,
          mime_type: normalizedMime,
        },
        {
          type: "text",
          text: prompt,
        },
      ],
      store: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any)) as unknown as { output_text?: string };

    const out = interaction.output_text?.trim() ?? "";
    if (!out) {
      throw new Error("تعذر استخراج النص من التسجيل الصوتي.");
    }
    if (params.withSrt) {
      return { text: out, srt: out };
    }
    return { text: out };
  } catch (err) {
    handleCloudVoiceError(err, "gemini", "Gemini Transcribe", "gemini_stt");
  }
}

export async function probeAudioDuration(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    return Math.round((Number.parseFloat(stdout.trim()) || 0) * 10) / 10;
  } catch {
    return 0;
  }
}

/**
 * Real FFmpeg audio cleanup pipeline: high-pass filter, FFT spectral denoise,
 * and EBU R128 loudness normalization to a crisp 48kHz WAV output.
 */
export async function cleanupAudioWithFfmpeg(
  inputPath: string,
  outputPath: string,
  options?: {
    denoise?: boolean;
    normalize?: boolean;
    highpass?: boolean;
    denoiseStrength?: "light" | "medium" | "strong";
  }
): Promise<{ durationSeconds: number; sizeBytes: number }> {
  const filters: string[] = [];
  if (options?.highpass !== false) filters.push("highpass=f=80");
  if (options?.denoise !== false) {
    const nf = options?.denoiseStrength === "strong" ? -20 : options?.denoiseStrength === "light" ? -32 : -25;
    filters.push(`afftdn=nf=${nf}`);
  }
  if (options?.normalize !== false) filters.push("loudnorm=I=-16:TP=-1.5:LRA=11");
  const filterStr = filters.length > 0 ? filters.join(",") : "anull";

  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      inputPath,
      "-vn",
      "-af",
      filterStr,
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      outputPath,
    ],
    { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
  );

  const stat = fs.statSync(outputPath);
  const durationSeconds = await probeAudioDuration(outputPath);
  return { durationSeconds, sizeBytes: stat.size };
}

export async function ingestUploadedAudioWithFfmpeg(
  inputPath: string,
  outputPath: string
): Promise<{ durationSeconds: number; sizeBytes: number }> {
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      inputPath,
      "-vn",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      outputPath,
    ],
    { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
  );
  const stat = fs.statSync(outputPath);
  const durationSeconds = await probeAudioDuration(outputPath);
  return { durationSeconds, sizeBytes: stat.size };
}

export async function trimAudioWithFfmpeg(
  inputPath: string,
  outputPath: string,
  startSec: number,
  endSec: number
): Promise<{ durationSeconds: number; sizeBytes: number }> {
  const safeStart = Math.max(0, startSec);
  const safeDur = Math.max(0.2, endSec - safeStart);
  await execFileAsync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-ss",
      safeStart.toFixed(2),
      "-t",
      safeDur.toFixed(2),
      "-i",
      inputPath,
      "-vn",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-c:a",
      "pcm_s16le",
      outputPath,
    ],
    { timeout: 120_000, maxBuffer: 8 * 1024 * 1024 }
  );
  const stat = fs.statSync(outputPath);
  const durationSeconds = await probeAudioDuration(outputPath);
  return { durationSeconds, sizeBytes: stat.size };
}

export async function mergeAudiosWithFfmpeg(
  inputPaths: string[],
  outputPath: string
): Promise<{ durationSeconds: number; sizeBytes: number }> {
  if (inputPaths.length < 2) {
    throw new Error("يرجى اختيار مقطعين صوتيين على الأقل للدمج.");
  }
  const args: string[] = ["-y", "-hide_banner", "-loglevel", "error"];
  for (const p of inputPaths) {
    args.push("-i", p);
  }
  const chains = inputPaths.map(
    (_, idx) => `[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo[a${idx}]`
  );
  const concatInputs = inputPaths.map((_, idx) => `[a${idx}]`).join("");
  const filterComplex = `${chains.join(";")};${concatInputs}concat=n=${inputPaths.length}:v=0:a=1[aout]`;

  args.push(
    "-filter_complex",
    filterComplex,
    "-map",
    "[aout]",
    "-ar",
    "48000",
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    outputPath
  );

  await execFileAsync("ffmpeg", args, {
    timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024,
  });

  const stat = fs.statSync(outputPath);
  const durationSeconds = await probeAudioDuration(outputPath);
  return { durationSeconds, sizeBytes: stat.size };
}

/**
 * Real multimodal analysis inside Chat for uploaded images, text documents,
 * audio, or video files.
 */
export async function analyzeUploadedAsset(params: {
  fileName: string;
  mimeType: string;
  dataBase64: string;
  prompt: string;
  language: Language;
}): Promise<string> {
  if (!hasApiKey()) {
    throw new Error("مفتاح GEMINI_API_KEY غير مهيأ على الخادم.");
  }

  const langLabel =
    params.language === "ary"
      ? "Moroccan Darija (natural Arabic script)"
      : params.language === "fr"
      ? "French"
      : params.language === "en"
      ? "English"
      : "Modern Standard Arabic";

  const instruction = [
    `The user uploaded a file named "${path.basename(params.fileName)}" (${params.mimeType}).`,
    `User request: ${params.prompt || "Analyze this file thoroughly and summarize the key points."}`,
    `Respond clearly and helpfully in ${langLabel}.`,
  ].join("\n");

  const mime = params.mimeType.split(";")[0].toLowerCase();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const contentBlocks: any[] = [];

  if (mime.startsWith("image/")) {
    contentBlocks.push({
      type: "image",
      data: params.dataBase64,
      mime_type: mime,
    });
    contentBlocks.push({ type: "text", text: instruction });
  } else if (mime.startsWith("audio/")) {
    contentBlocks.push({
      type: "audio",
      data: params.dataBase64,
      mime_type: mime,
    });
    contentBlocks.push({ type: "text", text: instruction });
  } else if (mime.startsWith("video/")) {
    contentBlocks.push({
      type: "video",
      data: params.dataBase64,
      mime_type: mime,
    });
    contentBlocks.push({ type: "text", text: instruction });
  } else {
    // Text/JSON/CSV/Markdown documents decoded safely to UTF-8
    const textContent = Buffer.from(params.dataBase64, "base64")
      .toString("utf-8")
      .slice(0, 60_000);
    contentBlocks.push({
      type: "text",
      text: `${instruction}\n\n--- FILE CONTENT ---\n${textContent}\n--- END FILE CONTENT ---`,
    });
  }

  const interaction = (await ai.interactions.create({
    model: AGENT_MODEL,
    input: contentBlocks,
    generation_config: { thinking_level: "low" },
    store: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any)) as unknown as { output_text?: string };

  const reply = interaction.output_text?.trim();
  if (!reply) {
    throw new Error("لم يتمكن المساعد من تحليل الملف المرفق.");
  }
  return reply;
}
