import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  ActivityLog,
  ApprovalActionType,
  AutomationItem,
  ChatMessage,
  DeviceApp,
  DeviceFile,
  DevicePermissions,
  DeviceSettings,
  DraftItem,
  EditorExportJob,
  EditorMediaAsset,
  EditorMusicTrack,
  EditorProject,
  EditorProjectSettings,
  ImageCreation,
  LogCategory,
  MemoryItem,
  PendingApproval,
  PlanStep,
  TaskItem,
  VideoJob,
  VoiceCreation,
  WorkspaceState,
} from "../shared/types.ts";

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const STATE_FILE = path.join(DATA_DIR, "workspace-state.json");
export const VIDEOS_DIR = path.join(DATA_DIR, "videos");
export const IMAGES_DIR = path.join(DATA_DIR, "images");
export const VOICE_DIR = path.join(DATA_DIR, "voice");
export const EDITOR_DIR = path.join(DATA_DIR, "editor");
export const EDITOR_MEDIA_DIR = path.join(EDITOR_DIR, "media");
export const EDITOR_THUMBS_DIR = path.join(EDITOR_DIR, "thumbs");
export const EDITOR_MUSIC_DIR = path.join(EDITOR_DIR, "music");
export const EDITOR_EXPORTS_DIR = path.join(EDITOR_DIR, "exports");
export const EDITOR_JOBS_DIR = path.join(EDITOR_DIR, "jobs");

export function safeResolveInside(baseDir: string, fileName: string): string {
  // baseDir is always an application-owned storage directory. Accept only a
  // single filename component; never allow caller-provided directory segments.
  const cleanName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, "");
  if (!cleanName || cleanName === "." || cleanName === "..") {
    throw new Error("Invalid file path");
  }
  const base = path.normalize(baseDir);
  const resolved = path.normalize(`${base}${path.sep}${cleanName}`);
  const relative = path.relative(base, resolved);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) {
    throw new Error("Invalid file path");
  }
  return resolved;
}

