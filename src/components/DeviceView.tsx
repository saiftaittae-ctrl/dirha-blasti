import { useRef } from "react";
import { Folder, Trash2, Upload, Wand2 } from "lucide-react";
import type {
  DeviceApp,
  DeviceFile,
  DevicePermissions,
  DeviceSettings,
} from "../../shared/types";
import type { Translations } from "../i18n";

interface DeviceViewProps {
  files: DeviceFile[];
  apps: DeviceApp[];
  permissions: DevicePermissions;
  settings: DeviceSettings;
  t: Translations;
  onUpdatePermissions: (patch: Partial<DevicePermissions>) => Promise<void>;
  onUpdateSettings: (patch: Partial<DeviceSettings>) => Promise<void>;
  onAddFile: (payload: Partial<DeviceFile>) => Promise<void>;
  onUpdateFile: (id: string, patch: Partial<DeviceFile>) => Promise<void>;
  onRequestDeleteFile: (id: string) => Promise<void>;
  onUpdateApp: (id: string, patch: Partial<DeviceApp>) => Promise<void>;
  onAskAgentOrganize: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DeviceView({
  files,
  apps,
  permissions,
  settings,
  t,
  onUpdatePermissions,
  onUpdateSettings,
  onAddFile,
  onUpdateFile,
  onRequestDeleteFile,
  onUpdateApp,
  onAskAgentOrganize,
}: DeviceViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    for (const f of selected) {
      await onAddFile({
        name: f.name,
        folder: "غير مصنف",
        mimeType: f.type || "application/octet-stream",
        sizeLabel: formatBytes(f.size),
      });
    }
    e.target.value = "";
  };

  const renderToggle = (checked: boolean, onClick: () => void, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? "bg-[#2563EB]" : "bg-white/[0.12]"
      }`}
    >
      <span
        className={`absolute top-0.5 start-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
          checked ? "translate-x-5 rtl:-translate-x-5" : ""
        }`}
      />
    </button>
  );

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="border-b border-white/[0.07] pb-5">
          <h2 className="text-xl font-semibold text-white sm:text-2xl">{t.deviceTitle}</h2>
          <p className="mt-1 text-sm text-[#8F9BB3]">{t.deviceSubtitle}</p>
        </div>

        {/* Permissions & Settings */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section>
            <h3 className="text-sm font-semibold text-white">{t.permissionsTitle}</h3>
            <div className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.07]">
              {(Object.keys(t.permLabels) as Array<keyof DevicePermissions>).map((key) => (
                <div key={key} className="flex items-center justify-between gap-4 py-3">
                  <span className="text-sm text-[#CBD5E1]">{t.permLabels[key]}</span>
                  {renderToggle(
                    permissions[key],
                    () => onUpdatePermissions({ [key]: !permissions[key] }),
                    t.permLabels[key]
                  )}
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-white">{t.settingsTitle}</h3>
            <div className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.07]">
              {(Object.keys(t.settingLabels) as Array<keyof DeviceSettings>).map((key) => (
                <div key={key} className="flex items-center justify-between gap-4 py-3">
                  <span className="text-sm text-[#CBD5E1]">{t.settingLabels[key]}</span>
                  {renderToggle(
                    settings[key],
                    () => onUpdateSettings({ [key]: !settings[key] }),
                    t.settingLabels[key]
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Files */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-white">
              {t.filesTitle} ({files.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.05] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t.importFiles}</span>
              </button>
              <button
                type="button"
                onClick={onAskAgentOrganize}
                className="flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>{t.askAgentOrganize}</span>
              </button>
            </div>
          </div>

          <div className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.07]">
            {files.map((file) => (
              <div
                key={file.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#F1F5F9]">{file.name}</p>
                  <p className="mt-0.5 text-xs text-[#6E7A94] tabular-nums">
                    <span className="inline-flex items-center gap-1 text-[#9AA3B8]">
                      <Folder className="h-3 w-3" />
                      {file.folder}
                    </span>
                    <span className="mx-2" aria-hidden="true">·</span>
                    <span>{file.sizeLabel}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={file.folder}
                    onChange={(e) => onUpdateFile(file.id, { folder: e.target.value })}
                    aria-label="Folder"
                    className="h-8 rounded-md border border-white/[0.08] bg-[#0C101B] px-2 text-xs text-[#CBD5E1] focus:border-[#3B82F6] focus:outline-none"
                  >
                    <option value="غير مصنف">غير مصنف</option>
                    <option value="العمل">العمل</option>
                    <option value="الفواتير">الفواتير</option>
                    <option value="شخصي">شخصي</option>
                    <option value="الدراسة">الدراسة</option>
                    <option value="صور">صور</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteFile(file.id)}
                    className="flex h-8 items-center gap-1 rounded-md px-2 text-xs text-[#8F9BB3] hover:bg-[#EF4444]/10 hover:text-[#FCA5A5] whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.requestDelete}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Apps */}
        <section className="pb-4">
          <h3 className="text-sm font-semibold text-white">
            {t.appsTitle} ({apps.length})
          </h3>
          <div className="mt-3 divide-y divide-white/[0.06] border-y border-white/[0.07]">
            {apps.map((appItem) => (
              <div
                key={appItem.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-[#F1F5F9]">{appItem.name}</p>
                  <p className="text-xs text-[#6E7A94]">{appItem.group}</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onUpdateApp(appItem.id, { pinned: !appItem.pinned })}
                    className={`transition-colors whitespace-nowrap ${
                      appItem.pinned ? "text-[#60A5FA]" : "text-[#7E89A1] hover:text-white"
                    }`}
                  >
                    {appItem.pinned ? t.unpin : t.pin}
                  </button>
                  <span className="text-white/15" aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => onUpdateApp(appItem.id, { muted: !appItem.muted })}
                    className={`transition-colors whitespace-nowrap ${
                      appItem.muted ? "text-[#FBBF24]" : "text-[#7E89A1] hover:text-white"
                    }`}
                  >
                    {appItem.muted ? t.unmute : t.mute}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
