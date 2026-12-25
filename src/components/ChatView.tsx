import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  ExternalLink,
  ListChecks,
  Loader2,
  Mic,
  PanelRight,
  Paperclip,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import type {
  ChatMessage,
  ExecutionTrace,
  Language,
  PendingApproval,
  PlanStep,
  Priority,
  QueuedRequest,
} from "../../shared/types";
import { formatTime, type Translations } from "../i18n";
import { BrandMark } from "./BrandMark";
import backdropImg from "../assets/images/obsidian_backdrop_1798130306113.jpg";

interface ChatViewProps {
  messages: ChatMessage[];
  approvals: PendingApproval[];
  activePlan: PlanStep[];
  liveTraces: ExecutionTrace[];
  liveStatus: string;
  liveText: string;
  isRunning: boolean;
  isRecording: boolean;
  isTranscribing: boolean;
  autoVoice: boolean;
  speakingMessageId: string | null;
  queue: QueuedRequest[];
  language: Language;
  t: Translations;
  onSubmit: (prompt: string, priority: Priority) => void;
  onToggleMic: () => void;
  onToggleAutoVoice: () => void;
  onSpeakMessage: (id: string, text: string) => void;
  onDecideApproval: (id: string, decision: "approved" | "rejected") => Promise<void>;
  onRemoveQueued: (id: string) => void;
  onClearQueue: () => void;
  draftInput: string;
  onDraftInputChange: (val: string) => void;
  onAnalyzeFile?: (payload: {
    fileName: string;
    mimeType: string;
    data: string;
    prompt: string;
  }) => Promise<void>;
}

const PRIORITY_COLORS: Record<Priority, string> = {
  urgent: "text-[#F87171]",
  high: "text-[#FBBF24]",
  medium: "text-[#60A5FA]",
  low: "text-[#94A3B8]",
};

