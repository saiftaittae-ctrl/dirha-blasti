export type Language = "ar" | "ary" | "fr" | "en";

export type Priority = "urgent" | "high" | "medium" | "low";

export type TaskStatus = "pending" | "in_progress" | "completed";

export type TaskCategory =
  | "work"
  | "personal"
  | "health"
  | "study"
  | "finance"
  | "errand";

export interface TaskItem {
  id: string;
  title: string;
  dueTime?: string;
  category: TaskCategory;
  priority: Priority;
  status: TaskStatus;
  notes?: string;
  createdAt: string;
  completedAt?: string;
}

export type DraftType = "email" | "message" | "post" | "document";

export type DraftStatus = "draft" | "awaiting_approval" | "sent" | "published";

export interface DraftItem {
  id: string;
  type: DraftType;
  title: string;
  recipient?: string;
  subject?: string;
  body: string;
  language: string;
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  key: string;
  value: string;
  category: string;
  createdAt: string;
}

export interface AutomationItem {
  id: string;
  name: string;
  description: string;
  schedule: string;
  intervalMinutes: number;
  prompt: string;
  enabled: boolean;
  lastRunAt?: string;
  lastStatus?: "success" | "error";
  createdAt: string;
}

export interface DeviceFile {
  id: string;
  name: string;
  folder: string;
  mimeType: string;
  sizeLabel: string;
  updatedAt: string;
}

export interface DeviceApp {
  id: string;
  name: string;
  group: string;
  pinned: boolean;
  muted: boolean;
}

export interface DevicePermissions {
  files: boolean;
  settings: boolean;
  apps: boolean;
  notifications: boolean;
  autoApproveMemory: boolean;
}

export interface DeviceSettings {
  doNotDisturb: boolean;
  focusMode: boolean;
  batterySaver: boolean;
  notificationsEnabled: boolean;
  autoVoiceReply: boolean;
}

export type ApprovalActionType =
  | "send_email"
  | "send_message"
  | "publish_post"
  | "delete_task"
  | "delete_file"
  | "delete_automation"
  | "save_memory";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface PendingApproval {
  id: string;
  actionType: ApprovalActionType;
  title: string;
  summary: string;
  riskLevel: "medium" | "high";
  payload: Record<string, unknown>;
  status: ApprovalStatus;
  createdAt: string;
  decidedAt?: string;
}

export type LogCategory =
  | "request"
  | "tool"
  | "search"
  | "approval"
  | "automation"
  | "security"
  | "system";

export interface ActivityLog {
  id: string;
  category: LogCategory;
  action: string;
  details: string;
  status: "info" | "success" | "warning" | "error";
  timestamp: string;
}

export interface PlanStep {
  id: string;
  title: string;
  status: "pending" | "running" | "done" | "awaiting_approval" | "stopped";
}

export interface ExecutionTrace {
  id: string;
  toolName: string;
  label: string;
  status: "running" | "done" | "awaiting_approval" | "error" | "stopped";
  summary?: string;
}

export interface CitationSource {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  priority?: Priority;
  timestamp: string;
  plan?: PlanStep[];
  traces?: ExecutionTrace[];
  approvalIds?: string[];
  sources?: CitationSource[];
  stopped?: boolean;
  isError?: boolean;
}

export interface QueuedRequest {
  id: string;
  prompt: string;
  priority: Priority;
  createdAt: string;
}

export type VideoStyle =
  | "realistic"
  | "cinematic"
  | "anime"
  | "3d"
  | "cartoon";

export type VideoAspectRatio = "9:16" | "16:9" | "1:1";

export type VideoJobStatus = "generating" | "completed" | "failed";

export type VideoBillingMode = "free" | "paid";

export type VideoProviderId =
  | "veo"
  | "siliconflow"
  | "huggingface"
  | "replicate"
  | "fal"
  | "runway";

export type VideoProviderTier = "free_quota" | "free_trial" | "paid_only";

export type VideoProviderStatus =
  | "available_free"
  | "available_paid"
  | "quota_exhausted"
  | "no_model"
  | "not_configured"
  | "error";

