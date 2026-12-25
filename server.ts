import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import type {
  EditorMediaAsset,
  EditorProject,
  EditorSubtitleLang,
  ImagePreset,
  Language,
  Priority,
  TimelineClip,
  VideoAspectRatio,
  VideoBillingMode,
  VideoProviderId,
  VideoStyle,
  VoiceProviderId,
} from "./shared/types.ts";
import { audioAi, hasApiKey, TRANSCRIBE_MODEL, TTS_MODEL } from "./server/ai.ts";
import { runAgentTurn } from "./server/agent.ts";
import {
  addDeviceFile,
  addEditorMedia,
  addImageCreation,
  addLog,
  addMessage,
  addVoiceCreation,
  clearChat,
  countVideosCreatedToday,
  createApproval,
  createAutomation,
  createEditorExportJob,
  createTask,
  createVideoJob,
  decideApproval,
  deleteAutomationById,
  deleteDraftById,
  deleteEditorExportById,
  deleteEditorMediaById,
  deleteEditorMusicById,
  deleteImageCreationById,
  deleteMemoryById,
  deleteTaskById,
  deleteVideoJobById,
  deleteVoiceCreationById,
  EDITOR_EXPORTS_DIR,
  EDITOR_MEDIA_DIR,
  EDITOR_MUSIC_DIR,
  EDITOR_THUMBS_DIR,
  ensureEditorDirs,
  ensureImagesDir,
  ensureVoiceDir,
  getEditorExports,
  getEditorMedia,
  getEditorMusic,
  getEditorProject,
  getImages,
  getState,
  getVoices,
  IMAGES_DIR,
  VOICE_DIR,
  getVideoFilePath,
  makeId,
  safeResolveInside,
  saveEditorProject,
  saveMemory,
  updateAutomation,
  updateDeviceApp,
  updateDeviceFile,
  updateDraft,
  updateEditorExportJob,
  updatePermissions,
  updateSettings,
  updateTask,
  upsertEditorMusic,
  containsSensitiveSecret,
} from "./server/store.ts";
import {
  checkAllVideoProviders,
  enhanceVideoPrompt,
  getProviderDisplayName,
  MAX_DAILY_VIDEOS,
  runVideoGenerationJob,
  VALID_VIDEO_PROVIDERS,
} from "./server/video.ts";
import {
  analyzeUploadedAsset,
  AUTHORIZED_VOICES,
  checkVoiceProvidersAvailability,
  cleanupAudioWithFfmpeg,
  generateOrEditImage,
  generateVoiceWithProvider,
  ingestUploadedAudioWithFfmpeg,
  mergeAudiosWithFfmpeg,
  probeAudioDuration,
  transcribeAudioBuffer,
  trimAudioWithFfmpeg,
  VoiceApiError,
} from "./server/mediaStudio.ts";
import {
  detectSilences,
  ensureBuiltinMusicTracks,
  estimateProjectDuration,
  extractThumbnail,
  extractWaveform,
  probeMedia,
  renderProjectExport,
} from "./server/editorEngine.ts";
import {
  analyzeAndPlanVideoEdit,
  generateAutoSubtitles,
  sliceClipRemovingSilences,
} from "./server/editorAi.ts";

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: "18mb" }));

// Lightweight health check for hosting providers.
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, app: "Dirha Blasti", timestamp: new Date().toISOString() });
});

// Workspace snapshot
app.get("/api/workspace", (_req, res) => {
  res.json(getState());
});

// Clear chat
app.post("/api/chat/clear", (_req, res) => {
  res.json(clearChat());
});

// SSE Agent execution
app.post("/api/agent/run", async (req, res) => {
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt : "";
  const priority = (["urgent", "high", "medium", "low"].includes(req.body?.priority)
    ? req.body.priority
    : "medium") as Priority;
  const language = (["ar", "ary", "fr", "en"].includes(req.body?.language)
    ? req.body.language
    : "ar") as Language;

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let closed = false;

  // In Node.js 18+, req 'close' fires immediately after the JSON body is read.
  // Track res 'close' only to avoid writing to a disconnected socket—never auto-abort the agent.
  res.on("close", () => {
    if (!res.writableEnded) {
      closed = true;
    }
  });

  const keepalive = setInterval(() => {
    if (closed || res.writableEnded) return;
    res.write(": keepalive\n\n");
  }, 10_000);

  const emit = (event: unknown) => {
    if (closed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    await runAgentTurn({
      prompt,
      priority,
      language,
      source: "user",
      emit,
    });
  } finally {
    clearInterval(keepalive);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Approvals
app.post("/api/approvals/:id/decide", (req, res) => {
  const decision = req.body?.decision === "approved" ? "approved" : req.body?.decision === "rejected" ? "rejected" : null;
  if (!decision) {
    res.status(400).json({ error: "Invalid decision" });
    return;
  }
  const result = decideApproval(req.params.id, decision);
  if (!result) {
    res.status(404).json({ error: "Approval not found" });
    return;
  }
  res.json({ ...result, state: getState() });
});

// Tasks CRUD
app.post("/api/tasks", (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) {
    res.status(400).json({ error: "Title is required" });
    return;
  }
  const task = createTask({
    title,
    dueTime: typeof req.body.dueTime === "string" ? req.body.dueTime : undefined,
    category: req.body.category || "personal",
    priority: req.body.priority || "medium",
    notes: typeof req.body.notes === "string" ? req.body.notes : undefined,
  });
  addLog("tool", "إضافة مهمة يدوياً", task.title, "info");
  res.json({ task, state: getState() });
});

app.patch("/api/tasks/:id", (req, res) => {
  const task = updateTask(req.params.id, req.body ?? {});
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  res.json({ task, state: getState() });
});

app.delete("/api/tasks/:id", (req, res) => {
  const removed = deleteTaskById(req.params.id);
  if (!removed) {
    res.status(404).json({ error: "Task not found" });
    return;
  }
  addLog("tool", "حذف مهمة", removed.title, "info");
  res.json({ ok: true, state: getState() });
});

// Drafts CRUD + request send approval
app.patch("/api/drafts/:id", (req, res) => {
  const draft = updateDraft(req.params.id, req.body ?? {});
  if (!draft) {
    res.status(404).json({ error: "Draft not found" });
    return;
  }
  res.json({ draft, state: getState() });
});

app.post("/api/drafts/:id/request-send", (req, res) => {
  const state = getState();
  const draft = state.drafts.find((d) => d.id === req.params.id);
  if (!draft) {
    res.status(404).json({ error: "Draft not found" });
    return;
  }
  const actionType =
    draft.type === "email" ? "send_email" : draft.type === "post" ? "publish_post" : "send_message";
  updateDraft(draft.id, { status: "awaiting_approval" });
  const approval = createApproval({
    actionType,
    title:
      actionType === "publish_post"
        ? `نشر: ${draft.title}`
        : actionType === "send_email"
        ? `إرسال إيميل: ${draft.title}`
        : `إرسال رسالة: ${draft.title}`,
    summary: `اعتماد ${actionType === "publish_post" ? "نشر" : "إرسال"} «${draft.title}»${
      draft.recipient ? ` إلى ${draft.recipient}` : ""
    }.`,
    riskLevel: "high",
    payload: { draftId: draft.id },
  });
  res.json({ approval, state: getState() });
});

app.delete("/api/drafts/:id", (req, res) => {
  const ok = deleteDraftById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Draft not found" });
    return;
  }
  res.json({ ok: true, state: getState() });
});

// Memories CRUD
app.post("/api/memories", (req, res) => {
  const key = typeof req.body?.key === "string" ? req.body.key.trim() : "";
  const value = typeof req.body?.value === "string" ? req.body.value.trim() : "";
  if (!key || !value) {
    res.status(400).json({ error: "Key and value are required" });
    return;
  }
  if (containsSensitiveSecret(`${key} ${value}`)) {
    addLog("security", "حظر حفظ بيانات حساسة", "رفض المستخدم/النظام حفظ كلمة مرور أو رمز سري.", "warning");
    res.status(400).json({ error: "لحماية أمنك، لا يمكن حفظ كلمات المرور أو الرموز السرية في الذاكرة." });
    return;
  }
  const memory = saveMemory(key, value, typeof req.body.category === "string" ? req.body.category : "general");
  addLog("tool", "حفظ تفضيل يدوياً", memory.key, "info");
  res.json({ memory, state: getState() });
});

app.delete("/api/memories/:id", (req, res) => {
  const ok = deleteMemoryById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Memory not found" });
    return;
  }
  res.json({ ok: true, state: getState() });
});

// Automations CRUD + Run Now
app.post("/api/automations", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!name || !prompt) {
    res.status(400).json({ error: "Name and prompt are required" });
    return;
  }
  const item = createAutomation({
    name,
    description: typeof req.body.description === "string" ? req.body.description : "",
    schedule: typeof req.body.schedule === "string" ? req.body.schedule : "يومياً",
    intervalMinutes: Number(req.body.intervalMinutes ?? 1440),
    prompt,
    enabled: Boolean(req.body.enabled),
  });
  addLog("automation", "إنشاء أتمتة", item.name, "info");
  res.json({ automation: item, state: getState() });
});

