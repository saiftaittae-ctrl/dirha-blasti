import { Loader2, Menu, Mic, ShieldAlert, Volume2 } from "lucide-react";
import type { NavSection } from "../../shared/types";
import type { Translations } from "../i18n";

interface TopBarProps {
  section: NavSection;
  onOpenMobile: () => void;
  activity: {
    isRunning: boolean;
    isRecording: boolean;
    isTranscribing: boolean;
    isSpeaking: boolean;
    statusLabel: string;
    pendingApprovals: number;
  };
  t: Translations;
}

export function TopBar({
  section,
  onOpenMobile,
  activity,
  t,
}: TopBarProps) {
  const renderIndicator = () => {
    if (activity.isRecording) {
      return (
        <div className="flex items-center gap-2 text-xs font-medium text-[#FCA5A5] truncate">
          <Mic className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#EF4444]" />
          <span className="truncate">{t.recording}</span>
        </div>
      );
    }
    if (activity.isTranscribing) {
      return (
        <div className="flex items-center gap-2 text-xs font-medium text-[#C4B5FD] truncate">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#8B5CF6]" />
          <span className="truncate">{t.transcribing}</span>
        </div>
      );
    }
    if (activity.isRunning) {
      return (
        <div className="flex items-center gap-2 text-xs font-medium text-[#BFDBFE] truncate">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#3B82F6]" />
          <span className="truncate">{activity.statusLabel || t.idle}</span>
        </div>
      );
    }
    if (activity.isSpeaking) {
      return (
        <div className="flex items-center gap-2 text-xs font-medium text-[#C4B5FD] truncate">
          <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
          <span className="truncate">{t.speaking}</span>
        </div>
      );
    }
    if (activity.pendingApprovals > 0) {
      return (
        <div className="flex items-center gap-2 text-xs font-medium text-[#FCD34D] truncate">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
          <span className="truncate">
            {t.awaitingApproval} ({activity.pendingApprovals})
          </span>
        </div>
      );
    }
    return (
      <span className="text-xs text-[#68738A] whitespace-nowrap">{t.idle}</span>
    );
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.07] bg-[#07080D]/95 px-4 backdrop-blur-md lg:gap-8 lg:px-6">
      {/* Zone 1: Menu + section title */}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobile}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#9AA3B8] hover:bg-white/[0.06] hover:text-white lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate text-sm font-semibold text-white whitespace-nowrap lg:text-[15px]">
          {t.nav[section]}
        </h1>
      </div>

      {/* Zone 2: Live Agent Activity Indicator */}
      <div className="flex min-w-0 items-center justify-end" aria-live="polite">
        {renderIndicator()}
      </div>
    </header>
  );
}
