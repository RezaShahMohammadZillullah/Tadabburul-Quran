import { LanguageCode, SurahSummary } from '../types/app';

/**
 * Canonical Bangla transliterated names for all 114 Surahs of the Holy Quran.
 * Paired with Quran.com translated meaning in parentheses: "সূরা ফাতিহা (সূচনা)".
 */
export const SURAH_NAMES_BN: Record<number, string> = {
  1: 'সূরা ফাতিহা',
  2: 'সূরা বাকারা',
  3: 'সূরা আলে ইমরান',
  4: 'সূরা নিসা',
  5: 'সূরা মায়িদাহ',
  6: 'সূরা আনআম',
  7: 'সূরা আরাফ',
  8: 'সূরা আনফাল',
  9: 'সূরা তাওবাহ',
  10: 'সূরা ইউনুস',
  11: 'সূরা হূদ',
  12: 'সূরা ইউসুফ',
  13: 'সূরা রাদ',
  14: 'সূরা ইবরাহীম',
  15: 'সূরা হিজর',
  16: 'সূরা নাহল',
  17: 'সূরা বনী ইসরাঈল',
  18: 'সূরা কাহফ',
  19: 'সূরা মারইয়াম',
  20: 'সূরা ত্বা-হা',
  21: 'সূরা আম্বিয়া',
  22: 'সূরা হাজ্জ',
  23: 'সূরা মুমিনূন',
  24: 'সূরা নূর',
  25: 'সূরা ফুরকান',
  26: 'সূরা শুআরা',
  27: 'সূরা নামল',
  28: 'সূরা ক্বাসাস',
  29: 'সূরা আনকাবূত',
  30: 'সূরা রূম',
  31: 'সূরা লুকমান',
  32: 'সূরা সাজদাহ',
  33: 'সূরা আহযাব',
  34: 'সূরা সাবা',
  35: 'সূরা ফাতির',
  36: 'সূরা ইয়াসীন',
  37: 'সূরা সাফফাত',
  38: 'সূরা ছোয়াদ',
  39: 'সূরা যুমার',
  40: 'সূরা মুমিন (গাফির)',
  41: 'সূরা হামীম সাজদাহ',
  42: 'সূরা শূরা',
  43: 'সূরা যুখরুফ',
  44: 'সূরা দুখান',
  45: 'সূরা জাসিয়াহ',
  46: 'সূরা আহক্বাফ',
  47: 'সূরা মুহাম্মাদ',
  48: 'সূরা ফাতহ',
  49: 'সূরা হুজুরাত',
  50: 'সূরা ক্বাফ',
  51: 'সূরা যারিয়াত',
  52: 'সূরা তূর',
  53: 'সূরা নাজম',
  54: 'সূরা ক্বামার',
  55: 'সূরা রহমান',
  56: 'সূরা ওয়াক্বিয়াহ',
  57: 'সূরা হাদীদ',
  58: 'সূরা মুজাদালাহ',
  59: 'সূরা হাশর',
  60: 'সূরা মুমতাহিনাহ',
  61: 'সূরা সাফ',
  62: 'সূরা জুমুআহ',
  63: 'সূরা মুনাফিকূন',
  64: 'সূরা তাগাবুন',
  65: 'সূরা তালাক্ব',
  66: 'সূরা তাহরীম',
  67: 'সূরা মুলক',
  68: 'সূরা ক্বালাম',
  69: 'সূরা হাক্ক্বাহ',
  70: 'সূরা মাআরিজ',
  71: 'সূরা নূহ',
  72: 'সূরা জিন',
  73: 'সূরা মুয্‌যাম্মিল',
  74: 'সূরা মুদ্দাসসির',
  75: 'সূরা ক্বিয়ামাহ',
  76: 'সূরা দাহর (ইনসান)',
  77: 'সূরা মুরসালাত',
  78: 'সূরা নাবা',
  79: 'সূরা নাযিআত',
  80: 'সূরা আবাসা',
  81: 'সূরা তাকবীর',
  82: 'সূরা ইনফিতার',
  83: 'সূরা মুতাফফিফীন',
  84: 'সূরা ইনশিক্বাক্ব',
  85: 'সূরা বুরূজ',
  86: 'সূরা তারিক্ব',
  87: 'সূরা আলা',
  88: 'সূরা গাশিয়াহ',
  89: 'সূরা ফাজর',
  90: 'সূরা বালাদ',
  91: 'সূরা শামস',
  92: 'সূরা লাইল',
  93: 'সূরা দুহা',
  94: 'সূরা ইনশিরাহ (শারহ)',
  95: 'সূরা ত্বীন',
  96: 'সূরা আলাক্ব',
  97: 'সূরা ক্বাদর',
  98: 'সূরা বাইয়িনাহ',
  99: 'সূরা যিলযাল',
  100: 'সূরা আদিয়াত',
  101: 'সূরা ক্বারিয়াহ',
  102: 'সূরা তাকাসুর',
  103: 'সূরা আসর',
  104: 'সূরা হুমাযাহ',
  105: 'সূরা ফীল',
  106: 'সূরা কুরাইশ',
  107: 'সূরা মাঊন',
  108: 'সূরা কাউসার',
  109: 'সূরা কাফিরূন',
  110: 'সূরা নাসর',
  111: 'সূরা লাহাব',
  112: 'সূরা ইখলাস',
  113: 'সূরা ফালাক্ব',
  114: 'সূরা নাস',
};

/**
 * Verse counts for all 114 Surahs (sum = 6,236 Ayahs in Hafs 'an Asim).
 */
export const SURAH_VERSE_COUNTS: number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
];

export const TOTAL_QURAN_AYAHS = 6236;

/**
 * Standard Madani 30 Juz (Para) boundaries: [startChapter, startVerse, endChapter, endVerse]
 */
