import {
  CalculationMethod,
  Coordinates,
  Madhab,
  PrayerTimes,
  Qibla,
} from 'adhan';
import {
  CalculationMethodKey,
  DualCalendarDate,
  LanguageCode,
  MadhabType,
  PrayerMilestone,
  PrayerSchedule,
} from '../types/app';

const KAABA_LAT = 21.4225;
const KAABA_LNG = 39.8262;

function getAdhanParams(methodKey: CalculationMethodKey, madhab: MadhabType) {
  let params;
  switch (methodKey) {
    case 'Karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'UmmAlQura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'Egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'NorthAmerica':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'Singapore':
      params = CalculationMethod.Singapore();
      break;
    case 'Tehran':
      params = CalculationMethod.Tehran();
      break;
    case 'MuslimWorldLeague':
    default:
      params = CalculationMethod.MuslimWorldLeague();
      break;
  }

  params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return params;
}

export function formatTimeInTimezone(
  date: Date,
  timezone: string,
  lang: LanguageCode
): string {
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}

function getDatePartsInTimezone(date: Date, timezone: string): { year: number; month: number; day: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getFullYear());
    const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1);
    const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getDate());
    return { year, month, day };
  } catch {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
    };
  }
}

export function formatCountdown(ms: number, lang: LanguageCode): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const raw = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  if (lang === 'bn') {
    const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
    return raw.replace(/\d/g, (d) => bnDigits[Number(d)]);
  }
  return raw;
}

export function toLocalizedDigits(value: string | number, lang: LanguageCode): string {
  const str = String(value);
  if (lang !== 'bn') return str;
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return str.replace(/\d/g, (d) => bnDigits[Number(d)]);
}

export function calculatePrayerSchedule(
  latitude: number,
  longitude: number,
  timezone: string,
  now: Date,
  madhab: MadhabType,
  methodKey: CalculationMethodKey,
  lang: LanguageCode,
  sehriMarginMinutes = 10
): PrayerSchedule {
  const coordinates = new Coordinates(latitude, longitude);
  const params = getAdhanParams(methodKey, madhab);

  // Use the calendar day in the target location's timezone
  const { year, month, day } = getDatePartsInTimezone(now, timezone);
  const targetDay = new Date(year, month - 1, day);
  const tomorrowDay = new Date(year, month - 1, day + 1);

  const pt = new PrayerTimes(coordinates, targetDay, params);
  const ptTomorrow = new PrayerTimes(coordinates, tomorrowDay, params);

  const sehriTime = new Date(pt.fajr.getTime() - sehriMarginMinutes * 60 * 1000);
  const ishraqTime = new Date(pt.sunrise.getTime() + 15 * 60 * 1000);
  // Zawal / solar zenith forbidden period begins ~5 mins before Dhuhr
  const zawalTime = new Date(pt.dhuhr.getTime() - 5 * 60 * 1000);

  const milestones: PrayerMilestone[] = [
    {
      id: 'sehri',
      time: sehriTime,
      formattedTime: formatTimeInTimezone(sehriTime, timezone, lang),
      isFard: false,
    },
    {
      id: 'fajr',
      time: pt.fajr,
      formattedTime: formatTimeInTimezone(pt.fajr, timezone, lang),
      isFard: true,
    },
    {
      id: 'sunrise',
      time: pt.sunrise,
      formattedTime: formatTimeInTimezone(pt.sunrise, timezone, lang),
      isFard: false,
    },
    {
      id: 'ishraq',
      time: ishraqTime,
      formattedTime: formatTimeInTimezone(ishraqTime, timezone, lang),
      isFard: false,
    },
    {
      id: 'zawal',
      time: zawalTime,
      formattedTime: formatTimeInTimezone(zawalTime, timezone, lang),
      isFard: false,
    },
    {
      id: 'dhuhr',
      time: pt.dhuhr,
      formattedTime: formatTimeInTimezone(pt.dhuhr, timezone, lang),
      isFard: true,
    },
    {
      id: 'asr',
      time: pt.asr,
      formattedTime: formatTimeInTimezone(pt.asr, timezone, lang),
      isFard: true,
    },
    {
      id: 'maghrib',
      time: pt.maghrib,
      formattedTime: formatTimeInTimezone(pt.maghrib, timezone, lang),
      isFard: true,
    },
    {
      id: 'isha',
      time: pt.isha,
      formattedTime: formatTimeInTimezone(pt.isha, timezone, lang),
      isFard: true,
    },
  ];

  const nowMs = now.getTime();
  let nextMilestone = milestones.find((m) => m.time.getTime() > nowMs);
  let currentWindowId: PrayerMilestone['id'] = 'isha';

  for (let i = milestones.length - 1; i >= 0; i--) {
    if (nowMs >= milestones[i].time.getTime()) {
      currentWindowId = milestones[i].id;
      break;
    }
  }

  if (!nextMilestone) {
    // After Isha -> next is tomorrow's Sehri
    const tomorrowSehri = new Date(
      ptTomorrow.fajr.getTime() - sehriMarginMinutes * 60 * 1000
    );
    nextMilestone = {
      id: 'sehri',
      time: tomorrowSehri,
      formattedTime: formatTimeInTimezone(tomorrowSehri, timezone, lang),
      isFard: false,
    };
  }

  const countdownText = formatCountdown(
    nextMilestone.time.getTime() - nowMs,
    lang
  );

  return {
    milestones,
    currentWindowId,
    nextMilestone,
    countdownText,
  };
}

