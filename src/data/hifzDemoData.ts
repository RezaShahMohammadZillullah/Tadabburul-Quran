export type HifzLessonType = 'নতুন সবক' | 'সবকী' | 'আমুখতা';
export type SubmissionStatus = 'pending' | 'reviewed' | 'retry';
export type WordMarkKind = 'major' | 'tajweed';
export type MicStateKind = 'muted' | 'hand_raised' | 'speaking';
export type StorageMode = 'server' | 'gdrive';
export type LiveAudioEngine =
  | 'jitsi-ffmuc'
  | 'jitsi-vps'
  | 'google-meet'
  | 'livekit'
  | 'jitsi-selfhosted';
export type HifzHidePercent = 0 | 20 | 50 | 100;

export interface HifzUstad {
  id: string;
  nameBn: string;
  specialtyBn: string;
  phone: string;
  batchNameBn: string;
  batchScheduleBn: string;
  whatsappGroupUrl: string;
}

export interface HifzStudent {
  id: string;
  roll: number;
  nameBn: string;
  ustadId: string;
  paraBn: string;
  assignedSurahId: number;
  assignedFromAyah: number;
  assignedToAyah: number;
  assignedLessonType: HifzLessonType;
  sabakiSurahId?: number;
  sabakiFromAyah?: number;
  sabakiToAyah?: number;
  amukhtaSurahId?: number;
  amukhtaFromAyah?: number;
  amukhtaToAyah?: number;
  guardianPhone: string;
  curriculumSubject?: 'qaida' | 'quran' | 'hifz';
  qaidaLessonNumber?: number;
  qaidaCurriculum?: 'nadia' | 'noorani' | 'adult20';
}

export interface HifzSubmission {
  id: string;
  studentId: string;
  surahId: number;
  fromAyah: number;
  toAyah: number;
  lessonType: HifzLessonType;
  curriculumSubject?: 'qaida' | 'quran' | 'hifz';
  qaidaLessonNumber?: number;
  submittedAtLabel: string;
  listenedAt?: string | null;
  createdAtMs: number;
  durationSec: number;
  fileSizeKb: number;
  peekCount: number;
  hiddenMushafUsed: boolean;
  hidePercentUsed?: HifzHidePercent;
  audioUrl: string;
  audioSourceType: 'recorded' | 'sample';
  status: SubmissionStatus;
  score: number | null;
  wordMarks: Record<string, WordMarkKind>;
  ustadNote: string;
  nextSabaqBn: string;
  autoDeleteHoursLeft: number;
}

export interface HifzNotification {
  id: string;
  targetType: 'student' | 'ustad';
  targetId: string;
  senderRole: 'ustad' | 'principal';
  senderNameBn: string;
  messageBn: string;
  createdAtLabel: string;
}

export interface HifzStorageConfig {
  academyNameBn: string;
  academyCode: string;
  storageMode: StorageMode;
  retentionHours: 24 | 48 | 72;
  gdriveEmail: string;
  gdriveFolderName: string;
  gdriveConnected: boolean;
  liveAudioEngine: LiveAudioEngine;
  customVpsJitsiDomain: string;
}

export interface HifzLiveRoom {
  ustadId: string;
  isLive: boolean;
  startedAtLabel: string;
  activeReciterStudentId: string | null;
  micStates: Record<string, MicStateKind>;
}

export interface QuranVerseEntry {
  verseNumber: number;
  arabic: string;
  bnMeaning: string;
}

export interface DemoSurahInfo {
  id: number;
  nameBn: string;
  ayahCount: number;
}

export function buildLiveAudioRoomUrl(
  academyCode: string,
  ustadId: string,
  customVpsDomain = '',
  startWithAudioMuted = false
): string {
  const host =
    customVpsDomain
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '') || 'meet.ffmuc.net';
  const safeCode = (academyCode || 'DARUL').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeUstad = ustadId.replace(/[^a-zA-Z0-9_-]/g, '');
  const audioMuteConfig = startWithAudioMuted ? '&config.startWithAudioMuted=true' : '';
  return `https://${host}/TadabburHifz-${safeCode}-${safeUstad}#config.startAudioOnly=true&config.startWithVideoMuted=true${audioMuteConfig}&config.prejoinConfig.enabled=false&config.prejoinPageEnabled=false&config.disableDeepLinking=true`;
}

export function toBnDigits(val: number | string): string {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val).replace(/\d/g, (d) => bn[Number(d)]);
}

export function formatDurationBn(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${toBnDigits(String(m).padStart(2, '0'))}:${toBnDigits(String(s).padStart(2, '0'))}`;
}

export function formatTimeBn(date = new Date()): string {
  const h = date.getHours();
  const m = date.getMinutes();
  const period =
    h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : 'রাত';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `আজ ${period} ${toBnDigits(String(hr12).padStart(2, '0'))}:${toBnDigits(String(m).padStart(2, '0'))}`;
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

export function getSampleAyahAudioUrl(surahId: number, ayahNum: number): string {
  return `https://everyayah.com/data/Husary_128kbps/${pad3(surahId)}${pad3(Math.max(1, ayahNum))}.mp3`;
}