export const JUZ_BOUNDARIES: Array<{
  juz: number;
  nameBn: string;
  startChapter: number;
  startVerse: number;
  endChapter: number;
  endVerse: number;
}> = [
  { juz: 1, nameBn: 'আলিফ-লাম-মীম', startChapter: 1, startVerse: 1, endChapter: 2, endVerse: 141 },
  { juz: 2, nameBn: 'সায়াক্বূলু', startChapter: 2, startVerse: 142, endChapter: 2, endVerse: 252 },
  { juz: 3, nameBn: 'তিলকার-রুসুলু', startChapter: 2, startVerse: 253, endChapter: 3, endVerse: 92 },
  { juz: 4, nameBn: 'লান তানালূল বিররা', startChapter: 3, startVerse: 93, endChapter: 4, endVerse: 23 },
  { juz: 5, nameBn: 'ওয়াল-মুহসানাতু', startChapter: 4, startVerse: 24, endChapter: 4, endVerse: 147 },
  { juz: 6, nameBn: 'লা ইয়ুহিব্বুল্লাহু', startChapter: 4, startVerse: 148, endChapter: 5, endVerse: 81 },
  { juz: 7, nameBn: 'ওয়া ইযা সামিঊ', startChapter: 5, startVerse: 82, endChapter: 6, endVerse: 110 },
  { juz: 8, nameBn: 'ওয়া লাও আন্নানা', startChapter: 6, startVerse: 111, endChapter: 7, endVerse: 87 },
  { juz: 9, nameBn: 'ক্বালাল মালাউ', startChapter: 7, startVerse: 88, endChapter: 8, endVerse: 40 },
  { juz: 10, nameBn: 'ওয়ালামূ', startChapter: 8, startVerse: 41, endChapter: 9, endVerse: 92 },
  { juz: 11, nameBn: 'ইয়াত্বাযিরূনা', startChapter: 9, startVerse: 93, endChapter: 11, endVerse: 5 },
  { juz: 12, nameBn: 'ওয়ামা মিন দাব্বাতিন', startChapter: 11, startVerse: 6, endChapter: 12, endVerse: 52 },
  { juz: 13, nameBn: 'ওয়ামা উবাররিউ', startChapter: 12, startVerse: 53, endChapter: 14, endVerse: 52 },
  { juz: 14, nameBn: 'রুবামা', startChapter: 15, startVerse: 1, endChapter: 16, endVerse: 128 },
  { juz: 15, nameBn: 'সুব্‌হানাল্লাযী', startChapter: 17, startVerse: 1, endChapter: 18, endVerse: 74 },
  { juz: 16, nameBn: 'ক্বালা আলাম', startChapter: 18, startVerse: 75, endChapter: 20, endVerse: 135 },
  { juz: 17, nameBn: 'ইক্বতারাবা', startChapter: 21, startVerse: 1, endChapter: 22, endVerse: 78 },
  { juz: 18, nameBn: 'ক্বাদ আফলাহা', startChapter: 23, startVerse: 1, endChapter: 25, endVerse: 20 },
  { juz: 19, nameBn: 'ওয়াক্বালাল্লাযীনা', startChapter: 25, startVerse: 21, endChapter: 27, endVerse: 55 },
  { juz: 20, nameBn: 'আম্মান খালাক্বা', startChapter: 27, startVerse: 56, endChapter: 29, endVerse: 45 },
  { juz: 21, nameBn: 'উতলু মা ঊহিয়া', startChapter: 29, startVerse: 46, endChapter: 33, endVerse: 30 },
  { juz: 22, nameBn: 'ওয়ামাইঁ ইয়াক্বনুত', startChapter: 33, startVerse: 31, endChapter: 36, endVerse: 27 },
  { juz: 23, nameBn: 'ওয়ামা লিয়া', startChapter: 36, startVerse: 28, endChapter: 39, endVerse: 31 },
  { juz: 24, nameBn: 'ফামান আযলামু', startChapter: 39, startVerse: 32, endChapter: 41, endVerse: 46 },
  { juz: 25, nameBn: 'ইলাইহি ইয়ুরাদ্দু', startChapter: 41, startVerse: 47, endChapter: 45, endVerse: 37 },
  { juz: 26, nameBn: 'হা-মীম', startChapter: 46, startVerse: 1, endChapter: 51, endVerse: 30 },
  { juz: 27, nameBn: 'ক্বালা ফামা খাত্ববুকুম', startChapter: 51, startVerse: 31, endChapter: 57, endVerse: 29 },
  { juz: 28, nameBn: 'ক্বাদ সামিআল্লাহু', startChapter: 58, startVerse: 1, endChapter: 66, endVerse: 12 },
  { juz: 29, nameBn: 'তাবারাকাল্লাযী', startChapter: 67, startVerse: 1, endChapter: 77, endVerse: 50 },
  { juz: 30, nameBn: 'আম্মা ইয়াতাসাআলূন (আমপারা)', startChapter: 78, startVerse: 1, endChapter: 114, endVerse: 6 },
];

export function formatSurahDisplayName(
  ch: Pick<SurahSummary, 'id' | 'nameSimple' | 'nameBangla' | 'translatedNameEn' | 'translatedNameBn'>,
  lang: LanguageCode
): string {
  if (lang === 'bn') {
    const baseBn = SURAH_NAMES_BN[ch.id] || ch.nameBangla || ch.nameSimple;
    const meaningBn = ch.translatedNameBn?.trim();
    if (meaningBn && meaningBn !== baseBn && !baseBn.includes(meaningBn)) {
      return `${baseBn} (${meaningBn})`;
    }
    return baseBn;
  }
  return `${ch.nameSimple} (${ch.translatedNameEn})`;
}
