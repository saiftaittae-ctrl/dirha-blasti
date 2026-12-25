import { useState } from "react";
import { Loader2, Play, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { AutomationItem, Language, MemoryItem } from "../../shared/types";
import { formatDateTime, type Translations } from "../i18n";

interface AutomationsViewProps {
  automations: AutomationItem[];
  memories: MemoryItem[];
  language: Language;
  t: Translations;
  onCreateAutomation: (payload: Partial<AutomationItem>) => Promise<void>;
  onToggleAutomation: (id: string, enabled: boolean) => Promise<void>;
  onRunAutomation: (id: string) => Promise<void>;
  onDeleteAutomation: (id: string) => Promise<void>;
  onCreateMemory: (key: string, value: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
}

export function AutomationsView({
  automations,
  memories,
  language,
  t,
  onCreateAutomation,
  onToggleAutomation,
  onRunAutomation,
  onDeleteAutomation,
  onCreateMemory,
  onDeleteMemory,
}: AutomationsViewProps) {
  const [tab, setTab] = useState<"routines" | "memory">("routines");
  const [addingAuto, setAddingAuto] = useState(false);
  const [autoName, setAutoName] = useState("");
  const [autoSchedule, setAutoSchedule] = useState("يومياً · 09:00");
  const [autoPrompt, setAutoPrompt] = useState("");
  const [runningId, setRunningId] = useState<string | null>(null);

  const [memKey, setMemKey] = useState("");
  const [memValue, setMemValue] = useState("");
  const [memError, setMemError] = useState("");

  const handleAddAuto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!autoName.trim() || !autoPrompt.trim()) return;
    await onCreateAutomation({
      name: autoName.trim(),
      schedule: autoSchedule.trim() || "يومياً",
      prompt: autoPrompt.trim(),
      description: autoPrompt.trim().slice(0, 90),
      intervalMinutes: 1440,
      enabled: false,
    });
    setAutoName("");
    setAutoPrompt("");
    setAddingAuto(false);
  };

  const handleRun = async (id: string) => {
    setRunningId(id);
    try {
      await onRunAutomation(id);
    } finally {
      setRunningId(null);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memKey.trim() || !memValue.trim()) return;
    setMemError("");
    try {
      await onCreateMemory(memKey.trim(), memValue.trim());
      setMemKey("");
      setMemValue("");
    } catch (err) {
      setMemError(err instanceof Error ? err.message : "Error");
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
          <div>
            <h2 className="text-xl font-semibold text-white sm:text-2xl">
              {t.automationsTitle}
            </h2>
            <p className="mt-1 text-sm text-[#8F9BB3]">{t.automationsSubtitle}</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[#0D101B] p-1">
            <button
              type="button"
              onClick={() => setTab("routines")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === "routines" ? "bg-[#1A223B] text-white" : "text-[#8F9BB3] hover:text-white"
              }`}
            >
              {t.routinesTab} ({automations.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("memory")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === "memory" ? "bg-[#1A223B] text-white" : "text-[#8F9BB3] hover:text-white"
              }`}
            >
              {t.memoryTab} ({memories.length})
            </button>
          </div>
        </div>

        {tab === "routines" ? (
          <div className="mt-6">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAddingAuto((v) => !v)}
                className="flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>{t.addAutomation}</span>
              </button>
            </div>

            {addingAuto && (
              <form
                onSubmit={handleAddAuto}
                className="mt-4 space-y-3 rounded-xl border border-white/[0.09] bg-[#0D101B] p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={autoName}
                    onChange={(e) => setAutoName(e.target.value)}
                    placeholder={t.automationName}
                    className="h-10 rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={autoSchedule}
                    onChange={(e) => setAutoSchedule(e.target.value)}
                    placeholder={t.automationSchedule}
                    className="h-10 rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  value={autoPrompt}
                  onChange={(e) => setAutoPrompt(e.target.value)}
                  placeholder={t.automationPrompt}
                  className="w-full rounded-lg border border-white/[0.09] bg-[#07080D] p-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAddingAuto(false)}
                    className="h-9 px-3 text-xs text-[#8F9BB3] hover:text-white"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    {t.save}
                  </button>
                </div>
              </form>
            )}

            <div className="mt-5 divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {automations.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#68738A]">{t.noAutomations}</div>
              ) : (
                automations.map((item) => {
                  const isRunning = runningId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-start justify-between gap-4 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white">{item.name}</p>
                        <p className="mt-1 text-xs leading-relaxed text-[#9AA3B8]">
                          {item.prompt}
                        </p>
                        <p className="mt-2 text-xs text-[#6E7A94] tabular-nums">
                          <span>{item.schedule}</span>
                          <span className="mx-2" aria-hidden="true">·</span>
                          <span className={item.enabled ? "text-[#10B981]" : "text-[#8F9BB3]"}>
                            {item.enabled ? t.enabled : t.paused}
                          </span>
                          <span className="mx-2" aria-hidden="true">·</span>
                          <span>
                            {t.lastRun}:{" "}
                            {item.lastRunAt ? formatDateTime(item.lastRunAt, language) : t.never}
                          </span>
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => handleRun(item.id)}
                          className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#121728] px-3 text-xs font-medium text-white hover:border-[#3B82F6]/50 disabled:opacity-50 whitespace-nowrap"
                        >
                          {isRunning ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#60A5FA]" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-[#60A5FA]" />
                          )}
                          <span>{isRunning ? t.running : t.runNow}</span>
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          onClick={() => onToggleAutomation(item.id, !item.enabled)}
                          className={`relative h-6 w-11 rounded-full transition-colors ${
                            item.enabled ? "bg-[#2563EB]" : "bg-white/[0.12]"
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 start-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                              item.enabled ? "translate-x-5 rtl:-translate-x-5" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAutomation(item.id)}
                          aria-label={t.delete}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#68738A] hover:bg-white/[0.05] hover:text-[#F87171]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex items-start gap-2.5 text-xs text-[#9AA3B8]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#60A5FA]" />
              <p>{t.memoryNote}</p>
            </div>

            <form
              onSubmit={handleAddMemory}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12"
            >
              <input
                type="text"
                required
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                placeholder={t.memoryKey}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0C101B] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none sm:col-span-4"
              />
              <input
                type="text"
                required
                value={memValue}
                onChange={(e) => setMemValue(e.target.value)}
                placeholder={t.memoryValue}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#0C101B] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none sm:col-span-6"
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] sm:col-span-2 whitespace-nowrap"
              >
                {t.addMemory}
              </button>
            </form>
            {memError && <p className="mt-2 text-xs text-[#F87171]">{memError}</p>}

            <div className="mt-5 divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {memories.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#68738A]">{t.noMemories}</div>
              ) : (
                memories.map((mem) => (
                  <div
                    key={mem.id}
                    className="flex items-start justify-between gap-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white">{mem.key}</p>
                      <p className="mt-0.5 text-sm text-[#A7B2C8]">{mem.value}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(mem.id)}
                      className="shrink-0 text-xs text-[#7E89A1] hover:text-[#F87171] whitespace-nowrap"
                    >
                      {t.forget}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
