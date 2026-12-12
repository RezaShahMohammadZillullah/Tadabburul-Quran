import { TRANSLATIONS } from '../i18n/translations';
import {
  LanguageCode,
  LocationInfo,
  PrayerConfig,
  PrayerNotificationConfig,
} from '../types/app';
import { calculatePrayerSchedule, toLocalizedDigits } from './astronomy';

function formatIcsUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildPrayerCalendarIcs(params: {
  location: LocationInfo;
  prayerConfig: PrayerConfig;
  prayerNotifConfig: PrayerNotificationConfig;
  lang: LanguageCode;
  days?: number;
}): { content: string; count: number } {
  const {
    location,
    prayerConfig,
    prayerNotifConfig,
    lang,
    days = 7,
  } = params;

  const now = new Date();
  const nowMs = now.getTime();
  const dtStamp = formatIcsUtc(now);
  const leadMinutes = Math.max(0, Math.min(30, Math.trunc(prayerNotifConfig.minutesBefore || 0)));
  const triggerStr = leadMinutes > 0 ? `-PT${leadMinutes}M` : 'PT0M';
  const locName = lang === 'bn' ? location.nameBn : location.nameEn;
  const milestoneLabels = TRANSLATIONS[lang].prayers.milestones;

  const includeFard = prayerNotifConfig.fardPrayers || (!prayerNotifConfig.fardPrayers && !prayerNotifConfig.sehriAlert);
  const includeSehri = prayerNotifConfig.sehriAlert || (!prayerNotifConfig.fardPrayers && !prayerNotifConfig.sehriAlert);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vartex Engineering//Tadabburul Quran//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(
      lang === 'bn'
        ? `তাদাব্বুরুল কুরআন — নামাজের সময় (${locName})`
        : `Tadabburul Quran — Prayer Alarms (${locName})`
    )}`,
  ];

  let eventCount = 0;

  for (let offset = 0; offset < days; offset += 1) {
    const dayDate = new Date(nowMs + offset * 24 * 60 * 60 * 1000);
    const schedule = calculatePrayerSchedule(
      location.latitude,
      location.longitude,
      location.timezone,
      dayDate,
      prayerConfig.madhab,
      prayerConfig.method,
      lang,
      prayerConfig.sehriMarginMinutes
    );

    const dayStamp = schedule.milestones[1]?.time
      ? schedule.milestones[1].time.toISOString().slice(0, 10).replace(/-/g, '')
      : dayDate.toISOString().slice(0, 10).replace(/-/g, '');

    for (const m of schedule.milestones) {
      const wanted =
        (m.isFard && includeFard) ||
        (m.id === 'sehri' && includeSehri);
      if (!wanted) continue;

      const alarmMs = m.time.getTime() - leadMinutes * 60_000;
      if (alarmMs < nowMs - 60_000) continue;

      const label = milestoneLabels[m.id];
      const summary =
        lang === 'bn'
          ? `${label} (${m.formattedTime})`
          : `${label} (${m.formattedTime})`;

      const alarmDesc =
        leadMinutes > 0
          ? lang === 'bn'
            ? `${label} শুরু হতে ${toLocalizedDigits(leadMinutes, lang)} মিনিট বাকি — ${locName}`
            : `${label} starts in ${leadMinutes} min — ${locName}`
          : lang === 'bn'
          ? `${label} হয়েছে — ${locName}`
          : `${label} time — ${locName}`;

      const endTime = new Date(m.time.getTime() + 10 * 60_000);

      lines.push(
        'BEGIN:VEVENT',
        `UID:tadabbur-${dayStamp}-${m.id}-${Math.round(location.latitude * 100)}_${Math.round(location.longitude * 100)}@vartexengg.com`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${formatIcsUtc(m.time)}`,
        `DTEND:${formatIcsUtc(endTime)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `LOCATION:${escapeIcsText(locName)}`,
        `DESCRIPTION:${escapeIcsText(
          lang === 'bn'
            ? `তাদাব্বুরুল কুরআন (Vartex Engineering) · ${alarmDesc}`
            : `Tadabburul Quran (Vartex Engineering) · ${alarmDesc}`
        )}`,
        'STATUS:CONFIRMED',
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
        `TRIGGER:${triggerStr}`,
        'END:VALARM',
        'END:VEVENT'
      );
      eventCount += 1;
    }
  }

  lines.push('END:VCALENDAR');
  return { content: `${lines.join('\r\n')}\r\n`, count: eventCount };
}

export function downloadPrayerCalendarIcs(params: {
  location: LocationInfo;
  prayerConfig: PrayerConfig;
  prayerNotifConfig: PrayerNotificationConfig;
  lang: LanguageCode;
  days?: number;
}): number {
  const { content, count } = buildPrayerCalendarIcs(params);
  if (count === 0) return 0;

  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tadabbur-prayer-alarms-${params.days ?? 7}d.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return count;
}