export function ensureEditorDirs(): void {
  for (const dir of [
    EDITOR_DIR,
    EDITOR_MEDIA_DIR,
    EDITOR_THUMBS_DIR,
    EDITOR_MUSIC_DIR,
    EDITOR_EXPORTS_DIR,
    EDITOR_JOBS_DIR,
  ]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function defaultEditorSettings(): EditorProjectSettings {
  return {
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
  };
}

export function createEmptyEditorProject(): EditorProject {
  return {
    clips: [],
    subtitles: [],
    titles: [],
    settings: defaultEditorSettings(),
    updatedAt: nowIso(),
  };
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function createInitialState(): WorkspaceState {
  const now = nowIso();
  return {
    tasks: [
      {
        id: makeId("tsk"),
        title: "مراجعة البريد الإلكتروني الصباحي والرد على الرسائل المستعجلة",
        dueTime: "09:30",
        category: "work",
        priority: "high",
        status: "pending",
        notes: "التركيز على رسائل العملاء والفواتير",
        createdAt: now,
      },
      {
        id: makeId("tsk"),
        title: "تحديث عرض المشروع الأسبوعي",
        dueTime: "13:00",
        category: "work",
        priority: "medium",
        status: "in_progress",
        notes: "إضافة ملخص النتائج والخطوات القادمة",
        createdAt: now,
      },
      {
        id: makeId("tsk"),
        title: "حصة مشي أو رياضة خفيفة (30 دقيقة)",
        dueTime: "18:30",
        category: "health",
        priority: "medium",
        status: "pending",
        createdAt: now,
      },
      {
        id: makeId("tsk"),
        title: "ترتيب ملاحظات الاجتماع السابق",
        dueTime: "08:45",
        category: "work",
        priority: "low",
        status: "completed",
        createdAt: now,
        completedAt: now,
      },
    ],
    drafts: [
      {
        id: makeId("drf"),
        type: "email",
        title: "تأكيد موعد اجتماع مع الفريق",
        recipient: "team@example.com",
        subject: "تأكيد اجتماع المتابعة الأسبوعي",
        body: "السلام عليكم ورحمة الله،\n\nأود تأكيد موعد اجتماعنا الأسبوعي غداً على الساعة العاشرة صباحاً لمراجعة تقدم المهام الجارية وتحديد أولويات الأسبوع القادم.\n\nيرجى مشاركة أي نقاط إضافية تودون طرحها قبل الاجتماع.\n\nمع خالص التحية.",
        language: "ar",
        status: "draft",
        createdAt: now,
        updatedAt: now,
      },
    ],
    memories: [
      {
        id: makeId("mem"),
        key: "أسلوب الرد",
        value: "مختصر، عملي، ومرتب بخطوات واضحة",
        category: "communication",
        createdAt: now,
      },
      {
        id: makeId("mem"),
        key: "ساعات العمل المفضلة",
        value: "من 09:00 إلى 18:00 مع استراحة قصيرة في 13:00",
        category: "schedule",
        createdAt: now,
      },
    ],
    automations: [
      {
        id: makeId("aut"),
        name: "ملخص الصباح وتنظيم اليوم",
        description: "يراجع المهام المعلقة ويرتبها حسب الأولوية كل صباح.",
        schedule: "يومياً · 08:30",
        intervalMinutes: 1440,
        prompt: "راجع مهامي المعلقة الحالية ورتبها حسب الأولوية مع اقتراح خطة مركزة لليوم.",
        enabled: false,
        createdAt: now,
      },
      {
        id: makeId("aut"),
        name: "مراجعة المساء وتصفية المهام",
        description: "يلخص ما أُنجز اليوم وينقل المهام غير المكتملة للأولوية.",
        schedule: "يومياً · 20:00",
        intervalMinutes: 1440,
        prompt: "لخص لي المهام التي أنجزتها اليوم وما تبقى معلقاً مع نصيحة سريعة لغد.",
        enabled: false,
        createdAt: now,
      },
    ],
    files: [
      {
        id: makeId("fil"),
        name: "خطة-العمل-2026.pdf",
        folder: "العمل",
        mimeType: "application/pdf",
        sizeLabel: "1.4 MB",
        updatedAt: now,
      },
      {
        id: makeId("fil"),
        name: "فاتورة-الإنترنت-دجنبر.pdf",
        folder: "غير مصنف",
        mimeType: "application/pdf",
        sizeLabel: "320 KB",
        updatedAt: now,
      },
      {
        id: makeId("fil"),
        name: "ملاحظات-الاجتماع.txt",
        folder: "العمل",
        mimeType: "text/plain",
        sizeLabel: "18 KB",
        updatedAt: now,
      },
      {
        id: makeId("fil"),
        name: "وصفة-صحية-سريعة.png",
        folder: "غير مصنف",
        mimeType: "image/png",
        sizeLabel: "2.1 MB",
        updatedAt: now,
      },
    ],
    apps: [
      { id: makeId("app"), name: "البريد الإلكتروني", group: "العمل", pinned: true, muted: false },
      { id: makeId("app"), name: "التقويم", group: "العمل", pinned: true, muted: false },
      { id: makeId("app"), name: "الملاحظات", group: "الإنتاجية", pinned: true, muted: false },
      { id: makeId("app"), name: "الرسائل", group: "التواصل", pinned: false, muted: false },
      { id: makeId("app"), name: "الأخبار", group: "القراءة", pinned: false, muted: true },
    ],
    permissions: {
      files: true,
      settings: true,
      apps: true,
      notifications: true,
      autoApproveMemory: false,
    },
    settings: {
      doNotDisturb: false,
      focusMode: false,
      batterySaver: false,
      notificationsEnabled: true,
      autoVoiceReply: false,
    },
    approvals: [],
    logs: [
      {
        id: makeId("log"),
        category: "system",
        action: "تهيئة مساحة العمل",
        details: "تم تشغيل DIRHA BLASTI – ديرها بلاصتي بنجاح مع تفعيل حماية الموافقة المسبقة.",
        status: "info",
        timestamp: now,
      },
    ],
    messages: [],
    activePlan: [],
    videos: [],
  };
}

let cachedState: WorkspaceState | null = null;

function persist(): void {
  if (!cachedState) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cachedState, null, 2), "utf-8");
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.error("Failed to persist workspace state:", err);
  }
}