const SURAH_NAMES_BN =
  'আল-ফাতিহা.আল-বাকারা.আলে ইমরান.আন-নিসা.আল-মায়িদাহ.আল-আনআম.আল-আরাফ.আল-আনফাল.আত-তাওবাহ.ইউনুস.হুদ.ইউসুফ.আর-রাদ.ইবরাহিম.আল-হিজর.আন-নাহল.বনি ইসরাইল.আল-কাহফ.মারইয়াম.ত্ব-হা.আল-আম্বিয়া.আল-হাজ্জ.আল-মুমিনুন.আন-নূর.আল-ফুরকান.আশ-শুআরা.আন-নামল.আল-কাসাস.আল-আনকাবুত.আর-রূম.লুকমান.আস-সাজদাহ.আল-আহযাব.সাবা.ফাতির.ইয়াসিন.আস-সাফফাত.ছোয়াদ.আয-যুমার.গাফির.ফুসসিলাত.আশ-শূরা.আয-যুখরুফ.আদ-দুখান.আল-জাসিয়া.আল-আহকাফ.মুহাম্মাদ.আল-ফাতহ.আল-হুজুরাত.ক্বাফ.আয-যারিয়াত.আত-তূর.আন-নাজম.আল-ক্বামার.আর-রাহমান.আল-ওয়াকিয়া.আল-হাদীদ.আল-মুজাদালাহ.আল-হাশর.আল-মুমতাহিনা.আস-সাফ.আল-জুমুআ.আল-মুনাফিকুন.আত-তাগাবুন.আত-তালাক.আত-তাহরীম.আল-মুলক.আল-ক্বলাম.আল-হাক্কাহ.আল-মাআরিজ.নূহ.আল-জ্বিন.আল-মুযযাম্মিল.আল-মুদ্দাসসির.আল-ক্বিয়ামাহ.আদ-দাহর.আল-মুরসালাত.আন-নাবা.আন-নাযিয়াত.আবাসা.আত-তাকভীর.আল-ইনফিতার.আল-মুতাফফিফীন.আল-ইনশিকাক.আল-বুরূজ.আত-তারিক.আল-আলা.আল-গাশিয়াহ.আল-ফাজর.আল-বালাদ.আশ-শামস.আল-লাইল.আদ-দুহা.আল-ইনশিরাহ.আত-তীন.আল-আলাক.আল-ক্বদর.আল-বাইয়্যিনাহ.আয-যিলযাল.আল-আদিয়াত.আল-ক্বারিআহ.আত-তাকাসুর.আল-আসর.আল-হুমাযাহ.আল-ফীল.কুরাইশ.আল-মাঊন.আল-কাওসার.আল-কাফিরূন.আন-নাসর.আল-লাহাব.আল-ইখলাস.আল-ফালাক.আন-নাস'.split(
    '.'
  );

const SURAH_AYAH_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112,
  78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59,
  37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52,
  52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21,
  11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

export const DEMO_SURAHS: DemoSurahInfo[] = SURAH_NAMES_BN.map((nameBn, idx) => ({
  id: idx + 1,
  nameBn,
  ayahCount: SURAH_AYAH_COUNTS[idx],
}));

export function getDemoSurah(id: number): DemoSurahInfo {
  return DEMO_SURAHS[Math.max(0, Math.min(113, id - 1))] ?? DEMO_SURAHS[0];
}

export function formatSurahRangeBn(surahId: number, fromAyah: number, toAyah: number): string {
  return `সূরা ${getDemoSurah(surahId).nameBn} (${toBnDigits(fromAyah)}–${toBnDigits(toAyah)})`;
}

const JUZ_STARTS = [
  { juz: 1, surah: 1, ayah: 1 },
  { juz: 2, surah: 2, ayah: 142 },
  { juz: 3, surah: 2, ayah: 253 },
  { juz: 4, surah: 3, ayah: 93 },
  { juz: 5, surah: 4, ayah: 24 },
  { juz: 6, surah: 4, ayah: 148 },
  { juz: 7, surah: 5, ayah: 82 },
  { juz: 8, surah: 6, ayah: 111 },
  { juz: 9, surah: 7, ayah: 88 },
  { juz: 10, surah: 8, ayah: 41 },
  { juz: 11, surah: 9, ayah: 93 },
  { juz: 12, surah: 11, ayah: 6 },
  { juz: 13, surah: 12, ayah: 53 },
  { juz: 14, surah: 15, ayah: 1 },
  { juz: 15, surah: 17, ayah: 1 },
  { juz: 16, surah: 18, ayah: 75 },
  { juz: 17, surah: 21, ayah: 1 },
  { juz: 18, surah: 23, ayah: 1 },
  { juz: 19, surah: 25, ayah: 21 },
  { juz: 20, surah: 27, ayah: 56 },
  { juz: 21, surah: 29, ayah: 46 },
  { juz: 22, surah: 33, ayah: 31 },
  { juz: 23, surah: 36, ayah: 28 },
  { juz: 24, surah: 39, ayah: 32 },
  { juz: 25, surah: 41, ayah: 47 },
  { juz: 26, surah: 46, ayah: 1 },
  { juz: 27, surah: 51, ayah: 31 },
  { juz: 28, surah: 58, ayah: 1 },
  { juz: 29, surah: 67, ayah: 1 },
  { juz: 30, surah: 78, ayah: 1 },
];

