import type {
  AgentEvent,
  AutomationItem,
  DeviceApp,
  DeviceFile,
  DevicePermissions,
  DeviceSettings,
  DraftItem,
  EditorAiPlan,
  EditorExportJob,
  EditorMediaAsset,
  EditorMusicTrack,
  EditorProject,
  EditorSubtitleLang,
  ImageCreation,
  ImagePreset,
  Language,
  MultiProviderAvailabilityReport,
  Priority,
  SubtitleCue,
  TaskItem,
  VideoAspectRatio,
  VideoBillingMode,
  VideoJob,
  VideoProviderId,
  VideoProviderReport,
  VideoStyle,
  VoiceAvailabilityReport,
  VoiceCreation,
  VoiceProviderId,
  WorkspaceState,
} from "../shared/types";

export class VoiceClientError extends Error {
  status: number;
  code?: string;
  providerId?: VoiceProviderId;
  retryAfterSeconds?: number;
  retryAtIso?: string;

  constructor(
    message: string,
    status: number,
    meta?: {
      code?: string;
      providerId?: VoiceProviderId;
      retryAfterSeconds?: number;
      retryAtIso?: string;
    }
  ) {
    super(message);
    this.name = "VoiceClientError";
    this.status = status;
    this.code = meta?.code;
    this.providerId = meta?.providerId;
    this.retryAfterSeconds = meta?.retryAfterSeconds;
    this.retryAtIso = meta?.retryAtIso;
  }
}

async function voiceJsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    providerId?: VoiceProviderId;
    retryAfterSeconds?: number;
    retryAtIso?: string;
  };
  if (!res.ok) {
    throw new VoiceClientError(
      data.error || `Request failed (${res.status})`,
      res.status,
      {
        code: data.code,
        providerId: data.providerId,
        retryAfterSeconds: data.retryAfterSeconds,
        retryAtIso: data.retryAtIso,
      }
    );
  }
  return data as T;
}