app.patch("/api/automations/:id", (req, res) => {
  const existing = getState().automations.find((a) => a.id === req.params.id);
  const patch = { ...(req.body ?? {}) };
  if (existing && patch.enabled === true && !existing.lastRunAt) {
    patch.lastRunAt = new Date().toISOString();
  }
  const item = updateAutomation(req.params.id, patch);
  if (!item) {
    res.status(404).json({ error: "Automation not found" });
    return;
  }
  res.json({ automation: item, state: getState() });
});

app.post("/api/automations/:id/run", async (req, res) => {
  const state = getState();
  const item = state.automations.find((a) => a.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: "Automation not found" });
    return;
  }
  const language = (["ar", "ary", "fr", "en"].includes(req.body?.language)
    ? req.body.language
    : "ar") as Language;
  const controller = new AbortController();
  const result = await runAgentTurn({
    prompt: `[أتمتة: ${item.name}] ${item.prompt}`,
    priority: "medium",
    language,
    source: "automation",
    signal: controller.signal,
    emit: () => {},
  });
  updateAutomation(item.id, {
    lastRunAt: new Date().toISOString(),
    lastStatus: result.ok ? "success" : "error",
  });
  res.json({ ok: result.ok, replyText: result.replyText, state: getState() });
});

app.delete("/api/automations/:id", (req, res) => {
  const ok = deleteAutomationById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Automation not found" });
    return;
  }
  res.json({ ok: true, state: getState() });
});

// Device: files, apps, settings, permissions
app.post("/api/device/files", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) {
    res.status(400).json({ error: "File name is required" });
    return;
  }
  const file = addDeviceFile({
    name,
    folder: typeof req.body.folder === "string" ? req.body.folder : "غير مصنف",
    mimeType: typeof req.body.mimeType === "string" ? req.body.mimeType : "application/octet-stream",
    sizeLabel: typeof req.body.sizeLabel === "string" ? req.body.sizeLabel : "—",
  });
  addLog("tool", "إضافة ملف للتنظيم", file.name, "info");
  res.json({ file, state: getState() });
});

app.patch("/api/device/files/:id", (req, res) => {
  const file = updateDeviceFile(req.params.id, req.body ?? {});
  if (!file) {
    res.status(404).json({ error: "File not found" });
    return;
  }
  res.json({ file, state: getState() });
});

app.post("/api/device/files/:id/request-delete", (req, res) => {
  const state = getState();
  const file = state.files.find((f) => f.id === req.params.id);
  if (!file) {
    res.status(404).json({ error: "File not found" });
    return;
  }
  const approval = createApproval({
    actionType: "delete_file",
    title: `حذف الملف: ${file.name}`,
    summary: `سيتم حذف الملف «${file.name}» من مجلد «${file.folder}» بعد موافقتك.`,
    riskLevel: "high",
    payload: { fileId: file.id },
  });
  res.json({ approval, state: getState() });
});

app.patch("/api/device/apps/:id", (req, res) => {
  const appItem = updateDeviceApp(req.params.id, req.body ?? {});
  if (!appItem) {
    res.status(404).json({ error: "App not found" });
    return;
  }
  res.json({ app: appItem, state: getState() });
});

app.patch("/api/device/permissions", (req, res) => {
  const permissions = updatePermissions(req.body ?? {});
  addLog("security", "تحديث الصلاحيات", JSON.stringify(req.body ?? {}), "info");
  res.json({ permissions, state: getState() });
});

app.patch("/api/device/settings", (req, res) => {
  const settings = updateSettings(req.body ?? {});
  res.json({ settings, state: getState() });
});

// Audio: Transcription (gemini-3.5-transcribe on v1beta)
app.post("/api/audio/transcribe", async (req, res) => {
  if (!hasApiKey()) {
    res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
    return;
  }
  const data = typeof req.body?.data === "string" ? req.body.data : "";
  const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "audio/webm";
  if (!data) {
    res.status(400).json({ error: "لم يتم استلام بيانات صوتية." });
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = (await audioAi.interactions.create({
      model: TRANSCRIBE_MODEL,
      input: [
        {
          type: "audio",
          data,
          mime_type: mimeType.split(";")[0],
        },
        {
          type: "text",
          text: "Transcribe this voice command accurately in its original language (Arabic, Moroccan Darija, French, or English). Return only the transcription text.",
        },
      ],
      store: false,
    } as any)) as unknown as { output_text?: string };
    const text = interaction.output_text?.trim() || "";
    addLog("tool", "تحويل الصوت إلى نص", text.slice(0, 120) || "فارغ", "success");
    res.json({ text });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Transcription failed";
    addLog("tool", "فشل تحويل الصوت", message, "error");
    res.status(500).json({ error: `تعذر تحويل الصوت إلى نص: ${message}` });
  }
});

