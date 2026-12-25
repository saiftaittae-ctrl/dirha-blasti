import { InferenceClient } from "@huggingface/inference";
import type {
  MultiProviderAvailabilityReport,
  VideoAspectRatio,
  VideoBillingMode,
  VideoJob,
  VideoProviderId,
  VideoProviderReport,
  VideoStyle,
} from "../shared/types.ts";
import { AGENT_MODEL, ai, hasApiKey, mediaBetaAi, VEO_DEFAULT_MODEL } from "./ai.ts";
import { addLog, saveVideoFile, updateVideoJob } from "./store.ts";

export const MAX_DAILY_VIDEOS = 10;
const MAX_VIDEO_DOWNLOAD_BYTES = 150 * 1024 * 1024;
const PROVIDER_CHECK_TIMEOUT_MS = 10_000;
const VIDEO_JOB_TIMEOUT_MS = 300_000;

export const VALID_VIDEO_PROVIDERS: VideoProviderId[] = [
  "veo",
  "siliconflow",
  "huggingface",
  "replicate",
  "fal",
  "runway",
];

const PROVIDER_DISPLAY_NAMES: Record<VideoProviderId, string> = {
  veo: "Google Veo",
  siliconflow: "SiliconFlow (Wan 2.1)",
  huggingface: "Hugging Face (Wan 2.2)",
  replicate: "Replicate (Wan / LTX)",
  fal: "fal.ai (Wan / Veo)",
  runway: "Runway Dev (Gen-4 / Gen-3)",
};

const PROVIDER_ENV_KEYS: Record<VideoProviderId, string> = {
  veo: "GEMINI_API_KEY",
  siliconflow: "SILICONFLOW_API_KEY",
  huggingface: "HF_TOKEN",
  replicate: "REPLICATE_API_TOKEN",
  fal: "FAL_KEY",
  runway: "RUNWAYML_API_SECRET",
};

const PROVIDER_DOWNLOAD_HOST_SUFFIXES: Record<VideoProviderId, string[]> = {
  veo: ["generativelanguage.googleapis.com"],
  siliconflow: [
    ".siliconflow.com",
    ".siliconflow.cn",
    ".aliyuncs.com",
    ".amazonaws.com",
    ".cloudfront.net",
  ],
  huggingface: [], // SDK returns raw Blob bytes directly
  replicate: ["replicate.delivery", ".replicate.delivery", ".replicate.com"],
  fal: [".fal.media", ".fal.ai", ".fal.run", ".storage.googleapis.com", ".cloudfront.net"],
  runway: [".runwayml.com", ".cloudfront.net", ".amazonaws.com", ".dnznrvs05pmza.cloudfront.net"],
};

const STYLE_PROMPTS: Record<VideoStyle, string> = {
  realistic: "photorealistic, lifelike textures, natural daylight, shot on 35mm DSLR camera, sharp detail",
  cinematic: "cinematic film look, anamorphic lens, dramatic lighting, rich color grading, shallow depth of field, movie quality",
  anime: "high-budget Japanese anime animation style, crisp line art, vibrant expressive lighting, fluid motion",
  "3d": "stylized high-end 3D CGI render, physically based lighting, global illumination, smooth Pixar/Unreal Engine aesthetic",
  cartoon: "charming 2D/3D modern cartoon animation, vibrant cohesive palette, clean shapes, playful smooth motion",
};

function hasRealSecret(envName: string): boolean {
  const val = process.env[envName]?.trim();
  if (!val) return false;
  if (/^MY_.*_KEY$|^REPLACE_ME|^YOUR_/i.test(val)) return false;
  return val.length >= 8;
}

function getSecret(envName: string): string {
  return (process.env[envName] ?? "").trim();
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "127.0.0.1" || lower === "0.0.0.0" || lower === "::1") {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower) || /^169\.254\./.test(lower)) {
    return true;
  }
  const m172 = lower.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  if (lower.endsWith(".local") || lower.endsWith(".internal")) {
    return true;
  }
  return false;
}