export interface VideoProviderReport {
  id: VideoProviderId;
  name: string;
  envVarName: string;
  tier: VideoProviderTier;
  tierLabelAr: string;
  configured: boolean;
  status: VideoProviderStatus;
  selectedModel: string;
  availableModels: string[];
  supportsTextToVideo: boolean;
  supportsImageToVideo: boolean;
  freeQuotaAvailable: boolean;
  billingRequired: boolean;
  balanceLabel?: string;
  quotaDetail?: string;
  message: string;
  note?: string;
  checkedAt: string;
}

export interface MultiProviderAvailabilityReport {
  checkedAt: string;
  providers: VideoProviderReport[];
  anyConfigured: boolean;
  freeGenerationAvailable: boolean;
  paidGenerationAvailable: boolean;
  recommendedFreeProviderId: VideoProviderId | null;
  recommendedPaidProviderId: VideoProviderId | null;
  editorFallbackRecommended: boolean;
  summaryMessage: string;
  // Backward-compatible summary fields for Google Veo
  veoStatus: VideoProviderStatus;
  selectedModel: string;
}

export interface VideoJob {
  id: string;
  mode: "text" | "image";
  prompt: string;
  enhancedPrompt?: string;
  cameraMovement?: string;
  style: VideoStyle;
  aspectRatio: VideoAspectRatio;
  durationSeconds: number;
  resolution: "360p" | "720p" | "1080p";
  status: VideoJobStatus;
  provider?: VideoProviderId;
  providerName?: string;
  modelName?: string;
  billingMode?: VideoBillingMode;
  errorMessage?: string;
  hasFile: boolean;
  fileSizeBytes?: number;
  mimeType?: string;
  thumbnailDataUrl?: string;
  createdAt: string;
  completedAt?: string;
}

export type EditorTargetFormat =
  | "original"
  | "youtube"
  | "tiktok"
  | "reels"
  | "shorts"
  | "square";

export type EditorFitMode = "crop" | "blur";

export type EditorTransitionType =
  | "none"
  | "fade"
  | "dissolve"
  | "wipeleft"
  | "wiperight"
  | "slideleft"
  | "slideright"
  | "circleopen"
  | "smoothleft"
  | "zoomin";

export type EditorColorEffect =
  | "none"
  | "cinematic"
  | "vivid"
  | "warm"
  | "cool"
  | "vintage"
  | "bw"
  | "vignette"
  | "sharpen";

export type EditorCaptionAnimation = "none" | "fade" | "pop" | "slide_up";
export type EditorCaptionStyle = "clean" | "bold_box" | "cinematic_bar" | "accent";
export type EditorPosition = "top" | "center" | "bottom";
export type EditorSubtitleLang = "ar" | "ary" | "fr" | "en";

export interface SilenceRange {
  start: number;
  end: number;
}

export interface EditorMediaAsset {
  id: string;
  originalName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codec: string;
  thumbnailFile?: string;
  waveform: number[];
  silences: SilenceRange[];
  source: "upload" | "generated";
  createdAt: string;
}

export interface EditorMusicTrack {
  id: string;
  name: string;
  mood: string;
  fileName: string;
  duration: number;
  sizeBytes: number;
  source: "builtin" | "upload";
  license: string;
  createdAt: string;
}

export interface TimelineClip {
  id: string;
  mediaId: string;
  label: string;
  trimStart: number;
  trimEnd: number;
  speed: number;
  volume: number;
  transitionOut: EditorTransitionType;
  transitionDuration: number;
  colorEffect: EditorColorEffect;
  brightness: number; // -0.5 to 0.5
  contrast: number; // 0.5 to 1.8
  saturation: number; // 0 to 2.0
  stabilize: boolean;
  enhanceQuality: boolean;
}