// Audio: Text-to-Speech (gemini-3.8-flash-lite-tts on v1beta, unary WAV)
app.post("/api/audio/tts", async (req, res) => {
  if (!hasApiKey()) {
    res.status(500).json({ error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم." });
    return;
  }
  const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!rawText) {
    res.status(400).json({ error: "النص فارغ." });
    return;
  }
  // Strip basic markdown symbols for cleaner natural speech and keep length snappy
  const cleanText = rawText
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#*_`>[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1200);

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const interaction = (await audioAi.interactions.create({
      model: TTS_MODEL,
      input: [
        {
          type: "text",
          text: cleanText,
          annotations: [
            {
              type: "speech_metadata",
              style: "Calm, clear, warm executive personal assistant",
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [{ voice: "Kore" }],
      },
      store: false,
    } as any)) as unknown as { output_audio?: { data?: string; mime_type?: string } };

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(500).json({ error: "لم يتم توليد الصوت." });
      return;
    }
    res.json({ data: audio.data, mimeType: audio.mime_type || "audio/wav" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "TTS failed";
    res.status(500).json({ error: `تعذر توليد الرد الصوتي: ${message}` });
  }
});

// AI Video Studio routes (Multi-provider with live availability & paid confirmation gate)
app.get("/api/videos/availability", async (_req, res) => {
  const report = await checkAllVideoProviders();
  res.json(report);
});

app.get("/api/videos", (_req, res) => {
  const state = getState();
  res.json({
    videos: state.videos ?? [],
    dailyUsed: countVideosCreatedToday(),
    dailyLimit: MAX_DAILY_VIDEOS,
  });
});

app.post("/api/videos/enhance-prompt", async (req, res) => {
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!prompt) {
    res.status(400).json({ error: "يرجى كتابة وصف الفيديو أولاً." });
    return;
  }
  const style = (["realistic", "cinematic", "anime", "3d", "cartoon"].includes(req.body?.style)
    ? req.body.style
    : "cinematic") as VideoStyle;
  const cameraMovement =
    typeof req.body?.cameraMovement === "string" ? req.body.cameraMovement.trim() : undefined;

  try {
    const enhanced = await enhanceVideoPrompt({ prompt, style, cameraMovement });
    res.json({ enhanced });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to enhance prompt";
    res.status(500).json({ error: message });
  }
});

app.post("/api/videos/generate", async (req, res) => {
  const billingMode: VideoBillingMode =
    req.body?.billingMode === "paid" || req.body?.freeQuotaMode === false ? "paid" : "free";

  const requestedProviderRaw =
    typeof req.body?.providerId === "string" ? req.body.providerId.trim() : "auto";
  const requestedProvider: VideoProviderId | "auto" =
    requestedProviderRaw !== "auto" &&
    VALID_VIDEO_PROVIDERS.includes(requestedProviderRaw as VideoProviderId)
      ? (requestedProviderRaw as VideoProviderId)
      : "auto";

  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (!prompt) {
    res.status(400).json({ error: "يرجى إدخال وصف للفيديو." });
    return;
  }

  const dailyUsed = countVideosCreatedToday();
  if (dailyUsed >= MAX_DAILY_VIDEOS) {
    res.status(429).json({
      error: `تم بلوغ الحد اليومي لتوليد الفيديوهات (${MAX_DAILY_VIDEOS}/${MAX_DAILY_VIDEOS}) لحماية التكاليف والحصة.`,
    });
    return;
  }

  // Always check live availability and quotas across all providers before starting a job
  const availability = await checkAllVideoProviders();

  let selectedReport =
    requestedProvider === "auto"
      ? availability.providers.find(
          (p) =>
            p.id ===
            (billingMode === "free"
              ? availability.recommendedFreeProviderId
              : availability.recommendedPaidProviderId)
        ) ?? null
      : availability.providers.find((p) => p.id === requestedProvider) ?? null;

  if (billingMode === "free") {
    if (!selectedReport || selectedReport.status !== "available_free") {
      const msg =
        requestedProvider === "auto"
          ? "الوضع المجاني مفعّل: لا يوجد حالياً أي مزوّد فيديو بحصة مجانية متاحة على الخادم. لم يتم إرسال أي طلب مدفوع. يمكنك الآن رفع فيديوهاتك وتعديلها مجاناً بالذكاء الاصطناعي في «تحرير الفيديو AI»."
          : `${getProviderDisplayName(requestedProvider)} لا يتوفر حالياً بحصة مجانية (${selectedReport?.message ?? "غير مهيأ"}). لم يتم إرسال أي طلب مدفوع.`;
      addLog("system", "توقف توليد الفيديو (الوضع المجاني)", msg, "warning");
      res.status(403).json({
        error: msg,
        availability,
        editorFallbackRecommended: true,
      });
      return;
    }
  } else {
    // Paid mode: NEVER send a paid request without explicit user confirmation
    if (req.body?.confirmPaid !== true) {
      res.status(400).json({
        error:
          "تأكيد المستخدم مطلوب قبل إرسال أي طلب مدفوع إلى مزوّد الفيديو. لم يتم إرسال أي طلب.",
        requiresConfirmation: true,
        availability,
      });
      return;
    }
    if (
      !selectedReport ||
      (selectedReport.status !== "available_free" && selectedReport.status !== "available_paid")
    ) {
      const msg =
        selectedReport?.message ||
        "لا يتوفر حالياً أي مزوّد فيديو نشط على الخادم. لم يتم إرسال أي طلب مدفوع.";
      addLog("system", "توقف توليد الفيديو (تحقق مسبق)", msg, "warning");
      res.status(503).json({
        error: msg,
        availability,
        editorFallbackRecommended: true,
      });
      return;
    }
  }

  const providerId = selectedReport.id;
  const providerName = selectedReport.name;
  const modelName = selectedReport.selectedModel;

  const mode = req.body?.mode === "image" ? "image" : "text";
  const imageData = typeof req.body?.imageData === "string" ? req.body.imageData : undefined;
  const imageMimeType =
    typeof req.body?.imageMimeType === "string" ? req.body.imageMimeType.split(";")[0] : undefined;

  if (mode === "image") {
    if (!imageData || !imageMimeType || !/^image\/(png|jpeg|jpg|webp)$/.test(imageMimeType)) {
      res.status(400).json({ error: "يرجى رفع صورة صالحة بصيغة PNG أو JPG أو WebP." });
      return;
    }
  }

  const style = (["realistic", "cinematic", "anime", "3d", "cartoon"].includes(req.body?.style)
    ? req.body.style
    : "cinematic") as VideoStyle;
  const aspectRatio = (["9:16", "16:9", "1:1"].includes(req.body?.aspectRatio)
    ? req.body.aspectRatio
    : "16:9") as VideoAspectRatio;
  const durationSeconds = Math.max(4, Math.min(8, Math.round(Number(req.body?.durationSeconds) || 6)));
  const resolution = (["360p", "720p", "1080p"].includes(req.body?.resolution)
    ? req.body.resolution
    : "720p") as "360p" | "720p" | "1080p";
  const cameraMovement =
    typeof req.body?.cameraMovement === "string" ? req.body.cameraMovement.trim() : undefined;
  const enhancedPrompt =
    typeof req.body?.enhancedPrompt === "string" && req.body.enhancedPrompt.trim()
      ? req.body.enhancedPrompt.trim()
      : undefined;

  const thumbnailDataUrl =
    mode === "image" && imageData && imageMimeType && imageData.length < 300_000
      ? `data:${imageMimeType};base64,${imageData}`
      : undefined;

  const job = createVideoJob({
    mode,
    prompt,
    enhancedPrompt,
    cameraMovement,
    style,
    aspectRatio,
    durationSeconds,
    resolution,
    provider: providerId,
    providerName,
    modelName,
    billingMode: selectedReport.status === "available_free" ? "free" : "paid",
    thumbnailDataUrl,
  });

  addLog(
    "tool",
    `بدء توليد فيديو (${providerName})`,
    `${modelName} · ${prompt.slice(0, 70)} (${aspectRatio} · ${durationSeconds}s · ${selectedReport.status === "available_free" ? "مجاني" : "مدفوع"})`,
    "info"
  );

  void runVideoGenerationJob({
    job,
    providerId,
    modelName,
    billingMode: selectedReport.status === "available_free" ? "free" : "paid",
    imageDataBase64: imageData,
    imageMimeType: imageMimeType === "image/jpg" ? "image/jpeg" : imageMimeType,
  });

  res.status(202).json({
    job,
    providerId,
    providerName,
    model: modelName,
    billingMode: selectedReport.status === "available_free" ? "free" : "paid",
    dailyUsed: countVideosCreatedToday(),
    dailyLimit: MAX_DAILY_VIDEOS,
    state: getState(),
  });
});

app.get("/api/videos/:id", (req, res) => {
  const job = (getState().videos ?? []).find((v) => v.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: "Video not found" });
    return;
  }
  res.json({ job });
});

app.get("/api/videos/:id/file", (req, res) => {
  const job = (getState().videos ?? []).find((v) => v.id === req.params.id);
  if (!job || !job.hasFile) {
    res.status(404).json({ error: "Video file not available" });
    return;
  }
  const filePath = getVideoFilePath(job.id);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: "Video file missing on disk" });
    return;
  }
  const stat = fs.statSync(filePath);
  const contentType = job.mimeType || "video/mp4";
  const isDownload = req.query.download === "1";

  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  if (isDownload) {
    res.setHeader("Content-Disposition", `attachment; filename="dirha-blasti-${job.id}.mp4"`);
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    res.setHeader("Content-Length", String(chunkSize));
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader("Content-Length", String(stat.size));
  fs.createReadStream(filePath).pipe(res);
});

