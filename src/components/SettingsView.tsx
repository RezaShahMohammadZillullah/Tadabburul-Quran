import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  HardDrive,
  LocateFixed,
  LogOut,
  Mic,
  Moon,
  Package,
  RotateCcw,
  Send,
  Share2,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { PRESET_CITIES } from '../data/cities';
import { getDailyAyahForDate } from '../data/dailyAyahs';
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from '../i18n/translations';
import { getNotificationPermission } from '../services/dailyNotifications';
import {
  clearAllOfflineData,
  getOfflineStats,
} from '../services/offlineDb';
import {
  BN_TAFSIRS,
  EN_TAFSIRS,
  downloadAllChaptersOffline,
  downloadAllTafsirsOffline,
} from '../services/quranApi';
import {
  CalculationMethodKey,
  DailyAyahItem,
  DailyNotificationConfig,
  LanguageCode,
  LocationInfo,
  MadhabType,
  PrayerConfig,
  PrayerNotificationConfig,
  QuranPrefs,
  QuranTypography,
  ThemeMode,
} from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { downloadPrayerCalendarIcs } from '../utils/prayerCalendarIcs';
import { PWAInstallButton } from './PWAInstallButton';
import { PreludeAndRulesSection } from './PreludeAndRulesSection';
import { VartexIslamicLogo } from './VartexIslamicLogo';

interface SettingsViewProps {
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  typography: QuranTypography;
  onChangeTypography: (next: QuranTypography) => void;
  location: LocationInfo;
  onChangeLocation: (loc: LocationInfo) => void;
  prayerConfig: PrayerConfig;
  onChangePrayerConfig: (cfg: PrayerConfig) => void;
  quranPrefs: QuranPrefs;
  onChangeQuranPrefs: (prefs: QuranPrefs) => void;
  dailyNotifConfig: DailyNotificationConfig;
  onChangeDailyNotifConfig: (cfg: DailyNotificationConfig) => void;
  onEnableDailyNotif: () => Promise<boolean>;
  onSendTestDailyNotif: (ayah: DailyAyahItem) => Promise<boolean>;
  prayerNotifConfig: PrayerNotificationConfig;
  onChangePrayerNotifConfig: (cfg: PrayerNotificationConfig) => void;
  onSendTestPrayerNotif: () => Promise<boolean>;
  voiceAssistantEnabled?: boolean;
  onChangeVoiceAssistantEnabled?: (enabled: boolean) => void;
  onOpenEnterpriseDemo?: () => void;
  onOpenAcademyPortal?: (academyCode: string) => void;
  onOpenDownloadCenter?: () => void;
  onRequestExit?: () => void;
}

