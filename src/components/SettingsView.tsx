import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Globe, Loader2, RefreshCw, Shield, Volume2, XCircle } from "lucide-react";
import type {
  DevicePermissions,
  DeviceSettings,
  Language,
  MultiProviderAvailabilityReport,
} from "../../shared/types";
import { api } from "../api";

interface SettingsViewProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  settings: DeviceSettings;
  permissions: DevicePermissions;
  onUpdateSettings: (patch: Partial<DeviceSettings>) => Promise<void>;
  onUpdatePermissions: (patch: Partial<DevicePermissions>) => Promise<void>;
}

const LANGS: Array<{ code: Language; label: string }> = [
  { code: "ar", label: "العربية" },
  { code: "ary", label: "الدارجة المغربية" },
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
];

export function SettingsView({
  language,
  onLanguageChange,
  settings,
  permissions,
  onUpdateSettings,
  onUpdatePermissions,
}: SettingsViewProps) {
  const [status, setStatus] = useState<{
    geminiConfigured: boolean;
    ffmpegAvailable: boolean;
    videoProviders: MultiProviderAvailabilityReport;
    checkedAt: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getSystemStatus();
      setStatus(res);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white sm:text-2xl">الإعدادات وحالة النظام</h2>
          <p className="mt-1 text-sm text-[#9AA3B8]">
            اضبط لغة التطبيق والصوت والصلاحيات، وتحقق من جاهزية خدمات الذكاء الاصطناعي والمونتاج.
          </p>
        </div>

        {/* Language */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Globe className="h-4 w-4 text-[#60A5FA]" />
            <span>لغة الواجهة والمساعد</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LANGS.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => onLanguageChange(l.code)}
                className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                  language === l.code
                    ? "border-[#2563EB] bg-[#2563EB]/20 text-white"
                    : "border-white/[0.08] bg-[#070A12] text-[#9AA3B8] hover:text-white"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </section>

        {/* Audio & Assistant settings */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Volume2 className="h-4 w-4 text-[#A78BFA]" />
            <span>تفضيلات الصوت والجهاز</span>
          </div>
          <div className="space-y-2.5">
            {([
              { key: "autoVoiceReply", label: "الرد الصوتي التلقائي بعد كل جواب من المساعد" },
              { key: "notificationsEnabled", label: "تفعيل الإشعارات والتنبيهات" },
              { key: "focusMode", label: "وضع التركيز" },
            ] as const).map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-[#070A12] px-4 py-3 text-xs text-[#E2E8F0]">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={() => void onUpdateSettings({ [item.key]: !settings[item.key] })}
                  className="h-4 w-4 accent-[#2563EB]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Permissions */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Shield className="h-4 w-4 text-[#10B981]" />
            <span>صلاحيات المساعد الشخصي</span>
          </div>
          <div className="space-y-2.5">
            {([
              { key: "files", label: "تنظيم الملفات (الحذف يتطلب موافقتك دائماً)" },
              { key: "settings", label: "تعديل إعدادات الجهاز" },
              { key: "apps", label: "تنظيم مجموعات التطبيقات" },
              { key: "autoApproveMemory", label: "حفظ التفضيلات بالذاكرة دون سؤال كل مرة" },
            ] as const).map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-[#070A12] px-4 py-3 text-xs text-[#E2E8F0]">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={permissions[item.key]}
                  onChange={() => void onUpdatePermissions({ [item.key]: !permissions[item.key] })}
                  className="h-4 w-4 accent-[#10B981]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Read-only System Status (No API key inputs) */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">حالة الخدمات ومزودي الفيديو (للقراءة فقط)</h3>
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loading}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#070A12] px-3 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              تحديث
            </button>
          </div>

          {!status ? (
            <p className="text-xs text-[#8C98B2]">جارٍ فحص حالة الخادم...</p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#070A12] px-4 py-3 text-xs">
                  <span className="text-[#CBD5E1]">محرك الذكاء الاصطناعي (المساعد/الصور/الصوت)</span>
                  {status.geminiConfigured ? (
                    <span className="flex items-center gap-1 text-[#34D399]"><CheckCircle2 className="h-4 w-4" /> متصل</span>
                  ) : (
                    <span className="flex items-center gap-1 text-[#FCA5A5]"><XCircle className="h-4 w-4" /> غير مهيأ</span>
                  )}
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#070A12] px-4 py-3 text-xs">
                  <span className="text-[#CBD5E1]">محرك المونتاج ومعالجة الصوت (FFmpeg)</span>
                  {status.ffmpegAvailable ? (
                    <span className="flex items-center gap-1 text-[#34D399]"><CheckCircle2 className="h-4 w-4" /> جاهز</span>
                  ) : (
                    <span className="flex items-center gap-1 text-[#FCA5A5]"><XCircle className="h-4 w-4" /> غير متاح</span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#9AA3B8]">مزودو إنشاء الفيديو</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {status.videoProviders.providers.map((p) => (
                    <div key={p.id} className="rounded-xl border border-white/[0.06] bg-[#070A12] px-3.5 py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{p.name}</span>
                        <span
                          className={
                            p.status === "available_free"
                              ? "text-[#34D399]"
                              : p.status === "available_paid"
                              ? "text-[#FBBF24]"
                              : "text-[#8C98B2]"
                          }
                        >
                          {p.tierLabelAr}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-[#8C98B2]">{p.message}</p>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-[#68738A]">
                ملاحظة أمان: يتم حفظ مفاتيح الخدمات على الخادم فقط ولا تُطلب داخل واجهة التطبيق.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