export interface SubtitleCue {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface TitleOverlay {
  id: string;
  start: number;
  end: number;
  text: string;
  subtitle?: string;
  position: EditorPosition;
  style: EditorCaptionStyle;
  animation: EditorCaptionAnimation;
  color: string;
  fontSize: number;
}

export interface EditorProjectSettings {
  targetFormat: EditorTargetFormat;
  fitMode: EditorFitMode;
  resolution: "720p" | "1080p";
  subtitleLang: EditorSubtitleLang;
  subtitleStyle: EditorCaptionStyle;
  subtitleAnimation: EditorCaptionAnimation;
  subtitlePosition: EditorPosition;
  subtitleFontSize: number;
  subtitleColor: string;
  normalizeAudio: boolean;
  denoiseAudio: boolean;
  musicTrackId: string | null;
  musicVolume: number; // 0 to 1
  musicDucking: boolean;
  musicFadeOut: boolean;
}

export interface EditorProject {
  clips: TimelineClip[];
  subtitles: SubtitleCue[];
  titles: TitleOverlay[];
  settings: EditorProjectSettings;
  updatedAt: string;
}

export interface EditorExportJob {
  id: string;
  status: "queued" | "processing" | "completed" | "failed";
  progress: number;
  stage: string;
  format: EditorTargetFormat;
  resolution: "720p" | "1080p";
  durationSeconds?: number;
  fileName?: string;
  fileSizeBytes?: number;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface EditorAiPlanStep {
  id: string;
  label: string;
  detail: string;
  applied: boolean;
}

export interface EditorAiPlan {
  summary: string;
  instruction: string;
  steps: EditorAiPlanStep[];
  detectedLanguage?: string;
  createdAt: string;
}

export type ImagePreset =
  | "free"
  | "logo"
  | "avatar"
  | "poster"
  | "thumbnail"
  | "remove_bg"
  | "upscale"
  | "edit";

export interface ImageCreation {
  id: string;
  prompt: string;
  preset: ImagePreset;
  style: string;
  aspectRatio: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  source: "generated" | "edited";
  createdAt: string;
}

export type VoiceJobKind = "tts" | "cleanup" | "upload" | "trim" | "merge";

export type VoiceProviderId =
  | "gemini"
  | "elevenlabs"
  | "openai"
  | "huggingface_tts"
  | "browser";

export type VoiceProviderStatus =
  | "available"
  | "rate_limited"
  | "quota_exhausted"
  | "not_configured"
  | "error";

export interface VoiceOption {
  id: string;
  labelAr: string;
  tone: string;
}

export interface VoiceProviderReport {
  id: VoiceProviderId;
  name: string;
  envVarName: string;
  tier: "free_quota" | "free_native" | "paid_or_quota";
  tierLabelAr: string;
  configured: boolean;
  status: VoiceProviderStatus;
  billingRequired: boolean;
  retryAfterSeconds?: number;
  retryAtIso?: string;
  quotaLabel?: string;
  message: string;
  voices: VoiceOption[];
  checkedAt: string;
}

export interface VoiceAvailabilityReport {
  checkedAt: string;
  providers: VoiceProviderReport[];
  recommendedProviderId: VoiceProviderId;
  anyCloudAvailable: boolean;
}

export interface VoiceCreation {
  id: string;
  kind: VoiceJobKind;
  title: string;
  text?: string;
  voice?: string;
  style?: string;
  provider?: VoiceProviderId;
  providerName?: string;
  language?: Language;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
  createdAt: string;
}

export interface WorkspaceState {
  tasks: TaskItem[];
  drafts: DraftItem[];
  memories: MemoryItem[];
  automations: AutomationItem[];
  files: DeviceFile[];
  apps: DeviceApp[];
  permissions: DevicePermissions;
  settings: DeviceSettings;
  approvals: PendingApproval[];
  logs: ActivityLog[];
  messages: ChatMessage[];
  activePlan: PlanStep[];
  videos: VideoJob[];
  images?: ImageCreation[];
  voices?: VoiceCreation[];
  editorMedia?: EditorMediaAsset[];
  editorMusic?: EditorMusicTrack[];
  editorExports?: EditorExportJob[];
  editorProject?: EditorProject;
  lastInteractionId?: string;
}

export type NavSection =
  | "dashboard"
  | "chat"
  | "video"
  | "images"
  | "voice"
  | "games"
  | "tasks"
  | "drafts"
  | "automations"
  | "projects"
  | "device"
  | "logs"
  | "settings";

export type AgentEvent =
  | { type: "status"; phase: string; label: string }
  | { type: "plan"; steps: PlanStep[] }
  | { type: "tool_start"; trace: ExecutionTrace }
  | { type: "tool_end"; trace: ExecutionTrace }
  | { type: "approval_required"; approval: PendingApproval }
  | { type: "text_delta"; text: string }
  | { type: "text"; text: string }
  | { type: "sources"; sources: CitationSource[] }
  | { type: "queue_request"; prompt: string; priority: Priority }
  | { type: "done"; message: ChatMessage; state: WorkspaceState }
  | { type: "error"; message: string };