export function getState(): WorkspaceState {
  if (cachedState) return cachedState;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, "utf-8");
      const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
      const initial = createInitialState();
      cachedState = {
        ...initial,
        ...parsed,
        videos: Array.isArray(parsed.videos) ? parsed.videos : [],
        editorMedia: Array.isArray(parsed.editorMedia) ? parsed.editorMedia : [],
        editorMusic: Array.isArray(parsed.editorMusic) ? parsed.editorMusic : [],
        editorExports: Array.isArray(parsed.editorExports) ? parsed.editorExports : [],
        editorProject: parsed.editorProject
          ? {
              clips: Array.isArray(parsed.editorProject.clips) ? parsed.editorProject.clips : [],
              subtitles: Array.isArray(parsed.editorProject.subtitles)
                ? parsed.editorProject.subtitles
                : [],
              titles: Array.isArray(parsed.editorProject.titles) ? parsed.editorProject.titles : [],
              settings: {
                ...defaultEditorSettings(),
                ...(parsed.editorProject.settings ?? {}),
              },
              updatedAt: parsed.editorProject.updatedAt || nowIso(),
            }
          : createEmptyEditorProject(),
        permissions: { ...initial.permissions, ...(parsed.permissions ?? {}) },
        settings: { ...initial.settings, ...(parsed.settings ?? {}) },
      };
      return cachedState;
    }
  } catch (err) {
    console.error("Failed to read workspace state, recreating:", err);
  }
  cachedState = createInitialState();
  persist();
  return cachedState;
}

export function addLog(
  category: LogCategory,
  action: string,
  details: string,
  status: ActivityLog["status"] = "info"
): ActivityLog {
  const state = getState();
  const entry: ActivityLog = {
    id: makeId("log"),
    category,
    action,
    details,
    status,
    timestamp: nowIso(),
  };
  state.logs.unshift(entry);
  if (state.logs.length > 300) {
    state.logs.length = 300;
  }
  persist();
  return entry;
}

export function addMessage(msg: Omit<ChatMessage, "id" | "timestamp">): ChatMessage {
  const state = getState();
  const full: ChatMessage = {
    ...msg,
    id: makeId("msg"),
    timestamp: nowIso(),
  };
  state.messages.push(full);
  if (state.messages.length > 120) {
    state.messages.splice(0, state.messages.length - 120);
  }
  persist();
  return full;
}

export function clearChat(): WorkspaceState {
  const state = getState();
  state.messages = [];
  state.activePlan = [];
  state.lastInteractionId = undefined;
  addLog("system", "محادثة جديدة", "تم مسح سجل المحادثة الحالية مع الاحتفاظ بالمهام والذاكرة.", "info");
  persist();
  return state;
}

export function setActivePlan(steps: PlanStep[]): void {
  const state = getState();
  state.activePlan = steps;
  persist();
}

export function setLastInteractionId(id?: string): void {
  const state = getState();
  state.lastInteractionId = id;
  persist();
}

// Tasks
export function createTask(input: Omit<TaskItem, "id" | "createdAt" | "status"> & { status?: TaskItem["status"] }): TaskItem {
  const state = getState();
  const task: TaskItem = {
    id: makeId("tsk"),
    title: input.title.trim(),
    dueTime: input.dueTime?.trim() || undefined,
    category: input.category || "personal",
    priority: input.priority || "medium",
    status: input.status || "pending",
    notes: input.notes?.trim() || undefined,
    createdAt: nowIso(),
    completedAt: input.status === "completed" ? nowIso() : undefined,
  };
  state.tasks.unshift(task);
  persist();
  return task;
}

