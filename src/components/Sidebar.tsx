import {
  CheckSquare,
  FileText,
  Film,
  FolderOpen,
  Gamepad2,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquare,
  Mic,
  Plus,
  Settings,
  Smartphone,
  Workflow,
  X,
} from "lucide-react";
import type { Language, NavSection } from "../../shared/types";
import type { Translations } from "../i18n";
import { BrandMark } from "./BrandMark";

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  onNewChat: () => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  counts: {
    openTasks: number;
    drafts: number;
    pendingApprovals: number;
  };
  mobileOpen: boolean;
  onCloseMobile: () => void;
  t: Translations;
}

const LANG_OPTIONS: Array<{ code: Language; label: string }> = [
  { code: "ar", label: "عربي" },
  { code: "ary", label: "دارجة" },
  { code: "fr", label: "FR" },
  { code: "en", label: "EN" },
];

export function Sidebar({
  active,
  onSelect,
  onNewChat,
  language,
  onLanguageChange,
  counts,
  mobileOpen,
  onCloseMobile,
  t,
}: SidebarProps) {
  const items: Array<{
    id: NavSection;
    label: string;
    icon: typeof MessageSquare;
    count?: number;
    highlightCount?: boolean;
  }> = [
    { id: "dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    {
      id: "chat",
      label: t.nav.chat,
      icon: MessageSquare,
      count: counts.pendingApprovals || undefined,
      highlightCount: counts.pendingApprovals > 0,
    },
    { id: "video", label: t.nav.video, icon: Film },
    { id: "images", label: t.nav.images, icon: ImageIcon },
    { id: "voice", label: t.nav.voice, icon: Mic },
    { id: "games", label: t.nav.games, icon: Gamepad2 },
    { id: "tasks", label: t.nav.tasks, icon: CheckSquare, count: counts.openTasks || undefined },
    { id: "drafts", label: t.nav.drafts, icon: FileText, count: counts.drafts || undefined },
    { id: "automations", label: t.nav.automations, icon: Workflow },
    { id: "projects", label: t.nav.projects, icon: FolderOpen },
    { id: "device", label: t.nav.device, icon: Smartphone },
    { id: "logs", label: t.nav.logs, icon: History },
    { id: "settings", label: t.nav.settings, icon: Settings },
  ];

  const handleNav = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex h-full flex-col bg-[#0B0D14] text-[#E5E9F2]">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-white/[0.07] px-4">
        <button
          type="button"
          onClick={() => handleNav("chat")}
          className="flex items-center gap-2.5 text-start focus-visible:rounded-md"
        >
          <BrandMark className="h-7 w-7 shrink-0" />
          <span className="truncate font-display text-sm font-semibold tracking-tight text-white whitespace-nowrap">
            {t.brandLatin}
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-9 w-9 items-center justify-center rounded-md text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary action */}
      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/[0.09] bg-[#121625] px-3.5 py-2.5 text-sm font-medium text-white transition-colors hover:border-[#3B82F6]/50 hover:bg-[#171C30] whitespace-nowrap"
        >
          <Plus className="h-4 w-4 text-[#60A5FA]" />
          <span>{t.newChat}</span>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-1" aria-label="Main navigation">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? "bg-[#171D32] text-white"
                  : "text-[#9AA3B8] hover:bg-white/[0.04] hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? "text-[#60A5FA]" : "text-[#68738A]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span
                  className={`tabular-nums text-xs ${
                    item.highlightCount ? "font-semibold text-[#F59E0B]" : "text-[#68738A]"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer: Language switcher & Arabic mark */}
      <div className="border-t border-white/[0.07] p-3">
        <div
          className="grid grid-cols-4 gap-1 rounded-lg bg-[#07080D] p-1"
          role="group"
          aria-label="Language"
        >
          {LANG_OPTIONS.map((opt) => {
            const selected = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onLanguageChange(opt.code)}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? "bg-[#1A2138] text-white"
                    : "text-[#838EA5] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 text-center text-xs text-[#68738A]">
          {t.brandArabic}
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside className="hidden w-[252px] shrink-0 border-e border-white/[0.07] lg:block">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[268px] max-w-[82vw] border-e border-white/[0.09] shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
