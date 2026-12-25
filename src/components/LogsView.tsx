import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import type { ActivityLog, Language, LogCategory } from "../../shared/types";
import { formatDateTime, type Translations } from "../i18n";

interface LogsViewProps {
  logs: ActivityLog[];
  language: Language;
  t: Translations;
}

const STATUS_COLOR: Record<ActivityLog["status"], string> = {
  info: "text-[#60A5FA]",
  success: "text-[#10B981]",
  warning: "text-[#FBBF24]",
  error: "text-[#F87171]",
};

export function LogsView({ logs, language, t }: LogsViewProps) {
  const [category, setCategory] = useState<"all" | LogCategory>("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs
      .filter((l) => (category === "all" ? true : l.category === category))
      .filter((l) =>
        q
          ? l.action.toLowerCase().includes(q) || l.details.toLowerCase().includes(q)
          : true
      );
  }, [logs, category, query]);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dirha-blasti-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categories: Array<"all" | LogCategory> = [
    "all",
    "request",
    "tool",
    "search",
    "approval",
    "automation",
    "security",
  ];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
          <div>
            <h2 className="text-xl font-semibold text-white sm:text-2xl">{t.logsTitle}</h2>
            <p className="mt-1 text-sm text-[#8F9BB3]">{t.logsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3.5 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportJson}</span>
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#0D101B] p-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  category === cat
                    ? "bg-[#1A223B] text-white"
                    : "text-[#8F9BB3] hover:text-white"
                }`}
              >
                {cat === "all" ? t.all : t.logCategories[cat]}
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

        <div className="mt-5 overflow-x-auto border-y border-white/[0.07]">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#68738A]">{t.noLogs}</div>
          ) : (
            <table className="w-full text-start text-xs">
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.02]">
                    <td className="w-36 whitespace-nowrap py-3 pe-4 font-mono text-[11px] text-[#6E7A94] tabular-nums">
                      {formatDateTime(entry.timestamp, language)}
                    </td>
                    <td className={`w-24 whitespace-nowrap py-3 pe-4 font-medium ${STATUS_COLOR[entry.status]}`}>
                      {t.logCategories[entry.category]}
                    </td>
                    <td className="py-3 pe-4 font-medium text-[#F1F5F9]">{entry.action}</td>
                    <td className="py-3 text-[#8F9BB3]">{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