export function updateTask(id: string, patch: Partial<TaskItem>): TaskItem | null {
  const state = getState();
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return null;
  if (patch.title !== undefined) task.title = patch.title.trim();
  if (patch.dueTime !== undefined) task.dueTime = patch.dueTime.trim() || undefined;
  if (patch.category !== undefined) task.category = patch.category;
  if (patch.priority !== undefined) task.priority = patch.priority;
  if (patch.notes !== undefined) task.notes = patch.notes.trim() || undefined;
  if (patch.status !== undefined) {
    task.status = patch.status;
    task.completedAt = patch.status === "completed" ? nowIso() : undefined;
  }
  persist();
  return task;
}

export function deleteTaskById(id: string): TaskItem | null {
  const state = getState();
  const idx = state.tasks.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  const [removed] = state.tasks.splice(idx, 1);
  persist();
  return removed;
}

// Drafts
export function createDraft(input: Omit<DraftItem, "id" | "createdAt" | "updatedAt" | "status">): DraftItem {
  const state = getState();
  const now = nowIso();
  const draft: DraftItem = {
    id: makeId("drf"),
    type: input.type,
    title: input.title.trim(),
    recipient: input.recipient?.trim() || undefined,
    subject: input.subject?.trim() || undefined,
    body: input.body,
    language: input.language || "ar",
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
  state.drafts.unshift(draft);
  persist();
  return draft;
}

export function updateDraft(id: string, patch: Partial<DraftItem>): DraftItem | null {
  const state = getState();
  const draft = state.drafts.find((d) => d.id === id);
  if (!draft) return null;
  if (patch.title !== undefined) draft.title = patch.title;
  if (patch.recipient !== undefined) draft.recipient = patch.recipient;
  if (patch.subject !== undefined) draft.subject = patch.subject;
  if (patch.body !== undefined) draft.body = patch.body;
  if (patch.status !== undefined) draft.status = patch.status;
  draft.updatedAt = nowIso();
  persist();
  return draft;
}

export function deleteDraftById(id: string): boolean {
  const state = getState();
  const idx = state.drafts.findIndex((d) => d.id === id);
  if (idx === -1) return false;
  state.drafts.splice(idx, 1);
  persist();
  return true;
}

// Memories
const SENSITIVE_PATTERN = /\b(password|passwd|mot de passe|pin|otp|cvv|secret|api[_-]?key|token|كلمة المرور|كلمة السر|الرقم السري|رمز التحقق)\b/i;

export function containsSensitiveSecret(text: string): boolean {
  return SENSITIVE_PATTERN.test(text);
}

export function saveMemory(key: string, value: string, category = "general"): MemoryItem {
  const state = getState();
  const existing = state.memories.find((m) => m.key.toLowerCase() === key.trim().toLowerCase());
  if (existing) {
    existing.value = value.trim();
    existing.category = category;
    persist();
    return existing;
  }
  const item: MemoryItem = {
    id: makeId("mem"),
    key: key.trim(),
    value: value.trim(),
    category,
    createdAt: nowIso(),
  };
  state.memories.unshift(item);
  persist();
  return item;
}

export function deleteMemoryById(id: string): boolean {
  const state = getState();
  const idx = state.memories.findIndex((m) => m.id === id);
  if (idx === -1) return false;
  state.memories.splice(idx, 1);
  persist();
  return true;
}

// Automations
export function createAutomation(
  input: Omit<AutomationItem, "id" | "createdAt" | "lastRunAt" | "lastStatus">
): AutomationItem {
  const state = getState();
  const item: AutomationItem = {
    id: makeId("aut"),
    name: input.name.trim(),
    description: input.description.trim(),
    schedule: input.schedule.trim(),
    intervalMinutes: Math.max(5, Math.min(10080, Number(input.intervalMinutes) || 1440)),
    prompt: input.prompt.trim(),
    enabled: Boolean(input.enabled),
    createdAt: nowIso(),
  };
  state.automations.unshift(item);
  persist();
  return item;
}

export function updateAutomation(id: string, patch: Partial<AutomationItem>): AutomationItem | null {
  const state = getState();
  const item = state.automations.find((a) => a.id === id);
  if (!item) return null;
  if (patch.name !== undefined) item.name = patch.name;
  if (patch.description !== undefined) item.description = patch.description;
  if (patch.schedule !== undefined) item.schedule = patch.schedule;
  if (patch.intervalMinutes !== undefined) {
    item.intervalMinutes = Math.max(5, Math.min(10080, Number(patch.intervalMinutes) || 1440));
  }
  if (patch.prompt !== undefined) item.prompt = patch.prompt;
  if (patch.enabled !== undefined) item.enabled = patch.enabled;
  if (patch.lastRunAt !== undefined) item.lastRunAt = patch.lastRunAt;
  if (patch.lastStatus !== undefined) item.lastStatus = patch.lastStatus;
  persist();
  return item;
}

export function deleteAutomationById(id: string): boolean {
  const state = getState();
  const idx = state.automations.findIndex((a) => a.id === id);
  if (idx === -1) return false;
  state.automations.splice(idx, 1);
  persist();
  return true;
}

// Device
export function addDeviceFile(input: Omit<DeviceFile, "id" | "updatedAt">): DeviceFile {
  const state = getState();
  const file: DeviceFile = {
    id: makeId("fil"),
    name: input.name.trim(),
    folder: input.folder.trim() || "غير مصنف",
    mimeType: input.mimeType || "application/octet-stream",
    sizeLabel: input.sizeLabel || "—",
    updatedAt: nowIso(),
  };
  state.files.unshift(file);
  persist();
  return file;
}

export function updateDeviceFile(id: string, patch: Partial<DeviceFile>): DeviceFile | null {
  const state = getState();
  const file = state.files.find((f) => f.id === id);
  if (!file) return null;
  if (patch.name !== undefined) file.name = patch.name.trim();
  if (patch.folder !== undefined) file.folder = patch.folder.trim();
  file.updatedAt = nowIso();
  persist();
  return file;
}

export function deleteDeviceFileById(id: string): DeviceFile | null {
  const state = getState();
  const idx = state.files.findIndex((f) => f.id === id);
  if (idx === -1) return null;
  const [removed] = state.files.splice(idx, 1);
  persist();
  return removed;
}

export function updateDeviceApp(id: string, patch: Partial<DeviceApp>): DeviceApp | null {
  const state = getState();
  const app = state.apps.find((a) => a.id === id);
  if (!app) return null;
  if (patch.group !== undefined) app.group = patch.group.trim();
  if (patch.pinned !== undefined) app.pinned = patch.pinned;
  if (patch.muted !== undefined) app.muted = patch.muted;
  persist();
  return app;
}

export function updatePermissions(patch: Partial<DevicePermissions>): DevicePermissions {
  const state = getState();
  state.permissions = { ...state.permissions, ...patch };
  persist();
  return state.permissions;
}

export function updateSettings(patch: Partial<DeviceSettings>): DeviceSettings {
  const state = getState();
  state.settings = { ...state.settings, ...patch };
  persist();
  return state.settings;
}

// Approvals
export function createApproval(input: {
  actionType: ApprovalActionType;
  title: string;
  summary: string;
  riskLevel: "medium" | "high";
  payload: Record<string, unknown>;
}): PendingApproval {
  const state = getState();
  const approval: PendingApproval = {
    id: makeId("apr"),
    actionType: input.actionType,
    title: input.title,
    summary: input.summary,
    riskLevel: input.riskLevel,
    payload: input.payload,
    status: "pending",
    createdAt: nowIso(),
  };
  state.approvals.unshift(approval);
  addLog("approval", `طلب موافقة: ${input.title}`, input.summary, "warning");
  persist();
  return approval;
}

export function decideApproval(
  id: string,
  decision: "approved" | "rejected"
): { approval: PendingApproval; resultMessage: string } | null {
  const state = getState();
  const approval = state.approvals.find((a) => a.id === id);
  if (!approval) return null;
  if (approval.status !== "pending") {
    return { approval, resultMessage: "تم اتخاذ قرار مسبقاً بشأن هذا الطلب." };
  }

  approval.status = decision;
  approval.decidedAt = nowIso();

  if (decision === "rejected") {
    if (
      (approval.actionType === "send_email" ||
        approval.actionType === "send_message" ||
        approval.actionType === "publish_post") &&
      typeof approval.payload.draftId === "string"
    ) {
      updateDraft(approval.payload.draftId, { status: "draft" });
    }
    addLog("approval", `تم رفض: ${approval.title}`, "ألغى المستخدم العملية قبل تنفيذها.", "info");
    persist();
    return { approval, resultMessage: "تم رفض العملية ولم يتم تنفيذها." };
  }

  let resultMessage = "تمت الموافقة وتنفيذ العملية.";
  const p = approval.payload;

  switch (approval.actionType) {
    case "delete_task": {
      const removed = typeof p.taskId === "string" ? deleteTaskById(p.taskId) : null;
      resultMessage = removed
        ? `تم حذف المهمة: ${removed.title}`
        : "المهمة لم تعد موجودة.";
      break;
    }
    case "delete_file": {
      const removed = typeof p.fileId === "string" ? deleteDeviceFileById(p.fileId) : null;
      resultMessage = removed
        ? `تم حذف الملف: ${removed.name}`
        : "الملف لم يعد موجوداً.";
      break;
    }
    case "delete_automation": {
      const ok = typeof p.automationId === "string" ? deleteAutomationById(p.automationId) : false;
      resultMessage = ok ? "تم حذف الأتمتة بنجاح." : "الأتمتة لم تعد موجودة.";
      break;
    }
    case "save_memory": {
      const key = String(p.key ?? "").trim();
      const value = String(p.value ?? "").trim();
      const category = String(p.category ?? "general");
      if (key && value && !containsSensitiveSecret(`${key} ${value}`)) {
        saveMemory(key, value, category);
        resultMessage = `تم حفظ التفضيل في الذاكرة: ${key}`;
      } else {
        resultMessage = "تم حظر حفظ بيانات حساسة لحماية خصوصيتك.";
      }
      break;
    }
    case "send_email":
    case "send_message": {
      if (typeof p.draftId === "string") {
        updateDraft(p.draftId, { status: "sent" });
      }
      resultMessage =
        "تم اعتماد الإرسال وتحديث حالة المسودة إلى «مُرسلة» داخل مساحة العمل (لربط بريد أو واتساب حقيقي يلزم تفعيل التكامل الخارجي).";
      break;
    }
    case "publish_post": {
      if (typeof p.draftId === "string") {
        updateDraft(p.draftId, { status: "published" });
      }
      resultMessage =
        "تم اعتماد النشر وتحديث حالة المسودة إلى «منشورة» داخل مساحة العمل.";
      break;
    }
  }

  addLog("approval", `تمت الموافقة: ${approval.title}`, resultMessage, "success");
  persist();
  return { approval, resultMessage };
}

// Videos library
export function getVideoFilePath(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "");
  return path.join(VIDEOS_DIR, `${safeId}.mp4`);
}

