import { useMemo, useState } from "react";
import { Check, Plus, Search, Trash2 } from "lucide-react";
import type { Priority, TaskCategory, TaskItem, TaskStatus } from "../../shared/types";
import type { Translations } from "../i18n";

interface TasksViewProps {
  tasks: TaskItem[];
  t: Translations;
  onCreate: (payload: Partial<TaskItem>) => Promise<void>;
  onUpdate: (id: string, patch: Partial<TaskItem>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const PRIORITY_TEXT: Record<Priority, string> = {
  urgent: "text-[#F87171]",
  high: "text-[#FBBF24]",
  medium: "text-[#60A5FA]",
  low: "text-[#94A3B8]",
};

const PRIORITY_ORDER: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function TasksView({ tasks, t, onCreate, onUpdate, onDelete }: TasksViewProps) {
  const [filter, setFilter] = useState<"all" | TaskStatus>("all");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [category, setCategory] = useState<TaskCategory>("work");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCount = tasks.filter((item) => item.status !== "completed").length;
  const completedCount = tasks.length - openCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter((item) => (filter === "all" ? true : item.status === filter))
      .filter((item) =>
        q
          ? item.title.toLowerCase().includes(q) ||
            (item.notes ?? "").toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => {
        if (a.status === "completed" && b.status !== "completed") return 1;
        if (a.status !== "completed" && b.status === "completed") return -1;
        return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      });
  }, [tasks, filter, query]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreate({ title: title.trim(), dueTime, priority, category, notes });
      setTitle("");
      setDueTime("");
      setNotes("");
      setPriority("medium");
      setAdding(false);
    } finally {
      setSaving(false);
    }
  };

  const toggleDone = async (item: TaskItem) => {
    const next: TaskStatus = item.status === "completed" ? "pending" : "completed";
    await onUpdate(item.id, { status: next });
  };

  const tabs: Array<{ id: "all" | TaskStatus; label: string }> = [
    { id: "all", label: t.all },
    { id: "pending", label: t.taskStatuses.pending },
    { id: "in_progress", label: t.taskStatuses.in_progress },
    { id: "completed", label: t.taskStatuses.completed },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
          <div>
            <h2 className="text-xl font-semibold text-white sm:text-2xl">{t.tasksTitle}</h2>
            <p className="mt-1 text-sm text-[#8F9BB3]">{t.tasksSubtitle}</p>
            <p className="mt-2 text-xs text-[#68738A] tabular-nums">
              <span>
                {openCount} {t.openCount}
              </span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>
                {completedCount} {t.completedCount}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{t.addTask}</span>
          </button>
        </div>

        {/* Add task form */}
        {adding && (
          <form
            onSubmit={handleAdd}
            className="mt-5 rounded-xl border border-white/[0.09] bg-[#0D101B] p-4 space-y-3"
          >
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.taskTitlePlaceholder}
              required
              autoFocus
              className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                placeholder={t.taskTimePlaceholder}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
              >
                <option value="urgent">{t.priorities.urgent}</option>
                <option value="high">{t.priorities.high}</option>
                <option value="medium">{t.priorities.medium}</option>
                <option value="low">{t.priorities.low}</option>
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="h-10 rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {(Object.keys(t.taskCategories) as TaskCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {t.taskCategories[cat]}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.taskNotesPlaceholder}
              className="h-10 w-full rounded-lg border border-white/[0.09] bg-[#07080D] px-3 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="h-9 rounded-lg px-3.5 text-xs font-medium text-[#9AA3B8] hover:text-white"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={saving || !title.trim()}
                className="h-9 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              >
                {t.save}
              </button>
            </div>
          </form>
        )}

        {/* Toolbar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#0D101B] p-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? "bg-[#1A223B] text-white"
                    : "text-[#8F9BB3] hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#68738A]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#0D101B] ps-9 pe-3 text-xs text-white placeholder-[#68738A] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>
        </div>

        {/* List */}
        <div className="mt-5 divide-y divide-white/[0.07] border-y border-white/[0.07]">
          {filtered.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#68738A]">{t.noTasks}</div>
          ) : (
            filtered.map((item) => {
              const done = item.status === "completed";
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-4 py-3.5 transition-colors hover:bg-white/[0.02] px-2 -mx-2 rounded-lg"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleDone(item)}
                      aria-label={done ? "Mark pending" : "Mark completed"}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        done
                          ? "border-[#10B981] bg-[#10B981] text-[#05140E]"
                          : "border-white/25 hover:border-[#3B82F6]"
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium leading-snug ${
                          done ? "text-[#6E7A94] line-through" : "text-[#F1F5F9]"
                        }`}
                      >
                        {item.title}
                      </p>
                      {item.notes && (
                        <p className="mt-0.5 text-xs text-[#7E89A1]">{item.notes}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E7A94]">
                        <span className={PRIORITY_TEXT[item.priority]}>
                          {t.priorities[item.priority]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{t.taskCategories[item.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t.taskStatuses[item.status]}</span>
                        {item.dueTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums text-[#9AA3B8]">{item.dueTime}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {confirmDeleteId === item.id ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDelete(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#B91C1C]"
                        >
                          {t.confirmDelete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-xs text-[#8F9BB3] hover:text-white"
                        >
                          {t.cancel}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={t.delete}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-[#68738A] hover:bg-white/[0.05] hover:text-[#F87171]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