app.delete("/api/videos/:id", (req, res) => {
  const ok = deleteVideoJobById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Video not found" });
    return;
  }
  addLog("tool", "حذف فيديو من المكتبة", req.params.id, "info");
  res.json({
    ok: true,
    dailyUsed: countVideosCreatedToday(),
    dailyLimit: MAX_DAILY_VIDEOS,
    state: getState(),
  });
});

// AI Video Editing Studio routes
const MAX_VIDEO_UPLOAD_BYTES = 200 * 1024 * 1024;
const MAX_MUSIC_UPLOAD_BYTES = 25 * 1024 * 1024;

function streamFileWithRanges(
  req: express.Request,
  res: express.Response,
  filePath: string,
  contentType: string,
  downloadName?: string
): void {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: "File not found on disk" });
    return;
  }
  const stat = fs.statSync(filePath);
  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  if (downloadName) {
    res.setHeader("Content-Disposition", `attachment; filename="${downloadName.replace(/[^a-zA-Z0-9._-]/g, "_")}"`);
  }
  const range = req.headers.range;
  if (range) {
    const match = range.match(/bytes=(\d+)-(\d*)/);
    if (!match) {
      res.status(416).end();
      return;
    }
    const start = parseInt(match[1], 10);
    const end = match[2] ? Math.min(stat.size - 1, parseInt(match[2], 10)) : stat.size - 1;
    if (start >= stat.size || start > end) {
      res.status(416).end();
      return;
    }
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    res.setHeader("Content-Length", String(chunkSize));
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }
  res.setHeader("Content-Length", String(stat.size));
  fs.createReadStream(filePath).pipe(res);
}

function receiveBinaryToFile(
  req: express.Request,
  destPath: string,
  maxBytes: number
): Promise<number> {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(destPath);
    let total = 0;
    let failed = false;

    const abort = (err: Error) => {
      if (failed) return;
      failed = true;
      out.destroy();
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {
        // Ignore cleanup failure
      }
      reject(err);
    };

    req.on("data", (chunk: Buffer) => {
      if (failed) return;
      total += chunk.length;
      if (total > maxBytes) {
        abort(new Error(`حجم الملف يتجاوز الحد المسموح (${Math.round(maxBytes / (1024 * 1024))} MB).`));
        req.destroy();
        return;
      }
      if (!out.write(chunk)) {
        req.pause();
        out.once("drain", () => req.resume());
      }
    });
    req.on("error", (err) => abort(err));
    req.on("aborted", () => abort(new Error("تم إلغاء رفع الملف.")));
    req.on("end", () => {
      if (failed) return;
      out.end(() => resolve(total));
    });
    out.on("error", (err) => abort(err));
  });
}

function safeDecodeFilename(rawHeader: unknown, fallback: string): string {
  const raw = typeof rawHeader === "string" ? rawHeader : fallback;
  try {
    return decodeURIComponent(raw).replace(/[\\/]/g, "_").slice(0, 120) || fallback;
  } catch {
    return raw.replace(/[\\/]/g, "_").slice(0, 120) || fallback;
  }
}

async function ingestVideoFileToEditor(params: {
  sourcePath: string;
  originalName: string;
  mimeType: string;
  source: "upload" | "generated";
}): Promise<EditorMediaAsset> {
  ensureEditorDirs();
  const id = makeId("med");
  const rawExt = path.extname(params.originalName).toLowerCase();
  const allowedExt = [".mp4", ".mov", ".webm", ".mkv", ".m4v"].includes(rawExt) ? rawExt : ".mp4";
  const fileName = `${id}${allowedExt}`;
  const destPath = safeResolveInside(EDITOR_MEDIA_DIR, fileName);

  if (path.normalize(params.sourcePath) !== path.normalize(destPath)) {
    fs.copyFileSync(params.sourcePath, destPath);
  }

  const probe = await probeMedia(destPath);
  if (probe.duration <= 0 || probe.width <= 0 || probe.height <= 0) {
    try {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    } catch {
      // Ignore
    }
    throw new Error("الملف المرفوع ليس فيديو صالحاً أو لا يمكن قراءة بياناته.");
  }

  const thumbFile = `${id}.jpg`;
  const thumbPath = safeResolveInside(EDITOR_THUMBS_DIR, thumbFile);
  let hasThumb = false;
  try {
    await extractThumbnail(destPath, thumbPath, Math.min(1, probe.duration * 0.15));
    hasThumb = fs.existsSync(thumbPath);
  } catch {
    hasThumb = false;
  }

  const [waveform, silences] = await Promise.all([
    probe.hasAudio ? extractWaveform(destPath, 56) : Promise.resolve(new Array(56).fill(0.06)),
    probe.hasAudio ? detectSilences(destPath, probe.duration, -32, 0.55) : Promise.resolve([]),
  ]);

  const stat = fs.statSync(destPath);
  return addEditorMedia({
    id,
    originalName: params.originalName,
    fileName,
    mimeType: params.mimeType || "video/mp4",
    sizeBytes: stat.size,
    duration: probe.duration,
    width: probe.width,
    height: probe.height,
    fps: probe.fps,
    hasAudio: probe.hasAudio,
    codec: probe.codec,
    thumbnailFile: hasThumb ? thumbFile : undefined,
    waveform,
    silences,
    source: params.source,
    createdAt: new Date().toISOString(),
  });
}