export function saveVideoFile(id: string, buffer: Buffer): string {
  if (!fs.existsSync(VIDEOS_DIR)) {
    fs.mkdirSync(VIDEOS_DIR, { recursive: true });
  }
  const filePath = getVideoFilePath(id);
  fs.writeFileSync(filePath, buffer);
  return filePath;
}

export function createVideoJob(
  input: Omit<VideoJob, "id" | "createdAt" | "status" | "hasFile">
): VideoJob {
  const state = getState();
  if (!Array.isArray(state.videos)) state.videos = [];
  const job: VideoJob = {
    ...input,
    id: makeId("vid"),
    status: "generating",
    hasFile: false,
    createdAt: nowIso(),
  };
  state.videos.unshift(job);
  if (state.videos.length > 50) {
    const dropped = state.videos.splice(50);
    for (const d of dropped) {
      try {
        const fp = getVideoFilePath(d.id);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
  persist();
  return job;
}

export function updateVideoJob(id: string, patch: Partial<VideoJob>): VideoJob | null {
  const state = getState();
  const job = (state.videos ?? []).find((v) => v.id === id);
  if (!job) return null;
  Object.assign(job, patch);
  persist();
  return job;
}

export function deleteVideoJobById(id: string): boolean {
  const state = getState();
  if (!Array.isArray(state.videos)) return false;
  const idx = state.videos.findIndex((v) => v.id === id);
  if (idx === -1) return false;
  state.videos.splice(idx, 1);
  try {
    const fp = getVideoFilePath(id);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // Ignore file delete error
  }
  persist();
  return true;
}

export function countVideosCreatedToday(): number {
  const state = getState();
  const today = new Date().toISOString().slice(0, 10);
  return (state.videos ?? []).filter((v) => v.createdAt.slice(0, 10) === today).length;
}

// AI Video Editor storage
export function getEditorMedia(): EditorMediaAsset[] {
  const state = getState();
  if (!Array.isArray(state.editorMedia)) state.editorMedia = [];
  return state.editorMedia;
}

export function addEditorMedia(asset: EditorMediaAsset): EditorMediaAsset {
  const list = getEditorMedia();
  list.unshift(asset);
  persist();
  return asset;
}

export function deleteEditorMediaById(id: string): boolean {
  const state = getState();
  if (!Array.isArray(state.editorMedia)) return false;
  const idx = state.editorMedia.findIndex((m) => m.id === id);
  if (idx === -1) return false;
  const [removed] = state.editorMedia.splice(idx, 1);
  if (state.editorProject) {
    state.editorProject.clips = state.editorProject.clips.filter((c) => c.mediaId !== id);
    state.editorProject.updatedAt = nowIso();
  }
  try {
    const mediaPath = safeResolveInside(EDITOR_MEDIA_DIR, removed.fileName);
    if (fs.existsSync(mediaPath)) fs.unlinkSync(mediaPath);
    if (removed.thumbnailFile) {
      const thumbPath = safeResolveInside(EDITOR_THUMBS_DIR, removed.thumbnailFile);
      if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
    }
  } catch {
    // Ignore cleanup errors
  }
  persist();
  return true;
}

export function getEditorMusic(): EditorMusicTrack[] {
  const state = getState();
  if (!Array.isArray(state.editorMusic)) state.editorMusic = [];
  return state.editorMusic;
}

export function upsertEditorMusic(track: EditorMusicTrack): EditorMusicTrack {
  const list = getEditorMusic();
  const idx = list.findIndex((t) => t.id === track.id);
  if (idx >= 0) {
    list[idx] = track;
  } else {
    list.unshift(track);
  }
  persist();
  return track;
}

export function deleteEditorMusicById(id: string): boolean {
  const state = getState();
  if (!Array.isArray(state.editorMusic)) return false;
  const idx = state.editorMusic.findIndex((m) => m.id === id);
  if (idx === -1) return false;
  const [removed] = state.editorMusic.splice(idx, 1);
  if (removed.source === "builtin") {
    return false;
  }
  if (state.editorProject?.settings.musicTrackId === id) {
    state.editorProject.settings.musicTrackId = null;
  }
  try {
    const fp = safeResolveInside(EDITOR_MUSIC_DIR, removed.fileName);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // Ignore cleanup error
  }
  persist();
  return true;
}

export function getEditorProject(): EditorProject {
  const state = getState();
  if (!state.editorProject) {
    state.editorProject = createEmptyEditorProject();
  }
  return state.editorProject;
}

export function saveEditorProject(project: EditorProject): EditorProject {
  const state = getState();
  state.editorProject = {
    clips: Array.isArray(project.clips) ? project.clips : [],
    subtitles: Array.isArray(project.subtitles) ? project.subtitles : [],
    titles: Array.isArray(project.titles) ? project.titles : [],
    settings: { ...defaultEditorSettings(), ...(project.settings ?? {}) },
    updatedAt: nowIso(),
  };
  persist();
  return state.editorProject;
}

export function getEditorExports(): EditorExportJob[] {
  const state = getState();
  if (!Array.isArray(state.editorExports)) state.editorExports = [];
  return state.editorExports;
}

export function createEditorExportJob(
  input: Omit<EditorExportJob, "id" | "createdAt" | "status" | "progress">
): EditorExportJob {
  const list = getEditorExports();
  const job: EditorExportJob = {
    ...input,
    id: makeId("exp"),
    status: "queued",
    progress: 0,
    createdAt: nowIso(),
  };
  list.unshift(job);
  if (list.length > 20) {
    const dropped = list.splice(20);
    for (const d of dropped) {
      if (d.fileName) {
        try {
          const fp = safeResolveInside(EDITOR_EXPORTS_DIR, d.fileName);
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        } catch {
          // Ignore
        }
      }
    }
  }
  persist();
  return job;
}

export function updateEditorExportJob(
  id: string,
  patch: Partial<EditorExportJob>
): EditorExportJob | null {
  const job = getEditorExports().find((j) => j.id === id);
  if (!job) return null;
  Object.assign(job, patch);
  persist();
  return job;
}

export function deleteEditorExportById(id: string): boolean {
  const state = getState();
  if (!Array.isArray(state.editorExports)) return false;
  const idx = state.editorExports.findIndex((j) => j.id === id);
  if (idx === -1) return false;
  const [removed] = state.editorExports.splice(idx, 1);
  if (removed.fileName) {
    try {
      const fp = safeResolveInside(EDITOR_EXPORTS_DIR, removed.fileName);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch {
      // Ignore
    }
  }
  persist();
  return true;
}

// Image Studio helpers
export function ensureImagesDir(): void {
  if (!fs.existsSync(IMAGES_DIR)) fs.mkdirSync(IMAGES_DIR, { recursive: true });
}

export function getImages(): ImageCreation[] {
  const state = getState();
  if (!Array.isArray(state.images)) state.images = [];
  return state.images;
}

export function addImageCreation(item: ImageCreation): ImageCreation {
  const state = getState();
  if (!Array.isArray(state.images)) state.images = [];
  state.images.unshift(item);
  if (state.images.length > 80) {
    const dropped = state.images.splice(80);
    for (const d of dropped) {
      try {
        const fp = safeResolveInside(IMAGES_DIR, d.fileName);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
  persist();
  return item;
}

export function deleteImageCreationById(id: string): boolean {
  const state = getState();
  if (!Array.isArray(state.images)) return false;
  const idx = state.images.findIndex((i) => i.id === id);
  if (idx === -1) return false;
  const [removed] = state.images.splice(idx, 1);
  try {
    const fp = safeResolveInside(IMAGES_DIR, removed.fileName);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // Ignore
  }
  persist();
  return true;
}

// Voice Studio helpers
export function ensureVoiceDir(): void {
  if (!fs.existsSync(VOICE_DIR)) fs.mkdirSync(VOICE_DIR, { recursive: true });
}

export function getVoices(): VoiceCreation[] {
  const state = getState();
  if (!Array.isArray(state.voices)) state.voices = [];
  return state.voices;
}

export function addVoiceCreation(item: VoiceCreation): VoiceCreation {
  const state = getState();
  if (!Array.isArray(state.voices)) state.voices = [];
  state.voices.unshift(item);
  if (state.voices.length > 80) {
    const dropped = state.voices.splice(80);
    for (const d of dropped) {
      try {
        const fp = safeResolveInside(VOICE_DIR, d.fileName);
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
  persist();
  return item;
}

export function deleteVoiceCreationById(id: string): boolean {
  const state = getState();
  if (!Array.isArray(state.voices)) return false;
  const idx = state.voices.findIndex((v) => v.id === id);
  if (idx === -1) return false;
  const [removed] = state.voices.splice(idx, 1);
  try {
    const fp = safeResolveInside(VOICE_DIR, removed.fileName);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {
    // Ignore
  }
  persist();
  return true;
}
