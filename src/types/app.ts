import { TajweedRule, TajweedSegment } from '../utils/tajweed';

export type LanguageCode = 'bn' | 'en';

export type ThemeMode = 'light' | 'dark';

export type NavTab = 'prayers' | 'qibla' | 'quran' | 'hifz' | 'qaida' | 'dua' | 'settings';

export type MadhabType = 'hanafi' | 'standard';

export type VoiceGender = 'male' | 'female';

export type ArabicScriptType = 'uthmani' | 'indopak';

export type CalculationMethodKey =
  | 'Karachi'
  | 'MuslimWorldLeague'
  | 'UmmAlQura'
  | 'Egyptian'
  | 'NorthAmerica'
  | 'Singapore'
  | 'Tehran';

export interface LocationInfo {
  id: string;
  nameEn: string;
  nameBn: string;
  countryEn: string;
  countryBn: string;
  latitude: number;
  longitude: number;
  timezone: string;
  source: 'gps' | 'manual';
}

export interface PrayerConfig {
  madhab: MadhabType;
  method: CalculationMethodKey;
  hijriOffset: number; // -2 to +2
  hijriAutoSync?: boolean; // auto regional + daily online sync when true
  sehriMarginMinutes: number; // default 10 min before Fajr (Imsak)
}

export interface QuranTypography {
  arabicSize: number; // px, e.g. 24-48
  translitSize: number; // px, e.g. 12-24
  translationSize: number; // px, e.g. 13-24
}

export interface LastReadPosition {
  chapterId: number;
  verseNumber: number;
  surahNameEn?: string;
  surahNameBn?: string;
  updatedAt?: number;
}

export interface BookmarkItem {
  verseKey: string;
  chapterId: number;
  verseNumber: number;
  surahNameEn: string;
  surahNameBn: string;
  arabicSnippet: string;
  meaningSnippetEn: string;
  meaningSnippetBn: string;
  createdAt: number;
}

export interface NavigationPoint {
  tab: NavTab;
  chapterId: number | null;
  verseNumber: number | null;
}

export interface AyahSearchResult {
  verseKey: string;
  chapterId: number;
  verseNumber: number;
  textArabic: string;
  snippet: string;
  sourceName: string;
  isOfflineResult?: boolean;
}

export interface QuranPrefs {
  reciterId: number;
  enTranslationId: number;
  bnTranslationId: number;
  enTafsirSlug: string;
  bnTafsirSlug: string;
  lastRead: LastReadPosition;
  showArabic?: boolean;
  showPronunciation?: boolean;
  showMeaning?: boolean;
  showTajweedColors?: boolean;
  useWaqfPronunciation?: boolean;
  arabicScript?: ArabicScriptType;
  keepScreenAwake?: boolean;
  audioSyncMode?: 'arabic' | 'arabic-bangla' | 'bangla';
}

export interface DailyAyahItem {
  chapterId: number;
  verseNumber: number;
  verseKey: string;
  surahNameBn: string;
  surahNameEn: string;
  meaningBn: string;
  meaningEn: string;
}

export interface DailyNotificationConfig {
  enabled: boolean;
  hour: number;
  minute: number;
  lastSentDate: string | null;
  lastSentVerseKey: string | null;
}

export interface PrayerNotificationConfig {
  enabled: boolean;
  fardPrayers: boolean;
  sehriAlert: boolean;
  minutesBefore: number;
  audioEnabled?: boolean;
  lastNotifiedKeys: Record<string, string>;
}

export interface PrayerMilestone {
  id:
    | 'sehri'
    | 'fajr'
    | 'sunrise'
    | 'ishraq'
    | 'zawal'
    | 'dhuhr'
    | 'asr'
    | 'maghrib'
    | 'isha';
  time: Date;
  formattedTime: string;
  isFard: boolean;
}

export interface PrayerSchedule {
  milestones: PrayerMilestone[];
  currentWindowId: PrayerMilestone['id'];
  nextMilestone: PrayerMilestone;
  countdownText: string;
}

export interface DualCalendarDate {
  hijriDay: string;
  hijriMonth: string;
  hijriYear: string;
  hijriFull: string;
  gregorianFull: string;
  weekday: string;
  localClock: string;
}

export interface QiblaInfo {
  bearingDegrees: number;
  distanceKm: number;
  cardinalDirection: string;
}

export interface SurahSummary {
  id: number;
  revelationPlace: 'makkah' | 'madinah';
  nameSimple: string;
  nameArabic: string;
  nameBangla: string;
  translatedNameEn: string;
  translatedNameBn: string;
  versesCount: number;
  bismillahPre: boolean;
}

export interface QuranWord {
  id: number;
  position: number;
  textUthmani: string;
  textIndopak?: string;
  transliterationEn: string;
  transliterationBn: string;
  transliterationBnWaqf?: string;
  translationEn?: string;
  translationBn?: string;
  tajweedSegments?: TajweedSegment[];
  primaryTajweedRule?: TajweedRule | null;
  audioUrl: string | null;
  charTypeName: string; // 'word' | 'end'
}

export interface TranslationSegment {
  type: 'text' | 'footnote';
  content: string;
  footnoteId?: string;
}

export interface QuranVerse {
  id: number;
  verseNumber: number;
  verseKey: string;
  textUthmani: string;
  textIndopak?: string;
  textUthmaniTajweed?: string;
  words: QuranWord[];
  enSegments: TranslationSegment[];
  bnSegments: TranslationSegment[];
  enAuthor: string;
  bnAuthor: string;
}

export interface AudioSegment {
  wordPosition: number;
  startMs: number;
  endMs: number;
}

export interface VerseAudioTimestamp {
  verseKey: string;
  timestampFrom: number;
  timestampTo: number;
  segments: AudioSegment[];
}

export interface ChapterAudioData {
  reciterId: number;
  chapterId: number;
  audioUrl: string;
  timestamps: VerseAudioTimestamp[];
}

export interface ReciterInfo {
  id: number;
  nameEn: string;
  nameBn: string;
  titleEn: string;
  titleBn: string;
  isHaramain: boolean;
}

export interface ContextualClarification {
  verseKey: string;
  categoryEn?: string;
  categoryBn?: string;
  pairedVerseKeys?: string[];
  titleEn: string;
  titleBn: string;
  arabicFocus: string;
  metaphorEn: string;
  metaphorBn: string;
  contextEn: string;
  contextBn: string;
  misconceptionVsTruthEn: string;
  misconceptionVsTruthBn: string;
  sourcesEn: string;
  sourcesBn: string;
}

export type HifzScoringStage = 'easy' | 'medium' | 'pro';

export interface HifzTestScore {
  id: string;
  verseKey: string;
  chapterId: number;
  startVerse: number;
  endVerse: number;
  scoreOutOf10: number;
  accuracyPercent: number;
  stage?: HifzScoringStage;
  memorizationScore?: number; // 0..8
  tajweedBonus?: number; // 0..2
  date: string;
  timestamp: number;
}

export interface HifzState {
  streakCount: number;
  longestStreak: number;
  lastPracticeDate: string | null;
  activityDates: string[];
  memorizedByChapter: Record<number, number[]>;
  reminderEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  lastReminderDate: string | null;
  recentScores: HifzTestScore[];
  dailyAyahGoal?: number;
  dailyPracticeLog?: Record<string, number>;
}