app.get("/api/editor/state", async (_req, res) => {
  try {
    const music = await ensureBuiltinMusicTracks();
    res.json({
      media: getEditorMedia(),
      music,
      project: getEditorProject(),
      exports: getEditorExports(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to initialize editor" });
  }
});

app.post("/api/editor/upload", async (req, res) => {
  ensureEditorDirs();
  const originalName = safeDecodeFilename(req.headers["x-filename"], "video.mp4");
  const mimeType = String(req.headers["content-type"] || "video/mp4").split(";")[0].trim();
  const ext = path.extname(originalName).toLowerCase();
  if (!/^video\//.test(mimeType) && ![".mp4", ".mov", ".webm", ".mkv", ".m4v"].includes(ext)) {
    res.status(400).json({ error: "يرجى رفع ملف فيديو صالح (MP4 / MOV / WebM / MKV)." });
    return;
  }

  const tmpPath = safeResolveInside(EDITOR_MEDIA_DIR, `tmp_${makeId("upl")}${ext || ".mp4"}`);
  try {
    const received = await receiveBinaryToFile(req, tmpPath, MAX_VIDEO_UPLOAD_BYTES);
    if (received < 1024) {
      fs.unlinkSync(tmpPath);
      res.status(400).json({ error: "ملف الفيديو فارغ أو غير مكتمل." });
      return;
    }

    const asset = await ingestVideoFileToEditor({
      sourcePath: tmpPath,
      originalName,
      mimeType: mimeType.startsWith("video/") ? mimeType : "video/mp4",
      source: "upload",
    });
    fs.unlinkSync(tmpPath);

    addLog("tool", "رفع فيديو للمونتاج", `${asset.originalName} (${asset.duration}s · ${asset.width}x${asset.height})`, "success");
    res.json({ asset, media: getEditorMedia() });
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : "تعذر رفع الفيديو." });
  }
});

app.post("/api/editor/import-generated/:videoId", async (req, res) => {
  const job = (getState().videos ?? []).find((v) => v.id === req.params.videoId);
  if (!job || !job.hasFile) {
    res.status(404).json({ error: "الفيديو المولّد غير متاح." });
    return;
  }
  const srcPath = getVideoFilePath(job.id);
  if (!fs.existsSync(srcPath)) {
    res.status(404).json({ error: "ملف الفيديو غير موجود على الخادم." });
    return;
  }
  try {
    const asset = await ingestVideoFileToEditor({
      sourcePath: srcPath,
      originalName: `AI-${job.id}.mp4`,
      mimeType: job.mimeType || "video/mp4",
      source: "generated",
    });
    addLog("tool", "إرسال فيديو مولّد إلى المحرر", asset.originalName, "success");
    res.json({ asset, media: getEditorMedia() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to import video" });
  }
});

app.get("/api/editor/media/:id/file", (req, res) => {
  const asset = getEditorMedia().find((m) => m.id === req.params.id);
  if (!asset) {
    res.status(404).json({ error: "Media not found" });
    return;
  }
  const filePath = safeResolveInside(EDITOR_MEDIA_DIR, asset.fileName);
  streamFileWithRanges(req, res, filePath, asset.mimeType || "video/mp4");
});

app.get("/api/editor/thumbs/:fileName", (req, res) => {
  try {
    const filePath = safeResolveInside(EDITOR_THUMBS_DIR, req.params.fileName);
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "public, max-age=3600");
    fs.createReadStream(filePath).pipe(res);
  } catch {
    res.status(400).end();
  }
});

app.delete("/api/editor/media/:id", (req, res) => {
  const ok = deleteEditorMediaById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Media not found" });
    return;
  }
  res.json({ ok: true, media: getEditorMedia(), project: getEditorProject() });
});

app.post("/api/editor/music/upload", async (req, res) => {
  ensureEditorDirs();
  const originalName = safeDecodeFilename(req.headers["x-filename"], "music.mp3");
  const mimeType = String(req.headers["content-type"] || "audio/mpeg").split(";")[0].trim();
  const ext = path.extname(originalName).toLowerCase();
  if (!/^audio\//.test(mimeType) && ![".mp3", ".wav", ".m4a", ".ogg", ".aac"].includes(ext)) {
    res.status(400).json({ error: "يرجى رفع ملف صوتي صالح (MP3 / WAV / M4A / OGG)." });
    return;
  }
  const id = makeId("mus");
  const safeExt = [".mp3", ".wav", ".m4a", ".ogg", ".aac"].includes(ext) ? ext : ".mp3";
  const fileName = `${id}${safeExt}`;
  const destPath = safeResolveInside(EDITOR_MUSIC_DIR, fileName);

  try {
    const received = await receiveBinaryToFile(req, destPath, MAX_MUSIC_UPLOAD_BYTES);
    if (received < 512) {
      fs.unlinkSync(destPath);
      res.status(400).json({ error: "الملف الصوتي فارغ." });
      return;
    }
    const probe = await probeMedia(destPath);
    if (!probe.hasAudio || probe.duration <= 0) {
      fs.unlinkSync(destPath);
      res.status(400).json({ error: "تعذر قراءة المسار الصوتي في هذا الملف." });
      return;
    }
    const track = upsertEditorMusic({
      id,
      name: path.basename(originalName, ext).slice(0, 60) || "موسيقى مرفوعة",
      mood: "ملف المستخدم",
      fileName,
      duration: probe.duration,
      sizeBytes: received,
      source: "upload",
      license: "User Uploaded",
      createdAt: new Date().toISOString(),
    });
    res.json({ track, music: getEditorMusic() });
  } catch (err) {
    try {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    } catch {
      // Ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : "تعذر رفع الملف الصوتي." });
  }
});

app.get("/api/editor/music/:id/file", async (req, res) => {
  await ensureBuiltinMusicTracks();
  const track = getEditorMusic().find((m) => m.id === req.params.id);
  if (!track) {
    res.status(404).json({ error: "Track not found" });
    return;
  }
  const filePath = safeResolveInside(EDITOR_MUSIC_DIR, track.fileName);
  const ext = path.extname(track.fileName).toLowerCase();
  const ct =
    ext === ".wav" ? "audio/wav" : ext === ".ogg" ? "audio/ogg" : ext === ".m4a" ? "audio/mp4" : "audio/mpeg";
  streamFileWithRanges(req, res, filePath, ct);
});

app.delete("/api/editor/music/:id", (req, res) => {
  const ok = deleteEditorMusicById(req.params.id);
  if (!ok) {
    res.status(400).json({ error: "لا يمكن حذف هذا المسار." });
    return;
  }
  res.json({ ok: true, music: getEditorMusic(), project: getEditorProject() });
});

app.put("/api/editor/project", (req, res) => {
  const body = req.body as Partial<EditorProject> | undefined;
  if (!body || !Array.isArray(body.clips)) {
    res.status(400).json({ error: "Invalid project payload" });
    return;
  }
  const saved = saveEditorProject({
    clips: body.clips,
    subtitles: Array.isArray(body.subtitles) ? body.subtitles : [],
    titles: Array.isArray(body.titles) ? body.titles : [],
    settings: body.settings ?? getEditorProject().settings,
    updatedAt: new Date().toISOString(),
  });
  res.json({ project: saved });
});

app.post("/api/editor/ai/remove-silence", (req, res) => {
  const project = (req.body?.project as EditorProject | undefined) ?? getEditorProject();
  const assetMap = new Map(getEditorMedia().map((m) => [m.id, m]));
  const paddingSec = Math.max(0.05, Math.min(0.4, Number(req.body?.paddingSec ?? 0.14)));

  const beforeDur = estimateProjectDuration(project);
  const nextClips: TimelineClip[] = [];
  for (const c of project.clips) {
    const a = assetMap.get(c.mediaId);
    if (a && a.hasAudio && a.silences.length > 0) {
      nextClips.push(...sliceClipRemovingSilences(c, a, paddingSec));
    } else {
      nextClips.push(c);
    }
  }
  const nextProject = saveEditorProject({ ...project, clips: nextClips });
  const afterDur = estimateProjectDuration(nextProject);
  const savedSeconds = Math.max(0, Math.round((beforeDur - afterDur) * 100) / 100);
  addLog(
    "tool",
    "حذف فترات الصمت تلقائياً",
    `تم اختصار ${savedSeconds} ثانية وتحويل المقاطع إلى ${nextClips.length} مقطع.`,
    "success"
  );
  res.json({
    project: nextProject,
    savedSeconds,
    clipsCount: nextClips.length,
  });
});

app.post("/api/editor/ai/subtitles", async (req, res) => {
  const lang = (["ar", "ary", "fr", "en"].includes(req.body?.language)
    ? req.body.language
    : "ary") as EditorSubtitleLang;
  const project = (req.body?.project as EditorProject | undefined) ?? getEditorProject();
  const assetMap = new Map(getEditorMedia().map((m) => [m.id, m]));

  if (project.clips.length === 0) {
    res.status(400).json({ error: "أضف فيديو إلى الجدول الزمني أولاً لتوليد الترجمات." });
    return;
  }

  try {
    const allCues = [];
    let offset = 0;
    for (const clip of project.clips) {
      const asset = assetMap.get(clip.mediaId);
      if (!asset) continue;
      if (asset.hasAudio) {
        const cues = await generateAutoSubtitles({
          asset,
          language: lang,
          timeOffsetSec: offset,
          trimStart: clip.trimStart,
          trimEnd: clip.trimEnd,
          speed: clip.speed,
        });
        allCues.push(...cues);
      }
      const clipDur = Math.max(0.1, clip.trimEnd - clip.trimStart) / Math.max(0.25, Math.min(4, clip.speed || 1));
      offset += clipDur;
      if (clip.transitionOut !== "none") {
        offset -= Math.min(clip.transitionDuration || 0.5, clipDur * 0.35);
      }
    }

    const nextProject = saveEditorProject({
      ...project,
      subtitles: allCues,
      settings: { ...project.settings, subtitleLang: lang },
    });
    addLog("tool", "توليد ترجمات تلقائية AI", `${allCues.length} مقطع ترجمة (${lang})`, "success");
    res.json({ subtitles: allCues, project: nextProject });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "تعذر توليد الترجمات." });
  }
});