export function getJuzNumber(surahId: number, ayah = 1): number {
  const s = Math.max(1, Math.min(114, surahId));
  const a = Math.max(1, ayah);
  let juz = 1;
  for (const item of JUZ_STARTS) {
    if (s > item.surah || (s === item.surah && a >= item.ayah)) {
      juz = item.juz;
    } else {
      break;
    }
  }
  return juz;
}

export function getJuzLabelBn(surahId: number, ayah = 1): string {
  return `পারা ${toBnDigits(getJuzNumber(surahId, ayah))}`;
}

export function getDefaultSabakiRange(
  surahId: number,
  fromAyah: number
): { surahId: number; fromAyah: number; toAyah: number } {
  if (fromAyah > 1) {
    return { surahId, fromAyah: 1, toAyah: fromAyah - 1 };
  }
  if (surahId > 1) {
    const prevId = surahId - 1;
    const prevInfo = getDemoSurah(prevId);
    return { surahId: prevId, fromAyah: 1, toAyah: Math.min(10, prevInfo.ayahCount) };
  }
  return { surahId: 114, fromAyah: 1, toAyah: 6 };
}

export function getDefaultAmukhtaRange(
  surahId: number,
  fromAyah: number,
  sabakiSurahId: number
): { surahId: number; fromAyah: number; toAyah: number } {
  const pool = [
    { surahId: 78, fromAyah: 1, toAyah: 10 },
    { surahId: 36, fromAyah: 1, toAyah: 7 },
    { surahId: 67, fromAyah: 1, toAyah: 10 },
    { surahId: 1, fromAyah: 1, toAyah: 7 },
  ];
  const juz = getJuzNumber(surahId, fromAyah);
  const ordered =
    juz === 29
      ? pool
      : juz === 30
        ? [pool[1], pool[2], pool[3]]
        : [pool[0], pool[2], pool[1], pool[3]];
  return (
    ordered.find((item) => item.surahId !== surahId && item.surahId !== sabakiSurahId) ?? pool[3]
  );
}

export function resolveStudentLessonRange(
  student: HifzStudent,
  lessonType: HifzLessonType
): { surahId: number; fromAyah: number; toAyah: number } {
  if (lessonType === 'নতুন সবক') {
    return {
      surahId: student.assignedSurahId,
      fromAyah: student.assignedFromAyah,
      toAyah: student.assignedToAyah,
    };
  }
  const sabaki =
    student.sabakiSurahId && student.sabakiFromAyah && student.sabakiToAyah
      ? {
          surahId: student.sabakiSurahId,
          fromAyah: student.sabakiFromAyah,
          toAyah: student.sabakiToAyah,
        }
      : getDefaultSabakiRange(student.assignedSurahId, student.assignedFromAyah);
  if (lessonType === 'সবকী') {
    return sabaki;
  }
  return student.amukhtaSurahId && student.amukhtaFromAyah && student.amukhtaToAyah
    ? {
        surahId: student.amukhtaSurahId,
        fromAyah: student.amukhtaFromAyah,
        toAyah: student.amukhtaToAyah,
      }
    : getDefaultAmukhtaRange(student.assignedSurahId, student.assignedFromAyah, sabaki.surahId);
}

/** Deterministic partial word hiding (20% = 1 in 5 words, 50% = every 2nd word, 100% = full blur exam) */
export function shouldMaskDemoWord(
  verseNumber: number,
  wordIndex: number,
  hidePercent: HifzHidePercent
): boolean {
  if (hidePercent === 0) return false;
  if (hidePercent === 100) return true;
  const step = hidePercent === 20 ? 5 : 2;
  const offset = (verseNumber - 1) % step;
  return (wordIndex + offset) % step === 0;
}

