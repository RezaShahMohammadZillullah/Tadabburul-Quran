import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, BookOpen, Calendar, ChevronRight, Clock3, Compass, LocateFixed, MapPin, Search, Sparkles, X } from 'lucide-react';
import { PRESET_CITIES } from '../data/cities';
import { getDailyAyahForDate } from '../data/dailyAyahs';
import { TRANSLATIONS } from '../i18n/translations';
import {
  DailyAyahItem,
  DailyNotificationConfig,
  LanguageCode,
  LocationInfo,
  PrayerConfig,
  PrayerMilestone,
} from '../types/app';
import {
  calculatePrayerSchedule,
  getHijriAndGregorianDates,
  syncHijriCalendarOnline,
  toLocalizedDigits,
} from '../utils/astronomy';
import { VartexIslamicLogo } from './VartexIslamicLogo';
import { QiblaCompass } from './QiblaCompass';
import sanctuaryHeroBanner from '../assets/images/sanctuary_hero_banner_1795241307868.jpg';

interface PrayerDashboardProps {
  lang: LanguageCode;
  location: LocationInfo;
  onChangeLocation: (loc: LocationInfo) => void;
  prayerConfig: PrayerConfig;
  onOpenSettings: () => void;
  dailyNotifConfig: DailyNotificationConfig;
  onEnableDailyNotif: () => Promise<boolean>;
  onSendTestDailyNotif: (ayah: DailyAyahItem) => Promise<boolean>;
  onOpenDailyAyah: (ayah: DailyAyahItem, openTafsir?: boolean) => void;
  onOpenQuranLocation: (chapterId: number, verseNumber?: number | null) => void;
}

const ONBOARDING_KEY = 'noor_vartex_onboarding_dismissed';