app.post("/api/editor/ai/auto-edit", async (req, res) => {
  const instruction = typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";
  if (!instruction) {
    res.status(400).json({ error: "يرجى كتابة تعليمات التعديل أولاً." });
    return;
  }
  const project = (req.body?.project as EditorProject | undefined) ?? getEditorProject();
  const uiLanguage = typeof req.body?.language === "string" ? req.body.language : "ary";

  try {
    const musicTracks = await ensureBuiltinMusicTracks();
    const { plan, nextProject, warning } = await analyzeAndPlanVideoEdit({
      project,
      assets: getEditorMedia(),
      musicTracks,
      instruction,
      uiLanguage,
    });
    const saved = saveEditorProject(nextProject);
    addLog("tool", "مونتاج تلقائي بالذكاء الاصطناعي", instruction.slice(0, 100), "success");
    res.json({ plan, project: saved, warning });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "تعذر تحليل الفيديو وتطبيق المونتاج." });
  }
});

app.post("/api/editor/export", async (req, res) => {
  const project = (req.body?.project as EditorProject | undefined) ?? getEditorProject();
  const saved = saveEditorProject(project);
  const assets = getEditorMedia();
  if (saved.clips.length === 0 || !saved.clips.some((c) => assets.some((a) => a.id === c.mediaId))) {
    res.status(400).json({ error: "الجدول الزمني فارغ. أضف مقطع فيديو قبل التصدير." });
    return;
  }

  await ensureBuiltinMusicTracks();
  const job = createEditorExportJob({
    stage: "جارٍ التحضير للمعالجة...",
    format: saved.settings.targetFormat,
    resolution: saved.settings.resolution,
  });

  addLog(
    "tool",
    "بدء تصدير فيديو HD",
    `${saved.settings.targetFormat} · ${saved.settings.resolution} (${saved.clips.length} مقاطع)`,
    "info"
  );

  // Run real FFmpeg rendering asynchronously
  void (async () => {
    try {
      updateEditorExportJob(job.id, { status: "processing", progress: 2, stage: "تجهيز المقاطع..." });
      const result = await renderProjectExport({
        jobId: job.id,
        project: saved,
        assets,
        onProgress: (progress, stage) => {
          updateEditorExportJob(job.id, {
            status: "processing",
            progress: Math.max(0, Math.min(99, Math.round(progress))),
            stage,
          });
        },
      });
      updateEditorExportJob(job.id, {
        status: "completed",
        progress: 100,
        stage: "اكتمل التصدير بنجاح",
        fileName: result.fileName,
        fileSizeBytes: result.fileSizeBytes,
        durationSeconds: result.durationSeconds,
        completedAt: new Date().toISOString(),
      });
      addLog("tool", "اكتمل تصدير فيديو HD", `${result.fileName} (${result.durationSeconds}s)`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "FFmpeg export failed";
      updateEditorExportJob(job.id, {
        status: "failed",
        stage: "فشل التصدير",
        errorMessage: msg,
        completedAt: new Date().toISOString(),
      });
      addLog("system", "فشل تصدير فيديو HD", msg, "error");
    }
  })();

  res.status(202).json({ job, exports: getEditorExports() });
});

app.get("/api/editor/exports", (_req, res) => {
  res.json({ exports: getEditorExports() });
});

app.get("/api/editor/exports/:id/file", (req, res) => {
  const job = getEditorExports().find((j) => j.id === req.params.id);
  if (!job || !job.fileName || job.status !== "completed") {
    res.status(404).json({ error: "Export not available" });
    return;
  }
  const filePath = safeResolveInside(EDITOR_EXPORTS_DIR, job.fileName);
  const download = req.query.download === "1" ? job.fileName : undefined;
  streamFileWithRanges(req, res, filePath, "video/mp4", download);
});

app.delete("/api/editor/exports/:id", (req, res) => {
  const ok = deleteEditorExportById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Export not found" });
    return;
  }
  res.json({ ok: true, exports: getEditorExports() });
});

// ============================================================================
// AI Image Studio routes (Real Gemini Image Generation & Editing)
// ============================================================================
const VALID_IMAGE_PRESETS = new Set<ImagePreset>([
  "free",
  "logo",
  "avatar",
  "poster",
  "thumbnail",
  "remove_bg",
  "upscale",
  "edit",
]);

app.get("/api/images", (_req, res) => {
  res.json({ images: getImages() });
});

app.post("/api/images/generate", async (req, res) => {
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const presetRaw = typeof req.body?.preset === "string" ? req.body.preset : "free";
  const preset: ImagePreset = VALID_IMAGE_PRESETS.has(presetRaw as ImagePreset)
    ? (presetRaw as ImagePreset)
    : "free";
  const style = typeof req.body?.style === "string" ? req.body.style : "digital_art";
  const aspectRatio = typeof req.body?.aspectRatio === "string" ? req.body.aspectRatio : "1:1";
  const imageData = typeof req.body?.imageData === "string" ? req.body.imageData : undefined;
  const imageMimeType =
    typeof req.body?.imageMimeType === "string" ? req.body.imageMimeType.split(";")[0] : undefined;

  if (!prompt && !imageData) {
    res.status(400).json({ error: "يرجى إدخال وصف للصورة أو رفع صورة للتعديل." });
    return;
  }
  if (imageData && (!imageMimeType || !/^image\/(png|jpeg|jpg|webp)$/.test(imageMimeType))) {
    res.status(400).json({ error: "يرجى رفع صورة صالحة بصيغة PNG أو JPG أو WebP." });
    return;
  }

  try {
    ensureImagesDir();
    const out = await generateOrEditImage({
      prompt,
      preset,
      style,
      aspectRatio,
      imageDataBase64: imageData,
      imageMimeType: imageMimeType === "image/jpg" ? "image/jpeg" : imageMimeType,
    });
    const id = makeId("img");
    const ext = out.mimeType.includes("jpeg") ? ".jpg" : out.mimeType.includes("webp") ? ".webp" : ".png";
    const fileName = `${id}${ext}`;
    const destPath = safeResolveInside(IMAGES_DIR, fileName);
    fs.writeFileSync(destPath, out.buffer);

    const creation = addImageCreation({
      id,
      prompt: prompt || preset,
      preset,
      style,
      aspectRatio: out.aspectRatio,
      fileName,
      mimeType: out.mimeType,
      sizeBytes: out.buffer.byteLength,
      source: imageData ? "edited" : "generated",
      createdAt: new Date().toISOString(),
    });
    addLog("tool", imageData ? "تعديل صورة بالذكاء الاصطناعي" : "توليد صورة بالذكاء الاصطناعي", creation.prompt.slice(0, 70), "success");
    res.status(201).json({ image: creation, images: getImages() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "تعذر إنشاء الصورة.";
    addLog("system", "فشل استوديو الصور AI", message, "error");
    res.status(500).json({ error: message });
  }
});

app.get("/api/images/:id/file", (req, res) => {
  const item = getImages().find((i) => i.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: "Image not found" });
    return;
  }
  const filePath = safeResolveInside(IMAGES_DIR, item.fileName);
  const download = req.query.download === "1" ? `dirha-${item.fileName}` : undefined;
  streamFileWithRanges(req, res, filePath, item.mimeType || "image/png", download);
});

app.delete("/api/images/:id", (req, res) => {
  const ok = deleteImageCreationById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Image not found" });
    return;
  }
  res.json({ ok: true, images: getImages() });
});

// ============================================================================
// AI Voice Studio routes (Multi-Provider TTS, 429 Cooldown, STT/SRT, Upload, Trim, Merge, Cleanup)
// ============================================================================
function sendVoiceError(res: express.Response, err: unknown, fallback: string): void {
  if (err instanceof VoiceApiError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      providerId: err.providerId,
      retryAfterSeconds: err.retryAfterSeconds,
      retryAtIso: err.retryAtIso,
    });
    return;
  }
  res.status(500).json({ error: err instanceof Error ? err.message : fallback });
}