export function ChatView({
  messages,
  approvals,
  activePlan,
  liveTraces,
  liveStatus,
  liveText,
  isRunning,
  isRecording,
  isTranscribing,
  autoVoice,
  speakingMessageId,
  queue,
  language,
  t,
  onSubmit,
  onToggleMic,
  onToggleAutoVoice,
  onSpeakMessage,
  onDecideApproval,
  onRemoveQueued,
  onClearQueue,
  draftInput,
  onDraftInputChange,
  onAnalyzeFile,
}: ChatViewProps) {
  const [priority, setPriority] = useState<Priority>("medium");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [attachment, setAttachment] = useState<{
    fileName: string;
    mimeType: string;
    data: string;
    sizeBytes: number;
  } | null>(null);
  const [analyzingFile, setAnalyzingFile] = useState(false);

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const hasSideData = activePlan.length > 0 || queue.length > 0 || pendingApprovals.length > 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, liveTraces.length, liveText, isRunning]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draftInput]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      setAttachment({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        data: idx >= 0 ? result.slice(idx + 1) : result,
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async () => {
    const text = draftInput.trim();
    if (attachment && onAnalyzeFile) {
      setAnalyzingFile(true);
      const currentAtt = attachment;
      setAttachment(null);
      onDraftInputChange("");
      try {
        await onAnalyzeFile({
          fileName: currentAtt.fileName,
          mimeType: currentAtt.mimeType,
          data: currentAtt.data,
          prompt: text || "حلّل هذا الملف واشرح محتواه وأبرز النقاط فيه.",
        });
      } finally {
        setAnalyzingFile(false);
      }
      return;
    }
    if (!text) return;
    onSubmit(text, priority);
    onDraftInputChange("");
    setPriority("medium");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleApprove = async (id: string, decision: "approved" | "rejected") => {
    setDecidingId(id);
    try {
      await onDecideApproval(id, decision);
    } finally {
      setDecidingId(null);
    }
  };

  const renderPlanStepIcon = (status: PlanStep["status"]) => {
    switch (status) {
      case "done":
        return <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />;
      case "running":
        return <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#3B82F6]" />;
      case "awaiting_approval":
        return <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />;
      case "stopped":
        return <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF4444]" />;
      default:
        return <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4B5563]" />;
    }
  };

  const renderApprovalBlock = (approval: PendingApproval) => {
    const isPending = approval.status === "pending";
    const isBusy = decidingId === approval.id;
    return (
      <div
        key={approval.id}
        className="mt-3 rounded-xl border border-[#F59E0B]/30 bg-[#141724] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>{approval.title}</span>
          </div>
          <span
            className={`text-xs font-medium ${
              approval.status === "approved"
                ? "text-[#10B981]"
                : approval.status === "rejected"
                ? "text-[#94A3B8]"
                : approval.riskLevel === "high"
                ? "text-[#F87171]"
                : "text-[#FBBF24]"
            }`}
          >
            {approval.status === "approved"
              ? t.approved
              : approval.status === "rejected"
              ? t.rejected
              : approval.riskLevel === "high"
              ? t.highRisk
              : t.mediumRisk}
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-[#B6BFCF]">
          {approval.summary}
        </p>
        {isPending && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleApprove(approval.id, "approved")}
              className="flex h-10 items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-50 whitespace-nowrap"
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{t.approve}</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleApprove(approval.id, "rejected")}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-transparent px-4 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-50 whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t.reject}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderComposer = (elevated?: boolean) => (
    <div
      className={`rounded-2xl border transition-colors ${
        isRecording
          ? "border-[#EF4444]/60 bg-[#12101A]"
          : "border-white/[0.11] bg-[#0E111B] focus-within:border-[#3B82F6]/60"
      } ${elevated ? "p-3.5 sm:p-4" : "p-3"}`}
    >
      {attachment && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#3B82F6]/30 bg-[#12182C] px-3 py-1.5 text-xs text-[#BFDBFE]">
          <span className="truncate">
            <Paperclip className="me-1.5 inline h-3.5 w-3.5" />
            {attachment.fileName} ({Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB)
          </span>
          <button
            type="button"
            onClick={() => setAttachment(null)}
            className="text-[#9AA3B8] hover:text-white"
            aria-label="Remove attachment"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <textarea
        ref={textareaRef}
        rows={elevated ? 3 : 1}
        value={draftInput}
        onChange={(e) => onDraftInputChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={t.composerPlaceholder}
        disabled={isTranscribing || analyzingFile}
        className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-white placeholder-[#68738A] focus:outline-none disabled:opacity-60"
      />
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
        <div className="flex items-center gap-1.5">
          {onAnalyzeFile && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,audio/*,video/*,.pdf,.txt,.md,.csv,.json"
                className="hidden"
                onChange={handleFileSelected}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={analyzingFile}
                title="إرفاق صورة أو ملف أو صوت أو فيديو للتحليل"
                aria-label="Attach file"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#A7B0C4] transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <Paperclip className="h-4 w-4" />
              </button>
            </>
          )}
          {/* Microphone button */}
          <button
            type="button"
            onClick={onToggleMic}
            disabled={isTranscribing}
            title={isRecording ? t.micStop : t.micStart}
            aria-label={isRecording ? t.micStop : t.micStart}
            className={`flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              isRecording
                ? "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                : "text-[#A7B0C4] hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            {isTranscribing ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#8B5CF6]" />
            ) : isRecording ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {isRecording ? t.micStop : t.micStart}
            </span>
          </button>

          {/* Auto voice reply toggle */}
          <button
            type="button"
            onClick={onToggleAutoVoice}
            title={autoVoice ? t.voiceReplyOn : t.voiceReplyOff}
            aria-label={autoVoice ? t.voiceReplyOn : t.voiceReplyOff}
            className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${
              autoVoice
                ? "bg-[#7C3AED]/20 text-[#C4B5FD]"
                : "text-[#7A859C] hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            {autoVoice ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Priority selector */}
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            aria-label="Priority"
            className={`h-10 rounded-lg bg-[#090B12] px-2.5 text-xs font-medium border border-white/[0.07] focus:outline-none focus:border-[#3B82F6]/60 ${PRIORITY_COLORS[priority]}`}
          >
            <option value="urgent">{t.priorities.urgent}</option>
            <option value="high">{t.priorities.high}</option>
            <option value="medium">{t.priorities.medium}</option>
            <option value="low">{t.priorities.low}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleSend()}
          disabled={(!draftInput.trim() && !attachment) || isTranscribing || analyzingFile}
          className="flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:bg-white/[0.07] disabled:text-[#5B657A] whitespace-nowrap shrink-0"
        >
          {analyzingFile ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <span>{isRunning ? t.queue : t.send}</span>
              <ArrowUp className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );

  const sidePanelContent = (
    <div className="flex h-full flex-col overflow-y-auto bg-[#090B12] p-4">
      <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <ListChecks className="h-4 w-4 text-[#60A5FA]" />
          <span>{t.planPanel}</span>
        </div>
        <button
          type="button"
          onClick={() => setPanelOpen(false)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-[#838EA5] hover:bg-white/[0.06] hover:text-white xl:hidden"
          aria-label="Close panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Pending approvals list (including ones triggered from other pages) */}
      {pendingApprovals.length > 0 && (
        <section className="border-b border-white/[0.07] py-4">
          <h3 className="text-xs font-semibold text-[#FBBF24]">
            {t.pendingApprovals} ({pendingApprovals.length})
          </h3>
          <div className="mt-2.5 space-y-2.5">
            {pendingApprovals.map((apr) => (
              <div key={apr.id} className="rounded-lg border border-white/[0.08] bg-[#0F1320] p-3">
                <p className="text-xs font-medium text-white">{apr.title}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={decidingId === apr.id}
                    onClick={() => handleApprove(apr.id, "approved")}
                    className="rounded-md bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
                  >
                    {t.approve}
                  </button>
                  <button
                    type="button"
                    disabled={decidingId === apr.id}
                    onClick={() => handleApprove(apr.id, "rejected")}
                    className="rounded-md border border-white/[0.1] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-white/[0.06] disabled:opacity-50"
                  >
                    {t.reject}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Execution plan */}
      <section className="border-b border-white/[0.07] py-4">
        <h3 className="text-xs font-semibold text-[#CBD5E1]">{t.currentPlan}</h3>
        {activePlan.length === 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-[#68738A]">{t.noPlan}</p>
        ) : (
          <ol className="mt-3 space-y-2.5">
            {activePlan.map((step, idx) => (
              <li key={step.id} className="flex items-start gap-2.5 text-xs">
                {renderPlanStepIcon(step.status)}
                <span
                  className={
                    step.status === "done"
                      ? "text-[#94A3B8] line-through decoration-white/20"
                      : "text-[#E2E8F0]"
                  }
                >
                  <span className="tabular-nums text-[#68738A] me-1">{idx + 1}.</span>
                  {step.title}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Priority queue */}
      <section className="py-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#CBD5E1]">{t.requestQueue}</h3>
          {queue.length > 0 && (
            <button
              type="button"
              onClick={onClearQueue}
              className="text-[11px] text-[#838EA5] hover:text-white"
            >
              {t.clearQueue}
            </button>
          )}
        </div>
        {queue.length === 0 ? (
          <p className="mt-2 text-xs leading-relaxed text-[#68738A]">{t.noQueue}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0E121E] p-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs text-[#E2E8F0]">{item.prompt}</p>
                  <p className={`mt-1 text-[11px] ${PRIORITY_COLORS[item.priority]}`}>
                    {t.priorities[item.priority]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveQueued(item.id)}
                  className="shrink-0 text-[#68738A] hover:text-white"
                  aria-label={t.remove}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  // Empty / Home welcome screen
  if (messages.length === 0 && !isRunning) {
    return (
      <div className="relative flex flex-1 overflow-hidden">
        <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10 sm:px-6">
          {/* Subtle obsidian architectural backdrop */}
          {!imgFailed && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <img
                src={backdropImg}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover opacity-30"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#07080D]/80 via-[#07080D]/75 to-[#07080D]" />
            </div>
          )}

          <div className="relative z-10 w-full max-w-3xl">
            <div className="mb-8 text-center">
              <div className="mb-4 flex justify-center">
                <BrandMark className="h-11 w-11" />
              </div>
              <p className="font-display text-xs font-medium tracking-wider text-[#8B98B8]">
                {t.brandLatin} · {t.brandArabic}
              </p>
              <h2 className="mx-auto mt-2.5 max-w-xl text-balance text-2xl font-semibold tracking-tight text-white sm:text-4xl">
                {t.heroTitle}
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#9AA3B8] sm:text-[15px]">
                {t.heroSubtitle}
              </p>
            </div>

            {renderComposer(true)}

            {/* Quick starters */}
            <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {t.starters.map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => onSubmit(starter.prompt, "medium")}
                  className="group rounded-xl border border-white/[0.07] bg-[#0B0E17]/90 px-4 py-3.5 text-start transition-colors hover:border-[#3B82F6]/45 hover:bg-[#101524]"
                >
                  <p className="text-sm font-medium text-[#F1F5F9] group-hover:text-white">
                    {starter.title}
                  </p>
                  <p className="mt-1 text-xs text-[#6E7A94]">{starter.meta}</p>
                </button>
              ))}
            </div>

            {/* Standalone pending approvals if triggered from another view */}
            {pendingApprovals.length > 0 && (
              <div className="mt-6">
                {pendingApprovals.map(renderApprovalBlock)}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Active conversation thread
  const linkedApprovalIds = new Set(messages.flatMap((m) => m.approvalIds ?? []));
  const unlinkedPendingApprovals = pendingApprovals.filter((a) => !linkedApprovalIds.has(a.id));

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Subtle plan drawer toggle button when side data exists */}
        {hasSideData && (
          <div className="flex items-center justify-end border-b border-white/[0.05] px-4 py-1.5 xl:hidden">
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white"
            >
              <PanelRight className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>{t.planPanel}</span>
            </button>
          </div>
        )}

        {/* Messages scroll area */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const msgApprovals = (msg.approvalIds ?? [])
                .map((id) => approvals.find((a) => a.id === id))
                .filter((a): a is PendingApproval => Boolean(a));

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl bg-[#151C33] px-4 py-3 text-[15px] leading-relaxed text-white sm:max-w-[75%]">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      <div className="mt-1.5 flex items-center justify-end gap-2 text-[11px] text-[#8B9AC0] tabular-nums">
                        {msg.priority && msg.priority !== "medium" && (
                          <>
                            <span className={PRIORITY_COLORS[msg.priority]}>
                              {t.priorities[msg.priority]}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{formatTime(msg.timestamp, language)}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <BrandMark className="mt-0.5 h-7 w-7 shrink-0" />
                  <div className="min-w-0 flex-1">
                    {/* Execution traces */}
                    {msg.traces && msg.traces.length > 0 && (
                      <details className="mb-3 rounded-xl border border-white/[0.07] bg-[#0B0E17] px-3.5 py-2.5">
                        <summary className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#A3AEC4] select-none">
                          <span>
                            {t.stepsExecuted} ({msg.traces.length})
                          </span>
                        </summary>
                        <ul className="mt-2.5 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-xs">
                          {msg.traces.map((tr) => (
                            <li key={tr.id} className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-2 text-[#CBD5E1]">
                                {tr.status === "done" && (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                                )}
                                {tr.status === "awaiting_approval" && (
                                  <ShieldAlert className="h-3.5 w-3.5 text-[#F59E0B]" />
                                )}
                                {tr.status === "error" && (
                                  <XCircle className="h-3.5 w-3.5 text-[#EF4444]" />
                                )}
                                {tr.status === "stopped" && (
                                  <XCircle className="h-3.5 w-3.5 text-[#94A3B8]" />
                                )}
                                <span>{tr.label}</span>
                              </span>
                              {tr.summary && (
                                <span className="truncate text-[#6E7A94] max-w-[180px]">
                                  {tr.summary}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}

                    {/* Assistant markdown body */}
                    <div
                      className={`agent-prose text-[15px] ${
                        msg.isError
                          ? "text-[#FCA5A5]"
                          : msg.stopped
                          ? "text-[#CBD5E1]"
                          : "text-[#E7ECF5]"
                      }`}
                    >
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    </div>

                    {/* Grounded web sources */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 border-t border-white/[0.06] pt-2.5">
                        <p className="text-[11px] font-medium text-[#7C879E]">{t.sources}</p>
                        <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                          {msg.sources.slice(0, 6).map((src) => {
                            let host = src.url;
                            try {
                              host = new URL(src.url).hostname.replace(/^www\./, "");
                            } catch {
                              // keep raw
                            }
                            return (
                              <li key={src.url}>
                                <a
                                  href={src.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs text-[#60A5FA] hover:text-[#93C5FD] hover:underline"
                                >
                                  <span className="max-w-[200px] truncate">
                                    {src.title || host}
                                  </span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {/* Inline approval cards */}
                    {msgApprovals.map(renderApprovalBlock)}

                    {/* Actions row */}
                    <div className="mt-2.5 flex items-center gap-3 text-xs text-[#6E7A94]">
                      <span className="tabular-nums">{formatTime(msg.timestamp, language)}</span>
                      {!msg.isError && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSpeakMessage(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 hover:text-white transition-colors"
                          >
                            {speakingMessageId === msg.id ? (
                              <>
                                <Square className="h-3 w-3 fill-current text-[#8B5CF6]" />
                                <span className="text-[#C4B5FD]">{t.stopAudio}</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>{t.listen}</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 hover:text-white transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                                <span className="text-[#10B981]">{t.copied}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>{t.copy}</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Unlinked pending approvals */}
            {unlinkedPendingApprovals.map(renderApprovalBlock)}

            {/* Live in-flight execution block */}
            {isRunning && (
              <div className="flex items-start gap-3">
                <BrandMark className="mt-0.5 h-7 w-7 shrink-0" />
                <div className="min-w-0 flex-1 rounded-xl border border-[#3B82F6]/25 bg-[#0C101C] p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#BFDBFE]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6]" />
                    <span>{liveStatus}</span>
                  </div>
                  {liveTraces.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-xs">
                      {liveTraces.map((tr) => (
                        <li key={tr.id} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-[#CBD5E1]">
                            {tr.status === "running" ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8B5CF6]" />
                            ) : tr.status === "done" ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                            ) : tr.status === "awaiting_approval" ? (
                              <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 text-[#EF4444]" />
                            )}
                            <span>{tr.label}</span>
                          </span>
                          {tr.summary && (
                            <span className="truncate text-[#6E7A94] max-w-[180px]">
                              {tr.summary}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {liveText && (
                    <div className="agent-prose mt-3 border-t border-white/[0.06] pt-3 text-[15px] text-[#E7ECF5]">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{liveText}</ReactMarkdown>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        </div>

        {/* Sticky bottom composer */}
        <div className="shrink-0 border-t border-white/[0.06] bg-[#07080D]/95 px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-3xl">{renderComposer(false)}</div>
        </div>
      </div>

      {/* Desktop contextual side rail */}
      {hasSideData && (
        <aside className="hidden w-[290px] shrink-0 border-s border-white/[0.07] xl:block">
          {sidePanelContent}
        </aside>
      )}

      {/* Mobile/tablet slide-over plan panel */}
      {panelOpen && (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setPanelOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[300px] max-w-[85vw] border-s border-white/[0.09]">
            {sidePanelContent}
          </aside>
        </div>
      )}
    </div>
  );
}
