import { DAILY_AYAHS } from '../data/dailyAyahs';
import {
  DailyAyahItem,
  DailyNotificationConfig,
  LanguageCode,
} from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { getCachedVerses } from './offlineDb';
import { getNativeNotificationPermission, isNativePrayerAudioAvailable, requestNativeNotificationPermission, showNativeNotification } from './nativePrayerAudio';

const APP_BASE_PATH = import.meta.env.BASE_URL;
const appAssetUrl = (path: string) => `${APP_BASE_PATH}${path.startsWith('/') ? path.slice(1) : path}`;

export type NotificationPermState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export function getNotificationPermission(): NotificationPermState {
  if (isNativePrayerAudioAvailable()) return getNativeNotificationPermission();
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as NotificationPermState;
}

export async function requestDailyNotificationPermission(): Promise<NotificationPermState> {
  if (isNativePrayerAudioAvailable()) return await requestNativeNotificationPermission();
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const res = await Notification.requestPermission();
    return res as NotificationPermState;
  } catch {
    return getNotificationPermission();
  }
}

/**
 * Resolve clean Ayah meaning ONLY (strictly without Arabic script) using either
 * the user's offline cached preferred translator or the built-in verified meaning.
 */
export async function resolveDailyAyahMeaning(
  ayah: DailyAyahItem,
  lang: LanguageCode,
  enTranslationId: number,
  bnTranslationId: number
): Promise<string> {
  try {
    const cached = await getCachedVerses(
      ayah.chapterId,
      enTranslationId,
      bnTranslationId
    );
    const hit = cached?.find((v) => v.verseNumber === ayah.verseNumber);
    if (hit) {
      const segs = lang === 'bn' ? hit.bnSegments : hit.enSegments;
      const plain = segs
        .filter((s) => s.type === 'text')
        .map((s) => s.content)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (plain.length > 8) return plain;
    }
  } catch {
    // fall back to built-in curated meaning
  }
  return lang === 'bn' ? ayah.meaningBn : ayah.meaningEn;
}

export async function sendDailyAyahNotification(
  ayah: DailyAyahItem,
  lang: LanguageCode,
  enTranslationId: number,
  bnTranslationId: number
): Promise<{ sent: boolean; reason?: 'unsupported' | 'denied' | 'error' }> {
  const perm = getNotificationPermission();
  if (perm === 'unsupported') return { sent: false, reason: 'unsupported' };
  if (perm !== 'granted') return { sent: false, reason: 'denied' };

  const meaning = await resolveDailyAyahMeaning(
    ayah,
    lang,
    enTranslationId,
    bnTranslationId
  );

  const refDisplay = toLocalizedDigits(ayah.verseKey, lang);
  const title =
    lang === 'bn'
      ? `আজকের আয়াত · সূরা ${ayah.surahNameBn} (${refDisplay})`
      : `Daily Ayah · Surah ${ayah.surahNameEn} (${ayah.verseKey})`;

  const tapHint =
    lang === 'bn'
      ? '\n(ট্যাপ করে সম্পূর্ণ তাফসির ও ব্যাখ্যা পড়ুন)'
      : '\n(Tap to read full Tafsir & explanation)';

  const body = `${meaning}${tapHint}`;
  const targetUrl = `${APP_BASE_PATH}?dailyAyah=${encodeURIComponent(ayah.verseKey)}&openTafsir=1`;

  const payloadData = {
    chapterId: ayah.chapterId,
    verseNumber: ayah.verseNumber,
    verseKey: ayah.verseKey,
    openTafsir: true,
    url: targetUrl,
  };

  if (isNativePrayerAudioAvailable()) {
    return showNativeNotification(title, body, 'noor-daily-ayah', targetUrl)
      ? { sent: true }
      : { sent: false, reason: 'denied' };
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: appAssetUrl('pwa-192x192.png'),
          badge: appAssetUrl('pwa-192x192.png'),
          tag: 'noor-daily-ayah',
          data: payloadData,
        });
        return { sent: true };
      }
    }

    // Desktop / non-SW fallback
    const notif = new Notification(title, {
      body,
      icon: appAssetUrl('pwa-192x192.png'),
      tag: 'noor-daily-ayah',
    });
    notif.onclick = () => {
      window.focus();
      window.dispatchEvent(
        new CustomEvent('noor-open-daily-ayah', { detail: payloadData })
      );
      notif.close();
    };
    return { sent: true };
  } catch {
    return { sent: false, reason: 'error' };
  }
}