const _UQ_JDN = 2444199;
const _UQ_MASKS = [
  2725, 2635, 1175, 2359, 694, 2421, 3433, 3410, 3221, 2347, 603, 1243, 2517, 1490,
  3493, 3402, 2709, 1357, 2733, 938, 3026, 3012, 2953, 2709, 1325, 1453, 2922, 1748,
  3529, 3474, 2726, 2390, 686, 1389, 874, 2901, 2730, 2381, 1181, 2397, 698, 1461,
  1450, 3413, 2714, 2350, 622, 1373, 2778, 1748, 1701, 2855, 2637, 1197, 1389, 2906,
  1876, 3913, 3730, 3366, 2646, 854, 1717, 2986, 2962, 2853, 1675, 2715, 1370, 2778,
  1460, 3497, 2898, 2714, 1334, 630, 1397, 2802, 1748, 1705, 1365, 685, 1213, 2490,
  1396, 2921, 2898, 2709, 1325, 2653, 1242, 2777, 1714, 3733, 3626, 3222, 2350, 2733,
  1386, 3429, 3402,
];

const HIJRI_MONTHS_BN = [
  'মুহাররম',
  'সফর',
  'রবিউল আউয়াল',
  'রবিউস সানি',
  'জুমাদাল উলা',
  'জুমাদাস সানি',
  'রজব',
  'শাবান',
  'রমজান',
  'শাওয়াল',
  'জিলকদ',
  'জিলহজ',
];

const HIJRI_MONTHS_EN = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Thani',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhu al-Qi'dah",
  'Dhu al-Hijjah',
];

const HIJRI_SYNC_CACHE_KEY = 'noor_vartex_hijri_sync_v2';
const LEGACY_HIJRI_SYNC_CACHE_KEY = 'noor_vartex_hijri_sync_v1';

const SOUTH_ASIA_LUNAR_TZS = new Set([
  'Asia/Dhaka',
  'Asia/Dacca',
  'Asia/Kolkata',
  'Asia/Calcutta',
  'Asia/Karachi',
  'Asia/Colombo',
  'Asia/Kathmandu',
  'Asia/Katmandu',
  'Asia/Yangon',
  'Asia/Rangoon',
  'Asia/Thimphu',
  'Indian/Maldives',
]);

export function getRegionalAutoHijriOffset(timezone: string): number {
  const tz = (timezone || '').trim();
  if (SOUTH_ASIA_LUNAR_TZS.has(tz)) {
    return -1;
  }
  return 0;
}

interface CachedOnlineHijri {
  dateKey: string;
  regionOffset: number;
  day: number;
  month: number;
  year: number;
  fetchedAt: number;
}

