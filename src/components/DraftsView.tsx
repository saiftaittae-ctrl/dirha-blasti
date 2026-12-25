import { useEffect, useState } from "react";
import { Check, Copy, Send, Trash2 } from "lucide-react";
import type { DraftItem, Language } from "../../shared/types";
import { formatDateTime, type Translations } from "../i18n";

interface DraftsViewProps {
  drafts: DraftItem[];
  language: Language;
  t: Translations;
  onUpdate: (id: string, patch: Partial<DraftItem>) => Promise<void>;
  onRequestSend: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const STATUS_COLOR: Record<DraftItem["status"], string> = {
  draft: "text-[#9AA3B8]",
  awaiting_approval: "text-[#FBBF24]",
  sent: "text-[#10B981]",
  published: "text-[#10B981]",
};

export function DraftsView({
  drafts,
  language,
  t,
  onUpdate,
  onRequestSend,
  onDelete,
}: DraftsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(drafts[0]?.id ?? null);
  const selected = drafts.find((d) => d.id === selectedId) ?? drafts[0] ?? null;

  const [title, setTitle] = useState("");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (selected) {
      setSelectedId(selected.id);
      setTitle(selected.title);
      setRecipient(selected.recipient ?? "");
      setSubject(selected.subject ?? "");
      setBody(selected.body);
      setConfirmDelete(false);
    }
  }, [selected?.id]);

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await onUpdate(selected.id, { title, recipient, subject, body });
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    if (!body) return;
    await navigator.clipboard.writeText(body).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden px-4 py-6 sm:px-8">
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col">
        <div className="shrink-0 border-b border-white/[0.07] pb-5">
          <h2 className="text-xl font-semibold text-white sm:text-2xl">{t.draftsTitle}</h2>
          <p className="mt-1 text-sm text-[#8F9BB3]">{t.draftsSubtitle}</p>
        </div>

        {drafts.length === 0 ? (
          <div className="flex flex-1 items-center justify-center text-sm text-[#68738A]">
            {t.noDrafts}
          </div>
        ) : (
          <div className="mt-5 grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-12">
            {/* List */}
            <div className="divide-y divide-white/[0.06] overflow-y-auto border-b border-white/[0.07] pb-3 lg:col-span-4 lg:border-b-0 lg:border-e lg:pe-4 lg:pb-0">
              {drafts.map((draft) => {
                const active = selected?.id === draft.id;
                return (
                  <button
                    key={draft.id}
                    type="button"
                    onClick={() => setSelectedId(draft.id)}
                    className={`w-full rounded-lg px-3 py-3 text-start transition-colors ${
                      active ? "bg-[#151B2E]" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <p className="truncate text-sm font-medium text-white">{draft.title}</p>
                    <p className="mt-1 text-xs text-[#6E7A94]">
                      <span>{t.draftTypes[draft.type]}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className={STATUS_COLOR[draft.status]}>
                        {t.draftStatuses[draft.status]}
                      </span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#5B657A] tabular-nums">
                      {formatDateTime(draft.updatedAt, language)}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Editor */}
            {selected && (
              <div className="flex min-h-0 flex-col gap-3 overflow-y-auto lg:col-span-8">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-10 rounded-lg border border-white/[0.08] bg-[#0C101B] px-3.5 text-sm font-medium text-white focus:border-[#3B82F6] focus:outline-none"
                />
                {(selected.type === "email" || selected.type === "message") && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      placeholder={t.recipient}
                      className="h-10 rounded-lg border border-white/[0.08] bg-[#0C101B] px-3.5 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
                    />
                    {selected.type === "email" && (
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder={t.subject}
                        className="h-10 rounded-lg border border-white/[0.08] bg-[#0C101B] px-3.5 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
                      />
                    )}
                  </div>
                )}
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={12}
                  className="min-h-[240px] flex-1 resize-y rounded-lg border border-white/[0.08] bg-[#0C101B] p-4 text-sm leading-relaxed text-[#E7ECF5] focus:border-[#3B82F6] focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    {confirmDelete ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDelete(selected.id);
                            setConfirmDelete(false);
                          }}
                          className="h-9 rounded-lg bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-[#B91C1C]"
                        >
                          {t.confirmDelete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="h-9 px-2 text-xs text-[#8F9BB3] hover:text-white"
                        >
                          {t.cancel}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] px-3 text-xs text-[#9AA3B8] hover:border-[#EF4444]/40 hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.delete}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] px-3 text-xs text-[#CBD5E1] hover:bg-white/[0.05]"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copied ? t.copied : t.copy}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSave}
                      className="h-9 rounded-lg border border-white/[0.1] bg-[#141A2E] px-3.5 text-xs font-medium text-white hover:bg-[#1A223B] disabled:opacity-50"
                    >
                      {savedFlag ? t.saved : t.save}
                    </button>
                    {selected.type !== "document" && selected.status === "draft" && (
                      <button
                        type="button"
                        onClick={() => onRequestSend(selected.id)}
                        className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {selected.type === "post" ? t.requestPublish : t.requestSend}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
