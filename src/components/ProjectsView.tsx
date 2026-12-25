import { useState } from "react";
import { Download, FileText, Film, Image as ImageIcon, Mic } from "lucide-react";
import type { NavSection, WorkspaceState } from "../../shared/types";

interface ProjectsViewProps {
  state: WorkspaceState;
  onNavigate: (section: NavSection) => void;
}

type FilterTab = "all" | "videos" | "images" | "voices" | "drafts";

export function ProjectsView({ state, onNavigate }: ProjectsViewProps) {
  const [filter, setFilter] = useState<FilterTab>("all");

  const videos = state.videos ?? [];
  const exportsList = state.editorExports ?? [];
  const images = state.images ?? [];
  const voices = state.voices ?? [];
  const drafts = state.drafts ?? [];

  const totalCount = videos.length + exportsList.length + images.length + voices.length + drafts.length;

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-white sm:text-2xl">مشاريعي وإبداعاتي</h2>
            <p className="mt-1 text-sm text-[#9AA3B8]">
              مكتبة موحدة لجميع فيديوهاتك، مونتاجاتك، صورك، صوتياتك ومسوداتك ({totalCount} عنصر).
            </p>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {([
              { id: "all", label: "الكل" },
              { id: "videos", label: `فيديو (${videos.length + exportsList.length})` },
              { id: "images", label: `صور (${images.length})` },
              { id: "voices", label: `صوت (${voices.length})` },
              { id: "drafts", label: `مسودات (${drafts.length})` },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`h-9 shrink-0 rounded-lg px-3 text-xs font-medium whitespace-nowrap ${
                  filter === t.id
                    ? "bg-[#2563EB] text-white"
                    : "border border-white/[0.08] bg-[#0B0F1A] text-[#9AA3B8] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {totalCount === 0 && (
          <div className="rounded-2xl border border-white/[0.07] bg-[#0B0E17] py-14 text-center text-sm text-[#8C98B2]">
            لا توجد مشاريع محفوظة بعد. ابدأ بإنشاء فيديو أو صورة أو تسجيل صوتي أو مسودة.
          </div>
        )}

        {(filter === "all" || filter === "videos") && (videos.length > 0 || exportsList.length > 0) && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Film className="h-4 w-4 text-[#A78BFA]" /> الفيديوهات والمونتاجات
              </h3>
              <button type="button" onClick={() => onNavigate("video")} className="text-xs text-[#60A5FA] hover:underline">
                فتح الاستوديو
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {exportsList.map((exp) => (
                <div key={exp.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E17] p-4 space-y-2">
                  <p className="text-xs font-semibold text-white">
                    تصدير مونتاج · {exp.format} · {exp.resolution}
                  </p>
                  <p className="text-[11px] text-[#7A859E] tabular-nums">
                    الحالة: {exp.status} {exp.fileSizeBytes ? `· ${Math.round(exp.fileSizeBytes / 1024)} KB` : ""}
                  </p>
                  {exp.status === "completed" && (
                    <a
                      href={`/api/editor/exports/${exp.id}/file`}
                      download={`dirha-export-${exp.id}.mp4`}
                      className="inline-flex items-center gap-1 text-xs text-[#60A5FA] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> تحميل MP4
                    </a>
                  )}
                </div>
              ))}
              {videos.map((v) => (
                <div key={v.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E17] p-4 space-y-2">
                  <p className="line-clamp-2 text-xs font-semibold text-white">{v.prompt}</p>
                  <p className="text-[11px] text-[#7A859E]">
                    {v.providerName ?? v.provider ?? "Video"} · {v.aspectRatio} · {v.status}
                  </p>
                  {v.hasFile && (
                    <a
                      href={`/api/videos/${v.id}/file`}
                      download={`dirha-video-${v.id}.mp4`}
                      className="inline-flex items-center gap-1 text-xs text-[#60A5FA] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> تحميل الفيديو
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {(filter === "all" || filter === "images") && images.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <ImageIcon className="h-4 w-4 text-[#34D399]" /> الصور
              </h3>
              <button type="button" onClick={() => onNavigate("images")} className="text-xs text-[#60A5FA] hover:underline">
                فتح استوديو الصور
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {images.map((img) => (
                <a
                  key={img.id}
                  href={`/api/images/${img.id}/file`}
                  download={`dirha-blasti-${img.id}.png`}
                  className="group overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0E17]"
                >
                  <div className="aspect-square bg-[#070A12]">
                    <img src={`/api/images/${img.id}/file`} alt={img.prompt} className="h-full w-full object-cover" />
                  </div>
                  <p className="truncate p-2.5 text-[11px] text-[#CBD5E1] group-hover:text-white">{img.prompt}</p>
                </a>
              ))}
            </div>
          </section>
        )}

        {(filter === "all" || filter === "voices") && voices.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <Mic className="h-4 w-4 text-[#FBBF24]" /> التسجيلات الصوتية
              </h3>
              <button type="button" onClick={() => onNavigate("voice")} className="text-xs text-[#60A5FA] hover:underline">
                فتح استوديو الصوت
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {voices.map((v) => (
                <div key={v.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E17] p-4 space-y-2">
                  <p className="text-xs font-semibold text-white">{v.title}</p>
                  <audio controls src={`/api/voice/${v.id}/file`} className="h-9 w-full" />
                </div>
              ))}
            </div>
          </section>
        )}

        {(filter === "all" || filter === "drafts") && drafts.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <FileText className="h-4 w-4 text-[#38BDF8]" /> المسودات
              </h3>
              <button type="button" onClick={() => onNavigate("drafts")} className="text-xs text-[#60A5FA] hover:underline">
                فتح المسودات
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {drafts.map((d) => (
                <div key={d.id} className="rounded-xl border border-white/[0.08] bg-[#0B0E17] p-4">
                  <p className="text-xs font-semibold text-white">{d.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-[#9AA3B8]">{d.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