export async function syncDailyConfigToServiceWorker(
  config: DailyNotificationConfig,
  lang: LanguageCode
): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({
      type: 'SAVE_DAILY_NOTIFICATION_SNAPSHOT',
      payload: {
        ...config,
        lang,
        ayahs: DAILY_AYAHS,
      },
    });

    if (config.enabled && 'periodicSync' in reg) {
      const periodic = (reg as unknown as {
        periodicSync?: {
          register: (tag: string, opts: { minInterval: number }) => Promise<void>;
        };
      }).periodicSync;
      if (periodic) {
        try {
          await periodic.register('daily-ayah-check', {
            minInterval: 12 * 60 * 60 * 1000,
          });
        } catch {
          // Browser may require installed PWA + permission; ignore silently
        }
      }
    }
  } catch {
    // ignore silently
  }
}

export async function sendHifzReminderNotification(
  streakCount: number,
  lang: LanguageCode
): Promise<{ sent: boolean; reason?: 'unsupported' | 'denied' | 'error' }> {
  const perm = getNotificationPermission();
  if (perm === 'unsupported') return { sent: false, reason: 'unsupported' };
  if (perm !== 'granted') return { sent: false, reason: 'denied' };

  const streakTxt = toLocalizedDigits(streakCount, lang);
  const title =
    lang === 'bn'
      ? `হিফজুল কুরআন রিমাইন্ডার · ${streakTxt} দিনের স্ট্রিক`
      : `Hifzul Quran Reminder · ${streakCount}-Day Streak`;
  const body =
    lang === 'bn'
      ? 'আজকের নির্ধারিত আয়াত পুনরাবৃত্তি ও তেলাওয়াত পরীক্ষা দিয়ে আপনার হিফজ স্ট্রিক ধরে রাখুন।'
      : 'Keep your memorization streak alive with today’s Ayah repetition and recitation check.';

  const payloadData = {
    openTab: 'hifz',
    url: `${APP_BASE_PATH}?openTab=hifz`,
  };

  if (isNativePrayerAudioAvailable()) {
    return showNativeNotification(title, body, 'noor-hifz-reminder', payloadData.url)
      ? { sent: true }
      : { sent: false, reason: 'denied' };
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: appAssetUrl('pwa-192x192.png'),
          badge: appAssetUrl('pwa-192x192.png'),
          tag: 'noor-hifz-reminder',
          data: payloadData,
        });
        return { sent: true };
      }
    }

    const notif = new Notification(title, {
      body,
      icon: appAssetUrl('pwa-192x192.png'),
      tag: 'noor-hifz-reminder',
    });
    notif.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent('noor-open-hifz-tab'));
      notif.close();
    };
    return { sent: true };
  } catch {
    return { sent: false, reason: 'error' };
  }
}

export async function sendPrayerAlertNotification(
  milestoneId: string,
  milestoneLabel: string,
  formattedTime: string,
  locationName: string,
  minutesBefore: number,
  lang: LanguageCode
): Promise<{ sent: boolean; reason?: 'unsupported' | 'denied' | 'error' }> {
  const perm = getNotificationPermission();
  if (perm === 'unsupported') return { sent: false, reason: 'unsupported' };
  if (perm !== 'granted') return { sent: false, reason: 'denied' };

  const leadText =
    minutesBefore > 0
      ? lang === 'bn'
        ? `${toLocalizedDigits(minutesBefore, lang)} মিনিট বাকি (${formattedTime})`
        : `In ${minutesBefore} min (${formattedTime})`
      : formattedTime;

  const title =
    lang === 'bn'
      ? `${milestoneLabel} · ${leadText}`
      : `${milestoneLabel} · ${leadText}`;
  const body =
    lang === 'bn'
      ? `${locationName} — ইবাদতের প্রস্তুতি নিন · তাদাব্বুরুল কুরআন`
      : `${locationName} — Prepare for worship · Tadabburul Quran`;

  const payloadData = {
    url: APP_BASE_PATH,
  };

  if (isNativePrayerAudioAvailable()) {
    return showNativeNotification(title, body, `noor-prayer-${milestoneId}`, payloadData.url)
      ? { sent: true }
      : { sent: false, reason: 'denied' };
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: appAssetUrl('pwa-192x192.png'),
          badge: appAssetUrl('pwa-192x192.png'),
          tag: `noor-prayer-${milestoneId}`,
          data: payloadData,
        });
        return { sent: true };
      }
    }

    const notif = new Notification(title, {
      body,
      icon: appAssetUrl('pwa-192x192.png'),
      tag: `noor-prayer-${milestoneId}`,
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return { sent: true };
  } catch {
    return { sent: false, reason: 'error' };
  }
}