function assertSafeDownloadUrl(rawUrl: string, providerId: VideoProviderId): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error(`Unsafe non-HTTPS video URL from ${providerId}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(host)) {
    throw new Error(`Blocked internal host in video URL from ${providerId}`);
  }
  const allowed = PROVIDER_DOWNLOAD_HOST_SUFFIXES[providerId];
  if (allowed.length > 0) {
    const matched = allowed.some((suffix) =>
      suffix.startsWith(".") ? host.endsWith(suffix) : host === suffix
    );
    if (!matched) {
      throw new Error(`Unexpected video download host (${host}) from ${providerId}`);
    }
  }
  return parsed;
}

async function downloadVideoBuffer(
  rawUrl: string,
  providerId: VideoProviderId,
  extraHeaders?: Record<string, string>
): Promise<Buffer> {
  const parsed = assertSafeDownloadUrl(rawUrl, providerId);
  const res = await fetch(parsed, {
    headers: extraHeaders,
    redirect: "follow",
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    throw new Error(`فشل تحميل الفيديو الناتج من ${PROVIDER_DISPLAY_NAMES[providerId]} (HTTP ${res.status}).`);
  }
  // Verify final redirected URL stays safe
  if (res.url) {
    assertSafeDownloadUrl(res.url, providerId);
  }
  const contentLength = Number(res.headers.get("content-length") || "0");
  if (contentLength > MAX_VIDEO_DOWNLOAD_BYTES) {
    throw new Error("حجم ملف الفيديو الناتج يتجاوز الحد الآمن (150 MB).");
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength === 0) {
    throw new Error("ملف الفيديو المستلم فارغ.");
  }
  if (buf.byteLength > MAX_VIDEO_DOWNLOAD_BYTES) {
    throw new Error("حجم ملف الفيديو الناتج يتجاوز الحد الآمن (150 MB).");
  }
  return buf;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function getProviderDisplayName(id: VideoProviderId): string {
  return PROVIDER_DISPLAY_NAMES[id] ?? id;
}

export function composeVideoPrompt(params: {
  prompt: string;
  style: VideoStyle;
  cameraMovement?: string;
  aspectRatio: VideoAspectRatio;
}): string {
  const parts = [params.prompt.trim(), `Visual style: ${STYLE_PROMPTS[params.style]}`];
  if (params.cameraMovement?.trim()) {
    parts.push(`Camera movement & framing: ${params.cameraMovement.trim()}`);
  }
  if (params.aspectRatio === "1:1") {
    parts.push("Keep the primary subject centered in a balanced square-safe frame.");
  }
  return parts.join(". ");
}

export async function enhanceVideoPrompt(params: {
  prompt: string;
  style: VideoStyle;
  cameraMovement?: string;
}): Promise<string> {
  if (!hasApiKey()) {
    throw new Error("لم يتم العثور على مفتاح GEMINI_API_KEY على الخادم.");
  }
  const styleDesc = STYLE_PROMPTS[params.style] ?? STYLE_PROMPTS.cinematic;
  const userInput = [
    `Original user prompt (may be in Arabic, Moroccan Darija, French, or English): ${params.prompt}`,
    `Selected style: ${params.style} (${styleDesc})`,
    params.cameraMovement ? `Camera movement: ${params.cameraMovement}` : "",
    "Write ONE concise, vivid, production-ready English prompt (2–3 sentences) for AI video generation describing subject, action, setting, lighting, atmosphere, and camera motion. Return ONLY the prompt text with no quotes or preamble.",
  ]
    .filter(Boolean)
    .join("\n");

  const interaction = (await ai.interactions.create({
    model: AGENT_MODEL,
    input: userInput,
    generation_config: { thinking_level: "low" },
    store: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any)) as unknown as { output_text?: string };

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("لم يتمكن النموذج من تحسين الوصف حالياً.");
  }
  return text;
}

// ============================================================================
// Live Provider Availability & Quota Checks (Read-Only, Zero Billing Calls)
// ============================================================================

async function checkVeoProvider(checkedAt: string): Promise<VideoProviderReport> {
  const base: Omit<VideoProviderReport, "configured" | "status" | "selectedModel" | "availableModels" | "freeQuotaAvailable" | "message"> = {
    id: "veo",
    name: PROVIDER_DISPLAY_NAMES.veo,
    envVarName: PROVIDER_ENV_KEYS.veo,
    tier: "paid_only",
    tierLabelAr: "مدفوع فقط",
    supportsTextToVideo: true,
    supportsImageToVideo: true,
    billingRequired: true,
    checkedAt,
  };

  if (!hasApiKey()) {
    return {
      ...base,
      configured: false,
      status: "not_configured",
      selectedModel: VEO_DEFAULT_MODEL,
      availableModels: [],
      freeQuotaAvailable: false,
      message: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم (Settings > Secrets).",
      note: "لا يوفر Gemini API حصة مجانية لنماذج Veo.",
    };
  }

  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      headers: {
        "x-goog-api-key": getSecret("GEMINI_API_KEY"),
        "User-Agent": "aistudio-build",
      },
      signal: AbortSignal.timeout(PROVIDER_CHECK_TIMEOUT_MS),
    });

    if (!res.ok) {
      return {
        ...base,
        configured: true,
        status: "error",
        selectedModel: VEO_DEFAULT_MODEL,
        availableModels: [],
        freeQuotaAvailable: false,
        message: `تعذر التحقق من نماذج Veo (HTTP ${res.status}).`,
      };
    }

    const json = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };

    const veoModels = (json.models ?? [])
      .filter((m) => {
        const name = String(m.name ?? "");
        const methods = m.supportedGenerationMethods ?? [];
        return (
          /^models\/veo-/i.test(name) ||
          methods.some((method) => /predictLongRunning|generateVideos?/i.test(method))
        );
      })
      .map((m) => String(m.name ?? "").replace(/^models\//, ""))
      .filter(Boolean);

    if (veoModels.length === 0) {
      return {
        ...base,
        configured: true,
        status: "no_model",
        selectedModel: VEO_DEFAULT_MODEL,
        availableModels: [],
        freeQuotaAvailable: false,
        message:
          "لا يوجد نموذج Veo نشط على هذا المفتاح حالياً (أوقفت Google نقاط معاينة Veo 3.1 على Gemini API في 22 أكتوبر 2026، ويتطلب Veo الرسمي حساباً مدفوعاً عبر Vertex AI).",
        note: "تحسين الوصف ومحرر الفيديو الاحترافي يعملان مجاناً بدون Veo.",
      };
    }

    const preferred =
      veoModels.find((m) => m === "veo-3.1-generate-001") ??
      veoModels.find((m) => m === "veo-3.1-fast-generate-001") ??
      veoModels.find((m) => /veo-3/i.test(m)) ??
      veoModels[0];

    return {
      ...base,
      configured: true,
      status: "available_paid",
      selectedModel: preferred,
      availableModels: veoModels,
      freeQuotaAvailable: false,
      quotaDetail: "يتطلب فوترة مفعّلة",
      message: `النموذج الرسمي ${preferred} متاح في الوضع المدفوع فقط (يحتاج تأكيدك قبل كل طلب).`,
      note: "لا تتوفر حصة مجانية لتوليد الفيديو عبر Veo.",
    };
  } catch (err) {
    return {
      ...base,
      configured: true,
      status: "error",
      selectedModel: VEO_DEFAULT_MODEL,
      availableModels: [],
      freeQuotaAvailable: false,
      message: `تعذر الاتصال بـ Google API: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}