function readCachedOnlineHijri(dateKey: string, regionOffset: number): CachedOnlineHijri | null {
  try {
    const raw = localStorage.getItem(HIJRI_SYNC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedOnlineHijri;
    if (
      parsed &&
      parsed.dateKey === dateKey &&
      parsed.regionOffset === regionOffset &&
      parsed.day >= 1 &&
      parsed.day <= 30 &&
      parsed.month >= 1 &&
      parsed.month <= 12 &&
      parsed.year >= 1400 &&
      parsed.year <= 1600
    ) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function syncHijriCalendarOnline(
  timezone: string,
  now: Date = new Date()
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const { year: gy, month: gm, day: gd } = getDatePartsInTimezone(now, timezone);
  const dateKey = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
  const regionOffset = getRegionalAutoHijriOffset(timezone);

  const existing = readCachedOnlineHijri(dateKey, regionOffset);
  if (existing && Date.now() - existing.fetchedAt < 12 * 60 * 60 * 1000) {
    return false;
  }

  try {
    // Aladhan's default HJCoSA / UAQ gToH endpoint ignores the `adjustment` query parameter,
    // so apply `regionOffset` (e.g. -1 day for South Asia) directly to the queried Gregorian date.
    const adj = new Date(Date.UTC(gy, gm - 1, gd + regionOffset, 12, 0, 0));
    const ay = adj.getUTCFullYear();
    const am = adj.getUTCMonth() + 1;
    const ad = adj.getUTCDate();
    const ddMmYyyy = `${String(ad).padStart(2, '0')}-${String(am).padStart(2, '0')}-${ay}`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://api.aladhan.com/v1/gToH?date=${ddMmYyyy}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return false;
    const json = await res.json();
    const hijri = json?.data?.hijri;
    const hDay = Number(hijri?.day);
    const hMonth = Number(hijri?.month?.number);
    const hYear = Number(hijri?.year);
    if (
      hDay >= 1 &&
      hDay <= 30 &&
      hMonth >= 1 &&
      hMonth <= 12 &&
      hYear >= 1400 &&
      hYear <= 1600
    ) {
      const payload: CachedOnlineHijri = {
        dateKey,
        regionOffset,
        day: hDay,
        month: hMonth,
        year: hYear,
        fetchedAt: Date.now(),
      };
      try {
        localStorage.removeItem(LEGACY_HIJRI_SYNC_CACHE_KEY);
        localStorage.setItem(HIJRI_SYNC_CACHE_KEY, JSON.stringify(payload));
      } catch {
        // ignore quota
      }
      return true;
    }
  } catch {
    // offline or blocked: silently keep local regional algorithm
  }
  return false;
}

export function getHijriAndGregorianDates(
  now: Date,
  timezone: string,
  hijriOffsetDays: number,
  lang: LanguageCode,
  hijriAutoSync = true
): DualCalendarDate {
  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const regionAutoOffset = getRegionalAutoHijriOffset(timezone);
  const safeOffset = hijriAutoSync
    ? regionAutoOffset
    : Math.max(-3, Math.min(3, Math.trunc(Number(hijriOffsetDays) || 0)));
  const { year: gy, month: gm, day: gd } = getDatePartsInTimezone(now, timezone);
  const todayKey = `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
  const adj = new Date(Date.UTC(gy, gm - 1, gd + safeOffset, 12, 0, 0));
  const ay = adj.getUTCFullYear();
  const am = adj.getUTCMonth() + 1;
  const ad = adj.getUTCDate();

  let hd = 0;
  let hm = 0;
  let hy = 0;

  // 0. If Auto-Sync is active and today's online verified result is cached, use it directly
  if (hijriAutoSync) {
    const cachedOnline = readCachedOnlineHijri(todayKey, regionAutoOffset);
    if (cachedOnline) {
      hd = cachedOnline.day;
      hm = cachedOnline.month;
      hy = cachedOnline.year;
    }
  }

  // 1. Primary: Exact Umm al-Qura bitmask calendar (1400 AH - 1500 AH)
  if (!hy) {
    const _a = Math.floor((14 - am) / 12);
    const _yy = ay + 4800 - _a;
    const _mm = am + 12 * _a - 3;
    const _jdn =
      ad +
      Math.floor((153 * _mm + 2) / 5) +
      365 * _yy +
      Math.floor(_yy / 4) -
      Math.floor(_yy / 100) +
      Math.floor(_yy / 400) -
      32045;
    let _rem = _jdn - _UQ_JDN;

    if (_rem >= 0) {
      for (let idx = 0; idx < _UQ_MASKS.length; idx++) {
        const msk = _UQ_MASKS[idx];
        for (let m = 1; m <= 12; m++) {
          const ml = msk & (1 << (m - 1)) ? 30 : 29;
          if (_rem < ml) {
            hy = 1400 + idx;
            hm = m;
            hd = _rem + 1;
            break;
          }
          _rem -= ml;
        }
        if (hy) break;
      }
    }
  }

  // 2. Fallback: Browser Intl Islamic calendars
  if (!hy) {
    for (const cal of ['islamic-umalqura', 'islamic-tbla', 'islamic-civil']) {
      try {
        const fmt = new Intl.DateTimeFormat(`en-US-u-ca-${cal}-nu-latn`, {
          timeZone: 'UTC',
          day: 'numeric',
          month: 'numeric',
          year: 'numeric',
        });
        if ((fmt.resolvedOptions().calendar || '').startsWith('islamic')) {
          const pts = fmt.formatToParts(adj);
          const dy = Number(pts.find((x) => x.type === 'day')?.value);
          const mo = Number(pts.find((x) => x.type === 'month')?.value);
          const yr = Number((pts.find((x) => x.type === 'year')?.value || '').replace(/\D/g, ''));
          if (dy >= 1 && dy <= 30 && mo >= 1 && mo <= 12 && yr >= 1350 && yr <= 1650) {
            hd = dy;
            hm = mo;
            hy = yr;
            break;
          }
        }
      } catch {
        // try next calendar
      }
    }
  }

  // 3. Final fallback: Kuwaiti arithmetic algorithm
  if (!hy) {
    let m = am;
    let y = ay;
    if (m < 3) {
      y -= 1;
      m += 12;
    }
    const a2 = Math.floor(y / 100);
    const b2 = 2 - a2 + Math.floor(a2 / 4);
    const jd =
      Math.floor(365.25 * (y + 4716)) +
      Math.floor(30.6001 * (m + 1)) +
      ad +
      b2 -
      1524;
    const iyr = 10631 / 30;
    const ep = 1948084;
    const sh = 8.01 / 60;
    let z = jd - ep;
    const cyc = Math.floor(z / 10631);
    z -= 10631 * cyc;
    const j = Math.floor((z - sh) / iyr);
    hy = 30 * cyc + j;
    z -= Math.floor(j * iyr + sh);
    hm = Math.floor((z + 28.5001) / 29.5);
    if (hm === 13) hm = 12;
    hd = z - Math.floor(29.5001 * hm - 29);
  }

  const hijriDay = toLocalizedDigits(hd, lang);
  const hijriMonth =
    (lang === 'bn' ? HIJRI_MONTHS_BN : HIJRI_MONTHS_EN)[Math.max(0, Math.min(11, hm - 1))] || '';
  const hijriYear = toLocalizedDigits(hy, lang);
  const hijriFull = `${hijriDay} ${hijriMonth}, ${hijriYear}`;

  let gregorianFull = '';
  let weekday = '';
  let localClock = '';

  try {
    gregorianFull = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(now);
    weekday = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      weekday: 'long',
    }).format(now);
    localClock = new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(now);
  } catch {
    gregorianFull = now.toDateString();
    localClock = now.toLocaleTimeString();
  }

  return {
    hijriDay,
    hijriMonth,
    hijriYear,
    hijriFull,
    gregorianFull,
    weekday,
    localClock,
  };
}

export function calculateQibla(
  latitude: number,
  longitude: number,
  lang: LanguageCode
) {
  const coordinates = new Coordinates(latitude, longitude);
  const rawBearing = Qibla(coordinates);
  const bearingDegrees = Number.isFinite(rawBearing)
    ? ((rawBearing % 360) + 360) % 360
    : 0;

  // Haversine distance to Kaaba
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(KAABA_LAT - latitude);
  const dLng = toRad(KAABA_LNG - longitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(latitude)) *
      Math.cos(toRad(KAABA_LAT)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = Math.round(R * c);

  const dirsEn = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirsBn = ['উত্তর', 'উত্তর-পূর্ব', 'পূর্ব', 'দক্ষিণ-পূর্ব', 'দক্ষিণ', 'দক্ষিণ-পশ্চিম', 'পশ্চিম', 'উত্তর-পশ্চিম'];
  const idx = Math.round(bearingDegrees / 45) % 8;

  return {
    bearingDegrees,
    distanceKm,
    cardinalDirection: lang === 'bn' ? dirsBn[idx] : dirsEn[idx],
  };
}
