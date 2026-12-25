import {
  CheckSquare,
  FileText,
  Film,
  FolderOpen,
  Gamepad2,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Settings,
  Smartphone,
  Workflow,
} from "lucide-react";
import type { NavSection, WorkspaceState } from "../../shared/types";
import { loadGameProgress } from "./games/gamesData";

interface DashboardViewProps {
  state: WorkspaceState;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({ state, onNavigate }: DashboardViewProps) {
  const openTasks = state.tasks.filter((t) => t.status !== "completed").length;
  const videosCount = (state.videos ?? []).length + (state.editorExports ?? []).length;
  const imagesCount = (state.images ?? []).length;
  const voicesCount = (state.voices ?? []).length;
  const draftsCount = state.drafts.length;
  const activeAutos = state.automations.filter((a) => a.enabled).length;
  const gameProgress = loadGameProgress();

  const stats = [
    { label: "مهام مفتوحة", value: openTasks, color: "text-[#60A5FA]", target: "tasks" as NavSection },
    { label: "فيديوهات ومونتاج", value: videosCount, color: "text-[#A78BFA]", target: "video" as NavSection },
    { label: "صور AI", value: imagesCount, color: "text-[#34D399]", target: "images" as NavSection },
    { label: "تسجيلات صوتية", value: voicesCount, color: "text-[#FBBF24]", target: "voice" as NavSection },
    { label: "مسودات", value: draftsCount, color: "text-[#38BDF8]", target: "drafts" as NavSection },
    { label: "جولات اللعب", value: gameProgress.totalPlays, color: "text-[#F472B6]", target: "games" as NavSection },
  ];

  const shortcuts: Array<{
    id: NavSection;
    title: string;
    desc: string;
    icon: typeof MessageSquare;
    accent: string;
  }> = [
    { id: "chat", title: "المساعد الشخصي الذكي", desc: "محادثة، بحث ويب، أوامر صوتية، وتحليل الصور والملفات.", icon: MessageSquare, accent: "#3B82F6" },
    { id: "video", title: "استوديو ومونتاج الفيديو AI", desc: "إنشاء فيديو متعدد المزودين + مونتاج تلقائي بـ FFmpeg وقوالب كرة القدم والألعاب.", icon: Film, accent: "#7C3AED" },
    { id: "images", title: "استوديو الصور AI", desc: "توليد شعارات، بوسترات، صور مصغرة وتعديل الصور وإضافة نصوص.", icon: ImageIcon, accent: "#10B981" },
    { id: "voice", title: "استوديو الصوت AI", desc: "تعليق صوتي، تفريغ إلى نص وملفات SRT، وتنظيف الصوت من الضوضاء.", icon: Mic, accent: "#F59E0B" },
    { id: "games", title: "مركز الألعاب (18 لعبة)", desc: "الشطرنج، الداما، سودوكو، 2048، تحدي كرة القدم، السباق والمزيد.", icon: Gamepad2, accent: "#EC4899" },
    { id: "tasks", title: "المهام والجدول اليومي", desc: "تنظيم الأولويات والمواعيد مع متابعة الإنجاز.", icon: CheckSquare, accent: "#38BDF8" },
    { id: "drafts", title: "المسودات والكتابة", desc: "رسائل، إيميلات، منشورات ووثائق جاهزة للمراجعة.", icon: FileText, accent: "#818CF8" },
    { id: "automations", title: `الأتمتة والذاكرة (${activeAutos} مفعّلة)`, desc: "مهام تلقائية دورية وتفضيلاتك الشخصية بإذنك.", icon: Workflow, accent: "#22C55E" },
    { id: "projects", title: "مشاريعي وإبداعاتي", desc: "مكتبة موحدة لجميع فيديوهاتك وصورك وصوتياتك ومسوداتك.", icon: FolderOpen, accent: "#F97316" },
    { id: "device", title: "مساعد الهاتف", desc: "تنظيم الملفات والتطبيقات والصلاحيات بأمان.", icon: Smartphone, accent: "#06B6D4" },
    { id: "settings", title: "الإعدادات وحالة النظام", desc: "اللغة، الصوت، الأذونات وحالة الخدمات والمزودين.", icon: Settings, accent: "#94A3B8" },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="rounded-2xl border border-white/[0.08] bg-gradient-to-l from-[#12162A] via-[#0D1120] to-[#0B0E17] p-6">
          <p className="text-xs font-medium text-[#8B98B8]">DIRHA BLASTI · ديرها بلاصتي</p>
          <h2 className="mt-1.5 text-2xl font-bold text-white sm:text-3xl">
            منصتك الشاملة للذكاء الاصطناعي والإبداع
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9AA3B8]">
            كل أدواتك الحقيقية في مكان واحد: مساعد ذكي، استوديو فيديو ومونتاج احترافي بـ FFmpeg، استوديو صور وصوت، مركز ألعاب من 18 لعبة، وأتمتة ذكية.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("chat")}
              className="h-10 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              ابدأ محادثة مع المساعد
            </button>
            <button
              type="button"
              onClick={() => onNavigate("video")}
              className="h-10 rounded-xl border border-white/[0.12] bg-white/[0.04] px-5 text-xs font-semibold text-white hover:bg-white/[0.08] whitespace-nowrap"
            >
              افتح استوديو الفيديو
            </button>
            <button
              type="button"
              onClick={() => onNavigate("games")}
              className="h-10 rounded-xl border border-white/[0.12] bg-white/[0.04] px-5 text-xs font-semibold text-white hover:bg-white/[0.08] whitespace-nowrap"
            >
              استكشف الألعاب
            </button>
          </div>
        </div>

        {/* Live Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => onNavigate(s.target)}
              className="rounded-xl border border-white/[0.08] bg-[#0B0E17] p-4 text-start transition-colors hover:border-[#3B82F6]/45"
            >
              <p className={`font-display text-2xl font-bold tabular-nums ${s.color}`}>
                {s.value}
              </p>
              <p className="mt-1 text-xs text-[#9AA3B8]">{s.label}</p>
            </button>
          ))}
        </div>

        {/* Modules Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="flex items-start gap-3.5 rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4 text-start transition-colors hover:border-[#3B82F6]/45 hover:bg-[#0F1424]"
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${item.accent}22`, color: item.accent }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#9AA3B8]">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