export type { MultiProviderAvailabilityReport, VideoProviderReport };

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getWorkspace: () => jsonFetch<WorkspaceState>("/api/workspace"),
  clearChat: () => jsonFetch<WorkspaceState>("/api/chat/clear", { method: "POST" }),

  decideApproval: (id: string, decision: "approved" | "rejected") =>
    jsonFetch<{ resultMessage: string; state: WorkspaceState }>(
      `/api/approvals/${id}/decide`,
      { method: "POST", body: JSON.stringify({ decision }) }
    ),

  createTask: (payload: Partial<TaskItem>) =>
    jsonFetch<{ state: WorkspaceState }>("/api/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTask: (id: string, patch: Partial<TaskItem>) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteTask: (id: string) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/tasks/${id}`, { method: "DELETE" }),

  updateDraft: (id: string, patch: Partial<DraftItem>) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/drafts/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  requestSendDraft: (id: string) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/drafts/${id}/request-send`, {
      method: "POST",
    }),
  deleteDraft: (id: string) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/drafts/${id}`, { method: "DELETE" }),

  createMemory: (payload: { key: string; value: string; category?: string }) =>
    jsonFetch<{ state: WorkspaceState }>("/api/memories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteMemory: (id: string) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/memories/${id}`, { method: "DELETE" }),

  createAutomation: (payload: Partial<AutomationItem>) =>
    jsonFetch<{ state: WorkspaceState }>("/api/automations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAutomation: (id: string, patch: Partial<AutomationItem>) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/automations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  runAutomation: (id: string, language: Language) =>
    jsonFetch<{ ok: boolean; replyText: string; state: WorkspaceState }>(
      `/api/automations/${id}/run`,
      { method: "POST", body: JSON.stringify({ language }) }
    ),
  deleteAutomation: (id: string) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/automations/${id}`, { method: "DELETE" }),

  addFile: (payload: Partial<DeviceFile>) =>
    jsonFetch<{ state: WorkspaceState }>("/api/device/files", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateFile: (id: string, patch: Partial<DeviceFile>) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/device/files/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  requestDeleteFile: (id: string) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/device/files/${id}/request-delete`, {
      method: "POST",
    }),
  updateApp: (id: string, patch: Partial<DeviceApp>) =>
    jsonFetch<{ state: WorkspaceState }>(`/api/device/apps/${id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  updatePermissions: (patch: Partial<DevicePermissions>) =>
    jsonFetch<{ state: WorkspaceState }>("/api/device/permissions", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  updateSettings: (patch: Partial<DeviceSettings>) =>
    jsonFetch<{ state: WorkspaceState }>("/api/device/settings", {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  transcribe: (data: string, mimeType: string) =>
    jsonFetch<{ text: string }>("/api/audio/transcribe", {
      method: "POST",
      body: JSON.stringify({ data, mimeType }),
    }),
  tts: (text: string, signal?: AbortSignal) =>
    jsonFetch<{ data: string; mimeType: string }>("/api/audio/tts", {
      method: "POST",
      body: JSON.stringify({ text }),
      signal,
    }),

  checkVideoAvailability: () =>
    jsonFetch<MultiProviderAvailabilityReport>("/api/videos/availability"),
  listVideos: () =>
    jsonFetch<{ videos: VideoJob[]; dailyUsed: number; dailyLimit: number }>("/api/videos"),
  enhanceVideoPrompt: (payload: {
    prompt: string;
    style: VideoStyle;
    cameraMovement?: string;
  }) =>
    jsonFetch<{ enhanced: string }>("/api/videos/enhance-prompt", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  generateVideo: (payload: {
    mode: "text" | "image";
    prompt: string;
    enhancedPrompt?: string;
    cameraMovement?: string;
    style: VideoStyle;
    aspectRatio: VideoAspectRatio;
    durationSeconds: number;
    resolution: "360p" | "720p" | "1080p";
    imageData?: string;
    imageMimeType?: string;
    providerId?: VideoProviderId | "auto";
    billingMode: VideoBillingMode;
    confirmPaid: boolean;
  }) =>
    jsonFetch<{
      job: VideoJob;
      providerId?: VideoProviderId;
      providerName?: string;
      model?: string;
      billingMode?: VideoBillingMode;
      dailyUsed: number;
      dailyLimit: number;
      state: WorkspaceState;
    }>("/api/videos/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getVideoJob: (id: string) => jsonFetch<{ job: VideoJob }>(`/api/videos/${id}`),
  deleteVideo: (id: string) =>
    jsonFetch<{
      ok: boolean;
      dailyUsed: number;
      dailyLimit: number;
      state: WorkspaceState;
    }>(`/api/videos/${id}`, { method: "DELETE" }),

  // AI Video Editing Studio
  getEditorState: () =>
    jsonFetch<{
      media: EditorMediaAsset[];
      music: EditorMusicTrack[];
      project: EditorProject;
      exports: EditorExportJob[];
    }>("/api/editor/state"),

  uploadEditorVideo: async (file: File): Promise<{ asset: EditorMediaAsset; media: EditorMediaAsset[] }> => {
    const res = await fetch("/api/editor/upload", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "video/mp4",
        "X-Filename": encodeURIComponent(file.name),
      },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Upload failed (${res.status})`);
    }
    return data as { asset: EditorMediaAsset; media: EditorMediaAsset[] };
  },

  importGeneratedToEditor: (videoId: string) =>
    jsonFetch<{ asset: EditorMediaAsset; media: EditorMediaAsset[] }>(
      `/api/editor/import-generated/${videoId}`,
      { method: "POST" }
    ),

  deleteEditorMedia: (id: string) =>
    jsonFetch<{ ok: boolean; media: EditorMediaAsset[]; project: EditorProject }>(
      `/api/editor/media/${id}`,
      { method: "DELETE" }
    ),

  uploadEditorMusic: async (file: File): Promise<{ track: EditorMusicTrack; music: EditorMusicTrack[] }> => {
    const res = await fetch("/api/editor/music/upload", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "audio/mpeg",
        "X-Filename": encodeURIComponent(file.name),
      },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Audio upload failed (${res.status})`);
    }
    return data as { track: EditorMusicTrack; music: EditorMusicTrack[] };
  },

  deleteEditorMusic: (id: string) =>
    jsonFetch<{ ok: boolean; music: EditorMusicTrack[]; project: EditorProject }>(
      `/api/editor/music/${id}`,
      { method: "DELETE" }
    ),

  saveEditorProject: (project: EditorProject) =>
    jsonFetch<{ project: EditorProject }>("/api/editor/project", {
      method: "PUT",
      body: JSON.stringify(project),
    }),

  editorRemoveSilence: (project: EditorProject, paddingSec = 0.14) =>
    jsonFetch<{ project: EditorProject; savedSeconds: number; clipsCount: number }>(
      "/api/editor/ai/remove-silence",
      {
        method: "POST",
        body: JSON.stringify({ project, paddingSec }),
      }
    ),

  editorGenerateSubtitles: (project: EditorProject, language: EditorSubtitleLang) =>
    jsonFetch<{ subtitles: SubtitleCue[]; project: EditorProject }>(
      "/api/editor/ai/subtitles",
      {
        method: "POST",
        body: JSON.stringify({ project, language }),
      }
    ),

  editorAutoEdit: (payload: { project: EditorProject; instruction: string; language: Language }) =>
    jsonFetch<{ plan: EditorAiPlan; project: EditorProject; warning?: string }>(
      "/api/editor/ai/auto-edit",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  editorExport: (project: EditorProject) =>
    jsonFetch<{ job: EditorExportJob; exports: EditorExportJob[] }>("/api/editor/export", {
      method: "POST",
      body: JSON.stringify({ project }),
    }),

  listEditorExports: () => jsonFetch<{ exports: EditorExportJob[] }>("/api/editor/exports"),

  deleteEditorExport: (id: string) =>
    jsonFetch<{ ok: boolean; exports: EditorExportJob[] }>(`/api/editor/exports/${id}`, {
      method: "DELETE",
    }),

  // AI Image Studio
  listImages: () => jsonFetch<{ images: ImageCreation[] }>("/api/images"),
  generateImage: (payload: {
    prompt: string;
    preset: ImagePreset;
    style: string;
    aspectRatio: string;
    imageData?: string;
    imageMimeType?: string;
  }) =>
    jsonFetch<{ image: ImageCreation; images: ImageCreation[] }>("/api/images/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteImage: (id: string) =>
    jsonFetch<{ ok: boolean; images: ImageCreation[] }>(`/api/images/${id}`, {
      method: "DELETE",
    }),

  // AI Voice Studio (Multi-provider, 429 cooldown-aware, upload, trim, merge, FFmpeg denoise)
  listVoices: () =>
    jsonFetch<{
      voices: VoiceCreation[];
      catalog: Array<{ id: string; labelAr: string; tone: string }>;
    }>("/api/voice"),
  checkVoiceAvailability: () =>
    jsonFetch<VoiceAvailabilityReport>("/api/voice/availability"),
  generateVoice: (payload: {
    text: string;
    providerId: VoiceProviderId;
    voice: string;
    style?: string;
    language: Language;
    title?: string;
    confirmPaid?: boolean;
  }) =>
    voiceJsonFetch<{ item: VoiceCreation; voices: VoiceCreation[] }>("/api/voice/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  transcribeVoice: (payload: { data: string; mimeType: string; withSrt?: boolean }) =>
    voiceJsonFetch<{ text: string; srt?: string }>("/api/voice/transcribe", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadVoiceFile: async (
    file: File
  ): Promise<{ item: VoiceCreation; voices: VoiceCreation[] }> => {
    const res = await fetch("/api/voice/upload", {
      method: "POST",
      headers: {
        "Content-Type": file.type || "audio/wav",
        "X-Filename": encodeURIComponent(file.name),
      },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Upload failed (${res.status})`);
    }
    return data as { item: VoiceCreation; voices: VoiceCreation[] };
  },
  trimVoice: (payload: { id: string; startSec: number; endSec: number; title?: string }) =>
    jsonFetch<{ item: VoiceCreation; voices: VoiceCreation[] }>("/api/voice/trim", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  mergeVoices: (payload: { ids: string[]; title?: string }) =>
    jsonFetch<{ item: VoiceCreation; voices: VoiceCreation[] }>("/api/voice/merge", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  cleanupVoiceFile: async (
    file: File,
    opts?: {
      denoise?: boolean;
      normalize?: boolean;
      highpass?: boolean;
      strength?: "light" | "medium" | "strong";
    }
  ): Promise<{ item: VoiceCreation; voices: VoiceCreation[] }> => {
    const qs = new URLSearchParams({
      denoise: opts?.denoise === false ? "0" : "1",
      normalize: opts?.normalize === false ? "0" : "1",
      highpass: opts?.highpass === false ? "0" : "1",
      strength: opts?.strength || "medium",
    });
    const res = await fetch(`/api/voice/cleanup?${qs.toString()}`, {
      method: "POST",
      headers: {
        "Content-Type": file.type || "audio/wav",
        "X-Filename": encodeURIComponent(file.name),
      },
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Cleanup failed (${res.status})`);
    }
    return data as { item: VoiceCreation; voices: VoiceCreation[] };
  },
  deleteVoice: (id: string) =>
    jsonFetch<{ ok: boolean; voices: VoiceCreation[] }>(`/api/voice/${id}`, {
      method: "DELETE",
    }),

  // Chat Multimodal File Analysis
  analyzeChatFile: (payload: {
    fileName: string;
    mimeType: string;
    data: string;
    prompt: string;
    language: Language;
  }) =>
    jsonFetch<{ message: WorkspaceState["messages"][number]; state: WorkspaceState }>(
      "/api/chat/analyze",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  // Read-only System Status (Settings)
  getSystemStatus: () =>
    jsonFetch<{
      geminiConfigured: boolean;
      ffmpegAvailable: boolean;
      videoProviders: MultiProviderAvailabilityReport;
      checkedAt: string;
    }>("/api/system/status"),
};

export async function streamAgentRun(params: {
  prompt: string;
  priority: Priority;
  language: Language;
  signal?: AbortSignal;
  onEvent: (event: AgentEvent) => void;
}): Promise<void> {
  const res = await fetch("/api/agent/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: params.prompt,
      priority: params.priority,
      language: params.language,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || `Stream failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const dispatchPart = (part: string) => {
    const line = part.split("\n").find((l) => l.startsWith("data: "));
    if (!line) return;
    const jsonStr = line.slice(6).trim();
    if (!jsonStr) return;
    try {
      const event = JSON.parse(jsonStr) as AgentEvent;
      params.onEvent(event);
    } catch {
      // Ignore malformed partial frame
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      dispatchPart(part);
    }
  }

  // Flush final trailing frame if stream ended without a blank line terminator
  if (buffer.trim()) {
    dispatchPart(buffer);
  }
}