app.get("/api/voice", (_req, res) => {
  res.json({
    voices: getVoices(),
    catalog: AUTHORIZED_VOICES,
  });
});

app.get("/api/voice/availability", async (_req, res) => {
  try {
    const report = await checkVoiceProvidersAvailability();
    res.json(report);
  } catch (err) {
    sendVoiceError(res, err, "تعذر فحص حالة مزودي الصوت.");
  }
});

app.post("/api/voice/generate", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) {
    res.status(400).json({ error: "يرجى إدخال النص المراد تحويله إلى صوت." });
    return;
  }
  const validProviders: VoiceProviderId[] = [
    "gemini",
    "elevenlabs",
    "openai",
    "huggingface_tts",
    "browser",
  ];
  const rawProvider = String(req.body?.providerId || "gemini") as VoiceProviderId;
  const providerId: VoiceProviderId = validProviders.includes(rawProvider)
    ? rawProvider
    : "gemini";
  const voice = typeof req.body?.voice === "string" ? req.body.voice : "Kore";
  const style = typeof req.body?.style === "string" ? req.body.style : undefined;
  const confirmPaid = Boolean(req.body?.confirmPaid);
  const language = (["ar", "ary", "fr", "en"].includes(req.body?.language)
    ? req.body.language
    : "ar") as Language;
  const title =
    typeof req.body?.title === "string" && req.body.title.trim()
      ? req.body.title.trim().slice(0, 80)
      : text.slice(0, 48);

  try {
    ensureVoiceDir();
    const out = await generateVoiceWithProvider({
      providerId,
      text: text.slice(0, 4000),
      voice,
      style,
      language,
      confirmPaid,
    });
    const id = makeId("vox");
    const fileName = `${id}.${out.ext}`;
    const destPath = safeResolveInside(VOICE_DIR, fileName);
    fs.writeFileSync(destPath, out.buffer);
    const durationSeconds = await probeAudioDuration(destPath);

    const creation = addVoiceCreation({
      id,
      kind: "tts",
      title,
      text: text.slice(0, 4000),
      voice: out.voiceUsed,
      style,
      provider: providerId,
      providerName: out.providerName,
      language,
      fileName,
      mimeType: out.mimeType || "audio/wav",
      sizeBytes: out.buffer.byteLength,
      durationSeconds: durationSeconds || undefined,
      createdAt: new Date().toISOString(),
    });
    addLog("tool", `توليد تعليق صوتي (${out.providerName})`, `${out.voiceUsed} · ${title}`, "success");
    res.status(201).json({ item: creation, voices: getVoices() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "تعذر توليد الصوت.";
    addLog("system", "فشل توليد الصوت", message, "error");
    sendVoiceError(res, err, "تعذر توليد الصوت.");
  }
});

app.post("/api/voice/transcribe", async (req, res) => {
  const data = typeof req.body?.data === "string" ? req.body.data : "";
  const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "audio/webm";
  const withSrt = Boolean(req.body?.withSrt);
  if (!data) {
    res.status(400).json({ error: "لا توجد بيانات صوتية للتحويل إلى نص." });
    return;
  }
  try {
    const result = await transcribeAudioBuffer({ dataBase64: data, mimeType, withSrt });
    addLog("tool", withSrt ? "تفريغ صوت إلى ترجمات SRT" : "تحويل الصوت إلى نص", result.text.slice(0, 80), "success");
    res.json(result);
  } catch (err) {
    sendVoiceError(res, err, "تعذر تفريغ الصوت.");
  }
});

