// Institution configuration layer (coaching-center branch, phase P1).
// One build = one institute. Terminology, branding and feature flags live here,
// so a new institute is created by changing config + content, not code.

export type LangCode = 'bn' | 'en';
export type Bilingual = { bn: string; en: string };

export type EditionId = 'standard' | 'enterprise' | 'coaching';

export type FeatureFlag =
  | 'quran'
  | 'qaida'
  | 'hifz'
  | 'prayerTimes'
  | 'qibla'
  | 'dua'
  | 'hijriDate'
  | 'islamicNotifications'
  | 'mainAppReturn'
  | 'academyPortal';

export type TermKey =
  | 'institute'
  | 'admin'
  | 'teacher'
  | 'student'
  | 'guardian'
  | 'course'
  | 'batch'
  | 'subject'
  | 'lesson'
  | 'assignment'
  | 'exam'
  | 'result'
  | 'notice'
  | 'fee'
  | 'liveClass'
  | 'certificate';

export interface InstitutionConfig {
  edition: EditionId;
  name: Bilingual;
  tagline: Bilingual;
  brandColor: string;
  defaultLanguage: LangCode;
  terminology: Record<TermKey, Bilingual>;
  features: Record<FeatureFlag, boolean>;
}

const ALL_FEATURES_ON: Record<FeatureFlag, boolean> = {
  quran: true,
  qaida: true,
  hifz: true,
  prayerTimes: true,
  qibla: true,
  dua: true,
  hijriDate: true,
  islamicNotifications: true,
  mainAppReturn: true,
  academyPortal: true,
};

// Madrasa wording as the Academy app uses it today. Used as the fallback and for the
// Standard/Enterprise editions, so existing behaviour is unchanged.
export const MADRASA_TERMS: Record<TermKey, Bilingual> = {
  institute: { bn: 'মাদরাসা', en: 'Madrasa' },
  admin: { bn: 'প্রিন্সিপাল', en: 'Principal' },
  teacher: { bn: 'উস্তাদ', en: 'Ustad' },
  student: { bn: 'শিক্ষার্থী', en: 'Student' },
  guardian: { bn: 'অভিভাবক', en: 'Guardian' },
  course: { bn: 'কোর্স', en: 'Course' },
  batch: { bn: 'ব্যাচ', en: 'Batch' },
  subject: { bn: 'বিষয়', en: 'Subject' },
  lesson: { bn: 'সবক', en: 'Lesson' },
  assignment: { bn: 'অ্যাসাইনমেন্ট', en: 'Assignment' },
  exam: { bn: 'পরীক্ষা', en: 'Exam' },
  result: { bn: 'ফলাফল', en: 'Result' },
  notice: { bn: 'নোটিশ', en: 'Notice' },
  fee: { bn: 'ফি', en: 'Fee' },
  liveClass: { bn: 'লাইভ ক্লাস', en: 'Live Class' },
  certificate: { bn: 'সনদ', en: 'Certificate' },
};

export const COACHING_TERMS: Record<TermKey, Bilingual> = {
  institute: { bn: 'কোচিং সেন্টার', en: 'Coaching Center' },
  admin: { bn: 'অ্যাডমিন', en: 'Admin' },
  teacher: { bn: 'শিক্ষক', en: 'Teacher' },
  student: { bn: 'শিক্ষার্থী', en: 'Student' },
  guardian: { bn: 'অভিভাবক', en: 'Guardian' },
  course: { bn: 'কোর্স', en: 'Course' },
  batch: { bn: 'ব্যাচ', en: 'Batch' },
  subject: { bn: 'বিষয়', en: 'Subject' },
  lesson: { bn: 'ক্লাস', en: 'Class' },
  assignment: { bn: 'অ্যাসাইনমেন্ট', en: 'Assignment' },
  exam: { bn: 'পরীক্ষা', en: 'Exam' },
  result: { bn: 'ফলাফল', en: 'Result' },
  notice: { bn: 'নোটিশ', en: 'Notice' },
  fee: { bn: 'ফি', en: 'Fee' },
  liveClass: { bn: 'লাইভ ক্লাস', en: 'Live Class' },
  certificate: { bn: 'সনদ', en: 'Certificate' },
};

export const MADRASA_CONFIG: InstitutionConfig = {
  edition: 'enterprise',
  name: { bn: 'তাদাব্বুরুল কুরআন একাডেমি', en: 'Tadabburul Quran Academy' },
  tagline: { bn: 'কুরআন, হিফজ ও দৈনন্দিন ইবাদত সঙ্গী', en: 'Quran, Hifz and daily worship companion' },
  brandColor: '#065F46',
  defaultLanguage: 'bn',
  terminology: MADRASA_TERMS,
  features: { ...ALL_FEATURES_ON },
};

export const COACHING_FEATURES: Record<FeatureFlag, boolean> = {
  quran: false,
  qaida: false,
  hifz: false,
  prayerTimes: false,
  qibla: false,
  dua: false,
  hijriDate: false,
  islamicNotifications: false,
  mainAppReturn: false,
  academyPortal: true,
};

export const COACHING_DEFAULT_CONFIG: InstitutionConfig = {
  edition: 'coaching',
  name: { bn: 'কোচিং সেন্টার', en: 'Coaching Center' },
  tagline: {
    bn: 'ভর্তি প্রস্তুতি এবং ও/এ লেভেল কোচিং',
    en: 'University admission and O/A Level coaching',
  },
  brandColor: '#1D4ED8',
  defaultLanguage: 'bn',
  terminology: COACHING_TERMS,
  features: { ...COACHING_FEATURES },
};

export interface InstitutionOverrides {
  nameBn?: string;
  nameEn?: string;
  taglineBn?: string;
  taglineEn?: string;
  brandColor?: string;
  defaultLanguage?: string;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/** Build the coaching config, applying per-institute overrides (from build-time env). */
export function buildCoachingConfig(overrides: InstitutionOverrides = {}): InstitutionConfig {
  const clean = (v?: string) => (typeof v === 'string' ? v.trim() : '');
  const base = COACHING_DEFAULT_CONFIG;
  const color = clean(overrides.brandColor);
  const lang = clean(overrides.defaultLanguage);
  return {
    ...base,
    name: {
      bn: clean(overrides.nameBn) || base.name.bn,
      en: clean(overrides.nameEn) || base.name.en,
    },
    tagline: {
      bn: clean(overrides.taglineBn) || base.tagline.bn,
      en: clean(overrides.taglineEn) || base.tagline.en,
    },
    brandColor: HEX_COLOR.test(color) ? color : base.brandColor,
    defaultLanguage: lang === 'en' ? 'en' : 'bn',
    terminology: { ...COACHING_TERMS },
    features: { ...COACHING_FEATURES },
  };
}

/** Resolve a terminology key for a language. */
export function term(config: InstitutionConfig, key: TermKey, lang: LangCode): string {
  return config.terminology[key][lang];
}

export function isFeatureOn(config: InstitutionConfig, flag: FeatureFlag): boolean {
  return config.features[flag] === true;
}
