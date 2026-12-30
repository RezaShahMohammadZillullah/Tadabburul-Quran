import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { DownloadCenterModal } from './components/DownloadCenterModal';
import { DuaView } from './components/DuaView';
import { EnterpriseAcademyModal } from './components/EnterpriseAcademyModal';
import { HifzulQuranView } from './components/HifzulQuranView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrayerDashboard } from './components/PrayerDashboard';
import { QaidaView } from './components/QaidaView';
import { QuranReader } from './components/QuranReader';
import { SettingsView } from './components/SettingsView';
import { SharedAyahCardModal } from './components/SharedAyahCardModal';
import { TopBar } from './components/TopBar';
import { VoiceAccessibilityBar } from './components/VoiceAccessibilityBar';
import { subscribeVoiceCommand } from './voiceAppBridge';
import { parseSharedCardParams, SharedAyahCardRequest } from './utils/ayahCard';
import { PRESET_CITIES } from './data/cities';
import { DAILY_AZKAR } from './data/dailyAzkar';
import {
  getDailyAyahForDate,
  getLocalDateStamp,
} from './data/dailyAyahs';
import {
  getNotificationPermission,
  requestDailyNotificationPermission,
  sendDailyAyahNotification,
  sendHifzReminderNotification,
  sendPrayerAlertNotification,
  syncDailyConfigToServiceWorker,
} from './services/dailyNotifications';
import { TRANSLATIONS } from './i18n/translations';
import { cancelNativePrayerSchedule, isNativePrayerAudioAvailable, syncNativePrayerSchedule } from './services/nativePrayerAudio';
import { useScreenWakeLock } from './hooks/useScreenWakeLock';
import { calculatePrayerSchedule } from './utils/astronomy';
import { getPwaWaqtCandidates, pwaWaqtAudioScheduler } from './services/pwaWaqtAudio';

