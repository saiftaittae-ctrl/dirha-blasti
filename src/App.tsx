import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import type {
  ExecutionTrace,
  Language,
  NavSection,
  PlanStep,
  Priority,
  QueuedRequest,
  WorkspaceState,
} from "../shared/types";
import { api, streamAgentRun } from "./api";
import { DICTIONARY, isRtl } from "./i18n";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ChatView } from "./components/ChatView";
import { TasksView } from "./components/TasksView";
import { DraftsView } from "./components/DraftsView";
import { AutomationsView } from "./components/AutomationsView";
import { DeviceView } from "./components/DeviceView";
import { LogsView } from "./components/LogsView";
import { VideoStudioView } from "./components/VideoStudioView";
import { DashboardView } from "./components/DashboardView";
import { ImageStudioView } from "./components/ImageStudioView";
import { VoiceStudioView } from "./components/VoiceStudioView";
import { GamesCenterView } from "./components/GamesCenterView";
import { ProjectsView } from "./components/ProjectsView";
import { SettingsView } from "./components/SettingsView";

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem("dirha_lang");
    return saved === "ar" || saved === "ary" || saved === "fr" || saved === "en" ? saved : "ar";
  });
  const [section, setSection] = useState<NavSection>("chat");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draftInput, setDraftInput] = useState("");

  // Agent live execution state
  const [isRunning, setIsRunning] = useState(false);
  const [liveStatus, setLiveStatus] = useState("");
  const [liveText, setLiveText] = useState("");
  const [liveTraces, setLiveTraces] = useState<ExecutionTrace[]>([]);
  const [livePlan, setLivePlan] = useState<PlanStep[] | null>(null);
  const [queue, setQueue] = useState<QueuedRequest[]>([]);

  // Voice state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<{ text: string; tone?: "info" | "error" | "success" } | null>(
    null
  );

  const ttsAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const runningRef = useRef(false);

  const t = DICTIONARY[language];

  const showToast = useCallback((text: string, tone: "info" | "error" | "success" = "info") => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3800);
  }, []);

  // Sync RTL/LTR & language preference
  useEffect(() => {
    document.documentElement.lang = language === "ary" ? "ar-MA" : language;
    document.documentElement.dir = isRtl(language) ? "rtl" : "ltr";
    localStorage.setItem("dirha_lang", language);
  }, [language]);

  // Initial load
  const loadWorkspace = useCallback(async () => {
    try {
      const ws = await api.getWorkspace();
      setState(ws);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load workspace");
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const stopAudio = useCallback(() => {
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setSpeakingMessageId(null);
  }, []);

  const speakMessage = useCallback(
    async (id: string, text: string) => {
      if (speakingMessageId === id) {
        stopAudio();
        return;
      }
      stopAudio();
      const controller = new AbortController();
      ttsAbortRef.current = controller;
      setSpeakingMessageId(id);
      try {
        const res = await api.tts(text, controller.signal);
        if (controller.signal.aborted) return;
        const audio = new Audio(`data:${res.mimeType || "audio/wav"};base64,${res.data}`);
        audioRef.current = audio;
        audio.onended = () => {
          setSpeakingMessageId((prev) => (prev === id ? null : prev));
        };
        audio.onerror = () => {
          setSpeakingMessageId((prev) => (prev === id ? null : prev));
        };
        await audio.play();
      } catch (err) {
        if (controller.signal.aborted) return;
        setSpeakingMessageId(null);
        showToast(err instanceof Error ? err.message : "Voice playback failed", "error");
      }
    },
    [speakingMessageId, stopAudio, showToast]
  );

  const enqueueRequest = useCallback((prompt: string, priority: Priority) => {
    const item: QueuedRequest = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      prompt,
      priority,
      createdAt: new Date().toISOString(),
    };
    setQueue((prev) =>
      [...prev, item].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    );
  }, []);

  const executePrompt = useCallback(
    async (prompt: string, priority: Priority) => {
      if (runningRef.current) {
        enqueueRequest(prompt, priority);
        showToast(t.queuedNotice, "info");
        return;
      }

      runningRef.current = true;
      setIsRunning(true);
      setLiveStatus(t.idle);
      setLiveText("");
      setLiveTraces([]);
      setLivePlan(null);

      // Optimistically append user message to view immediately
      setState((prev) =>
        prev
          ? {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  id: `temp_${Date.now()}`,
                  role: "user",
                  content: prompt,
                  priority,
                  timestamp: new Date().toISOString(),
                },
              ],
            }
          : prev
      );

      let receivedTerminal = false;

      try {
        await streamAgentRun({
          prompt,
          priority,
          language,
          onEvent: (event) => {
            switch (event.type) {
              case "status":
                setLiveStatus(event.label);
                break;
              case "plan":
                setLivePlan(event.steps);
                break;
              case "tool_start":
                setLiveTraces((prev) => [...prev, event.trace]);
                break;
              case "tool_end":
                setLiveTraces((prev) => {
                  const idx = prev.findIndex((item) => item.id === event.trace.id);
                  if (idx === -1) return [...prev, event.trace];
                  const next = [...prev];
                  next[idx] = event.trace;
                  return next;
                });
                break;
              case "approval_required":
                setState((prev) =>
                  prev
                    ? { ...prev, approvals: [event.approval, ...prev.approvals] }
                    : prev
                );
                break;
              case "queue_request":
                enqueueRequest(event.prompt, event.priority);
                break;
              case "text_delta":
                setLiveText((prev) => prev + event.text);
                break;
              case "done":
                receivedTerminal = true;
                setState(event.state);
                setLiveText("");
                setLivePlan(null);
                if (
                  event.state.settings.autoVoiceReply &&
                  event.message.content &&
                  !event.message.isError &&
                  !event.message.stopped
                ) {
                  speakMessage(event.message.id, event.message.content);
                }
                break;
              case "error":
                receivedTerminal = true;
                setLiveText("");
                showToast(event.message, "error");
                loadWorkspace();
                break;
            }
          },
        });
        if (!receivedTerminal) {
          await loadWorkspace();
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Connection error", "error");
        await loadWorkspace();
      } finally {
        runningRef.current = false;
        setIsRunning(false);
        setLiveText("");
        setLiveTraces([]);
        setLiveStatus("");
      }
    },
    [enqueueRequest, language, loadWorkspace, showToast, speakMessage, t.idle, t.queuedNotice]
  );

  // Auto-dispatch next queued request when idle
  useEffect(() => {
    if (!isRunning && !runningRef.current && queue.length > 0) {
      const [next, ...rest] = queue;
      setQueue(rest);
      executePrompt(next.prompt, next.priority);
    }
  }, [isRunning, queue, executePrompt]);

  const stopRecording = useCallback((cancel = false) => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      if (cancel) {
        rec.onstop = null;
      }
      rec.stop();
    }
    recorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    mediaStreamRef.current = null;
    setIsRecording(false);
  }, []);

  const toggleMic = useCallback(async () => {
    if (isRecording) {
      stopRecording(false);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      showToast(t.micUnsupported, "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
        if (chunks.length === 0) return;
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: mimeType });
        setIsTranscribing(true);
        try {
          const base64 = await blobToBase64(blob);
          const { text } = await api.transcribe(base64, mimeType);
          if (text) {
            setDraftInput((prev) => (prev ? `${prev} ${text}` : text));
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Transcription failed", "error");
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      showToast(t.micDenied, "error");
    }
  }, [isRecording, showToast, stopRecording, t.micDenied, t.micUnsupported]);

  const handleDecideApproval = async (id: string, decision: "approved" | "rejected") => {
    try {
      const res = await api.decideApproval(id, decision);
      setState(res.state);
      showToast(res.resultMessage, decision === "approved" ? "success" : "info");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error", "error");
    }
  };

  if (loadError && !state) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#07080D] p-6 text-center">
        <div>
          <p className="text-sm text-[#FCA5A5]">{loadError}</p>
          <button
            type="button"
            onClick={loadWorkspace}
            className="mt-4 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
          >
            إعادة المحاولة
          </button>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#07080D] text-[#8F9BB3]">
        <Loader2 className="h-5 w-5 animate-spin text-[#3B82F6]" />
      </div>
    );
  }

  const pendingApprovalsCount = state.approvals.filter((a) => a.status === "pending").length;
  const openTasksCount = state.tasks.filter((task) => task.status !== "completed").length;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#07080D] text-[#F3F5FA]">
      <Sidebar
        active={section}
        onSelect={setSection}
        onNewChat={async () => {
          const ws = await api.clearChat();
          setState(ws);
          setLivePlan(null);
          setSection("chat");
        }}
        language={language}
        onLanguageChange={setLanguage}
        counts={{
          openTasks: openTasksCount,
          drafts: state.drafts.length,
          pendingApprovals: pendingApprovalsCount,
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        t={t}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          section={section}
          onOpenMobile={() => setMobileMenuOpen(true)}
          activity={{
            isRunning,
            isRecording,
            isTranscribing,
            isSpeaking: Boolean(speakingMessageId),
            statusLabel: liveStatus,
            pendingApprovals: pendingApprovalsCount,
          }}
          t={t}
        />

        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {section === "dashboard" && (
            <DashboardView state={state} onNavigate={setSection} />
          )}

          {section === "chat" && (
            <ChatView
              messages={state.messages}
              approvals={state.approvals}
              activePlan={livePlan ?? state.activePlan}
              liveTraces={liveTraces}
              liveStatus={liveStatus}
              liveText={liveText}
              isRunning={isRunning}
              isRecording={isRecording}
              isTranscribing={isTranscribing}
              autoVoice={state.settings.autoVoiceReply}
              speakingMessageId={speakingMessageId}
              queue={queue}
              language={language}
              t={t}
              onSubmit={executePrompt}
              onToggleMic={toggleMic}
              onToggleAutoVoice={async () => {
                const res = await api.updateSettings({
                  autoVoiceReply: !state.settings.autoVoiceReply,
                });
                setState(res.state);
              }}
              onSpeakMessage={speakMessage}
              onDecideApproval={handleDecideApproval}
              onRemoveQueued={(id) => setQueue((prev) => prev.filter((q) => q.id !== id))}
              onClearQueue={() => setQueue([])}
              draftInput={draftInput}
              onDraftInputChange={setDraftInput}
              onAnalyzeFile={async (payload) => {
                try {
                  const res = await api.analyzeChatFile({ ...payload, language });
                  setState(res.state);
                  showToast("تم تحليل الملف وإضافة النتيجة للمحادثة.", "success");
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "فشل تحليل الملف", "error");
                }
              }}
            />
          )}

          {section === "video" && (
            <VideoStudioView
              videos={state.videos ?? []}
              language={language}
              onVideosUpdated={(nextVideos) =>
                setState((prev) => (prev ? { ...prev, videos: nextVideos } : prev))
              }
              onNotify={showToast}
            />
          )}

          {section === "images" && (
            <ImageStudioView
              images={state.images ?? []}
              onImagesUpdated={(nextImages) =>
                setState((prev) => (prev ? { ...prev, images: nextImages } : prev))
              }
              onNotify={showToast}
            />
          )}

          {section === "voice" && (
            <VoiceStudioView
              voices={state.voices ?? []}
              language={language}
              onVoicesUpdated={(nextVoices) =>
                setState((prev) => (prev ? { ...prev, voices: nextVoices } : prev))
              }
              onNotify={showToast}
            />
          )}

          {section === "games" && <GamesCenterView />}

          {section === "projects" && (
            <ProjectsView state={state} onNavigate={setSection} />
          )}

          {section === "settings" && (
            <SettingsView
              language={language}
              onLanguageChange={setLanguage}
              settings={state.settings}
              permissions={state.permissions}
              onUpdateSettings={async (patch) => {
                const res = await api.updateSettings(patch);
                setState(res.state);
              }}
              onUpdatePermissions={async (patch) => {
                const res = await api.updatePermissions(patch);
                setState(res.state);
              }}
            />
          )}

          {section === "tasks" && (
            <TasksView
              tasks={state.tasks}
              t={t}
              onCreate={async (payload) => {
                const res = await api.createTask(payload);
                setState(res.state);
              }}
              onUpdate={async (id, patch) => {
                const res = await api.updateTask(id, patch);
                setState(res.state);
              }}
              onDelete={async (id) => {
                const res = await api.deleteTask(id);
                setState(res.state);
              }}
            />
          )}

          {section === "drafts" && (
            <DraftsView
              drafts={state.drafts}
              language={language}
              t={t}
              onUpdate={async (id, patch) => {
                const res = await api.updateDraft(id, patch);
                setState(res.state);
              }}
              onRequestSend={async (id) => {
                const res = await api.requestSendDraft(id);
                setState(res.state);
                showToast(t.awaitingApproval, "info");
                setSection("chat");
              }}
              onDelete={async (id) => {
                const res = await api.deleteDraft(id);
                setState(res.state);
              }}
            />
          )}

          {section === "automations" && (
            <AutomationsView
              automations={state.automations}
              memories={state.memories}
              language={language}
              t={t}
              onCreateAutomation={async (payload) => {
                const res = await api.createAutomation(payload);
                setState(res.state);
              }}
              onToggleAutomation={async (id, enabled) => {
                const res = await api.updateAutomation(id, { enabled });
                setState(res.state);
              }}
              onRunAutomation={async (id) => {
                const res = await api.runAutomation(id, language);
                setState(res.state);
                showToast(res.ok ? t.approved : res.replyText, res.ok ? "success" : "error");
              }}
              onDeleteAutomation={async (id) => {
                const res = await api.deleteAutomation(id);
                setState(res.state);
              }}
              onCreateMemory={async (key, value) => {
                const res = await api.createMemory({ key, value });
                setState(res.state);
              }}
              onDeleteMemory={async (id) => {
                const res = await api.deleteMemory(id);
                setState(res.state);
              }}
            />
          )}

          {section === "device" && (
            <DeviceView
              files={state.files}
              apps={state.apps}
              permissions={state.permissions}
              settings={state.settings}
              t={t}
              onUpdatePermissions={async (patch) => {
                const res = await api.updatePermissions(patch);
                setState(res.state);
              }}
              onUpdateSettings={async (patch) => {
                const res = await api.updateSettings(patch);
                setState(res.state);
              }}
              onAddFile={async (payload) => {
                const res = await api.addFile(payload);
                setState(res.state);
              }}
              onUpdateFile={async (id, patch) => {
                const res = await api.updateFile(id, patch);
                setState(res.state);
              }}
              onRequestDeleteFile={async (id) => {
                const res = await api.requestDeleteFile(id);
                setState(res.state);
                showToast(t.awaitingApproval, "info");
                setSection("chat");
              }}
              onUpdateApp={async (id, patch) => {
                const res = await api.updateApp(id, patch);
                setState(res.state);
              }}
              onAskAgentOrganize={() => {
                setSection("chat");
                executePrompt(
                  "راجع ملفاتي غير المصنفة في مساعد الهاتف وصنفها في مجلدات مناسبة.",
                  "medium"
                );
              }}
            />
          )}

          {section === "logs" && (
            <LogsView logs={state.logs} language={language} t={t} />
          )}
        </main>
      </div>

      {/* Subtle toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
            toast.tone === "error"
              ? "border-[#EF4444]/40 bg-[#1B1014]/95 text-[#FCA5A5]"
              : toast.tone === "success"
              ? "border-[#10B981]/40 bg-[#0D1A16]/95 text-[#A7F3D0]"
              : "border-white/[0.12] bg-[#111524]/95 text-[#E5E9F2]"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