async function checkSiliconFlowProvider(checkedAt: string): Promise<VideoProviderReport> {
  const defaultModel = "Wan-AI/Wan2.1-T2V-14B-720P-Turbo";
  const base: Omit<VideoProviderReport, "configured" | "status" | "freeQuotaAvailable" | "billingRequired" | "message"> = {
    id: "siliconflow",
    name: PROVIDER_DISPLAY_NAMES.siliconflow,
    envVarName: PROVIDER_ENV_KEYS.siliconflow,
    tier: "free_quota",
    tierLabelAr: "رصيد مجاني متاح",
    selectedModel: defaultModel,
    availableModels: [
      "Wan-AI/Wan2.1-T2V-14B-720P-Turbo",
      "Wan-AI/Wan2.1-I2V-14B-720P-Turbo",
    ],
    supportsTextToVideo: true,
    supportsImageToVideo: true,
    checkedAt,
  };

  if (!hasRealSecret("SILICONFLOW_API_KEY")) {
    return {
      ...base,
      configured: false,
      status: "not_configured",
      freeQuotaAvailable: false,
      billingRequired: false,
      message: "أضف SILICONFLOW_API_KEY في Settings > Secrets لتفعيل نماذج Wan 2.1 المفتوحة (مع فحص الرصيد المجاني).",
      note: "يمنح SiliconFlow عادةً رصيداً ترحيبياً مجانياً للحسابات الجديدة يمكن التحقق منه تلقائياً.",
    };
  }

  try {
    const res = await fetch("https://api.siliconflow.com/v1/user/info", {
      headers: { Authorization: `Bearer ${getSecret("SILICONFLOW_API_KEY")}` },
      signal: AbortSignal.timeout(PROVIDER_CHECK_TIMEOUT_MS),
    });

    if (!res.ok) {
      return {
        ...base,
        configured: true,
        status: "error",
        freeQuotaAvailable: false,
        billingRequired: true,
        message: `تعذر التحقق من حساب SiliconFlow (HTTP ${res.status}). تأكد من صلاحية المفتاح.`,
      };
    }

    const json = (await res.json()) as {
      data?: { balance?: string; chargeBalance?: string; totalBalance?: string; status?: string };
    };
    const giftBalance = Number.parseFloat(json.data?.balance ?? "0") || 0;
    const chargeBalance = Number.parseFloat(json.data?.chargeBalance ?? "0") || 0;
    const totalBalance = Number.parseFloat(json.data?.totalBalance ?? String(giftBalance + chargeBalance)) || 0;
    const balanceLabel = `$${totalBalance.toFixed(2)}`;

    if (totalBalance <= 0.01) {
      return {
        ...base,
        configured: true,
        status: "quota_exhausted",
        freeQuotaAvailable: false,
        billingRequired: true,
        balanceLabel,
        quotaDetail: `الرصيد المتبقي: ${balanceLabel}`,
        message: "انتهى الرصيد المجاني/المدفوع في حساب SiliconFlow.",
      };
    }

    if (giftBalance >= 0.25) {
      return {
        ...base,
        configured: true,
        status: "available_free",
        freeQuotaAvailable: true,
        billingRequired: false,
        balanceLabel,
        quotaDetail: `رصيد ترويجي/مجاني: $${giftBalance.toFixed(2)}`,
        message: `متاح الآن برصيد ترحيبي مجاني ($${giftBalance.toFixed(2)}) لتشغيل Wan 2.1.`,
      };
    }

    return {
      ...base,
      configured: true,
      status: "available_paid",
      freeQuotaAvailable: false,
      billingRequired: true,
      balanceLabel,
      quotaDetail: `رصيد مدفوع: $${chargeBalance.toFixed(2)}`,
      message: `الرصيد المجاني منتهٍ، لكن يتوفر رصيد مدفوع (${balanceLabel}). يتطلب تأكيدك قبل الإرسال.`,
    };
  } catch (err) {
    return {
      ...base,
      configured: true,
      status: "error",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: `تعذر الاتصال بـ SiliconFlow: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}

async function checkHuggingFaceProvider(checkedAt: string): Promise<VideoProviderReport> {
  const defaultModel = "Wan-AI/Wan2.2-TI2V-5B";
  const base: Omit<VideoProviderReport, "configured" | "status" | "freeQuotaAvailable" | "billingRequired" | "message"> = {
    id: "huggingface",
    name: PROVIDER_DISPLAY_NAMES.huggingface,
    envVarName: PROVIDER_ENV_KEYS.huggingface,
    tier: "free_quota",
    tierLabelAr: "حصة شهرية محدودة",
    selectedModel: defaultModel,
    availableModels: ["Wan-AI/Wan2.2-TI2V-5B", "Lightricks/LTX-Video"],
    supportsTextToVideo: true,
    supportsImageToVideo: true,
    checkedAt,
  };

  if (!hasRealSecret("HF_TOKEN")) {
    return {
      ...base,
      configured: false,
      status: "not_configured",
      freeQuotaAvailable: false,
      billingRequired: false,
      message: "أضف HF_TOKEN (بصلاحية Inference Providers) في Settings > Secrets للوصول إلى نماذج Wan 2.2 وLTX-Video.",
      note: "حسابات Hugging Face المجانية قد تتلقى رصيداً شهرياً صغيراً أو تتطلب خطة Pro/رصيداً مسبق الدفع للفيديو.",
    };
  }

  try {
    const res = await fetch("https://huggingface.co/api/whoami-v2", {
      headers: { Authorization: `Bearer ${getSecret("HF_TOKEN")}` },
      signal: AbortSignal.timeout(PROVIDER_CHECK_TIMEOUT_MS),
    });

    if (!res.ok) {
      return {
        ...base,
        configured: true,
        status: "error",
        freeQuotaAvailable: false,
        billingRequired: true,
        message: `تعذر التحقق من HF_TOKEN (HTTP ${res.status}). تأكد من صلاحية الرمز.`,
      };
    }

    const json = (await res.json()) as {
      name?: string;
      isPro?: boolean;
      canPay?: boolean;
      auth?: { accessToken?: { fineGrained?: { scoped?: Array<{ permissions?: string[] }> } } };
    };

    const userLabel = json.name ? `@${json.name}` : "حساب متصل";
    const isPro = Boolean(json.isPro);
    const hasInferencePerm =
      !json.auth?.accessToken?.fineGrained ||
      json.auth.accessToken.fineGrained.scoped?.some((s) =>
        s.permissions?.some((p) => /inference\.serverless\.write|inference/i.test(p))
      ) !== false;

    if (!hasInferencePerm) {
      return {
        ...base,
        configured: true,
        status: "error",
        freeQuotaAvailable: false,
        billingRequired: true,
        quotaDetail: userLabel,
        message: "الرمز HF_TOKEN لا يملك صلاحية Inference Providers. فعّلها من إعدادات Hugging Face.",
      };
    }

    if (isPro) {
      return {
        ...base,
        configured: true,
        status: "available_free",
        freeQuotaAvailable: true,
        billingRequired: false,
        balanceLabel: "خطة Pro",
        quotaDetail: `${userLabel} · يشمل رصيد الحوسبة الشهري`,
        message: `متصل بـ Hugging Face (${userLabel} — Pro). يمكنك استخدام رصيد الحصة الشهرية المتضمنة.`,
        note: "قد يُطبق استهلاك مدفوع إذا نفد رصيد الحصة الشهرية.",
      };
    }

    return {
      ...base,
      configured: true,
      status: "available_paid",
      freeQuotaAvailable: false,
      billingRequired: true,
      balanceLabel: "خطة مجانية",
      quotaDetail: `${userLabel} · لا يضمن رصيد فيديو مجاني`,
      message: `الحساب متصل (${userLabel})، لكن Hugging Face لا يوفر غالباً حصة فيديو مجانية دائمة بدون رصيد أو خطة Pro. استخدم الوضع المدفوع أو تأكد من الرصيد قبل الإرسال.`,
    };
  } catch (err) {
    return {
      ...base,
      configured: true,
      status: "error",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: `تعذر الاتصال بـ Hugging Face: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}

async function checkReplicateProvider(checkedAt: string): Promise<VideoProviderReport> {
  const defaultModel = "wavespeedai/wan-2.1-t2v-480p";
  const base: Omit<VideoProviderReport, "configured" | "status" | "freeQuotaAvailable" | "billingRequired" | "message"> = {
    id: "replicate",
    name: PROVIDER_DISPLAY_NAMES.replicate,
    envVarName: PROVIDER_ENV_KEYS.replicate,
    tier: "free_trial",
    tierLabelAr: "رصيد تجريبي / مدفوع",
    selectedModel: defaultModel,
    availableModels: ["wavespeedai/wan-2.1-t2v-480p", "wavespeedai/wan-2.1-i2v-480p"],
    supportsTextToVideo: true,
    supportsImageToVideo: true,
    checkedAt,
  };

  if (!hasRealSecret("REPLICATE_API_TOKEN")) {
    return {
      ...base,
      configured: false,
      status: "not_configured",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: "أضف REPLICATE_API_TOKEN في Settings > Secrets لتشغيل Wan 2.1 وLTX-Video عبر Replicate.",
      note: "بعض الحسابات الجديدة تحصل على رصيد تجريبي محدود؛ واجهة API تعمل بالدفع حسب الاستخدام.",
    };
  }

  try {
    const res = await fetch("https://api.replicate.com/v1/account", {
      headers: { Authorization: `Bearer ${getSecret("REPLICATE_API_TOKEN")}` },
      signal: AbortSignal.timeout(PROVIDER_CHECK_TIMEOUT_MS),
    });

    if (!res.ok) {
      return {
        ...base,
        configured: true,
        status: "error",
        freeQuotaAvailable: false,
        billingRequired: true,
        message: `تعذر التحقق من حساب Replicate (HTTP ${res.status}).`,
      };
    }

    const json = (await res.json()) as { username?: string; type?: string };
    const handle = json.username ? `@${json.username}` : "متصل";

    return {
      ...base,
      configured: true,
      status: "available_paid",
      freeQuotaAvailable: false,
      billingRequired: true,
      quotaDetail: `الحساب: ${handle} (الدفع حسب الثانية)`,
      message: `حساب Replicate متصل (${handle}). لا يتيح API قراءة الرصيد المجاني مباشرة، لذلك يتطلب تأكيدك قبل أي طلب.`,
    };
  } catch (err) {
    return {
      ...base,
      configured: true,
      status: "error",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: `تعذر الاتصال بـ Replicate: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}

async function checkFalProvider(checkedAt: string): Promise<VideoProviderReport> {
  const defaultModel = "fal-ai/wan-t2v";
  const base: Omit<VideoProviderReport, "configured" | "status" | "freeQuotaAvailable" | "billingRequired" | "message"> = {
    id: "fal",
    name: PROVIDER_DISPLAY_NAMES.fal,
    envVarName: PROVIDER_ENV_KEYS.fal,
    tier: "free_trial",
    tierLabelAr: "مدفوع / تجارب محدودة",
    selectedModel: defaultModel,
    availableModels: ["fal-ai/wan-t2v", "fal-ai/wan-i2v", "fal-ai/veo3.1"],
    supportsTextToVideo: true,
    supportsImageToVideo: true,
    checkedAt,
  };

  if (!hasRealSecret("FAL_KEY")) {
    return {
      ...base,
      configured: false,
      status: "not_configured",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: "أضف FAL_KEY في Settings > Secrets لتفعيل نماذج Wan وVeo عبر fal.ai.",
      note: "واجهة fal.ai API تتطلب رصيداً مدفوعاً عند التشغيل البرمجي.",
    };
  }

  return {
    ...base,
    configured: true,
    status: "available_paid",
    freeQuotaAvailable: false,
    billingRequired: true,
    quotaDetail: "لا يوفر فحص رصيد مجاني عبر API",
    message: "مفتاح FAL_KEY مهيأ على الخادم. يُعامل كطلب مدفوع ويتطلب تأكيدك قبل كل عملية توليد.",
  };
}

async function checkRunwayProvider(checkedAt: string): Promise<VideoProviderReport> {
  const defaultModel = "gen4_turbo";
  const base: Omit<VideoProviderReport, "configured" | "status" | "freeQuotaAvailable" | "billingRequired" | "message"> = {
    id: "runway",
    name: PROVIDER_DISPLAY_NAMES.runway,
    envVarName: PROVIDER_ENV_KEYS.runway,
    tier: "paid_only",
    tierLabelAr: "مدفوع (رصيد مسبق)",
    selectedModel: defaultModel,
    availableModels: ["gen4_turbo", "gen3a_turbo"],
    supportsTextToVideo: true,
    supportsImageToVideo: true,
    checkedAt,
  };

  if (!hasRealSecret("RUNWAYML_API_SECRET")) {
    return {
      ...base,
      configured: false,
      status: "not_configured",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: "أضف RUNWAYML_API_SECRET في Settings > Secrets لتفعيل Runway Dev API وفحص رصيد الكريديت تلقائياً.",
    };
  }

  try {
    const res = await fetch("https://api.dev.runwayml.com/v1/organization", {
      headers: {
        Authorization: `Bearer ${getSecret("RUNWAYML_API_SECRET")}`,
        "X-Runway-Version": "2024-11-06",
      },
      signal: AbortSignal.timeout(PROVIDER_CHECK_TIMEOUT_MS),
    });

    if (!res.ok) {
      return {
        ...base,
        configured: true,
        status: "error",
        freeQuotaAvailable: false,
        billingRequired: true,
        message: `تعذر التحقق من رصيد Runway API (HTTP ${res.status}).`,
      };
    }

    const json = (await res.json()) as { creditBalance?: number };
    const credits = Number(json.creditBalance ?? 0);
    const balanceLabel = `${credits} credits`;

    if (credits <= 0) {
      return {
        ...base,
        configured: true,
        status: "quota_exhausted",
        freeQuotaAvailable: false,
        billingRequired: true,
        balanceLabel,
        quotaDetail: `الرصيد المتبقي: ${credits} credit`,
        message: "انتهى رصيد الكريديت في حساب Runway Dev API.",
      };
    }

    return {
      ...base,
      configured: true,
      status: "available_paid",
      freeQuotaAvailable: false,
      billingRequired: true,
      balanceLabel,
      quotaDetail: `الرصيد المتاح: ${credits} credits`,
      message: `متصل بـ Runway Dev API برصيد ${credits} credits. يتطلب تأكيدك قبل أي طلب مدفوع.`,
    };
  } catch (err) {
    return {
      ...base,
      configured: true,
      status: "error",
      freeQuotaAvailable: false,
      billingRequired: true,
      message: `تعذر الاتصال بـ Runway API: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}

/**
 * Checks all configured and supported AI video providers in parallel using
 * read-only metadata/account/balance endpoints. Never triggers billed jobs.
 */
export async function checkAllVideoProviders(): Promise<MultiProviderAvailabilityReport> {
  const checkedAt = new Date().toISOString();
  const providers = await Promise.all([
    checkVeoProvider(checkedAt),
    checkSiliconFlowProvider(checkedAt),
    checkHuggingFaceProvider(checkedAt),
    checkReplicateProvider(checkedAt),
    checkFalProvider(checkedAt),
    checkRunwayProvider(checkedAt),
  ]);

  const anyConfigured = providers.some((p) => p.configured);
  const freeProviders = providers.filter((p) => p.status === "available_free");
  const paidProviders = providers.filter((p) => p.status === "available_paid");

  const recommendedFreeProviderId = freeProviders[0]?.id ?? null;

  const paidOrder: VideoProviderId[] = ["veo", "siliconflow", "runway", "huggingface", "replicate", "fal"];
  const recommendedPaid =
    freeProviders[0] ??
    paidOrder
      .map((id) => paidProviders.find((p) => p.id === id))
      .find((p): p is VideoProviderReport => Boolean(p)) ??
    null;
  const recommendedPaidProviderId = recommendedPaid?.id ?? null;

  const veo = providers.find((p) => p.id === "veo")!;
  const freeGenerationAvailable = freeProviders.length > 0;
  const paidGenerationAvailable = freeProviders.length > 0 || paidProviders.length > 0;

  let summaryMessage: string;
  if (freeGenerationAvailable) {
    const names = freeProviders.map((p) => p.name).join("، ");
    summaryMessage = `يتوفر توليد فيديو مجاني الآن عبر: ${names}.`;
  } else if (paidGenerationAvailable) {
    const names = paidProviders.map((p) => p.name).join("، ");
    summaryMessage = `لا توجد حصة مجانية متاحة حالياً لتوليد الفيديو. المزوّدون الجاهزون في الوضع المدفوع (بتأكيدك الصريح): ${names}. يمكنك أيضاً تعديل فيديوهاتك مجاناً في المحرر.`;
  } else {
    summaryMessage =
      "توليد الفيديو بالذكاء الاصطناعي غير متاح حالياً عبر أي مزوّد مهيأ (لا يوجد نموذج Veo نشط ولا مفاتيح لمزوّدين آخرين بحصة متاحة). يمكنك رفع فيديوهاتك وتعديلها بالذكاء الاصطناعي مجاناً الآن في «تحرير الفيديو AI».";
  }

  return {
    checkedAt,
    providers,
    anyConfigured,
    freeGenerationAvailable,
    paidGenerationAvailable,
    recommendedFreeProviderId,
    recommendedPaidProviderId,
    editorFallbackRecommended: !freeGenerationAvailable,
    summaryMessage,
    veoStatus: veo.status,
    selectedModel: veo.selectedModel,
  };
}

// ============================================================================
// Provider Execution Runners (Strict Real API Calls, Zero Fake Output)
// ============================================================================

function mapProviderError(providerId: VideoProviderId, err: unknown): string {
  const name = PROVIDER_DISPLAY_NAMES[providerId];
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403|Unauthorized|Forbidden/i.test(raw)) {
    return `تم رفض الوصول إلى ${name}. تأكد من صلاحية المفتاح والصلاحيات (${PROVIDER_ENV_KEYS[providerId]}).`;
  }
  if (/RESOURCE_EXHAUSTED|429|quota|insufficient|balance|credit|billing|payment/i.test(raw)) {
    return `الحصة أو الرصيد غير كافٍ لدى ${name}. لم يتم توليد أي فيديو.`;
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return `النموذج المطلوب غير متاح حالياً لدى ${name}.`;
  }
  if (/SAFETY|PROHIBITED|blocked|policy|nsfw|raiMediaFiltered|moderation/i.test(raw)) {
    return `تم رفض الوصف أو الصورة وفق سياسات الأمان الخاصة بـ ${name}.`;
  }
  if (/timeout|timed out|ETIMEDOUT|AbortError/i.test(raw)) {
    return `انتهت مهلة التوليد لدى ${name}. يرجى المحاولة لاحقاً بمدة أقصر.`;
  }
  return `تعذر توليد الفيديو عبر ${name}: ${raw}`;
}

async function runVeoJob(params: {
  job: VideoJob;
  modelName: string;
  finalPrompt: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string }> {
  const { job, modelName, finalPrompt, imageDataBase64, imageMimeType } = params;
  const apiAspectRatio = job.aspectRatio === "9:16" ? "9:16" : "16:9";
  const clampedDuration = Math.max(4, Math.min(8, Math.round(job.durationSeconds || 6)));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const payload: any = {
    model: modelName,
    prompt: finalPrompt,
    config: {
      aspectRatio: apiAspectRatio,
      durationSeconds: clampedDuration,
      numberOfVideos: 1,
    },
  };

  if (job.mode === "image" && imageDataBase64 && imageMimeType) {
    payload.image = { imageBytes: imageDataBase64, mimeType: imageMimeType };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const modelsApi = (mediaBetaAi as any).models;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const operationsApi = (mediaBetaAi as any).operations;
  if (typeof modelsApi?.generateVideos !== "function") {
    throw new Error("Official Veo generateVideos endpoint is unavailable.");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let operation: any = await modelsApi.generateVideos(payload);
  const startedAt = Date.now();
  while (!operation?.done) {
    if (Date.now() - startedAt > VIDEO_JOB_TIMEOUT_MS) {
      throw new Error("Veo operation timed out.");
    }
    await sleep(8000);
    operation = await operationsApi.getVideosOperation({ operation });
  }

  if (operation?.error) {
    throw new Error(operation.error.message || JSON.stringify(operation.error));
  }

  const generated = operation?.response?.generatedVideos?.[0]?.video;
  if (!generated) {
    const reasons = operation?.response?.raiMediaFilteredReasons;
    if (Array.isArray(reasons) && reasons.length > 0) {
      throw new Error(`SAFETY: ${reasons.join(" | ")}`);
    }
    throw new Error("لم يُرجع نموذج Veo أي ملف فيديو.");
  }

  let buffer: Buffer;
  if (generated.videoBytes) {
    buffer = Buffer.from(generated.videoBytes, "base64");
  } else if (generated.uri) {
    buffer = await downloadVideoBuffer(String(generated.uri), "veo", {
      "x-goog-api-key": getSecret("GEMINI_API_KEY"),
    });
  } else {
    throw new Error("استجابة Veo لا تحتوي على بيانات الفيديو.");
  }
  return { buffer, mimeType: generated.mimeType || "video/mp4" };
}

async function runSiliconFlowJob(params: {
  job: VideoJob;
  finalPrompt: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const { job, finalPrompt, imageDataBase64, imageMimeType } = params;
  const apiKey = getSecret("SILICONFLOW_API_KEY");
  const isImage = job.mode === "image" && imageDataBase64 && imageMimeType;
  const modelUsed = isImage
    ? "Wan-AI/Wan2.1-I2V-14B-720P-Turbo"
    : "Wan-AI/Wan2.1-T2V-14B-720P-Turbo";
  const imageSize =
    job.aspectRatio === "9:16"
      ? "720x1280"
      : job.aspectRatio === "1:1"
      ? "960x960"
      : "1280x720";

  const body: Record<string, unknown> = {
    model: modelUsed,
    prompt: finalPrompt,
    image_size: imageSize,
  };
  if (isImage) {
    body.image = `data:${imageMimeType};base64,${imageDataBase64}`;
  }

  const submitRes = await fetch("https://api.siliconflow.com/v1/video/submit", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => "");
    throw new Error(`HTTP ${submitRes.status}: ${errText.slice(0, 240)}`);
  }

  const submitJson = (await submitRes.json()) as { requestId?: string };
  const requestId = submitJson.requestId;
  if (!requestId) {
    throw new Error("SiliconFlow did not return a requestId.");
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < VIDEO_JOB_TIMEOUT_MS) {
    await sleep(6000);
    const statusRes = await fetch("https://api.siliconflow.com/v1/video/status", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ requestId }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!statusRes.ok) {
      const errText = await statusRes.text().catch(() => "");
      throw new Error(`Status HTTP ${statusRes.status}: ${errText.slice(0, 200)}`);
    }
    const statusJson = (await statusRes.json()) as {
      status?: string;
      reason?: string;
      results?: { videos?: Array<{ url?: string }> };
    };
    if (statusJson.status === "Succeed") {
      const videoUrl = statusJson.results?.videos?.[0]?.url;
      if (!videoUrl) {
        throw new Error("SiliconFlow returned no video URL.");
      }
      const buffer = await downloadVideoBuffer(videoUrl, "siliconflow");
      return { buffer, mimeType: "video/mp4", modelUsed };
    }
    if (statusJson.status === "Failed") {
      throw new Error(statusJson.reason || "SiliconFlow generation failed.");
    }
  }
  throw new Error("SiliconFlow video operation timed out.");
}

async function runHuggingFaceJob(params: {
  job: VideoJob;
  finalPrompt: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const { job, finalPrompt, imageDataBase64, imageMimeType } = params;
  const client = new InferenceClient(getSecret("HF_TOKEN"));
  const isImage = job.mode === "image" && imageDataBase64 && imageMimeType;

  let videoBlob: Blob;
  let modelUsed: string;
  if (isImage) {
    modelUsed = "Wan-AI/Wan2.1-I2V-14B-720P";
    const imageBytes = Buffer.from(imageDataBase64, "base64");
    videoBlob = await client.imageToVideo({
      model: modelUsed,
      inputs: new Blob([imageBytes], { type: imageMimeType }),
      provider: "auto",
      parameters: { prompt: finalPrompt },
    });
  } else {
    modelUsed = "Wan-AI/Wan2.2-TI2V-5B";
    videoBlob = await client.textToVideo({
      model: modelUsed,
      inputs: finalPrompt,
      provider: "auto",
    });
  }

  const buffer = Buffer.from(await videoBlob.arrayBuffer());
  if (buffer.byteLength === 0) {
    throw new Error("Hugging Face returned an empty video response.");
  }
  if (buffer.byteLength > MAX_VIDEO_DOWNLOAD_BYTES) {
    throw new Error("Hugging Face video exceeds max safe size.");
  }
  return { buffer, mimeType: videoBlob.type || "video/mp4", modelUsed };
}

async function runReplicateJob(params: {
  job: VideoJob;
  finalPrompt: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const { job, finalPrompt, imageDataBase64, imageMimeType } = params;
  const token = getSecret("REPLICATE_API_TOKEN");
  const isImage = job.mode === "image" && imageDataBase64 && imageMimeType;
  const modelUsed = isImage
    ? "wavespeedai/wan-2.1-i2v-480p"
    : "wavespeedai/wan-2.1-t2v-480p";

  const input: Record<string, unknown> = {
    prompt: finalPrompt,
    aspect_ratio: job.aspectRatio,
  };
  if (isImage) {
    input.image = `data:${imageMimeType};base64,${imageDataBase64}`;
  }

  const createRes = await fetch(`https://api.replicate.com/v1/models/${modelUsed}/predictions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ input }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    throw new Error(`HTTP ${createRes.status}: ${errText.slice(0, 240)}`);
  }

  let pred = (await createRes.json()) as {
    status?: string;
    error?: string;
    output?: string | string[];
    urls?: { get?: string };
  };

  const getUrl = pred.urls?.get;
  if (!getUrl) throw new Error("Replicate did not return a polling URL.");

  const parsedGet = new URL(getUrl);
  if (parsedGet.protocol !== "https:" || parsedGet.hostname !== "api.replicate.com") {
    throw new Error("Unexpected Replicate polling URL host.");
  }

  const startedAt = Date.now();
  while (pred.status === "starting" || pred.status === "processing") {
    if (Date.now() - startedAt > VIDEO_JOB_TIMEOUT_MS) {
      throw new Error("Replicate prediction timed out.");
    }
    await sleep(5000);
    const pollRes = await fetch(parsedGet, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!pollRes.ok) {
      throw new Error(`Replicate polling failed: HTTP ${pollRes.status}`);
    }
    pred = (await pollRes.json()) as typeof pred;
  }

  if (pred.status !== "succeeded") {
    throw new Error(pred.error || `Replicate prediction ended with status: ${pred.status}`);
  }

  const outUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  if (!outUrl || typeof outUrl !== "string") {
    throw new Error("Replicate returned no video URL.");
  }
  const buffer = await downloadVideoBuffer(outUrl, "replicate");
  return { buffer, mimeType: "video/mp4", modelUsed };
}

async function runFalJob(params: {
  job: VideoJob;
  finalPrompt: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const { job, finalPrompt, imageDataBase64, imageMimeType } = params;
  const falKey = getSecret("FAL_KEY");
  const isImage = job.mode === "image" && imageDataBase64 && imageMimeType;
  const modelUsed = isImage ? "fal-ai/wan-i2v" : "fal-ai/wan-t2v";

  const payload: Record<string, unknown> = {
    prompt: finalPrompt,
    aspect_ratio: job.aspectRatio,
  };
  if (isImage) {
    payload.image_url = `data:${imageMimeType};base64,${imageDataBase64}`;
  }

  const submitRes = await fetch(`https://queue.fal.run/${modelUsed}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => "");
    throw new Error(`HTTP ${submitRes.status}: ${errText.slice(0, 240)}`);
  }

  const queueInfo = (await submitRes.json()) as {
    status_url?: string;
    response_url?: string;
  };
  if (!queueInfo.status_url || !queueInfo.response_url) {
    throw new Error("fal.ai did not return queue URLs.");
  }
  const statusUrl = new URL(queueInfo.status_url);
  const responseUrl = new URL(queueInfo.response_url);
  if (
    statusUrl.protocol !== "https:" ||
    statusUrl.hostname !== "queue.fal.run" ||
    responseUrl.protocol !== "https:" ||
    responseUrl.hostname !== "queue.fal.run"
  ) {
    throw new Error("Unexpected fal.ai queue URL host.");
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < VIDEO_JOB_TIMEOUT_MS) {
    await sleep(5000);
    const pollRes = await fetch(statusUrl, {
      headers: { Authorization: `Key ${falKey}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!pollRes.ok) {
      throw new Error(`fal.ai status failed: HTTP ${pollRes.status}`);
    }
    const statusJson = (await pollRes.json()) as { status?: string; error?: string };
    if (statusJson.status === "COMPLETED") {
      const resultRes = await fetch(responseUrl, {
        headers: { Authorization: `Key ${falKey}` },
        signal: AbortSignal.timeout(25_000),
      });
      if (!resultRes.ok) {
        throw new Error(`fal.ai result fetch failed: HTTP ${resultRes.status}`);
      }
      const resultJson = (await resultRes.json()) as { video?: { url?: string } };
      const videoUrl = resultJson.video?.url;
      if (!videoUrl) {
        throw new Error("fal.ai returned no video URL.");
      }
      const buffer = await downloadVideoBuffer(videoUrl, "fal");
      return { buffer, mimeType: "video/mp4", modelUsed };
    }
    if (statusJson.status === "FAILED") {
      throw new Error(statusJson.error || "fal.ai generation failed.");
    }
  }
  throw new Error("fal.ai queue job timed out.");
}

async function runRunwayJob(params: {
  job: VideoJob;
  finalPrompt: string;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<{ buffer: Buffer; mimeType: string; modelUsed: string }> {
  const { job, finalPrompt, imageDataBase64, imageMimeType } = params;
  const apiKey = getSecret("RUNWAYML_API_SECRET");
  const isImage = job.mode === "image" && imageDataBase64 && imageMimeType;
  const modelUsed = "gen4_turbo";
  const ratio =
    job.aspectRatio === "9:16"
      ? "720:1280"
      : job.aspectRatio === "1:1"
      ? "960:960"
      : "1280:720";
  const duration = job.durationSeconds >= 7 ? 10 : 5;

  const endpoint = isImage
    ? "https://api.dev.runwayml.com/v1/image_to_video"
    : "https://api.dev.runwayml.com/v1/text_to_video";

  const body: Record<string, unknown> = {
    model: modelUsed,
    promptText: finalPrompt,
    ratio,
    duration,
  };
  if (isImage) {
    body.promptImage = `data:${imageMimeType};base64,${imageDataBase64}`;
  }

  const createRes = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Runway-Version": "2024-11-06",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => "");
    throw new Error(`HTTP ${createRes.status}: ${errText.slice(0, 240)}`);
  }

  const createJson = (await createRes.json()) as { id?: string };
  if (!createJson.id) {
    throw new Error("Runway API did not return a task id.");
  }

  const taskId = encodeURIComponent(createJson.id);
  const startedAt = Date.now();
  while (Date.now() - startedAt < VIDEO_JOB_TIMEOUT_MS) {
    await sleep(6000);
    const taskRes = await fetch(`https://api.dev.runwayml.com/v1/tasks/${taskId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "X-Runway-Version": "2024-11-06",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!taskRes.ok) {
      throw new Error(`Runway task polling failed: HTTP ${taskRes.status}`);
    }
    const taskJson = (await taskRes.json()) as {
      status?: string;
      output?: string[];
      failure?: string;
    };
    if (taskJson.status === "SUCCEEDED") {
      const videoUrl = taskJson.output?.[0];
      if (!videoUrl) {
        throw new Error("Runway returned no video URL.");
      }
      const buffer = await downloadVideoBuffer(videoUrl, "runway");
      return { buffer, mimeType: "video/mp4", modelUsed };
    }
    if (taskJson.status === "FAILED") {
      throw new Error(taskJson.failure || "Runway generation failed.");
    }
  }
  throw new Error("Runway video generation timed out.");
}

/**
 * Runs a real AI video generation job against the selected legitimate provider.
 * Never simulates success and always reports exact errors back to the user.
 */
export async function runVideoGenerationJob(params: {
  job: VideoJob;
  providerId: VideoProviderId;
  modelName: string;
  billingMode: VideoBillingMode;
  imageDataBase64?: string;
  imageMimeType?: string;
}): Promise<void> {
  const { job, providerId, modelName, billingMode, imageDataBase64, imageMimeType } = params;
  const providerName = PROVIDER_DISPLAY_NAMES[providerId];

  try {
    const finalPrompt = composeVideoPrompt({
      prompt: job.enhancedPrompt || job.prompt,
      style: job.style,
      cameraMovement: job.cameraMovement,
      aspectRatio: job.aspectRatio,
    });

    let result: { buffer: Buffer; mimeType: string; modelUsed?: string };
    switch (providerId) {
      case "veo":
        result = await runVeoJob({
          job,
          modelName,
          finalPrompt,
          imageDataBase64,
          imageMimeType,
        });
        break;
      case "siliconflow":
        result = await runSiliconFlowJob({
          job,
          finalPrompt,
          imageDataBase64,
          imageMimeType,
        });
        break;
      case "huggingface":
        result = await runHuggingFaceJob({
          job,
          finalPrompt,
          imageDataBase64,
          imageMimeType,
        });
        break;
      case "replicate":
        result = await runReplicateJob({
          job,
          finalPrompt,
          imageDataBase64,
          imageMimeType,
        });
        break;
      case "fal":
        result = await runFalJob({
          job,
          finalPrompt,
          imageDataBase64,
          imageMimeType,
        });
        break;
      case "runway":
        result = await runRunwayJob({
          job,
          finalPrompt,
          imageDataBase64,
          imageMimeType,
        });
        break;
    }

    saveVideoFile(job.id, result.buffer);
    updateVideoJob(job.id, {
      status: "completed",
      hasFile: true,
      fileSizeBytes: result.buffer.byteLength,
      mimeType: result.mimeType,
      modelName: result.modelUsed ?? modelName,
      providerName,
      billingMode,
      completedAt: new Date().toISOString(),
    });
    addLog(
      "tool",
      `تم توليد فيديو عبر ${providerName}`,
      `${job.prompt.slice(0, 70)} (${billingMode === "free" ? "مجاني" : "مدفوع"})`,
      "success"
    );
  } catch (err) {
    const errorMessage = mapProviderError(providerId, err);
    updateVideoJob(job.id, {
      status: "failed",
      errorMessage,
      providerName,
      completedAt: new Date().toISOString(),
    });
    addLog("system", `فشل توليد الفيديو (${providerName})`, errorMessage, "error");
  }
}