const IS_ENTERPRISE_EDITION = import.meta.env.MODE === 'enterprise' || (typeof window !== 'undefined' && window.location.hostname.toLowerCase() === 'academy.vartexengg.com');
const IS_STAGING_DEPLOYMENT = import.meta.env.VITE_STAGING_DEPLOYMENT === 'true' || (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/academy-update');
import {
  BookmarkItem,
  DailyAyahItem,
  DailyNotificationConfig,
  HifzState,
  LanguageCode,
  LocationInfo,
  NavTab,
  NavigationPoint,
  PrayerConfig,
  PrayerNotificationConfig,
  QuranPrefs,
  QuranTypography,
  ThemeMode,
} from './types/app';

const STORAGE_KEYS = {
  lang: 'noor_vartex_lang',
  theme: 'noor_vartex_theme',
  location: 'noor_vartex_location',
  prayerConfig: 'noor_vartex_prayer_cfg',
  typography: 'noor_vartex_typography',
  quranPrefs: 'noor_vartex_quran_prefs',
  bookmarks: 'noor_vartex_bookmarks',
  dailyNotif: 'noor_vartex_daily_notif',
  prayerNotif: 'noor_vartex_prayer_notif',
  hifz: 'noor_vartex_hifz_state',
  voiceAssistant: 'noor_vartex_voice_assistant_enabled_v1',
};

function readStored<T>(key: string, fallback: T): T {
  try {
    let raw = localStorage.getItem(key);
    if (!raw && key.startsWith('noor_vartex_')) {
      const legacyKey = key.replace('noor_vartex_', 'noor_vertex_');
      const legacyVal = localStorage.getItem(legacyKey);
      if (legacyVal) {
        localStorage.setItem(key, legacyVal);
        localStorage.removeItem(legacyKey);
        raw = legacyVal;
      }
    }
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [navState, setNavState] = useState<NavigationPoint>({
    tab: 'prayers',
    chapterId: null,
    verseNumber: null,
  });
  const [historyStack, setHistoryStack] = useState<NavigationPoint[]>([]);
  const [assignedQaidaLessonNumber, setAssignedQaidaLessonNumber] = useState<number | undefined>(undefined);
  const [assignedQaidaCurriculum, setAssignedQaidaCurriculum] = useState<'nadia' | 'noorani' | 'adult20' | undefined>(undefined);

  const [lang, setLang] = useState<LanguageCode>(() =>
    readStored<LanguageCode>(STORAGE_KEYS.lang, 'bn')
  );
  const [theme, setTheme] = useState<ThemeMode>(() =>
    readStored<ThemeMode>(STORAGE_KEYS.theme, 'light')
  );
  const [location, setLocation] = useState<LocationInfo>(() =>
    readStored<LocationInfo>(STORAGE_KEYS.location, PRESET_CITIES[0])
  );
  const [prayerConfig, setPrayerConfig] = useState<PrayerConfig>(() => {
    const stored = readStored<PrayerConfig>(STORAGE_KEYS.prayerConfig, {
      madhab: 'hanafi',
      method: 'Karachi',
      hijriOffset: 0,
      hijriAutoSync: true,
      sehriMarginMinutes: 10,
    });
    const safeOffset = Math.max(-3, Math.min(3, Math.trunc(Number(stored?.hijriOffset) || 0)));
    return {
      ...stored,
      hijriOffset: safeOffset,
      hijriAutoSync:
        typeof stored?.hijriAutoSync === 'boolean'
          ? stored.hijriAutoSync
          : safeOffset === 0,
    };
  });
  const [typography, setTypography] = useState<QuranTypography>(() =>
    readStored<QuranTypography>(STORAGE_KEYS.typography, {
      arabicSize: 32,
      translitSize: 15,
      translationSize: 16,
    })
  );
  const [quranPrefs, setQuranPrefs] = useState<QuranPrefs>(() =>
    readStored<QuranPrefs>(STORAGE_KEYS.quranPrefs, {
      reciterId: 3,
      enTranslationId: 20,
      bnTranslationId: 161,
      enTafsirSlug: 'en-tafisr-ibn-kathir',
      bnTafsirSlug: 'tafisr-fathul-majid-bn',
      lastRead: { chapterId: 1, verseNumber: 1 },
      showArabic: true,
      showPronunciation: true,
      showMeaning: true,
      showTajweedColors: true,
      useWaqfPronunciation: true,
      arabicScript: 'uthmani',
      keepScreenAwake: true,
    })
  );
  const [isAppExited, setIsAppExited] = useState(false);
  useScreenWakeLock(!isAppExited);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readStored<BookmarkItem[]>(STORAGE_KEYS.bookmarks, [])
  );
  const [dailyNotifConfig, setDailyNotifConfig] = useState<DailyNotificationConfig>(() =>
    readStored<DailyNotificationConfig>(STORAGE_KEYS.dailyNotif, {
      enabled: false,
      hour: 8,
      minute: 0,
      lastSentDate: null,
      lastSentVerseKey: null,
    })
  );
  const [prayerNotifConfig, setPrayerNotifConfig] = useState<PrayerNotificationConfig>(() =>
    readStored<PrayerNotificationConfig>(STORAGE_KEYS.prayerNotif, {
      enabled: false,
      fardPrayers: true,
      sehriAlert: true,
      minutesBefore: 5,
      audioEnabled: false,
      lastNotifiedKeys: {},
    })
  );
  const [autoOpenTafsirKey, setAutoOpenTafsirKey] = useState<string | null>(null);
  const [hifzState, setHifzState] = useState<HifzState>(() =>
    readStored<HifzState>(STORAGE_KEYS.hifz, {
      streakCount: 0,
      longestStreak: 0,
      lastPracticeDate: null,
      activityDates: [],
      memorizedByChapter: {},
      reminderEnabled: false,
      reminderHour: 20,
      reminderMinute: 0,
      lastReminderDate: null,
      recentScores: [],
      dailyAyahGoal: 10,
      dailyPracticeLog: {},
    })
  );
  const [voiceAssistantEnabled, setVoiceAssistantEnabled] = useState<boolean>(() =>
    readStored<boolean>(STORAGE_KEYS.voiceAssistant, false)
  );

  const historyStackRef = useRef<NavigationPoint[]>([]);
  const exitingRef = useRef(false);
  const appHistoryDepthRef = useRef(0);
  const [sharedCardRequest, setSharedCardRequest] = useState<SharedAyahCardRequest | null>(() =>
    typeof window !== 'undefined' ? parseSharedCardParams(window.location.search) : null
  );
  const [academyReturnCode, setAcademyReturnCode] = useState<string>(() => typeof window !== 'undefined' ? ((new URLSearchParams(window.location.search).get('academy') || sessionStorage.getItem('tadabbur_academy_return_code') || '').trim().toUpperCase()) : '');
  const [showAcademyModal, setShowAcademyModal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const academyCode = (params.get('academy') || '').trim();
    if (IS_STAGING_DEPLOYMENT) return true;
    // The public Academy hostname is the original 35-student demo by default.
    // Supplying ?academy=CODE switches to the isolated, server-backed tenant portal.
    return (
      IS_ENTERPRISE_EDITION ||
      /^[A-Z0-9-]{3,40}$/i.test(academyCode) ||
      params.get('demo') === 'hifz' ||
      params.get('edition') === 'enterprise' ||
      window.location.hash === '#hifz-demo'
    );
  });

  const handleOpenAcademyPortal = useCallback((academyCode: string) => {
    const normalized = academyCode.trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,40}$/.test(normalized)) return;
    const url = new URL(window.location.href);
    url.searchParams.set('academy', normalized);
    setAcademyReturnCode(normalized);
    sessionStorage.setItem('tadabbur_academy_return_code', normalized);
    sessionStorage.setItem('tadabbur_academy_portal_hidden', '0');
    window.history.pushState({ academyPortal: true }, '', url.pathname + url.search + url.hash);
    setShowAcademyModal(true);
  }, []);

  useEffect(() => {
    const onAcademyAuthenticated = (event: Event) => {
      const detail = (event as CustomEvent<{ academyCode?: string }>).detail;
      let storedCode = '';
      try { storedCode = sessionStorage.getItem('tadabbur_academy_return_code') || ''; } catch { /* storage may be unavailable */ }
      const code = String(detail?.academyCode || storedCode || '').trim().toUpperCase();
      if (/^[A-Z0-9-]{3,40}$/.test(code)) {
        try { sessionStorage.setItem('tadabbur_academy_return_code', code); } catch { /* storage may be unavailable */ }
        setAcademyReturnCode(code);
      }
    };
    window.addEventListener('tadabbur-academy-authenticated', onAcademyAuthenticated);
    return () => window.removeEventListener('tadabbur-academy-authenticated', onAcademyAuthenticated);
  }, []);

  const handleReturnToAcademyPortal = useCallback(() => {
    // The Academy panel is kept mounted while the Main App is open.
    // Re-show that same authenticated panel; do not start a new login/portal flow.
    const storedCode = (() => {
      try { return sessionStorage.getItem('tadabbur_academy_return_code') || ''; } catch { return ''; }
    })();
    const code = (academyReturnCode || storedCode || new URLSearchParams(window.location.search).get('academy') || '').trim().toUpperCase();
    if (/^[A-Z0-9-]{3,40}$/.test(code)) {
      setAcademyReturnCode(code);
      try {
        sessionStorage.setItem('tadabbur_academy_return_code', code);
        sessionStorage.setItem('tadabbur_academy_portal_hidden', '0');
      } catch { /* storage may be unavailable */ }
      const url = new URL(window.location.href);
      url.searchParams.set('academy', code);
      window.history.replaceState({ academyPortal: true, restored: true }, '', url.pathname + url.search + url.hash);
    }
    setShowAcademyModal(true);
  }, [academyReturnCode]);

  const handleCloseAcademyPortal = useCallback(() => {
    // Preserve the authenticated tenant code before hiding the portal.
    // The return-to-portal control must remain available from the Main App.
    if (typeof window === 'undefined') return;
    let storedCode = '';
    try { storedCode = sessionStorage.getItem('tadabbur_academy_return_code') || ''; } catch { /* storage may be unavailable */ }
    const code = (academyReturnCode || storedCode || new URLSearchParams(window.location.search).get('academy') || '').trim().toUpperCase();
    if (/^[A-Z0-9-]{3,40}$/.test(code)) {
      setAcademyReturnCode(code);
      try { sessionStorage.setItem('tadabbur_academy_return_code', code); } catch { /* storage may be unavailable */ }
    }
    setShowAcademyModal(false);
    try { sessionStorage.setItem('tadabbur_academy_portal_hidden', '1'); } catch { /* storage may be unavailable */ }
    const url = new URL(window.location.href);
    url.searchParams.delete('academy');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }, [academyReturnCode]);
  const [showDownloadCenter, setShowDownloadCenter] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return (
      window.location.pathname.replace(/\/+$/, '') === '/downloads' ||
      params.get('downloads') === '1'
    );
  });

  useEffect(() => {
    historyStackRef.current = historyStack;
  }, [historyStack]);

  // Navigate to a new point while pushing previous point onto historyStack
  const navigateTo = useCallback((next: NavigationPoint) => {
    setNavState((prev) => {
      if (
        prev.tab === next.tab &&
        prev.chapterId === next.chapterId &&
        prev.verseNumber === next.verseNumber
      ) {
        return prev;
      }
      // Capture last-read verse if leaving an active chapter without explicit verseNumber
      const snapshot: NavigationPoint = {
        ...prev,
        verseNumber:
          prev.tab === 'quran' && prev.chapterId !== null && prev.verseNumber === null
            ? quranPrefs.lastRead.chapterId === prev.chapterId
              ? quranPrefs.lastRead.verseNumber
              : null
            : prev.verseNumber,
      };
      setHistoryStack((stack) => {
        const updated = [...stack.slice(-29), snapshot];
        historyStackRef.current = updated;
        return updated;
      });
      try {
        window.history.pushState({ noorNav: true }, '');
        appHistoryDepthRef.current += 1;
      } catch {
        // ignore
      }
      return next;
    });
  }, [quranPrefs.lastRead.chapterId, quranPrefs.lastRead.verseNumber]);

  useEffect(() => {
    const openAssignedQaidaLesson = (event: Event) => {
      const detail = (event as CustomEvent<{ lessonNumber?: number; curriculum?: 'nadia' | 'noorani' | 'adult20' }>).detail;
      const lessonNumber = Number(detail?.lessonNumber);
      if (!Number.isInteger(lessonNumber) || lessonNumber < 1 || lessonNumber > 1000) return;
      setAssignedQaidaLessonNumber(lessonNumber);
      setAssignedQaidaCurriculum(detail?.curriculum === 'nadia' || detail?.curriculum === 'adult20' ? detail.curriculum : 'noorani');
      // The learner is inside the Academy overlay. Hide it before switching to the Main App Qaida tab.
      handleCloseAcademyPortal();
      navigateTo({ tab: 'qaida', chapterId: null, verseNumber: null });
    };
    window.addEventListener('tadabbur-open-qaida-lesson', openAssignedQaidaLesson);
    return () => window.removeEventListener('tadabbur-open-qaida-lesson', openAssignedQaidaLesson);
  }, [navigateTo, handleCloseAcademyPortal]);

  const goBack = useCallback(() => {
    setHistoryStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      const nextStack = stack.slice(0, -1);
      historyStackRef.current = nextStack;
      setNavState(previous);
      return nextStack;
    });
  }, []);

  // Handle browser/hardware Back button cleanly without trapping or confirmation modals
  useEffect(() => {
    const onPopState = () => {
      if (appHistoryDepthRef.current > 0) {
        appHistoryDepthRef.current -= 1;
      }
      if (exitingRef.current) return;

      if (historyStackRef.current.length > 0) {
        const stack = historyStackRef.current;
        const previous = stack[stack.length - 1];
        const nextStack = stack.slice(0, -1);
        historyStackRef.current = nextStack;
        setHistoryStack(nextStack);
        setNavState(previous);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const handleDirectExit = useCallback(() => {
    exitingRef.current = true;
    setIsAppExited(true);

    // Stop all active audio, speech & Wake Lock immediately
    try {
      document.querySelectorAll('audio').forEach((el) => {
        el.pause();
        el.currentTime = 0;
      });
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      window.dispatchEvent(new CustomEvent('tadabbur-app-exit'));
    } catch {
      // ignore
    }

    // 1. Attempt direct window close (works immediately in PWA / TWA / standalone / script-opened tabs)
    if (window.self === window.top) {
      try {
        window.close();
      } catch {
        // ignore
      }
    }

    // 2. Step past app-pushed history entries if user navigated inside the app
    try {
      const depth = appHistoryDepthRef.current;
      if (depth > 0 && window.history.length > depth) {
        window.history.go(-depth);
      }
    } catch {
      // ignore
    }

    // 3. Fallback when browser tab policy blocks window.close(): close to blank directly (no portal redirect)
    window.setTimeout(() => {
      try {
        window.close();
      } catch {
        // ignore
      }
      if (window.self === window.top) {
        try {
          window.location.replace('about:blank');
        } catch {
          // ignore
        }
      }
    }, 120);
  }, []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEYS.lang, JSON.stringify(lang));
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.location, JSON.stringify(location));
    } catch {
      // ignore
    }
  }, [location]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.prayerConfig, JSON.stringify(prayerConfig));
    } catch {
      // ignore
    }
  }, [prayerConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.typography, JSON.stringify(typography));
    } catch {
      // ignore
    }
  }, [typography]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.quranPrefs, JSON.stringify(quranPrefs));
    } catch {
      // ignore
    }
  }, [quranPrefs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks));
    } catch {
      // ignore
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.dailyNotif, JSON.stringify(dailyNotifConfig));
    } catch {
      // ignore
    }
    syncDailyConfigToServiceWorker(dailyNotifConfig, lang);
  }, [dailyNotifConfig, lang]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.hifz, JSON.stringify(hifzState));
    } catch {
      // ignore
    }
  }, [hifzState]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.prayerNotif, JSON.stringify(prayerNotifConfig));
    } catch {
      // ignore
    }
  }, [prayerNotifConfig]);

  // Browser/PWA Waqt audio is foreground-only; it is never advertised as background playback.
  useEffect(() => {
    if (isNativePrayerAudioAvailable() || !prayerNotifConfig.audioEnabled) {
      pwaWaqtAudioScheduler.stop();
      return;
    }
    const sync = () => {
      const now = new Date();
      const events: Array<{ id: string; prayer: string; waqt: number; dateKey: string }> = [];
      for (let day = 0; day < 8; day += 1) {
        const targetDay = new Date(now.getTime() + day * 24 * 60 * 60 * 1000);
        const schedule = calculatePrayerSchedule(
          location.latitude, location.longitude, location.timezone, targetDay,
          prayerConfig.madhab, prayerConfig.method, lang, prayerConfig.sehriMarginMinutes
        );
        for (const milestone of schedule.milestones) {
          if (!milestone.isFard || milestone.time.getTime() <= Date.now()) continue;
          events.push({
            id: `${milestone.time.getTime()}_${milestone.id}`,
            prayer: milestone.id,
            waqt: milestone.time.getTime(),
            dateKey: getLocalDateStamp(targetDay, location.timezone),
          });
        }
      }
      void pwaWaqtAudioScheduler.sync(events, getPwaWaqtCandidates());
    };
    const stopWhenNotForeground = () => {
      if (document.visibilityState !== 'visible') pwaWaqtAudioScheduler.stop();
    };
    sync();
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    // Some mobile browsers do not reliably deliver visibilitychange when a tab
    // loses foreground status. Blur/pagehide provide additional stop signals.
    window.addEventListener('blur', pwaWaqtAudioScheduler.stop.bind(pwaWaqtAudioScheduler));
    window.addEventListener('pagehide', pwaWaqtAudioScheduler.stop.bind(pwaWaqtAudioScheduler));
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
      pwaWaqtAudioScheduler.stop();
    };
  }, [
    prayerNotifConfig.audioEnabled,
    location.latitude, location.longitude, location.timezone,
    prayerConfig.madhab, prayerConfig.method, prayerConfig.sehriMarginMinutes, lang,
  ]);

  // Native Android exact-alarm audio scheduler. Browser/PWA never claims background audio.
  useEffect(() => {
    if (!isNativePrayerAudioAvailable()) return;
    const sync = () => {
      if (!prayerNotifConfig.audioEnabled) {
        cancelNativePrayerSchedule();
        return;
      }
      const now = new Date();
      const events: Array<{ id: string; prayer: string; waqt: number; dateKey: string }> = [];
      for (let day = 0; day < 8; day += 1) {
        const targetDay = new Date(now.getTime() + day * 24 * 60 * 60 * 1000);
        const schedule = calculatePrayerSchedule(
          location.latitude, location.longitude, location.timezone, targetDay,
          prayerConfig.madhab, prayerConfig.method, lang, prayerConfig.sehriMarginMinutes
        );
        for (const milestone of schedule.milestones) {
          if (!milestone.isFard || milestone.time.getTime() <= Date.now()) continue;
          events.push({
            id: `${milestone.time.getTime()}_${milestone.id}`,
            prayer: milestone.id,
            waqt: milestone.time.getTime(),
            dateKey: getLocalDateStamp(targetDay, location.timezone),
          });
        }
      }
      syncNativePrayerSchedule({
        events,
        candidates: DAILY_AZKAR.map((item) => ({ id: item.id, segments: item.audioVerses })),
      });
    };
    sync();
    window.addEventListener('focus', sync);
    window.addEventListener('nativePrayerAudioResume', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('focus', sync);
      window.removeEventListener('nativePrayerAudioResume', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [
    prayerNotifConfig.audioEnabled,
    location.latitude, location.longitude, location.timezone,
    prayerConfig.madhab, prayerConfig.method, prayerConfig.sehriMarginMinutes, lang,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.voiceAssistant,
        JSON.stringify(voiceAssistantEnabled)
      );
    } catch {
      // ignore
    }
  }, [voiceAssistantEnabled]);

  const recordHifzPractice = useCallback(
    (ayahCount = 1) => {
      const today = getLocalDateStamp(new Date(), location.timezone);
      const [y, m, d] = today.split('-').map(Number);
      const ydt = new Date(Date.UTC(y, m - 1, d - 1));
      const yesterday = `${ydt.getUTCFullYear()}-${String(ydt.getUTCMonth() + 1).padStart(
        2,
        '0'
      )}-${String(ydt.getUTCDate()).padStart(2, '0')}`;

      setHifzState((prev) => {
        const nextStreak =
          prev.lastPracticeDate === today
            ? Math.max(1, prev.streakCount)
            : prev.lastPracticeDate === yesterday
            ? prev.streakCount + 1
            : 1;
        const nextDates = prev.activityDates.includes(today)
          ? prev.activityDates
          : [...prev.activityDates.slice(-59), today];
        const prevLog = prev.dailyPracticeLog || {};
        const nextTodayCount = (prevLog[today] || 0) + Math.max(1, ayahCount);
        const recentEntries = Object.entries({ ...prevLog, [today]: nextTodayCount }).slice(-30);
        return {
          ...prev,
          streakCount: nextStreak,
          longestStreak: Math.max(prev.longestStreak, nextStreak),
          lastPracticeDate: today,
          activityDates: nextDates,
          dailyPracticeLog: Object.fromEntries(recentEntries),
        };
      });
    },
    [location.timezone]
  );

  const openAyahAndTafsir = useCallback(
    (chapterId: number, verseNumber: number, openTafsir = true) => {
      const key = `${chapterId}:${verseNumber}`;
      setAutoOpenTafsirKey(openTafsir ? key : null);
      navigateTo({ tab: 'quran', chapterId, verseNumber });
    },
    [navigateTo]
  );

  // Handle cold launch from Daily Ayah, Hifz notification, or Shared Ayah Card link
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const dailyKey = params.get('dailyAyah');
      const openTafsir = params.get('openTafsir') === '1';
      const openTab = params.get('openTab');
      const sharedCard = params.get('sharedCard');
      if (sharedCard) {
        window.history.replaceState(
          window.history.state || { tadabburGuard: true },
          '',
          window.location.pathname
        );
      } else if (openTab === 'hifz') {
        navigateTo({ tab: 'hifz', chapterId: null, verseNumber: null });
        window.history.replaceState(
          window.history.state || { tadabburGuard: true },
          '',
          window.location.pathname
        );
      } else if (dailyKey) {
        const [chStr, vStr] = dailyKey.split(':');
        const chId = Number(chStr);
        const vNum = Number(vStr);
        if (chId >= 1 && chId <= 114 && vNum >= 1) {
          openAyahAndTafsir(chId, vNum, openTafsir);
        }
        window.history.replaceState(
          window.history.state || { tadabburGuard: true },
          '',
          window.location.pathname
        );
      }
    } catch {
      // ignore URL parsing issues
    }
  }, [openAyahAndTafsir, navigateTo]);

  // Listen to Service Worker notification clicks & desktop Notification clicks
  useEffect(() => {
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type === 'OPEN_HIFZ_TAB') {
        navigateTo({ tab: 'hifz', chapterId: null, verseNumber: null });
        return;
      }
      if (data?.type === 'OPEN_DAILY_AYAH') {
        const chId = Number(data.chapterId);
        const vNum = Number(data.verseNumber);
        if (chId >= 1 && chId <= 114 && vNum >= 1) {
          openAyahAndTafsir(chId, vNum, data.openTafsir !== false);
        }
      }
    };

    const onCustomOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ chapterId?: number; verseNumber?: number; openTafsir?: boolean }>).detail;
      if (detail?.chapterId && detail?.verseNumber) {
        openAyahAndTafsir(detail.chapterId, detail.verseNumber, detail.openTafsir !== false);
      }
    };

    const onOpenHifz = () => {
      navigateTo({ tab: 'hifz', chapterId: null, verseNumber: null });
    };

    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    window.addEventListener('noor-open-daily-ayah', onCustomOpen);
    window.addEventListener('noor-open-hifz-tab', onOpenHifz);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
      window.removeEventListener('noor-open-daily-ayah', onCustomOpen);
      window.removeEventListener('noor-open-hifz-tab', onOpenHifz);
    };
  }, [openAyahAndTafsir, navigateTo]);

  // Daily Ayah Notification Scheduler (fires once per day at/after scheduled time)
  useEffect(() => {
    if (!dailyNotifConfig.enabled) return;

    const checkAndNotify = async () => {
      if (getNotificationPermission() !== 'granted') return;
      const now = new Date();
      const todayStamp = getLocalDateStamp(now, location.timezone);
      if (dailyNotifConfig.lastSentDate === todayStamp) return;

      let localHour = now.getHours();
      let localMinute = now.getMinutes();
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: location.timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(now);
        localHour = Number(parts.find((p) => p.type === 'hour')?.value ?? localHour);
        localMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? localMinute);
      } catch {
        // use system local clock
      }

      const nowMinutes = localHour * 60 + localMinute;
      const scheduledMinutes = dailyNotifConfig.hour * 60 + dailyNotifConfig.minute;
      if (nowMinutes < scheduledMinutes) return;

      const ayah = getDailyAyahForDate(now, location.timezone);
      const res = await sendDailyAyahNotification(
        ayah,
        lang,
        quranPrefs.enTranslationId,
        quranPrefs.bnTranslationId
      );
      if (res.sent) {
        setDailyNotifConfig((prev) => ({
          ...prev,
          lastSentDate: todayStamp,
          lastSentVerseKey: ayah.verseKey,
        }));
      }
    };

    checkAndNotify();
    const interval = window.setInterval(checkAndNotify, 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkAndNotify();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    dailyNotifConfig.enabled,
    dailyNotifConfig.hour,
    dailyNotifConfig.minute,
    dailyNotifConfig.lastSentDate,
    location.timezone,
    lang,
    quranPrefs.enTranslationId,
    quranPrefs.bnTranslationId,
  ]);

  // Daily Hifzul Quran Reminder Scheduler
  useEffect(() => {
    if (!hifzState.reminderEnabled) return;

    const checkHifzReminder = async () => {
      if (getNotificationPermission() !== 'granted') return;
      const now = new Date();
      const todayStamp = getLocalDateStamp(now, location.timezone);
      if (hifzState.lastReminderDate === todayStamp) return;

      let localHour = now.getHours();
      let localMinute = now.getMinutes();
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: location.timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(now);
        localHour = Number(parts.find((p) => p.type === 'hour')?.value ?? localHour);
        localMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? localMinute);
      } catch {
        // use system clock
      }

      const nowMinutes = localHour * 60 + localMinute;
      const scheduledMinutes = hifzState.reminderHour * 60 + hifzState.reminderMinute;
      if (nowMinutes < scheduledMinutes) return;

      const res = await sendHifzReminderNotification(hifzState.streakCount, lang);
      if (res.sent) {
        setHifzState((prev) => ({
          ...prev,
          lastReminderDate: todayStamp,
        }));
      }
    };

    checkHifzReminder();
    const interval = window.setInterval(checkHifzReminder, 30_000);
    return () => window.clearInterval(interval);
  }, [
    hifzState.reminderEnabled,
    hifzState.reminderHour,
    hifzState.reminderMinute,
    hifzState.lastReminderDate,
    hifzState.streakCount,
    location.timezone,
    lang,
  ]);

  // Prayer & Sehri End Alert Scheduler
  useEffect(() => {
    if (!prayerNotifConfig.enabled) return;

    const checkPrayerAlerts = async () => {
      if (getNotificationPermission() !== 'granted') return;
      const now = new Date();
      const todayStamp = getLocalDateStamp(now, location.timezone);
      const schedule = calculatePrayerSchedule(
        location.latitude,
        location.longitude,
        location.timezone,
        now,
        prayerConfig.madhab,
        prayerConfig.method,
        lang,
        prayerConfig.sehriMarginMinutes
      );

      for (const m of schedule.milestones) {
        const shouldAlert =
          (m.isFard && prayerNotifConfig.fardPrayers) ||
          (m.id === 'sehri' && prayerNotifConfig.sehriAlert);
        if (!shouldAlert) continue;

        const key = `${todayStamp}_${m.id}`;
        if (prayerNotifConfig.lastNotifiedKeys[key]) continue;

        const alertMs = m.time.getTime() - prayerNotifConfig.minutesBefore * 60_000;
        const nowMs = now.getTime();
        if (nowMs >= alertMs && nowMs < alertMs + 4 * 60_000) {
          const milestoneLabel = TRANSLATIONS[lang].prayers.milestones[m.id];
          const locName = lang === 'bn' ? location.nameBn : location.nameEn;
          const res = await sendPrayerAlertNotification(
            m.id,
            milestoneLabel,
            m.formattedTime,
            locName,
            prayerNotifConfig.minutesBefore,
            lang
          );
          if (res.sent) {
            setPrayerNotifConfig((prev) => {
              const merged = { ...prev.lastNotifiedKeys, [key]: '1' };
              const trimmed = Object.fromEntries(Object.entries(merged).slice(-20));
              return { ...prev, lastNotifiedKeys: trimmed };
            });
            break;
          }
        }
      }
    };

    checkPrayerAlerts();
    const interval = window.setInterval(checkPrayerAlerts, 30_000);
    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkPrayerAlerts();
      }
    };
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    window.addEventListener('focus', onVisibleOrFocus);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
      window.removeEventListener('focus', onVisibleOrFocus);
    };
  }, [
    prayerNotifConfig,
    location,
    prayerConfig.madhab,
    prayerConfig.method,
    prayerConfig.sehriMarginMinutes,
    lang,
  ]);

  const handleEnablePrayerNotif = useCallback(async (): Promise<boolean> => {
    const permission = await requestDailyNotificationPermission();
    return permission === 'granted';
  }, []);

  const handleEnableDailyNotif = useCallback(async (): Promise<boolean> => {
    const perm = await requestDailyNotificationPermission();
    if (perm === 'granted') {
      setDailyNotifConfig((prev) => ({ ...prev, enabled: true }));
      return true;
    }
    return false;
  }, []);

  const handleSendTestDailyNotif = useCallback(
    async (ayah: DailyAyahItem): Promise<boolean> => {
      const res = await sendDailyAyahNotification(
        ayah,
        lang,
        quranPrefs.enTranslationId,
        quranPrefs.bnTranslationId
      );
      if (res.sent) {
        const todayStamp = getLocalDateStamp(new Date(), location.timezone);
        setDailyNotifConfig((prev) => ({
          ...prev,
          lastSentDate: todayStamp,
          lastSentVerseKey: ayah.verseKey,
        }));
      }
      return res.sent;
    },
    [lang, quranPrefs.enTranslationId, quranPrefs.bnTranslationId, location.timezone]
  );

  const handleSendTestPrayerNotif = useCallback(async (): Promise<boolean> => {
    const schedule = calculatePrayerSchedule(
      location.latitude,
      location.longitude,
      location.timezone,
      new Date(),
      prayerConfig.madhab,
      prayerConfig.method,
      lang,
      prayerConfig.sehriMarginMinutes
    );
    const next = schedule.nextMilestone;
    const label = TRANSLATIONS[lang].prayers.milestones[next.id];
    const locName = lang === 'bn' ? location.nameBn : location.nameEn;
    const res = await sendPrayerAlertNotification(
      next.id,
      label,
      next.formattedTime,
      locName,
      prayerNotifConfig.minutesBefore,
      lang
    );
    return res.sent;
  }, [location, prayerConfig, lang, prayerNotifConfig.minutesBefore]);

  const handleToggleBookmark = useCallback((item: BookmarkItem) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.verseKey === item.verseKey);
      if (exists) {
        return prev.filter((b) => b.verseKey !== item.verseKey);
      }
      return [item, ...prev];
    });
  }, []);

  const handleRemoveBookmark = useCallback((verseKey: string) => {
    setBookmarks((prev) => prev.filter((b) => b.verseKey !== verseKey));
  }, []);

  const handleSelectTab = useCallback(
    (tab: NavTab) => {
      navigateTo({
        tab,
        chapterId: tab === 'quran' ? navState.chapterId : null,
        verseNumber: null,
      });
    },
    [navigateTo, navState.chapterId]
  );

  useEffect(() => {
    return subscribeVoiceCommand((cmd) => {
      if (cmd.tab) {
        handleSelectTab(cmd.tab);
      }
    });
  }, [handleSelectTab]);

  if (isAppExited) {
    return null;
  }

  return (
    <div
      className={`min-h-screen bg-[#F8FAF9] dark:bg-[#07110E] text-slate-900 dark:text-slate-100 transition-colors ${
        lang === 'bn' ? 'font-bangla' : ''
      }`}
    >
      <TopBar
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        activeTab={navState.tab}
        onSelectTab={handleSelectTab}
        canGoBack={historyStack.length > 0}
        onGoBack={goBack}
        onRequestExit={handleDirectExit}
      />

      <main>
        {navState.tab === 'prayers' && (
          <PrayerDashboard
            lang={lang}
            location={location}
            onChangeLocation={setLocation}
            prayerConfig={prayerConfig}
            onOpenSettings={() =>
              navigateTo({ tab: 'settings', chapterId: null, verseNumber: null })
            }
            dailyNotifConfig={dailyNotifConfig}
            onEnableDailyNotif={handleEnableDailyNotif}
            onSendTestDailyNotif={handleSendTestDailyNotif}
            onOpenDailyAyah={(ayah, openTafsir = true) =>
              openAyahAndTafsir(ayah.chapterId, ayah.verseNumber, openTafsir)
            }
            onOpenQuranLocation={(chapterId, verseNumber = null) =>
              navigateTo({ tab: 'quran', chapterId, verseNumber })
            }
          />
        )}

        {navState.tab === 'quran' && (
          <QuranReader
            lang={lang}
            typography={typography}
            onChangeTypography={setTypography}
            prefs={quranPrefs}
            onChangePrefs={setQuranPrefs}
            selectedChapterId={navState.chapterId}
            targetVerseNumber={navState.verseNumber}
            onOpenLocation={(chapterId, verseNumber = null) =>
              navigateTo({ tab: 'quran', chapterId, verseNumber })
            }
            onClearTargetVerse={() =>
              setNavState((prev) =>
                prev.verseNumber !== null ? { ...prev, verseNumber: null } : prev
              )
            }
            bookmarks={bookmarks}
            onToggleBookmark={handleToggleBookmark}
            onRemoveBookmark={handleRemoveBookmark}
            autoOpenTafsirKey={autoOpenTafsirKey}
            onClearAutoOpenTafsir={() => setAutoOpenTafsirKey(null)}
          />
        )}

        {navState.tab === 'hifz' && (
          <HifzulQuranView
            lang={lang}
            prefs={quranPrefs}
            onChangePrefs={setQuranPrefs}
            hifzState={hifzState}
            onChangeHifzState={setHifzState}
            onRecordPractice={recordHifzPractice}
            onEnableNotifications={handleEnableDailyNotif}
            timezone={location.timezone}
          />
        )}

        {navState.tab === 'qaida' && (
          <QaidaView
            lang={lang}
            initialLessonNumber={assignedQaidaLessonNumber}
            initialMethod={assignedQaidaCurriculum}
            onOpenQuranLocation={(chapterId, verseNumber = null) =>
              navigateTo({ tab: 'quran', chapterId, verseNumber })
            }
          />
        )}

        {navState.tab === 'dua' && (
          <DuaView
            lang={lang}
            onOpenQuranLocation={(chapterId, verseNumber = null) =>
              navigateTo({ tab: 'quran', chapterId, verseNumber })
            }
          />
        )}

        {navState.tab === 'settings' && (
          <SettingsView
            lang={lang}
            onChangeLang={setLang}
            theme={theme}
            onChangeTheme={setTheme}
            typography={typography}
            onChangeTypography={setTypography}
            location={location}
            onChangeLocation={setLocation}
            prayerConfig={prayerConfig}
            onChangePrayerConfig={setPrayerConfig}
            quranPrefs={quranPrefs}
            onChangeQuranPrefs={setQuranPrefs}
            dailyNotifConfig={dailyNotifConfig}
            onChangeDailyNotifConfig={setDailyNotifConfig}
            onEnableDailyNotif={handleEnableDailyNotif}
            onSendTestDailyNotif={handleSendTestDailyNotif}
            prayerNotifConfig={prayerNotifConfig}
            onChangePrayerNotifConfig={setPrayerNotifConfig}
            onEnablePwaWaqtAudio={() => pwaWaqtAudioScheduler.enableFromUserGesture()}
            onStopPwaWaqtAudio={!isNativePrayerAudioAvailable() ? () => pwaWaqtAudioScheduler.stop() : undefined}
            onEnablePrayerNotif={handleEnablePrayerNotif}
            onTestPwaWaqtAudio={(kind) => kind === 'adhan'
              ? Promise.resolve(pwaWaqtAudioScheduler.testAdhanOnly())
              : pwaWaqtAudioScheduler.testPrayerSequence(
                  kind,
                  getPwaWaqtCandidates(),
                  getLocalDateStamp(new Date(), location.timezone)
                )}
            onSendTestPrayerNotif={handleSendTestPrayerNotif}
            voiceAssistantEnabled={voiceAssistantEnabled}
            onChangeVoiceAssistantEnabled={setVoiceAssistantEnabled}
            onOpenEnterpriseDemo={() => setShowAcademyModal(true)}
            onOpenAcademyPortal={IS_ENTERPRISE_EDITION ? handleOpenAcademyPortal : undefined}
            onOpenDownloadCenter={() => setShowDownloadCenter(true)}
            onRequestExit={handleDirectExit}
          />
        )}
      </main>

      <BottomNav
        lang={lang}
        activeTab={navState.tab}
        onSelectTab={handleSelectTab}
      />

      <VoiceAccessibilityBar
        lang={lang}
        enabled={voiceAssistantEnabled}
        onDisable={() => setVoiceAssistantEnabled(false)}
      />

      <OfflineIndicator lang={lang} />

      {IS_ENTERPRISE_EDITION && !showAcademyModal && (
        <button type="button" onClick={handleReturnToAcademyPortal} className="fixed right-4 top-3 z-[110] rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-xl hover:bg-emerald-800">
          {lang === 'bn' ? 'মাদরাসা প্যানেলে ফিরে যান' : 'Return to Madrasa Panel'}
        </button>
      )}

      {IS_ENTERPRISE_EDITION && (
        <EnterpriseAcademyModal
          lang={lang}
          onChangeLang={setLang}
          open={showAcademyModal}
          forcePortal={IS_STAGING_DEPLOYMENT}
          onOpen={() => setShowAcademyModal(true)}
          onClose={handleCloseAcademyPortal}
        />
      )}

      <DownloadCenterModal
        lang={lang}
        open={showDownloadCenter}
        onClose={() => setShowDownloadCenter(false)}
        showEnterpriseDownloads={IS_ENTERPRISE_EDITION}
        onOpenEnterpriseDemo={
          IS_ENTERPRISE_EDITION ? () => setShowAcademyModal(true) : undefined
        }
      />

      {sharedCardRequest && (
        <SharedAyahCardModal
          request={sharedCardRequest}
          uiLang={lang}
          enTranslationId={quranPrefs.enTranslationId}
          bnTranslationId={quranPrefs.bnTranslationId}
          onOpenInReader={(chapterId, verseNumber) => {
            setSharedCardRequest(null);
            navigateTo({ tab: 'quran', chapterId, verseNumber });
          }}
          onClose={() => setSharedCardRequest(null)}
        />
      )}
    </div>
  );
}