export const PrayerDashboard: React.FC<PrayerDashboardProps> = ({
  lang,
  location,
  onChangeLocation,
  prayerConfig,
  onOpenSettings,
  dailyNotifConfig,
  onEnableDailyNotif,
  onSendTestDailyNotif,
  onOpenDailyAyah,
  onOpenQuranLocation,
}) => {
  const t = TRANSLATIONS[lang];
  const tp = t.prayers;

  const [now, setNow] = useState<Date>(() => new Date());
  const [activePrayerPanel, setActivePrayerPanel] = useState<'prayer' | 'qibla'>('prayer');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const isFriday = useMemo(() => {
    try {
      return (
        new Intl.DateTimeFormat('en-US', {
          timeZone: location.timezone,
          weekday: 'short',
        }).format(now) === 'Fri'
      );
    } catch {
      return now.getDay() === 5;
    }
  }, [now, location.timezone]);

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDING_KEY, '1');
    } catch {
      // ignore
    }
  };

  const dailyAyah = useMemo(
    () => getDailyAyahForDate(now, location.timezone),
    [now, location.timezone]
  );

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const schedule = useMemo(
    () =>
      calculatePrayerSchedule(
        location.latitude,
        location.longitude,
        location.timezone,
        now,
        prayerConfig.madhab,
        prayerConfig.method,
        lang,
        prayerConfig.sehriMarginMinutes
      ),
    [location, now, prayerConfig, lang]
  );

  const [hijriSyncRev, setHijriSyncRev] = useState(0);

  useEffect(() => {
    if (prayerConfig.hijriAutoSync === false) return;
    let active = true;
    syncHijriCalendarOnline(location.timezone).then((updated) => {
      if (active && updated) {
        setHijriSyncRev((r) => r + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [location.timezone, prayerConfig.hijriAutoSync]);

  const calendar = useMemo(
    () =>
      getHijriAndGregorianDates(
        now,
        location.timezone,
        prayerConfig.hijriOffset,
        lang,
        prayerConfig.hijriAutoSync !== false
      ),
    [now, location.timezone, prayerConfig.hijriOffset, prayerConfig.hijriAutoSync, lang, hijriSyncRev]
  );

  const handleDetectGPS = () => {
    if (!('geolocation' in navigator)) {
      setGpsError(tp.gpsError);
      return;
    }
    setLocating(true);
    setGpsError(null);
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
        setLocating(false);
      },
      () => {
        setGpsError(tp.gpsError);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) return PRESET_CITIES;
    return PRESET_CITIES.filter(
      (c) =>
        c.nameEn.toLowerCase().includes(q) ||
        c.nameBn.toLowerCase().includes(q) ||
        c.countryEn.toLowerCase().includes(q) ||
        c.countryBn.toLowerCase().includes(q)
    );
  }, [cityQuery]);

  const getMilestoneNote = (id: PrayerMilestone['id']) => {
    if (id === 'sehri') return tp.sehriNote;
    if (id === 'ishraq') return tp.ishraqNote;
    if (id === 'zawal') return tp.zawalNote;
    return null;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10 space-y-5">
      {/* One-time Onboarding Welcome Tip */}
      {showOnboarding && (
        <section className="rounded-2xl bg-emerald-50/90 dark:bg-[#0D211B] border border-emerald-700/20 dark:border-amber-400/25 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <Sparkles className="w-5 h-5 text-emerald-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-bold text-emerald-950 dark:text-amber-200">
                {tp.onboardingTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {tp.onboardingDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismissOnboarding}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-emerald-950 text-xs font-bold shrink-0 cursor-pointer self-end sm:self-center"
          >
            {tp.onboardingDismiss}
          </button>
        </section>
      )}

      {/* Prayer time and Qibla are selectable panels; show only the active detail. */}
      <section className="space-y-4">
        <div className="flex items-center justify-start gap-2" role="tablist" aria-label={lang === 'bn' ? 'নামাজ ও কিবলা' : 'Prayer and Qibla'}>
          <button
            type="button"
            role="tab"
            aria-selected={activePrayerPanel === 'prayer'}
            onClick={() => setActivePrayerPanel('prayer')}
            className={`min-h-[38px] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${activePrayerPanel === 'prayer' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-slate-100 dark:bg-[#07110E] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'}`}
          >
            <Clock3 className="w-4 h-4 shrink-0" />
            {lang === 'bn' ? 'নামাজের সময়' : 'Prayer Time'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activePrayerPanel === 'qibla'}
            onClick={() => setActivePrayerPanel('qibla')}
            className={`min-h-[38px] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${activePrayerPanel === 'qibla' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-slate-100 dark:bg-[#07110E] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'}`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            {lang === 'bn' ? 'কিবলা কম্পাস' : 'Qibla Compass'}
          </button>
        </div>

        {/* Sanctuary Hero Card */}
          <section className="relative overflow-hidden rounded-3xl border border-emerald-950/10 dark:border-emerald-200/10 bg-emerald-950 text-white shadow-sm">
            {!heroImgFailed ? (
              <img
                src={sanctuaryHeroBanner}
                alt="Masjid al-Haram and Vartex Engineering architectural fusion"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-56 sm:h-64 object-cover"
              />
            ) : (
              <div className="w-full h-56 sm:h-64 bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#04140E]/95 via-[#04140E]/55 to-[#04140E]/20" />

            <div className="absolute inset-0 p-5 sm:p-6 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <VartexIslamicLogo size={54} variant="emblem" className="drop-shadow-md" />
                  <div className="min-w-0">
                    <p className="text-xs text-amber-200/95 font-semibold truncate">
                      {t.brandName} · {t.brandByline}
                    </p>
                    <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white text-balance leading-snug">
                      {tp.heroTitle}
                    </h1>
                    <p className="text-[11px] text-emerald-100/85 truncate mt-0.5">
                      {t.tagline}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm sm:text-base font-semibold tabular-nums text-amber-300">
                    {calendar.localClock}
                  </div>
                  <div className="text-[11px] text-emerald-100/80">
                    {location.timezone}
                  </div>
                </div>
              </div>

              {/* Next Prayer Countdown */}
              <div className="pt-4 border-t border-white/15 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-emerald-200/90">
                    {tp.nextPrayer} · {schedule.nextMilestone.formattedTime}
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                    {tp.milestones[schedule.nextMilestone.id]}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-emerald-200/80">{tp.timeRemaining}</p>
                  <p className="text-2xl sm:text-3xl font-bold tabular-nums text-amber-300 tracking-tight">
                    {schedule.countdownText}
                  </p>
                </div>
              </div>
            </div>
          </section>

        {activePrayerPanel === 'prayer' ? (
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 overflow-hidden" role="tabpanel">
            <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {tp.dailySchedule}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {prayerConfig.madhab === 'hanafi' ? tp.hanafiLabel : tp.standardLabel} · {prayerConfig.method}
                </p>
              </div>
            </div>
            <div className="divide-y divide-emerald-950/10 dark:divide-emerald-100/10">
              {schedule.milestones.map((item) => {
                const isNext = schedule.nextMilestone.id === item.id;
                const isCurrent = schedule.currentWindowId === item.id;
                const note = getMilestoneNote(item.id);
                return (
                  <div
                    key={item.id}
                    className={`px-5 py-3.5 flex items-center justify-between gap-4 transition-colors ${isNext ? 'bg-emerald-50/90 dark:bg-emerald-900/30' : isCurrent ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm sm:text-base font-semibold ${isNext ? 'text-emerald-900 dark:text-emerald-200' : 'text-slate-900 dark:text-slate-100'}`}>
                          {tp.milestones[item.id]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.isFard ? tp.fardTag : tp.sunTag}{note ? ` · ${note}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`text-base sm:text-lg font-bold tabular-nums ${isNext ? 'text-emerald-800 dark:text-amber-300' : 'text-slate-800 dark:text-slate-200'}`}>
                        {item.formattedTime}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 shadow-sm" role="tabpanel">
            <h2 className="text-base font-bold text-emerald-950 dark:text-amber-200 mb-3">
              {lang === 'bn' ? 'কিবলা দিকনির্দেশনা' : 'Qibla Direction'}
            </h2>
            <QiblaCompass lang={lang} location={location} onChangeLocation={onChangeLocation} />
          </section>
        )}
      </section>

      <div className="space-y-6">
        {/* Left Column: Hero Sanctuary Banner, Countdown & Dual Hijri/Gregorian Calendar */}
        <div className="space-y-5">


          {/* Dual Hijri & Gregorian Calendar Card */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
                <Calendar className="w-4 h-4 shrink-0" />
                <span className="text-xs font-semibold tracking-wide">
                  {calendar.weekday}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline min-h-[44px] px-1 flex items-center gap-1 cursor-pointer"
              >
                <span>
                  {prayerConfig.madhab === 'hanafi'
                    ? tp.hanafiLabel
                    : tp.standardLabel}
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tp.hijriDate}
                </p>
                <p className="notranslate text-base sm:text-lg font-bold text-emerald-950 dark:text-amber-200 mt-1">
                  {calendar.hijriFull}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tp.gregorianDate}
                </p>
                <p className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 mt-1">
                  {calendar.gregorianFull}
                </p>
              </div>
            </div>

            {/* Location & Quick Switch */}
            <div className="pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {lang === 'bn' ? location.nameBn : location.nameEn}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      {lang === 'bn' ? location.countryBn : location.countryEn} ·{' '}
                      {toLocalizedDigits(location.latitude.toFixed(2), lang)}°,{' '}
                      {toLocalizedDigits(location.longitude.toFixed(2), lang)}°
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDetectGPS}
                  disabled={locating}
                  className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LocateFixed className="w-3.5 h-3.5 shrink-0" />
                  <span>{locating ? tp.detecting : tp.detectGPS}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCityPicker(true)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs font-medium transition-colors cursor-pointer"
                >
                  {tp.changeCity}
                </button>
              </div>
              {gpsError && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {gpsError}
                </p>
              )}
            </div>
          </section>

          {/* Daily Ayah Reflection (Meaning Only) & Home-Screen/Desktop Notification Card */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
                <BookOpen className="w-4 h-4 shrink-0" />
                <h2 className="text-xs sm:text-sm font-bold">{tp.dailyAyahTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenDailyAyah(dailyAyah, false)}
                title={
                  lang === 'bn'
                    ? 'কুরআনে সরাসরি এই আয়াতে যান'
                    : 'Open this Ayah in Quran Reader'
                }
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-amber-200 underline decoration-emerald-600/40 underline-offset-4 tabular-nums cursor-pointer transition-colors"
              >
                {lang === 'bn'
                  ? `সূরা ${dailyAyah.surahNameBn} · ${toLocalizedDigits(dailyAyah.verseKey, lang)}`
                  : `${dailyAyah.surahNameEn} · ${dailyAyah.verseKey}`}
              </button>
            </div>

            <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
              “{lang === 'bn' ? dailyAyah.meaningBn : dailyAyah.meaningEn}”
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenDailyAyah(dailyAyah, true)}
                className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{tp.dailyAyahReadTafsir}</span>
              </button>

              {!dailyNotifConfig.enabled ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onEnableDailyNotif();
                    if (ok) {
                      const sent = await onSendTestDailyNotif(dailyAyah);
                      setNotifFeedback(sent ? tp.dailyNotifSentToast : null);
                    } else {
                      setNotifFeedback(tp.dailyNotifDeniedToast);
                    }
                    window.setTimeout(() => setNotifFeedback(null), 4000);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl border border-emerald-700/25 dark:border-amber-400/25 text-emerald-800 dark:text-amber-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span>{tp.dailyNotifEnable}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const sent = await onSendTestDailyNotif(dailyAyah);
                    setNotifFeedback(
                      sent ? tp.dailyNotifSentToast : tp.dailyNotifDeniedToast
                    );
                    window.setTimeout(() => setNotifFeedback(null), 4000);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-amber-300" />
                  <span>{tp.dailyNotifTest}</span>
                </button>
              )}
            </div>

            {notifFeedback && (
              <p className="text-xs text-emerald-700 dark:text-amber-300 font-medium">
                {notifFeedback}
              </p>
            )}
          </section>

          {/* Quick Sunnah Recitations (Al-Kahf, Ayat al-Kursi, 4 Quls) */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3.5">
            <div>
              <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
                <BookOpen className="w-4 h-4 shrink-0" />
                <h2 className="text-xs sm:text-sm font-bold">{tp.quickSunnahTitle}</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tp.quickSunnahSubtitle}
              </p>
            </div>

            <div className="space-y-2.5">
              {/* Surah Al-Kahf (highlighted on Friday) */}
              <button
                type="button"
                onClick={() => onOpenQuranLocation(18, 1)}
                className={`w-full min-h-[54px] p-3.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  isFriday
                    ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-500/45 hover:border-amber-500'
                    : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40'
                }`}
              >
                <div className="min-w-0">
                  {isFriday && (
                    <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 mb-0.5">
                      {tp.fridaySunnahBadge}
                    </p>
                  )}
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tp.quickKahf}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tp.quickKahfDesc}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
              </button>

              {/* Ayat al-Kursi (2:255) */}
              <button
                type="button"
                onClick={() => onOpenQuranLocation(2, 255)}
                className="w-full min-h-[54px] p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tp.quickKursi}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tp.quickKursiDesc}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
              </button>

              {/* Last 2 Ayahs of Surah Al-Baqarah (2:285-286) */}
              <button
                type="button"
                onClick={() => onOpenQuranLocation(2, 285)}
                className="w-full min-h-[54px] p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tp.quickBaqarahLastTwo}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tp.quickBaqarahLastTwoDesc}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
              </button>

              {/* Surah Al-Mulk (67:1) */}
              <button
                type="button"
                onClick={() => onOpenQuranLocation(67, 1)}
                className="w-full min-h-[54px] p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tp.quickMulk}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tp.quickMulkDesc}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
              </button>

              {/* 4 Quls Quick Strip */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 space-y-2">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {tp.quickQuls}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tp.quickQulsDesc}
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {[
                    { id: 109, bn: 'কাফিরুন', en: 'Al-Kafirun' },
                    { id: 112, bn: 'ইখলাস', en: 'Al-Ikhlas' },
                    { id: 113, bn: 'ফালাক', en: 'Al-Falaq' },
                    { id: 114, bn: 'নাস', en: 'An-Nas' },
                  ].map((qul) => (
                    <button
                      key={qul.id}
                      type="button"
                      onClick={() => onOpenQuranLocation(qul.id, 1)}
                      className="min-h-[40px] px-2.5 rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 hover:border-emerald-600/45 text-xs font-semibold text-emerald-900 dark:text-amber-200 transition-colors cursor-pointer tabular-nums truncate"
                    >
                      {toLocalizedDigits(qul.id, lang)}. {lang === 'bn' ? qul.bn : qul.en}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>

      </div>

      {/* City Selection Modal */}
      {showCityPicker && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[82vh] flex flex-col shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {tp.changeCity}
              </h3>
              <button
                type="button"
                onClick={() => setShowCityPicker(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
                aria-label={t.pwa.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-emerald-950/10 dark:border-emerald-100/10">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder={lang === 'bn' ? 'শহর বা দেশ খুঁজুন...' : 'Search city or country...'}
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-[#07110E] text-sm text-slate-900 dark:text-slate-100 border border-transparent focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-y-auto divide-y divide-emerald-950/10 dark:divide-emerald-100/10">
              {filteredCities.map((city) => {
                const selected = location.id === city.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => {
                      onChangeLocation(city);
                      setShowCityPicker(false);
                      setCityQuery('');
                    }}
                    className={`w-full min-h-[56px] px-5 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-emerald-50 dark:bg-emerald-900/35'
                        : 'hover:bg-slate-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? city.nameBn : city.nameEn}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? city.countryBn : city.countryEn} · {city.timezone}
                      </p>
                    </div>
                    <span className="text-xs text-emerald-700 dark:text-amber-300 font-medium">
                      {selected ? (lang === 'bn' ? 'নির্বাচিত' : 'Active') : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