const FALLBACK_AYAH_MAP: Record<string, QuranVerseEntry> = {
  '67:1': {
    verseNumber: 1,
    arabic: 'تَبَـٰرَكَ ٱلَّذِى بِيَدِهِ ٱلْمُلْكُ وَهُوَ عَلَىٰ كُلِّ شَىْءٍ قَدِيرٌ',
    bnMeaning: 'অতি মহান ও শ্রেষ্ঠ তিনি, সর্বময় কর্তৃত্ব ও রাজত্ব যাঁর হাতে; তিনি সব কিছুর উপর ক্ষমতাবান।',
  },
  '67:2': {
    verseNumber: 2,
    arabic:
      'ٱلَّذِى خَلَقَ ٱلْمَوْتَ وَٱلْحَيَوٰةَ لِيَبْلُوَكُمْ أَيُّكُمْ أَحْسَنُ عَمَلًا ۚ وَهُوَ ٱلْعَزِيزُ ٱلْغَفُورُ',
    bnMeaning: 'যিনি সৃষ্টি করেছেন মরণ ও জীবন যাতে তোমাদেরকে পরীক্ষা করেন—আমলের দিক দিয়ে তোমাদের মধ্যে কে সর্বোত্তম।',
  },
  '67:3': {
    verseNumber: 3,
    arabic:
      'ٱلَّذِى خَلَقَ سَبْعَ سَمَـٰوَٰتٍ طِبَاقًا ۖ مَّا تَرَىٰ فِى خَلْقِ ٱلرَّحْمَـٰنِ مِن تَفَـٰوُتٍ ۖ فَٱرْجِعِ ٱلْبَصَرَ هَلْ تَرَىٰ مِن فُطُورٍ',
    bnMeaning: 'যিনি সৃষ্টি করেছেন সাত আসমান একটির উপর আরেকটি। দয়াময়ের সৃষ্টিতে কোনো অসামঞ্জস্য দেখতে পাবে না।',
  },
  '67:4': {
    verseNumber: 4,
    arabic: 'ثُمَّ ٱرْجِعِ ٱلْبَصَرَ كَرَّتَيْنِ يَنقَلِبْ إِلَيْكَ ٱلْبَصَرُ خَاسِئًا وَهُوَ حَسِيرٌ',
    bnMeaning: 'অতঃপর বারবার দৃষ্টি ফিরিয়ে দেখো; ক্লান্ত ও ব্যর্থ হয়ে দৃষ্টি তোমার দিকেই ফিরে আসবে।',
  },
  '67:5': {
    verseNumber: 5,
    arabic:
      'وَلَقَدْ زَيَّنَّا ٱلسَّمَآءَ ٱلدُّنْيَا بِمَصَـٰبِيحَ وَجَعَلْنَـٰهَا رُجُومًا لِّلشَّيَـٰطِينِ ۖ وَأَعْتَدْنَا لَهُمْ عَذَابَ ٱلسَّعِيرِ',
    bnMeaning: 'আমি নিকটবর্তী আকাশকে প্রদীপমালা দিয়ে সুসজ্জিত করেছি এবং শয়তানকে তাড়ানোর উপকরণ করেছি।',
  },
  '67:6': {
    verseNumber: 6,
    arabic: 'وَلِلَّذِينَ كَفَرُوا۟ بِرَبِّهِمْ عَذَابُ جَهَنَّمَ ۖ وَبِئْسَ ٱلْمَصِيرُ',
    bnMeaning: 'যারা তাদের প্রতিপালককে অস্বীকার করে তাদের জন্য রয়েছে জাহান্নামের শাস্তি।',
  },
  '67:7': {
    verseNumber: 7,
    arabic: 'إِذَآ أُلْقُوا۟ فِيهَا سَمِعُوا۟ لَهَا شَهِيقًا وَهِىَ تَفُورُ',
    bnMeaning: 'তাদেরকে যখন তাতে নিক্ষেপ করা হবে তখন তারা জাহান্নামের ভয়াবহ গর্জন শুনতে পাবে।',
  },
  '67:8': {
    verseNumber: 8,
    arabic: 'تَكَادُ تَمَيَّزُ مِنَ ٱلْغَيْظِ ۖ كُلَّمَآ أُلْقِىَ فِيهَا فَوْجٌ سَأَلَهُمْ خَزَنَتُهَآ أَلَمْ يَأْتِكُمْ نَذِيرٌ',
    bnMeaning: 'ক্রোধে জাহান্নাম ফেটে পড়ার উপক্রম হবে। রক্ষীরা জিজ্ঞেস করবে: সতর্ককারী কি আসেনি?',
  },
  '67:9': {
    verseNumber: 9,
    arabic: 'قَالُوا۟ بَلَىٰ قَدْ جَآءَنَا نَذِيرٌ فَكَذَّبْنَا وَقُلْنَا مَا نَزَّلَ ٱللَّهُ مِن شَىْءٍ إِنْ أَنتُمْ إِلَّا فِى ضَلَـٰلٍ كَبِيرٍ',
    bnMeaning: 'তারা বলবে, অবশ্যই সতর্ককারী এসেছিল, কিন্তু আমরা তাদেরকে মিথ্যাবাদী বলেছিলাম।',
  },
  '67:10': {
    verseNumber: 10,
    arabic: 'وَقَالُوا۟ لَوْ كُنَّا نَسْمَعُ أَوْ نَعْقِلُ مَا كُنَّا فِىٓ أَصْحَـٰبِ ٱلسَّعِيرِ',
    bnMeaning: 'তারা বলবে, আমরা যদি শুনতাম বা বুঝতাম তাহলে জ্বলন্ত আগুনের বাসিন্দা হতাম না।',
  },
  '36:1': { verseNumber: 1, arabic: 'يسٓ', bnMeaning: 'ইয়াসীন।' },
  '36:2': { verseNumber: 2, arabic: 'وَٱلْقُرْءَانِ ٱلْحَكِيمِ', bnMeaning: 'শপথ হিকমতপূর্ণ কুরআনের।' },
  '36:3': { verseNumber: 3, arabic: 'إِنَّكَ لَمِنَ ٱلْمُرْسَلِينَ', bnMeaning: 'তুমি অবশ্যই রসূলগণের অন্তর্ভুক্ত।' },
  '36:4': { verseNumber: 4, arabic: 'عَلَىٰ صِرَٰطٍ مُّسْتَقِيمٍ', bnMeaning: 'তুমি সরল সঠিক পথে প্রতিষ্ঠিত।' },
  '36:5': { verseNumber: 5, arabic: 'تَنزِيلَ ٱلْعَزِيزِ ٱلرَّحِيمِ', bnMeaning: 'মহাপরাক্রমশালী পরম করুণাময়ের পক্ষ থেকে অবতীর্ণ।' },
  '36:6': {
    verseNumber: 6,
    arabic: 'لِتُنذِرَ قَوْمًا مَّآ أُنذِرَ ءَابَآؤُهُمْ فَهُمْ غَـٰفِلُونَ',
    bnMeaning: 'যাতে তুমি এমন সম্প্রদায়কে সতর্ক করো যাদের পূর্বপুরুষদের সতর্ক করা হয়নি।',
  },
  '36:7': {
    verseNumber: 7,
    arabic: 'لَقَدْ حَقَّ ٱلْقَوْلُ عَلَىٰٓ أَكْثَرِهِمْ فَهُمْ لَا يُؤْمِنُونَ',
    bnMeaning: 'তাদের অধিকাংশের উপর বাণী অবধারিত হয়ে গেছে।',
  },
  '1:1': {
    verseNumber: 1,
    arabic: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ',
    bnMeaning: 'পরম করুণাময় অসীম দয়াময় আল্লাহর নামে।',
  },
  '1:2': {
    verseNumber: 2,
    arabic: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ',
    bnMeaning: 'সকল প্রশংসা জগতসমূহের প্রতিপালক আল্লাহরই জন্য।',
  },
  '1:3': {
    verseNumber: 3,
    arabic: 'ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ',
    bnMeaning: 'যিনি পরম করুণাময় অতি দয়ালু।',
  },
  '1:4': {
    verseNumber: 4,
    arabic: 'مَـٰلِكِ يَوْمِ ٱلدِّينِ',
    bnMeaning: 'যিনি প্রতিদান দিবসের মালিক।',
  },
  '1:5': {
    verseNumber: 5,
    arabic: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
    bnMeaning: 'আমরা কেবল তোমারই ইবাদত করি এবং তোমারই সাহায্য চাই।',
  },
  '1:6': {
    verseNumber: 6,
    arabic: 'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ',
    bnMeaning: 'আমাদেরকে সরল সঠিক পথ প্রদর্শন করো।',
  },
  '1:7': {
    verseNumber: 7,
    arabic: 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ',
    bnMeaning: 'তাঁদের পথ, যাদেরকে তুমি অনুগ্রহ করেছ; অভিশপ্ত ও পথভ্রষ্টদের পথ নয়।',
  },
  '78:1': {
    verseNumber: 1,
    arabic: 'عَمَّ يَتَسَآءَلُونَ',
    bnMeaning: 'তারা পরস্পরে কোন বিষয়ে জিজ্ঞাসাবাদ করছে?',
  },
  '78:2': {
    verseNumber: 2,
    arabic: 'عَنِ ٱلنَّبَإِ ٱلْعَظِيمِ',
    bnMeaning: 'সেই মহাসংবাদ সম্পর্কে,',
  },
  '78:3': {
    verseNumber: 3,
    arabic: 'ٱلَّذِى هُمْ فِيهِ مُخْتَلِفُونَ',
    bnMeaning: 'যে বিষয়ে তারা মতবিরোধ করছে।',
  },
  '78:4': {
    verseNumber: 4,
    arabic: 'كَلَّا سَيَعْلَمُونَ',
    bnMeaning: 'কখনোই না, তারা শীঘ্রই জানতে পারবে।',
  },
  '78:5': {
    verseNumber: 5,
    arabic: 'ثُمَّ كَلَّا سَيَعْلَمُونَ',
    bnMeaning: 'আবারও বলছি, তারা অচিরেই জানতে পারবে।',
  },
};