const METHODS: Array<{ key: CalculationMethodKey; labelEn: string; labelBn: string }> = [
  { key: 'Karachi', labelEn: 'University of Islamic Sciences, Karachi (South Asia / BD)', labelBn: 'করাচি / বাংলাদেশ ও দক্ষিণ এশিয়া' },
  { key: 'MuslimWorldLeague', labelEn: 'Muslim World League (MWL)', labelBn: 'মুসলিম ওয়ার্ল্ড লিগ (MWL)' },
  { key: 'UmmAlQura', labelEn: 'Umm al-Qura University, Makkah', labelBn: 'উম্মুল কুরা বিশ্ববিদ্যালয়, মক্কা' },
  { key: 'Egyptian', labelEn: 'Egyptian General Authority of Survey', labelBn: 'মিশরীয় জরিপ কর্তৃপক্ষ' },
  { key: 'NorthAmerica', labelEn: 'ISNA (North America)', labelBn: 'ইসনা (উত্তর আমেরিকা)' },
  { key: 'Singapore', labelEn: 'MUIS (Singapore / SE Asia)', labelBn: 'সিঙ্গাপুর ও দক্ষিণ-পূর্ব এশিয়া' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  lang,
  onChangeLang,
  theme,
  onChangeTheme,
  typography,
  onChangeTypography,
  location,
  onChangeLocation,
  prayerConfig,
  onChangePrayerConfig,
  quranPrefs,
  onChangeQuranPrefs,
  dailyNotifConfig,
  onChangeDailyNotifConfig,
  onEnableDailyNotif,
  onSendTestDailyNotif,
  prayerNotifConfig,
  onChangePrayerNotifConfig,
  onSendTestPrayerNotif,
  voiceAssistantEnabled = false,
  onChangeVoiceAssistantEnabled,
  onOpenEnterpriseDemo,
  onOpenAcademyPortal,
  onOpenDownloadCenter,
  onRequestExit,
}) => {
  const t = TRANSLATIONS[lang].settings;
  const tp = TRANSLATIONS[lang].prayers;
  const tq = TRANSLATIONS[lang].quran;

  const [tafsirDownloadSlug, setTafsirDownloadSlug] = useState<string>(() =>
    lang === 'bn' ? quranPrefs.bnTafsirSlug : quranPrefs.enTafsirSlug
  );
  const [stats, setStats] = useState({
    cachedVersesChapters: 0,
    cachedAudioFiles: 0,
    cachedTafsirChapters: 0,
  });
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 114 });
  const [downloadingTafsir, setDownloadingTafsir] = useState(false);
  const [tafsirProgress, setTafsirProgress] = useState({ done: 0, total: 114 });
  const [permStatus, setPermStatus] = useState(() => getNotificationPermission());
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [prayerTestNotice, setPrayerTestNotice] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState<'copied' | 'manual' | null>(null);
  const [academyCodeInput, setAcademyCodeInput] = useState('');
  const PRODUCTION_APP_URL = 'https://tadabbur.vartexengg.com';
  const isPreviewOrLocalOrigin =
    typeof window !== 'undefined' &&
    (window.location.origin.includes('ais-dev-') ||
      window.location.origin.includes('ais-pre-') ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');
  const [customShareUrl, setCustomShareUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return PRODUCTION_APP_URL;
    return isPreviewOrLocalOrigin ? PRODUCTION_APP_URL : window.location.origin;
  });
  const abortRef = useRef<AbortController | null>(null);
  const tafsirAbortRef = useRef<AbortController | null>(null);
  const shareInputRef = useRef<HTMLInputElement | null>(null);
  const isDevSandboxUrl = isPreviewOrLocalOrigin;

  const refreshStats = useCallback(() => {
    getOfflineStats(tafsirDownloadSlug).then((s) =>
      setStats({
        cachedVersesChapters: s.cachedVersesChapters,
        cachedAudioFiles: s.cachedAudioFiles,
        cachedTafsirChapters: s.cachedTafsirChapters,
      })
    );
  }, [tafsirDownloadSlug]);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  const handleDownloadAll = async () => {
    if (downloadingAll) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setDownloadingAll(true);
    setProgress({ done: 0, total: 114 });

    await downloadAllChaptersOffline(
      quranPrefs.enTranslationId,
      quranPrefs.bnTranslationId,
      (done, total) => setProgress({ done, total }),
      ctrl.signal
    );

    setDownloadingAll(false);
    refreshStats();
  };

  const handleDownloadAllTafsir = async () => {
    if (downloadingTafsir) return;
    const ctrl = new AbortController();
    tafsirAbortRef.current = ctrl;
    setDownloadingTafsir(true);
    setTafsirProgress({ done: 0, total: 114 });

    await downloadAllTafsirsOffline(
      tafsirDownloadSlug,
      (done, total) => setTafsirProgress({ done, total }),
      ctrl.signal
    );

    setDownloadingTafsir(false);
    refreshStats();
  };

  const handleDetectGPS = () => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || location.timezone;
        onChangeLocation({
          id: 'gps',
          nameEn: 'Current GPS Location',
          nameBn: 'বর্তমান GPS অবস্থান',
          countryEn: tz,
          countryBn: tz,
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          timezone: tz,
          source: 'gps',
        });
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10 space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
          {t.title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t.subtitle}
        </p>
      </div>

      {/* Language & Appearance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
            <Globe className="w-4 h-4" />
            <h2 className="text-sm font-bold">{t.languageSection}</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.languageHelp}</p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            {SUPPORTED_LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => onChangeLang(l.code)}
                className={`min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  lang === l.code
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
                }`}
              >
                {l.nativeName}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
            {theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            <h2 className="text-sm font-bold">{t.themeSection}</h2>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`min-h-[44px] rounded-xl text-sm font-semibold border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>{t.lightMode}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`min-h-[44px] rounded-xl text-sm font-semibold border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>{t.darkMode}</span>
            </button>
          </div>
          <div className="pt-2">
            <PWAInstallButton lang={lang} />
          </div>
        </section>
      </div>

      {/* Optional Floating Voice Command Assistant */}
      {onChangeVoiceAssistantEnabled && (
        <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
              <Mic className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-bold">
                {lang === 'bn'
                  ? 'ভয়েস কমান্ড সহায়ক (ঐচ্ছিক ফ্লোটিং বাটন)'
                  : 'Voice Command Assistant (Optional Floating Bar)'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'চালু করলে স্ক্রিনে ছোট একটি ভয়েস বাটন দেখা যাবে যেটা টেনে যেকোনো জায়গায় রাখা যাবে — বাংলা বা ইংরেজি কথায় দোয়া, ৯৯ নাম, আজকার, কুরআন বা হিফজ নিয়ন্ত্রণ করা যাবে।'
                : 'Shows a compact draggable floating mic bar on screen to control Prayers, Quran, Duas (with serial range & audio language), and Hifz by voice.'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 p-1 shrink-0">
            <button
              type="button"
              onClick={() => onChangeVoiceAssistantEnabled(false)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                !voiceAssistantEnabled
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'বন্ধ' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => onChangeVoiceAssistantEnabled(true)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                voiceAssistantEnabled
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'চালু' : 'On'}
            </button>
          </div>
        </section>
      )}

      {/* Quran Typography & Font Size Sliders */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
            <SlidersHorizontal className="w-4 h-4" />
            <h2 className="text-sm font-bold">{tq.fontSettings}</h2>
          </div>
          <button
            type="button"
            onClick={() =>
              onChangeTypography({
                arabicSize: 32,
                translitSize: 15,
                translationSize: 16,
              })
            }
            className="min-h-[36px] px-3 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ডিফল্ট রিসেট' : 'Reset Default'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tq.arabicFont}
              </span>
              <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                {typography.arabicSize}px
              </span>
            </div>
            <input
              type="range"
              min={24}
              max={48}
              value={typography.arabicSize}
              onChange={(e) =>
                onChangeTypography({
                  ...typography,
                  arabicSize: Number(e.target.value),
                })
              }
              className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tq.translitFont}
              </span>
              <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                {typography.translitSize}px
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={36}
              value={typography.translitSize}
              onChange={(e) =>
                onChangeTypography({
                  ...typography,
                  translitSize: Number(e.target.value),
                })
              }
              className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tq.meaningFont}
              </span>
              <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                {typography.translationSize}px
              </span>
            </div>
            <input
              type="range"
              min={13}
              max={24}
              value={typography.translationSize}
              onChange={(e) =>
                onChangeTypography({
                  ...typography,
                  translationSize: Number(e.target.value),
                })
              }
              className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
            />
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 space-y-2">
          <p
            className="font-arabic text-right text-emerald-950 dark:text-amber-100 leading-relaxed"
            dir="rtl"
            style={{ fontSize: `${typography.arabicSize}px` }}
          >
            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
          </p>
          <p
            className="text-slate-600 dark:text-slate-300"
            style={{ fontSize: `${typography.translitSize}px` }}
          >
            {lang === 'bn' ? 'বিসমিল্লাহির রাহমানির রাহীম' : 'Bismillahir-Rahmanir-Rahim'}
          </p>
          <p
            className="text-slate-900 dark:text-slate-100"
            style={{ fontSize: `${typography.translationSize}px` }}
          >
            {lang === 'bn'
              ? 'পরম করুণাময় অসীম দয়ালু আল্লাহর নামে শুরু করছি।'
              : 'In the name of Allah, the Entirely Merciful, the Especially Merciful.'}
          </p>
        </div>
      </section>

      {/* Prayer Madhab & Hijri Settings */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
        <h2 className="text-sm font-bold text-emerald-800 dark:text-amber-300">
          {t.prayerSection}
        </h2>

        <div>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
            {t.madhabLabel}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                { value: 'hanafi' as MadhabType, label: t.hanafiOption },
                { value: 'standard' as MadhabType, label: t.standardOption },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  onChangePrayerConfig({ ...prayerConfig, madhab: opt.value })
                }
                className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold border text-left transition-colors cursor-pointer ${
                  prayerConfig.madhab === opt.value
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label
              htmlFor="calc-method"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              {t.methodLabel}
            </label>
            <select
              id="calc-method"
              value={prayerConfig.method}
              onChange={(e) =>
                onChangePrayerConfig({
                  ...prayerConfig,
                  method: e.target.value as CalculationMethodKey,
                })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              {METHODS.map((m) => (
                <option key={m.key} value={m.key}>
                  {lang === 'bn' ? m.labelBn : m.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t.hijriOffsetLabel}
              </p>
              <button
                type="button"
                onClick={() =>
                  onChangePrayerConfig({
                    ...prayerConfig,
                    hijriAutoSync: true,
                    hijriOffset: 0,
                  })
                }
                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  prayerConfig.hijriAutoSync !== false
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/15 dark:border-emerald-200/15 text-emerald-800 dark:text-amber-300'
                }`}
              >
                {lang === 'bn'
                  ? 'স্বয়ংক্রিয় (অঞ্চল ও অনলাইন সিঙ্ক)'
                  : 'Auto (Regional + Online)'}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {[-2, -1, 0, 1, 2].map((offset) => {
                const isManualActive =
                  prayerConfig.hijriAutoSync === false && prayerConfig.hijriOffset === offset;
                return (
                  <button
                    key={offset}
                    type="button"
                    onClick={() =>
                      onChangePrayerConfig({
                        ...prayerConfig,
                        hijriAutoSync: false,
                        hijriOffset: offset,
                      })
                    }
                    className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                      isManualActive
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {offset > 0 ? `+${toLocalizedDigits(offset, lang)}` : toLocalizedDigits(offset, lang)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Location & Timezone */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3">
        <h2 className="text-sm font-bold text-emerald-800 dark:text-amber-300">
          {t.locationSection}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDetectGPS}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <LocateFixed className="w-4 h-4" />
            <span>{t.useGPS}</span>
          </button>

          <select
            aria-label={t.selectCity}
            value={location.id}
            onChange={(e) => {
              const found = PRESET_CITIES.find((c) => c.id === e.target.value);
              if (found) onChangeLocation(found);
            }}
            className="flex-1 min-w-[200px] min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
          >
            {location.source === 'gps' && (
              <option value="gps">
                {lang === 'bn' ? location.nameBn : location.nameEn} ({location.timezone})
              </option>
            )}
            {PRESET_CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'bn' ? `${c.nameBn}, ${c.countryBn}` : `${c.nameEn}, ${c.countryEn}`}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Daily Ayah Notifications (Home Screen & Desktop) */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
          <Bell className="w-4 h-4" />
          <h2 className="text-sm font-bold">{t.dailyNotifSection}</h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.dailyNotifDesc}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <button
            type="button"
            onClick={async () => {
              if (dailyNotifConfig.enabled) {
                onChangeDailyNotifConfig({ ...dailyNotifConfig, enabled: false });
              } else {
                const ok = await onEnableDailyNotif();
                setPermStatus(getNotificationPermission());
                if (!ok) {
                  setTestNotice(tp.dailyNotifDeniedToast);
                  window.setTimeout(() => setTestNotice(null), 4000);
                }
              }
            }}
            className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              dailyNotifConfig.enabled
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
            }`}
          >
            <span>{t.dailyNotifToggle}</span>
            <span className="text-xs font-bold">
              {dailyNotifConfig.enabled
                ? lang === 'bn'
                  ? 'চালু'
                  : 'ON'
                : lang === 'bn'
                ? 'বন্ধ'
                : 'OFF'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <label
              htmlFor="daily-notif-time"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0"
            >
              {t.dailyNotifTimeLabel}:
            </label>
            <input
              id="daily-notif-time"
              type="time"
              value={`${String(dailyNotifConfig.hour).padStart(2, '0')}:${String(
                dailyNotifConfig.minute
              ).padStart(2, '0')}`}
              onChange={(e) => {
                const [hh, mm] = e.target.value.split(':').map(Number);
                if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
                  onChangeDailyNotifConfig({
                    ...dailyNotifConfig,
                    hour: hh,
                    minute: mm,
                  });
                }
              }}
              className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 text-sm tabular-nums text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              let allowed = permStatus === 'granted';
              if (!allowed) {
                allowed = await onEnableDailyNotif();
                setPermStatus(getNotificationPermission());
              }
              if (allowed) {
                const ayah = getDailyAyahForDate(new Date(), location.timezone);
                const sent = await onSendTestDailyNotif(ayah);
                setTestNotice(sent ? tp.dailyNotifSentToast : tp.dailyNotifDeniedToast);
              } else {
                setTestNotice(tp.dailyNotifDeniedToast);
              }
              window.setTimeout(() => setTestNotice(null), 4500);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.dailyNotifSendNow}</span>
          </button>

          <span className="text-xs text-slate-500 dark:text-slate-400">
            {permStatus === 'granted'
              ? t.dailyNotifPermGranted
              : permStatus === 'denied'
              ? t.dailyNotifPermDenied
              : t.dailyNotifPermDefault}
          </span>
        </div>

        {testNotice && (
          <p className="text-xs font-medium text-emerald-700 dark:text-amber-300">
            {testNotice}
          </p>
        )}

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {t.dailyNotifIosHint}
        </p>
      </section>

      {/* Prayer & Sehri End Notifications */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
          <Clock className="w-4 h-4" />
          <h2 className="text-sm font-bold">{t.prayerNotifSection}</h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.prayerNotifDesc}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={async () => {
              if (prayerNotifConfig.enabled) {
                onChangePrayerNotifConfig({ ...prayerNotifConfig, enabled: false });
              } else {
                const ok = await onEnableDailyNotif();
                setPermStatus(getNotificationPermission());
                if (ok) {
                  onChangePrayerNotifConfig({ ...prayerNotifConfig, enabled: true });
                } else {
                  setPrayerTestNotice(tp.dailyNotifDeniedToast);
                  window.setTimeout(() => setPrayerTestNotice(null), 4000);
                }
              }
            }}
            className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              prayerNotifConfig.enabled
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-800 dark:text-slate-200'
            }`}
          >
            <span>{t.prayerNotifToggle}</span>
            <span className="text-xs font-bold">
              {prayerNotifConfig.enabled
                ? lang === 'bn'
                  ? 'চালু'
                  : 'ON'
                : lang === 'bn'
                ? 'বন্ধ'
                : 'OFF'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              {t.prayerNotifLeadTime}:
            </span>
            <div className="flex flex-1 gap-1.5">
              {[0, 5, 10, 15].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    onChangePrayerNotifConfig({ ...prayerNotifConfig, minutesBefore: mins })
                  }
                  className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold tabular-nums border cursor-pointer transition-colors ${
                    prayerNotifConfig.minutesBefore === mins
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {mins === 0
                    ? lang === 'bn'
                      ? '০'
                      : '0m'
                    : `${toLocalizedDigits(mins, lang)}${lang === 'bn' ? 'মি' : 'm'}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() =>
              onChangePrayerNotifConfig({
                ...prayerNotifConfig,
                fardPrayers: !prayerNotifConfig.fardPrayers,
              })
            }
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              prayerNotifConfig.fardPrayers
                ? 'bg-emerald-50 dark:bg-emerald-900/35 border-emerald-600/40 text-emerald-900 dark:text-emerald-200'
                : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-600 dark:text-slate-400'
            }`}
          >
            <span>{t.prayerNotifFard}</span>
            <span>{prayerNotifConfig.fardPrayers ? '✓' : '—'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onChangePrayerNotifConfig({
                ...prayerNotifConfig,
                sehriAlert: !prayerNotifConfig.sehriAlert,
              })
            }
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
              prayerNotifConfig.sehriAlert
                ? 'bg-emerald-50 dark:bg-emerald-900/35 border-emerald-600/40 text-emerald-900 dark:text-emerald-200'
                : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-600 dark:text-slate-400'
            }`}
          >
            <span>{t.prayerNotifSehri}</span>
            <span>{prayerNotifConfig.sehriAlert ? '✓' : '—'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              let allowed = permStatus === 'granted';
              if (!allowed) {
                allowed = await onEnableDailyNotif();
                setPermStatus(getNotificationPermission());
              }
              if (allowed) {
                const sent = await onSendTestPrayerNotif();
                setPrayerTestNotice(sent ? t.prayerNotifSentToast : tp.dailyNotifDeniedToast);
              } else {
                setPrayerTestNotice(tp.dailyNotifDeniedToast);
              }
              window.setTimeout(() => setPrayerTestNotice(null), 4000);
            }}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.prayerNotifTest}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const exported = downloadPrayerCalendarIcs({
                location,
                prayerConfig,
                prayerNotifConfig,
                lang,
                days: 7,
              });
              setPrayerTestNotice(
                exported > 0
                  ? lang === 'bn'
                    ? `আগামী ৭ দিনের ${toLocalizedDigits(exported, lang)}টি অফলাইন ওয়াক্ত অ্যালার্ম (.ics) তৈরি হয়েছে — ফাইলটি ওপেন করে ক্যালেন্ডারে Save দিন।`
                    : `Created ${exported} offline alarms (.ics) for the next 7 days — open the file to save to your phone Calendar.`
                  : lang === 'bn'
                  ? 'কমপক্ষে একটি ওয়াক্ত বা সেহরি অপশন চালু রাখুন।'
                  : 'Enable Fard prayers or Sehri option first.'
              );
              window.setTimeout(() => setPrayerTestNotice(null), 6500);
            }}
            className="min-h-[44px] px-4 rounded-xl border border-emerald-700/35 dark:border-amber-300/35 bg-emerald-50/80 dark:bg-emerald-950/60 text-emerald-900 dark:text-amber-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <CalendarPlus className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'ফোনের ক্যালেন্ডারে ৭ দিনের অফলাইন অ্যালার্ম সেভ করুন (.ics)'
                : 'Save 7-Day Offline Phone Alarms (.ics)'}
            </span>
          </button>

          {prayerTestNotice && (
            <p className="text-xs font-medium text-emerald-700 dark:text-amber-300">
              {prayerTestNotice}
            </p>
          )}
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          {lang === 'bn'
            ? 'নোট: ব্রাউজার বা ওয়েব অ্যাপ বন্ধ ও ফোন লক থাকলে Android/iPhone ব্যাকগ্রাউন্ড টাইমার আটকে দেয়। ইন্টারনেট ছাড়া ও ফোন লক অবস্থায় নিশ্চিত অ্যালার্ম পেতে “ফোনের ক্যালেন্ডারে ৭ দিনের অফলাইন অ্যালার্ম সেভ করুন (.ics)” ব্যবহার করুন।'
            : 'Note: Android and iOS pause browser timers when the screen is locked or the app is closed. Use “Save 7-Day Offline Phone Alarms (.ics)” for guaranteed offline alarms while locked.'}
        </p>
      </section>

      {/* Full Offline Quran Manager */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
          <HardDrive className="w-4 h-4" />
          <h2 className="text-sm font-bold">{t.offlineSection}</h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.offlineDesc}
        </p>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.cachedSurahsCount}
            </p>
            <p className="text-lg font-bold tabular-nums text-emerald-800 dark:text-amber-300 mt-0.5">
              {toLocalizedDigits(stats.cachedVersesChapters, lang)} / {toLocalizedDigits(114, lang)}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.cachedAudioCount}
            </p>
            <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {toLocalizedDigits(stats.cachedAudioFiles, lang)}
            </p>
          </div>
        </div>

        {downloadingAll && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-emerald-800 dark:text-amber-300">
              <span>{t.downloadingProgress}...</span>
              <span className="tabular-nums">
                {toLocalizedDigits(progress.done, lang)} / {toLocalizedDigits(progress.total, lang)}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-amber-400 transition-all"
                style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {stats.cachedVersesChapters >= 114 ? (
            <div className="min-h-[44px] px-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/35 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t.allCachedDone}</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={downloadingAll}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{t.downloadAllQuran}</span>
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              abortRef.current?.abort();
              tafsirAbortRef.current?.abort();
              await clearAllOfflineData();
              refreshStats();
            }}
            className="min-h-[44px] px-4 rounded-xl border border-red-500/25 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.clearOffline}</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                if ('caches' in window) {
                  const keys = await window.caches.keys();
                  await Promise.all(
                    keys
                      .filter((k) => k.includes('workbox') || k.includes('precache'))
                      .map((k) => window.caches.delete(k))
                  );
                }
                if ('serviceWorker' in navigator) {
                  const regs = await navigator.serviceWorker.getRegistrations();
                  await Promise.all(regs.map((r) => r.update().catch(() => {})));
                }
              } finally {
                window.location.reload();
              }
            }}
            className="min-h-[44px] px-4 rounded-xl border border-emerald-700/25 dark:border-amber-300/25 text-emerald-900 dark:text-amber-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>
              {lang === 'bn' ? 'অ্যাপ আপডেট ও রিলোড' : 'Check Update & Reload'}
            </span>
          </button>
        </div>

        {/* Bulk Offline Tafsir Pack (All 114 Surahs) */}
        <div className="pt-4 border-t border-emerald-950/10 dark:border-emerald-100/10 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
            <BookOpen className="w-4 h-4" />
            <h3 className="text-sm font-bold">{t.tafsirOfflineTitle}</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {t.tafsirOfflineDesc}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <select
              aria-label={t.tafsirOfflineTitle}
              value={tafsirDownloadSlug}
              onChange={(e) => setTafsirDownloadSlug(e.target.value)}
              disabled={downloadingTafsir}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            >
              {[...BN_TAFSIRS, ...EN_TAFSIRS].map((tf) => (
                <option key={tf.slug} value={tf.slug}>
                  {tf.label}
                </option>
              ))}
            </select>

            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#07110E] flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t.cachedTafsirCount}
              </span>
              <span className="text-sm font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                {toLocalizedDigits(stats.cachedTafsirChapters, lang)} / {toLocalizedDigits(114, lang)}
              </span>
            </div>
          </div>

          {downloadingTafsir && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-emerald-800 dark:text-amber-300">
                <span>{t.downloadingProgress}...</span>
                <span className="tabular-nums">
                  {toLocalizedDigits(tafsirProgress.done, lang)} /{' '}
                  {toLocalizedDigits(tafsirProgress.total, lang)}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 dark:bg-amber-400 transition-all"
                  style={{
                    width: `${Math.round((tafsirProgress.done / tafsirProgress.total) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {stats.cachedTafsirChapters >= 114 ? (
              <div className="min-h-[44px] px-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/35 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.allTafsirDone}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDownloadAllTafsir}
                disabled={downloadingTafsir}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{t.downloadAllTafsir}</span>
              </button>
            )}

            {downloadingTafsir && (
              <button
                type="button"
                onClick={() => {
                  tafsirAbortRef.current?.abort();
                  setDownloadingTafsir(false);
                }}
                className="min-h-[44px] px-4 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t.cancelDownload}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Features & Settings PDF Guide Section */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3.5">
        <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
          <FileText className="w-4 h-4" />
          <h2 className="text-sm font-bold">{t.guideSection}</h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.guideDesc}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/Features-and-Settings-Guide.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>{t.guideOpenPdf}</span>
          </a>
          <a
            href="/Features-and-Settings-Guide.pdf"
            download="Features-and-Settings-Guide.pdf"
            className="min-h-[44px] px-4 rounded-xl border border-emerald-700/30 dark:border-amber-300/30 text-emerald-900 dark:text-amber-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t.guideDownloadPdf}</span>
          </a>
        </div>
      </section>

      {/* Prelude, Dua Appeal & Bangla Transliteration Basis Note */}
      <PreludeAndRulesSection lang={lang} />

      {/* Vartex Engineering Brand, Privacy & Store Compliance */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
        <div className="flex items-center gap-3">
          <VartexIslamicLogo size={56} variant="emblem" />
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {t.vartexSection}
            </h2>
            <p className="text-xs text-emerald-700 dark:text-amber-300 font-medium">
              {lang === 'bn'
                ? 'ভার্টেক্স ইঞ্জিনিয়ারিং · তাদাব্বুরুল কুরআন · কুরআন, হিফজ ও দৈনন্দিন ইবাদত সঙ্গী'
                : 'Vartex Engineering · Tadabburul Quran · Quran, Hifz & Daily Worship Companion'}
            </p>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.vartexAbout}
        </p>

        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-[#07110E] text-xs sm:text-sm text-slate-700 dark:text-slate-200 flex items-start gap-2.5 leading-relaxed">
          <Shield className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>{t.privacyNote}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://vartexengg.com/apps.html"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 rounded-xl border border-emerald-700/25 dark:border-amber-300/30 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 text-emerald-900 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'ভার্টেক্স ইঞ্জিনিয়ারিংয়ের সব সফটওয়্যার ও অ্যাপস'
                : 'Vartex Engineering — Software & Apps Portal'}
            </span>
          </a>
          <a
            href="/privacy.html"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-300/70 dark:border-emerald-200/15 hover:bg-slate-100 dark:hover:bg-emerald-900/25 text-slate-700 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-2 transition-colors"
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}</span>
          </a>
        </div>

        {/* Distribution & Application Pack Actions */}
        <div className="pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10 space-y-3">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
            <Package className="w-4 h-4 shrink-0" />
            <p className="text-xs sm:text-sm font-bold">
              {lang === 'bn'
                ? 'অ্যাপ্লিকেশন ডিস্ট্রিবিউশন প্যাক (বিতরণের জন্য)'
                : 'Application Distribution Pack'}
            </p>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'bn'
              ? 'সরাসরি ব্যবহারকারীদের সাথে শেয়ার করতে লিংক কপি করুন, ডিভাইসে ইনস্টল করুন অথবা ওয়েব হোস্টিং ও Android/Windows প্যাকেজিংয়ের জন্য সম্পূর্ণ অ্যাপ্লিকেশন প্যাক (.zip) ডাউনলোড করুন।'
              : 'Share or install directly on Android/iOS/Desktop, or download the complete production .zip pack (web bundle + Android TWA/Capacitor & Windows configs) for hosting and APK/Store distribution.'}
          </p>
          {/* Visible Shareable URL Box + Copy & Share Actions */}
          <div className="space-y-2">
            <label
              htmlFor="tadabbur-share-url"
              className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              {lang === 'bn'
                ? 'ডিস্ট্রিবিউশন লিংক (হোস্ট করার পর আপনার লাইভ লিংকটি এখানে বসিয়ে শেয়ার করতে পারবেন):'
                : 'Distribution URL (paste your live hosted domain URL to copy/share):'}
            </label>
            <input
              id="tadabbur-share-url"
              ref={shareInputRef}
              type="url"
              value={customShareUrl}
              onChange={(e) => setCustomShareUrl(e.target.value)}
              onClick={(e) => e.currentTarget.select()}
              className="w-full min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 text-xs font-mono text-slate-800 dark:text-slate-200"
            />
            {isDevSandboxUrl && customShareUrl.includes('ais-dev-') && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                {lang === 'bn'
                  ? 'দ্রষ্টব্য: এটি কেবল প্রিভিউ লিংক। সবার কাছে WhatsApp-এ পাঠাতে চাইলে আগে উপরের ডানদিকে Share/Deploy থেকে পাবলিশ করুন অথবা নিচের .zip প্যাকের ফাইলগুলো সরাসরি আপনার ডোমেইনের ওয়েব ফোল্ডারে (cPanel / Cloudflare Pages / Netlify / Vercel) আনজিপ করে সেই পাবলিক লিংকটি ব্যবহার করুন।'
                  : 'Note: ais-dev URLs are private to your workspace. To share publicly via WhatsApp, publish via Deploy/Share or extract the .zip pack directly inside your domain web folder (cPanel / Cloudflare Pages / Netlify / Vercel).'}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/downloads/tadabburul-quran-app-pack.zip"
              download="tadabburul-quran-app-pack.zip"
              className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'স্ট্যান্ডার্ড cPanel প্যাক (.zip)'
                  : 'Standard cPanel Pack (.zip)'}
              </span>
            </a>

            <a
              href="/downloads/tadabburul-quran-enterprise-academy-local.zip"
              download="tadabburul-quran-enterprise-academy-local.zip"
              className="min-h-[44px] px-4 rounded-xl border border-amber-500/45 bg-amber-50 dark:bg-amber-950/35 text-amber-950 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/45 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'এন্টারপ্রাইজ হিফজ অ্যাকাডেমি ইনস্টলার (.zip)'
                  : 'Enterprise Hifz Academy Installer (.zip)'}
              </span>
            </a>

            <a
              href="/Tadabburul-Quran-Feature-Roadmap-Summary.md"
              download="Tadabburul-Quran-Feature-Roadmap-Summary.md"
              className="min-h-[44px] px-4 rounded-xl border border-emerald-700/30 dark:border-emerald-300/25 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'ইংরেজি ফিচার ও রোডম্যাপ গাইড (.md)'
                  : 'Feature & Roadmap Summary (.md)'}
              </span>
            </a>

            {onOpenDownloadCenter && (
              <button
                type="button"
                onClick={onOpenDownloadCenter}
                className="min-h-[44px] px-4 rounded-xl border border-emerald-700/35 dark:border-emerald-300/30 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/35 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Package className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'সব ডাউনলোড ও রোডম্যাপ'
                    : 'All Downloads & Roadmap'}
                </span>
              </button>
            )}

            {onOpenEnterpriseDemo && (
              <button
                type="button"
                onClick={onOpenEnterpriseDemo}
                className="min-h-[44px] px-4 rounded-xl border border-emerald-700/30 dark:border-amber-300/30 text-emerald-900 dark:text-amber-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Package className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'অ্যাকাডেমি ডেমো দেখুন'
                    : 'Preview Academy Demo'}
                </span>
              </button>
            )}
            {onOpenAcademyPortal && (
              <div className="w-full rounded-2xl border border-emerald-700/20 dark:border-amber-300/20 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2">
                <div className="text-sm font-bold text-emerald-950 dark:text-amber-200">
                  {lang === 'bn' ? 'Academy User Panel / একাডেমি লগইন' : 'Academy User Panel'}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'আপনার প্রতিষ্ঠানের দেওয়া Academy Code লিখে Student, Ustad বা Principal প্যানেলে প্রবেশ করুন।'
                    : 'Enter the Academy Code provided by your institution to open its Student, Ustad or Principal panel.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-emerald-700/25 bg-white px-3 py-2 text-sm uppercase text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                    value={academyCodeInput}
                    onChange={e => setAcademyCodeInput(e.target.value.toUpperCase())}
                    maxLength={40}
                    autoComplete="off"
                    placeholder="MDOHS-2026"
                    aria-label={lang === 'bn' ? 'Academy Code' : 'Academy Code'}
                  />
                  <button
                    type="button"
                    disabled={!/^[A-Z0-9-]{3,40}$/.test(academyCodeInput.trim())}
                    onClick={() => onOpenAcademyPortal(academyCodeInput.trim().toUpperCase())}
                    className="min-h-[44px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    {lang === 'bn' ? 'User Panel খুলুন' : 'Open User Panel'}
                  </button>
                </div>
              </div>
            )}

            {isPreviewOrLocalOrigin && (
              <a
                href="/downloads/tadabburul-quran-github-source.zip"
                download="tadabburul-quran-github-source.zip"
                className="min-h-[44px] px-4 rounded-xl border border-emerald-700/35 dark:border-amber-300/35 bg-emerald-50/80 dark:bg-emerald-950/60 text-emerald-900 dark:text-amber-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'সোর্স কোড ব্যাকআপ ডাউনলোড (GitHub .zip)'
                    : 'Download Source Backup (GitHub .zip)'}
                </span>
              </a>
            )}

            <button
              type="button"
              onClick={async () => {
                const targetUrl = customShareUrl.trim();
                if (!targetUrl) return;
                let copied = false;
                try {
                  if (navigator.clipboard && window.isSecureContext) {
                    await navigator.clipboard.writeText(targetUrl);
                    copied = true;
                  }
                } catch {
                  copied = false;
                }

                if (!copied && shareInputRef.current) {
                  try {
                    shareInputRef.current.focus();
                    shareInputRef.current.select();
                    shareInputRef.current.setSelectionRange(0, targetUrl.length);
                    copied = document.execCommand('copy');
                  } catch {
                    copied = false;
                  }
                }

                setLinkCopied(copied ? 'copied' : 'manual');
                window.setTimeout(() => setLinkCopied(null), 3500);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-emerald-700/30 dark:border-amber-300/30 text-emerald-900 dark:text-amber-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Copy className="w-4 h-4 shrink-0" />
              <span>
                {linkCopied === 'copied'
                  ? lang === 'bn'
                    ? 'অ্যাপ লিংক কপি হয়েছে ✓'
                    : 'App Link Copied ✓'
                  : linkCopied === 'manual'
                  ? lang === 'bn'
                    ? 'উপরের বক্স থেকে কপি করুন'
                    : 'Copy from box above'
                  : lang === 'bn'
                  ? 'অ্যাপ লিংক কপি করুন'
                  : 'Copy App Link'}
              </span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `${
                  lang === 'bn'
                    ? 'তাদাব্বুরুল কুরআন — কুরআন, হিফজ ও দৈনন্দিন ইবাদত সঙ্গী অ্যাপ:'
                    : 'Tadabburul Quran — Quran, Hifz & Daily Worship Companion:'
                } ${customShareUrl.trim()}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-xl border border-emerald-700/30 dark:border-amber-300/30 text-emerald-900 dark:text-amber-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপে শেয়ার' : 'Share on WhatsApp'}</span>
            </a>

            <PWAInstallButton lang={lang} />
          </div>
        </div>
      </section>

      {onRequestExit && (
        <section className="rounded-3xl bg-white dark:bg-[#0D1E18] border border-rose-500/20 p-5 flex items-center justify-between gap-4 shadow-sm">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'অ্যাপ থেকে নিরাপদে বের হোন' : 'Exit Application'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {lang === 'bn'
                ? 'ক্লিক করলে সব অডিও ও স্ক্রিন অ্যাওয়েক বন্ধ করে সরাসরি অ্যাপ বন্ধ হবে।'
                : 'Stops audio and screen wake lock and exits immediately.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestExit}
            className="min-h-[44px] px-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-xs font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'বের হোন' : 'Exit'}</span>
          </button>
        </section>
      )}
    </div>
  );
};