app.post("/api/voice/upload", async (req, res) => {
  ensureVoiceDir();
  const originalName = safeDecodeFilename(req.headers["x-filename"], "audio.wav");
  const rawExt = path.extname(originalName).toLowerCase();
  const allowedExt = [".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac", ".aac"].includes(rawExt)
    ? rawExt
    : ".wav";
  const id = makeId("vup");
  const tmpIn = safeResolveInside(VOICE_DIR, `tmp-${id}${allowedExt}`);
  const outName = `${id}.wav`;
  const destOut = safeResolveInside(VOICE_DIR, outName);

  try {
    const received = await receiveBinaryToFile(req, tmpIn, MAX_MUSIC_UPLOAD_BYTES);
    if (received < 128) {
      throw new Error("ملف الصوت فارغ أو صغير جداً.");
    }
    const info = await ingestUploadedAudioWithFfmpeg(tmpIn, destOut);
    const creation = addVoiceCreation({
      id,
      kind: "upload",
      title: originalName.replace(/\.[^.]+$/, "").slice(0, 60) || "ملف صوتي مرفوع",
      providerName: "رفع محلي",
      fileName: outName,
      mimeType: "audio/wav",
      sizeBytes: info.sizeBytes,
      durationSeconds: info.durationSeconds,
      createdAt: new Date().toISOString(),
    });
    addLog("tool", "رفع ملف صوتي للاستوديو", `${originalName} (${info.durationSeconds}s)`, "success");
    res.status(201).json({ item: creation, voices: getVoices() });
  } catch (err) {
    try {
      if (fs.existsSync(destOut)) fs.unlinkSync(destOut);
    } catch {
      // Ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : "تعذر رفع الملف الصوتي." });
  } finally {
    try {
      if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    } catch {
      // Ignore
    }
  }
});

app.post("/api/voice/trim", async (req, res) => {
  const sourceId = typeof req.body?.id === "string" ? req.body.id : "";
  const startSec = Number(req.body?.startSec);
  const endSec = Number(req.body?.endSec);
  const item = getVoices().find((v) => v.id === sourceId);
  if (!item) {
    res.status(404).json({ error: "الملف الصوتي غير موجود في المكتبة." });
    return;
  }
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec < 0 || endSec <= startSec + 0.15) {
    res.status(400).json({ error: "حدد وقت بداية ونهاية صحيحين (يجب أن تكون النهاية بعد البداية بـ 0.2 ثانية على الأقل)." });
    return;
  }

  ensureVoiceDir();
  const id = makeId("vtr");
  const srcPath = safeResolveInside(VOICE_DIR, item.fileName);
  const outName = `${id}.wav`;
  const destOut = safeResolveInside(VOICE_DIR, outName);

  try {
    const info = await trimAudioWithFfmpeg(srcPath, destOut, startSec, endSec);
    const title =
      typeof req.body?.title === "string" && req.body.title.trim()
        ? req.body.title.trim().slice(0, 70)
        : `مقصوص: ${item.title.slice(0, 38)} (${startSec.toFixed(1)}-${endSec.toFixed(1)}s)`;
    const creation = addVoiceCreation({
      id,
      kind: "trim",
      title,
      providerName: "FFmpeg Trim",
      fileName: outName,
      mimeType: "audio/wav",
      sizeBytes: info.sizeBytes,
      durationSeconds: info.durationSeconds,
      createdAt: new Date().toISOString(),
    });
    addLog("tool", "قص ملف صوتي بـ FFmpeg", `${item.title} (${info.durationSeconds}s)`, "success");
    res.status(201).json({ item: creation, voices: getVoices() });
  } catch (err) {
    try {
      if (fs.existsSync(destOut)) fs.unlinkSync(destOut);
    } catch {
      // Ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : "تعذر قص الملف الصوتي." });
  }
});

app.post("/api/voice/merge", async (req, res) => {
  const ids = Array.isArray(req.body?.ids)
    ? req.body.ids.filter((x: unknown): x is string => typeof x === "string").slice(0, 10)
    : [];
  if (ids.length < 2) {
    res.status(400).json({ error: "اختر مقطعين صوتيين على الأقل للدمج." });
    return;
  }

  const all = getVoices();
  const paths: string[] = [];
  for (const sid of ids) {
    const found = all.find((v) => v.id === sid);
    if (!found) {
      res.status(404).json({ error: `المقطع الصوتي غير موجود: ${sid}` });
      return;
    }
    const p = safeResolveInside(VOICE_DIR, found.fileName);
    if (!fs.existsSync(p)) {
      res.status(404).json({ error: `ملف الصوت غير موجود على القرص: ${found.title}` });
      return;
    }
    paths.push(p);
  }

  ensureVoiceDir();
  const id = makeId("vmg");
  const outName = `${id}.wav`;
  const destOut = safeResolveInside(VOICE_DIR, outName);

  try {
    const info = await mergeAudiosWithFfmpeg(paths, destOut);
    const title =
      typeof req.body?.title === "string" && req.body.title.trim()
        ? req.body.title.trim().slice(0, 70)
        : `دمج ${paths.length} مقاطع صوتية`;
    const creation = addVoiceCreation({
      id,
      kind: "merge",
      title,
      providerName: "FFmpeg Merge",
      fileName: outName,
      mimeType: "audio/wav",
      sizeBytes: info.sizeBytes,
      durationSeconds: info.durationSeconds,
      createdAt: new Date().toISOString(),
    });
    addLog("tool", "دمج مقاطع صوتية بـ FFmpeg", `${title} (${info.durationSeconds}s)`, "success");
    res.status(201).json({ item: creation, voices: getVoices() });
  } catch (err) {
    try {
      if (fs.existsSync(destOut)) fs.unlinkSync(destOut);
    } catch {
      // Ignore
    }
    res.status(400).json({ error: err instanceof Error ? err.message : "تعذر دمج المقاطع الصوتية." });
  }
});

app.post("/api/voice/cleanup", async (req, res) => {
  ensureVoiceDir();
  const originalName = safeDecodeFilename(req.headers["x-filename"], "audio.wav");
  const rawExt = path.extname(originalName).toLowerCase();
  const allowedExt = [".wav", ".mp3", ".m4a", ".ogg", ".webm", ".flac", ".aac"].includes(rawExt)
    ? rawExt
    : ".wav";
  const id = makeId("vcl");
  const tmpIn = safeResolveInside(VOICE_DIR, `tmp-${id}${allowedExt}`);
  const outName = `${id}.wav`;
  const destOut = safeResolveInside(VOICE_DIR, outName);

  try {
    const received = await receiveBinaryToFile(req, tmpIn, MAX_MUSIC_UPLOAD_BYTES);
    if (received < 128) {
      throw new Error("ملف الصوت فارغ أو صغير جداً.");
    }
    const denoise = req.query.denoise !== "0";
    const normalize = req.query.normalize !== "0";
    const highpass = req.query.highpass !== "0";
    const rawStrength = String(req.query.strength || "medium");
    const denoiseStrength =
      rawStrength === "light" || rawStrength === "strong" ? rawStrength : "medium";

    const info = await cleanupAudioWithFfmpeg(tmpIn, destOut, {
      denoise,
      normalize,
      highpass,
      denoiseStrength,
    });
    const creation = addVoiceCreation({
      id,
      kind: "cleanup",
      title: `محسّن: ${originalName.slice(0, 48)}`,
      providerName: "FFmpeg Denoise",
      fileName: outName,
      mimeType: "audio/wav",
      sizeBytes: info.sizeBytes,
      durationSeconds: info.durationSeconds,
      createdAt: new Date().toISOString(),
    });
    addLog("tool", "تنظيف وتحسين الصوت بـ FFmpeg", `${originalName} (${info.durationSeconds}s)`, "success");
    res.status(201).json({ item: creation, voices: getVoices() });
  } catch (err) {
    try {
      if (fs.existsSync(destOut)) fs.unlinkSync(destOut);
    } catch {
      // Ignore
    }
    const message = err instanceof Error ? err.message : "تعذر تنظيف الملف الصوتي.";
    res.status(400).json({ error: message });
  } finally {
    try {
      if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
    } catch {
      // Ignore
    }
  }
});

app.get("/api/voice/:id/file", (req, res) => {
  const item = getVoices().find((v) => v.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: "Audio not found" });
    return;
  }
  const filePath = safeResolveInside(VOICE_DIR, item.fileName);
  const download = req.query.download === "1" ? `dirha-${item.fileName}` : undefined;
  streamFileWithRanges(req, res, filePath, item.mimeType || "audio/wav", download);
});

app.delete("/api/voice/:id", (req, res) => {
  const ok = deleteVoiceCreationById(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "Audio not found" });
    return;
  }
  res.json({ ok: true, voices: getVoices() });
});

// ============================================================================
// Multimodal Chat File Analysis (images, text/documents, audio, short video)
// ============================================================================
app.post("/api/chat/analyze", async (req, res) => {
  const fileName = typeof req.body?.fileName === "string" ? req.body.fileName.slice(0, 120) : "attachment";
  const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType.split(";")[0] : "application/octet-stream";
  const data = typeof req.body?.data === "string" ? req.body.data : "";
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const language = (["ar", "ary", "fr", "en"].includes(req.body?.language)
    ? req.body.language
    : "ar") as Language;

  if (!data) {
    res.status(400).json({ error: "لا توجد بيانات للملف المرفق." });
    return;
  }
  if (data.length > 18 * 1024 * 1024) {
    res.status(400).json({ error: "حجم الملف يتجاوز الحد المسموح للتحليل الفوري (حوالي 12 MB)." });
    return;
  }

  try {
    addMessage({
      role: "user",
      content: `${prompt || "حلّل هذا الملف المرفق."}\n[مرفق: ${fileName}]`,
      priority: "medium",
    });

    const reply = await analyzeUploadedAsset({
      fileName,
      mimeType,
      dataBase64: data,
      prompt,
      language,
    });

    const assistantMsg = addMessage({
      role: "assistant",
      content: reply,
      priority: "medium",
    });

    addLog("tool", "تحليل ملف مرفق في المساعد", `${fileName} (${mimeType})`, "success");
    res.json({ message: assistantMsg, state: getState() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "تعذر تحليل الملف المرفق.";
    addLog("system", "فشل تحليل الملف المرفق", message, "error");
    res.status(500).json({ error: message });
  }
});

// ============================================================================
// Read-only System Status for Settings (NEVER exposes any secret values)
// ============================================================================
app.get("/api/system/status", async (_req, res) => {
  const videoProviders = await checkAllVideoProviders();
  res.json({
    geminiConfigured: hasApiKey(),
    ffmpegAvailable: true,
    videoProviders,
    checkedAt: new Date().toISOString(),
  });
});

// Background automation scheduler (runs enabled automations strictly when interval elapsed)
let schedulerBusy = false;
setInterval(async () => {
  if (schedulerBusy || !hasApiKey()) return;
  const state = getState();
  const nowMs = Date.now();
  const due = state.automations.find((a) => {
    if (!a.enabled) return false;
    if (!a.lastRunAt) return false; // Avoid running immediately on boot; user clicks "Run now" or waits next interval
    const elapsedMin = (nowMs - new Date(a.lastRunAt).getTime()) / 60000;
    return elapsedMin >= a.intervalMinutes;
  });
  if (!due) return;
  schedulerBusy = true;
  try {
    const controller = new AbortController();
    const res = await runAgentTurn({
      prompt: `[أتمتة مجدولة: ${due.name}] ${due.prompt}`,
      priority: "low",
      language: "ar",
      source: "automation",
      signal: controller.signal,
      emit: () => {},
    });
    updateAutomation(due.id, {
      lastRunAt: new Date().toISOString(),
      lastStatus: res.ok ? "success" : "error",
    });
  } finally {
    schedulerBusy = false;
  }
}, 60_000);

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(process.cwd(), "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DIRHA BLASTI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