let cachedQuranMap: Record<string, QuranVerseEntry> | null = null;
let quranMapPromise: Promise<Record<string, QuranVerseEntry>> | null = null;

export async function loadFullQuranMap(): Promise<Record<string, QuranVerseEntry>> {
  if (cachedQuranMap) return cachedQuranMap;
  if (!quranMapPromise) {
    quranMapPromise = fetch(`${import.meta.env.BASE_URL}data/quran-search-index.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((rows: unknown[]) => {
        const map: Record<string, QuranVerseEntry> = {};
        for (const row of rows) {
          if (!Array.isArray(row) || typeof row[0] !== 'string') continue;
          const key = row[0];
          map[key] = {
            verseNumber: Number(key.split(':')[1] || 1),
            arabic: String(row[1] || ''),
            bnMeaning: String(row[4] || row[5] || ''),
          };
        }
        cachedQuranMap = map;
        return map;
      })
      .catch(() => FALLBACK_AYAH_MAP);
  }
  return quranMapPromise;
}

export function getVersesRangeFromMap(
  surahId: number,
  fromAyah: number,
  toAyah: number,
  map?: Record<string, QuranVerseEntry> | null
): QuranVerseEntry[] {
  const info = getDemoSurah(surahId);
  const start = Math.max(1, Math.min(info.ayahCount, fromAyah));
  const end = Math.max(start, Math.min(info.ayahCount, toAyah));
  const source = map ?? FALLBACK_AYAH_MAP;
  const out: QuranVerseEntry[] = [];
  for (let v = start; v <= end; v++) {
    const key = `${surahId}:${v}`;
    if (source[key]) out.push(source[key]);
    else if (FALLBACK_AYAH_MAP[key]) out.push(FALLBACK_AYAH_MAP[key]);
  }
  return out;
}

export const DEMO_USTADS: HifzUstad[] = [
  {
    id: 'ustad-1',
    nameBn: 'হাফেজ মাওলানা ইউসুফ আলী',
    specialtyBn: 'হিফজ বিভাগ (গ্রুপ ক)',
    phone: '+8801711000101',
    batchNameBn: 'ব্যাচ ক (ফজর-১)',
    batchScheduleBn: 'ফজরের পর ৬:০০–৭:০০ · আসরের পর ৫:০০–৬:০০',
    whatsappGroupUrl:
      'https://wa.me/8801711000101?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE%2C%20%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%9A%20%E0%A6%95%20%E0%A6%85%E0%A6%A1%E0%A6%BF%E0%A6%93%20%E0%A6%95%E0%A6%B2%E0%A7%87%20%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%20%E0%A6%B9%E0%A6%9A%E0%A7%8D%E0%A6%9B%E0%A6%BF',
  },
  {
    id: 'ustad-2',
    nameBn: 'হাফেজ ক্বারী তারিকুল ইসলাম',
    specialtyBn: 'তাজবীদ ও সবকী (গ্রুপ খ)',
    phone: '+8801711000102',
    batchNameBn: 'ব্যাচ খ (ফজর-২)',
    batchScheduleBn: 'ফজরের পর ৬:০০–৭:০০ · আসরের পর ৫:০০–৬:০০',
    whatsappGroupUrl:
      'https://wa.me/8801711000102?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE%2C%20%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%9A%20%E0%A6%96%20%E0%A6%85%E0%A6%A1%E0%A6%BF%E0%A6%93%20%E0%A6%95%E0%A6%B2%E0%A7%87%20%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%20%E0%A6%B9%E0%A6%9A%E0%A7%8D%E0%A6%9B%E0%A6%BF',
  },
  {
    id: 'ustad-3',
    nameBn: 'হাফেজ মাওলানা সাইফুল্লাহ',
    specialtyBn: 'আমুখতা ও দওর (গ্রুপ গ)',
    phone: '+8801711000103',
    batchNameBn: 'ব্যাচ গ (ফজর-৩)',
    batchScheduleBn: 'ফজরের পর ৬:০০–৭:০০ · মাগরিবের পর',
    whatsappGroupUrl:
      'https://wa.me/8801711000103?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE%2C%20%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%9A%20%E0%A6%97%20%E0%A6%85%E0%A6%A1%E0%A6%BF%E0%A6%93%20%E0%A6%95%E0%A6%B2%E0%A7%87%20%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%20%E0%A6%B9%E0%A6%9A%E0%A7%8D%E0%A6%9B%E0%A6%BF',
  },
  {
    id: 'ustad-4',
    nameBn: 'হাফেজ নাজমুল হুদা',
    specialtyBn: 'নাজেরা ও প্রাথমিক হিফজ (গ্রুপ ঘ)',
    phone: '+8801711000104',
    batchNameBn: 'ব্যাচ ঘ (আসর)',
    batchScheduleBn: 'আসরের পর ৫:০০–৬:০০ · রাত ৮:০০–৯:০০',
    whatsappGroupUrl:
      'https://wa.me/8801711000104?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE%2C%20%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%9A%20%E0%A6%98%20%E0%A6%85%E0%A6%A1%E0%A6%BF%E0%A6%93%20%E0%A6%95%E0%A6%B2%E0%A7%87%20%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%20%E0%A6%B9%E0%A6%9A%E0%A7%8D%E0%A6%9B%E0%A6%BF',
  },
  {
    id: 'ustad-5',
    nameBn: 'হাফেজ জুবায়ের আহমাদ',
    specialtyBn: 'সবক ও ইয়াদ (গ্রুপ ঙ)',
    phone: '+8801711000105',
    batchNameBn: 'ব্যাচ ঙ (ফজর-৪)',
    batchScheduleBn: 'ফজরের পর ৬:০০–৭:০০ · আসরের পর ৫:০০–৬:০০',
    whatsappGroupUrl:
      'https://wa.me/8801711000105?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE%2C%20%E0%A6%AC%E0%A7%8D%E0%A6%AF%E0%A6%BE%E0%A6%9A%20%E0%A6%99%20%E0%A6%85%E0%A6%A1%E0%A6%BF%E0%A6%93%20%E0%A6%95%E0%A6%B2%E0%A7%87%20%E0%A6%AF%E0%A7%81%E0%A6%95%E0%A7%8D%E0%A6%A4%20%E0%A6%B9%E0%A6%9A%E0%A7%8D%E0%A6%9B%E0%A6%BF',
  },
];

const STUDENT_NAMES_BN =
  'আবদুল্লাহ আল-মাহমুদ.মুহাম্মাদ ইব্রাহিম খলিল.আহমাদুল্লাহ বিন হাসান.তাওহীদুল ইসলাম সাদ.ওমর ফারুক নিহাল.আনাস বিন মালেক.তালহা জুবায়ের.সাঈদ ইবনুল আস.আবু বকর সিদ্দিক.হামজা ইবনে তারেক.রায়হানুল জান্নাত.ফাহিম মুনতাসির.তানভীর আহমাদ.সাকিবুল হাসান.নাফিউল ইসলাম.মুয়াজ ইবনে জাবাল.হাসান আল-বান্না.জুবায়ের আল-মাহদী.সালমান আল-ফারসী.আশরাফুল আলম.ইয়াসিন আরাফাত.রাকিবুল ইসলাম.মাহফুজুর রহমান.হুযাইফা বিন ইয়ামান.মাসউদ ইবনে সাদ.মাহবুবুল হক.সাইফুদ্দীন খালেদ.শাহাদাত হোসাইন.জাকারিয়া আল-আমিন.নুমান বিন সাবিত.আরিফুল ইসলাম.শরিফুজ্জামান.মোস্তাফিজুর রহমান.ইসমাইল হোসেন.কামরুল হাসান'.split(
    '.'
  );

const PARA_POOL = ['পারা ২৯', 'পারা ২২', 'পারা ৩০', 'পারা ১', 'পারা ২৮', 'পারা ১৮', 'পারা ১৫'];

const DEFAULT_ASSIGNMENTS: Array<{
  surahId: number;
  from: number;
  to: number;
  lessonType: HifzLessonType;
}> = [
  { surahId: 67, from: 1, to: 5, lessonType: 'নতুন সবক' },
  { surahId: 67, from: 6, to: 10, lessonType: 'সবকী' },
  { surahId: 36, from: 1, to: 7, lessonType: 'আমুখতা' },
  { surahId: 1, from: 1, to: 7, lessonType: 'সবকী' },
];

export const DEMO_STUDENTS: HifzStudent[] = STUDENT_NAMES_BN.map((nameBn, idx) => {
  const ustad = DEMO_USTADS[Math.floor(idx / 7)];
  const a = DEFAULT_ASSIGNMENTS[idx % DEFAULT_ASSIGNMENTS.length];
  return {
    id: `stu-${idx + 1}`,
    roll: idx + 1,
    nameBn,
    ustadId: ustad.id,
    paraBn: PARA_POOL[idx % PARA_POOL.length],
    assignedSurahId: a.surahId,
    assignedFromAyah: a.from,
    assignedToAyah: a.to,
    assignedLessonType: a.lessonType,
    guardianPhone: `+8801811${String(100001 + idx).padStart(6, '0')}`,
  };
});

export const DEFAULT_STORAGE_CONFIG: HifzStorageConfig = {
  academyNameBn: 'দারুল হিফজ ওয়াত-তাদাব্বুর একাডেমি',
  academyCode: 'DARUL-2026',
  storageMode: 'server',
  retentionHours: 48,
  gdriveEmail: 'darulhifz.madrasa@gmail.com',
  gdriveFolderName: 'Tadabbur-Hifz-Archive-2026',
  gdriveConnected: false,
  liveAudioEngine: 'jitsi-ffmuc',
  customVpsJitsiDomain: '',
};

export function createInitialLiveRooms(students: HifzStudent[] = DEMO_STUDENTS): Record<string, HifzLiveRoom> {
  const rooms: Record<string, HifzLiveRoom> = {};
  DEMO_USTADS.forEach((ustad, idx) => {
    const batch = students.filter((s) => s.ustadId === ustad.id);
    const micStates: Record<string, MicStateKind> = {};
    const isLive = idx !== 3;
    batch.forEach((stu, sIdx) => {
      if (isLive && sIdx === 0) micStates[stu.id] = 'speaking';
      else if (isLive && sIdx === 2) micStates[stu.id] = 'hand_raised';
      else micStates[stu.id] = 'muted';
    });
    rooms[ustad.id] = {
      ustadId: ustad.id,
      isLive,
      startedAtLabel: isLive ? 'সকাল ০৬:০৫ থেকে চলছে' : 'আসরের পর ৫:০০ শুরু হবে',
      activeReciterStudentId: isLive && batch[0] ? batch[0].id : null,
      micStates,
    };
  });
  return rooms;
}

const MISSING_INITIAL_INDEXES = new Set([4, 5, 12, 13, 19, 20, 26, 27, 33, 34]);

export function createInitialSubmissions(): HifzSubmission[] {
  const now = Date.now();
  const list: HifzSubmission[] = [
    {
      id: 'sub-101',
      studentId: 'stu-1',
      surahId: 67,
      fromAyah: 1,
      toAyah: 5,
      lessonType: 'নতুন সবক',
      submittedAtLabel: 'আজ সকাল ০৯:১৫',
      createdAtMs: now - 2700000,
      durationSec: 84,
      fileSizeKb: 215,
      peekCount: 0,
      hiddenMushafUsed: true,
      hidePercentUsed: 100,
      audioUrl: getSampleAyahAudioUrl(67, 1),
      audioSourceType: 'sample',
      status: 'pending',
      score: null,
      wordMarks: {},
      ustadNote: '',
      nextSabaqBn: 'সূরা আল-মুলক (৬–১০)',
      autoDeleteHoursLeft: 48,
    },
    {
      id: 'sub-102',
      studentId: 'stu-2',
      surahId: 67,
      fromAyah: 6,
      toAyah: 10,
      lessonType: 'সবকী',
      submittedAtLabel: 'আজ সকাল ০৮:৪০',
      createdAtMs: now - 4800000,
      durationSec: 112,
      fileSizeKb: 288,
      peekCount: 1,
      hiddenMushafUsed: true,
      hidePercentUsed: 50,
      audioUrl: getSampleAyahAudioUrl(67, 6),
      audioSourceType: 'sample',
      status: 'pending',
      score: null,
      wordMarks: {},
      ustadNote: '',
      nextSabaqBn: 'সূরা আল-মুলক (১১–১৫)',
      autoDeleteHoursLeft: 48,
    },
    {
      id: 'sub-103',
      studentId: 'stu-3',
      surahId: 36,
      fromAyah: 1,
      toAyah: 7,
      lessonType: 'আমুখতা',
      submittedAtLabel: 'আজ সকাল ০৭:৫৫',
      createdAtMs: now - 8100000,
      durationSec: 96,
      fileSizeKb: 240,
      peekCount: 0,
      hiddenMushafUsed: true,
      hidePercentUsed: 100,
      audioUrl: getSampleAyahAudioUrl(36, 2),
      audioSourceType: 'sample',
      status: 'reviewed',
      score: 9.5,
      wordMarks: { '2-1': 'tajweed' },
      ustadNote: 'মাশাআল্লাহ চমৎকার মুখস্থ হয়েছে। ২ নম্বর আয়াতে মদ ওয়াজিব একটু লম্বা করবেন।',
      nextSabaqBn: 'সূরা ইয়াসিন (৮–১৫)',
      autoDeleteHoursLeft: 38,
    },
    {
      id: 'sub-104',
      studentId: 'stu-4',
      surahId: 1,
      fromAyah: 1,
      toAyah: 7,
      lessonType: 'সবকী',
      submittedAtLabel: 'আজ সকাল ০৭:১০',
      createdAtMs: now - 10800000,
      durationSec: 68,
      fileSizeKb: 175,
      peekCount: 2,
      hiddenMushafUsed: true,
      hidePercentUsed: 20,
      audioUrl: getSampleAyahAudioUrl(1, 1),
      audioSourceType: 'sample',
      status: 'retry',
      score: 6,
      wordMarks: { '7-2': 'major', '7-7': 'tajweed' },
      ustadNote: '৭ নম্বর আয়াতে ২টি শব্দে তাড়াহুড়ো হয়েছে ও উঁকি দিয়েছেন। বিকেলে আবার শুনিয়ে দেবেন।',
      nextSabaqBn: 'পুনরায়: সূরা আল-ফাতিহা (১–৭)',
      autoDeleteHoursLeft: 40,
    },
  ];

  DEMO_STUDENTS.slice(4).forEach((stu, offset) => {
    const idx = offset + 4;
    if (MISSING_INITIAL_INDEXES.has(idx)) return;
    const isReviewed = idx % 4 !== 0;
    const isRetry = idx === 11 || idx === 22;
    const dur = 75 + ((idx * 19) % 70);
    const kb = Math.round(dur * 2.5);
    list.push({
      id: `sub-${200 + idx}`,
      studentId: stu.id,
      surahId: stu.assignedSurahId,
      fromAyah: stu.assignedFromAyah,
      toAyah: stu.assignedToAyah,
      lessonType: stu.assignedLessonType,
      submittedAtLabel: `আজ সকাল ${toBnDigits(String(6 + (idx % 4)).padStart(2, '0'))}:${toBnDigits(
        String(10 + ((idx * 7) % 45)).padStart(2, '0')
      )}`,
      createdAtMs: now - (200 + idx * 14) * 60 * 1000,
      durationSec: dur,
      fileSizeKb: kb,
      peekCount: isRetry ? 2 : Number(idx % 5 === 0),
      hiddenMushafUsed: true,
      hidePercentUsed: 100,
      audioUrl: getSampleAyahAudioUrl(stu.assignedSurahId, stu.assignedFromAyah),
      audioSourceType: 'sample',
      status: isRetry ? 'retry' : isReviewed ? 'reviewed' : 'pending',
      score: isRetry ? 6.5 : isReviewed ? Number((8.5 + (idx % 3) * 0.5).toFixed(1)) : null,
      wordMarks: isRetry
        ? { [`${stu.assignedFromAyah}-1`]: 'major' }
        : isReviewed
          ? { [`${stu.assignedFromAyah}-2`]: 'tajweed' }
          : {},
      ustadNote: isRetry
        ? 'আমুখতা আরেকবার মুখস্থ দেখে পুনরায় রেকর্ড করে পাঠান।'
        : isReviewed
          ? 'মাশাআল্লাহ সুন্দর পড়া হয়েছে। কাল পরের অংশ দেবেন।'
          : '',
      nextSabaqBn: isRetry ? 'একই সবক পুনরাবৃত্তি' : 'পরবর্তী ৫ আয়াত',
      autoDeleteHoursLeft: isReviewed ? 36 - (idx % 12) : 48,
    });
  });

  return list;
}
