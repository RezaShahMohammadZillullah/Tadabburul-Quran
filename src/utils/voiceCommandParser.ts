import { NavTab } from '../types/app';

export type DuaSectionTab = 'rabbana' | 'asma' | 'azkar';
export type DuaVoiceAudioMode = 'arabic' | 'arabic-bangla' | 'arabic-english';
export type HifzHidePercent = 0 | 20 | 50 | 100;
export type HifzDifficultyStage = 'easy' | 'medium' | 'pro';

export interface ParsedVoiceCommand {
  tab?: NavTab;
  duaSection?: DuaSectionTab;
  audioMode?: DuaVoiceAudioMode;
  rangeStart?: number;
  rangeEnd?: number;
  action?: 'play' | 'stop';
  hifzHidePercent?: HifzHidePercent;
  hifzDifficulty?: HifzDifficultyStage;
  summaryBn: string;
  summaryEn: string;
  matched: boolean;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const WORD_NUMBERS: Record<string, number> = {
  'এক': 1,
  'দুই': 2,
  'তিন': 3,
  'চার': 4,
  'পাঁচ': 5,
  'পাচ': 5,
  'ছয়': 6,
  'ছয়': 6,
  'সাত': 7,
  'আট': 8,
  'নয়': 9,
  'নয়': 9,
  'দশ': 10,
  'এগারো': 11,
  'এগার': 11,
  'বারো': 12,
  'বার': 12,
  'তেরো': 13,
  'তের': 13,
  'চৌদ্দ': 14,
  'পনেরো': 15,
  'পনের': 15,
  'ষোলো': 16,
  'ষোল': 16,
  'সতেরো': 17,
  'সতের': 17,
  'আঠারো': 18,
  'আঠার': 18,
  'উনিশ': 19,
  'বিশ': 20,
  'পঁচিশ': 25,
  'তিরিশ': 30,
  'ত্রিশ': 30,
  'বত্রিশ': 32,
  'চল্লিশ': 40,
  'পঞ্চাশ': 50,
  'নিরানব্বই': 99,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
};

function normalizeDigitsAndWords(raw: string): string {
  let out = raw.toLowerCase().trim();
  for (let i = 0; i < BN_DIGITS.length; i++) {
    out = out.split(BN_DIGITS[i]).join(String(i));
  }
  return out.replace(/\s+/g, ' ');
}

function extractSerialRange(norm: string): { start?: number; end?: number } {
  // Remove percentage expressions (0%, 20%, 50%, 100%) and section names (40 rabbana, 99 name)
  // before extracting serial playback ranges
  let cleaned = norm
    .replace(/\b(40|৪০)\s*(রাব্বানা|রব্বানা|রাব্বানাতে|rabbana)/g, ' ')
    .replace(/\b(99|৯৯)\s*(নাম|নামে|নামের|names?|asma)/g, ' ')
    .replace(/\b(0|20|50|100)\s*(%|পার্সেন্ট|পারসেন্ট|percent)/g, ' ');

  // Replace word numbers with numerals for clean pattern matching
  for (const [word, num] of Object.entries(WORD_NUMBERS)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleaned = cleaned.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'g'), `$1${num}`);
  }

  // Range pattern: X থেকে Y / X to Y / X হতে Y / X - Y
  const rangeMatch = cleaned.match(
    /(\d{1,3})\s*(?:থেকে|হতে|পর্যন্ত|to|-|–)\s*(\d{1,3})/
  );
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (a >= 1 && b >= 1 && a <= 99 && b <= 99) {
      return a <= b ? { start: a, end: b } : { start: b, end: a };
    }
  }

  // Single serial number (e.g. "5 নম্বর শোনাও", "serial 10")
  const singleMatch = cleaned.match(
    /(?:সিরিয়াল|সিরিয়াল|নম্বর|নাম্বার|serial|number|#)\s*(\d{1,3})|(\d{1,3})\s*(?:নম্বর|নাম্বার)\b/
  );
  if (singleMatch) {
    const num = Number(singleMatch[1] || singleMatch[2]);
    if (num >= 1 && num <= 99) {
      return { start: num, end: num };
    }
  }

  return {};
}

export function parseVoiceCommand(rawText: string): ParsedVoiceCommand {
  const norm = normalizeDigitsAndWords(rawText);
  const result: ParsedVoiceCommand = {
    summaryBn: '',
    summaryEn: '',
    matched: false,
  };

  if (!norm) return result;

  // 1. Stop action check
  if (
    /(থাম|থামা|বন্ধ কর|স্টপ|\bstop\b|\bpause\b)/i.test(norm) &&
    !/(লুকা|হাইড|hide)/i.test(norm)
  ) {
    result.action = 'stop';
    result.matched = true;
  }

  // 2. Dua sub-sections (deep routing directly into Dua -> 40 Rabbana / 99 Names / Daily Azkar)
  if (/(রাব্বানা|রব্বানা|40\s*রাব্বানা|rabbana)/i.test(norm)) {
    result.tab = 'dua';
    result.duaSection = 'rabbana';
    result.matched = true;
  } else if (
    /(99\s*নাম|আসমাউল\s*হুসনা|আসমা|99\s*names|asmaul\s*husna)/i.test(norm)
  ) {
    result.tab = 'dua';
    result.duaSection = 'asma';
    result.matched = true;
  } else if (/(ডেইলি\s*আজকার|আজকার|azkar|adhkar)/i.test(norm)) {
    result.tab = 'dua';
    result.duaSection = 'azkar';
    result.matched = true;
  } else if (/(দোয়া|দোয়া|দুআ|\bdua\b|\bduas\b)/i.test(norm)) {
    result.tab = 'dua';
    result.matched = true;
  }

  // 3. Top-level tab navigation
  if (!result.tab) {
    if (/(কিবলা|কেবলা|কম্পাস|qibla|compass)/i.test(norm)) {
      result.tab = 'qibla';
      result.matched = true;
    } else if (/(কুরআন|কোরআন|quran|qur'an)/i.test(norm)) {
      result.tab = 'quran';
      result.matched = true;
    } else if (/(কায়দা|কায়দা|নূরানী|নাদিয়া|নাদিয়া|qaida|qaaida|noorani)/i.test(norm)) {
      result.tab = 'qaida';
      result.matched = true;
    } else if (/(হিফজ|মুখস্থ|hifz|memoriz)/i.test(norm)) {
      result.tab = 'hifz';
      result.matched = true;
    } else if (/(নামাজ|নামায|ওয়াক্ত|ওয়াক্ত|prayer|salat|salah)/i.test(norm)) {
      result.tab = 'prayers';
      result.matched = true;
    } else if (/(সেটিং|সেটিংস|settings)/i.test(norm)) {
      result.tab = 'settings';
      result.matched = true;
    }
  }

  // 4. Audio language / meaning mode. Accept Bangla and Romanized Bangla phrasing.
  const asksArabicBangla =
    /(শুধু\s*আরবি|arabic\s*only|only\s*arabic)/i.test(norm) === false &&
    /(আরবি.*বাংলা|বাংলা.*আরবি|বাংলা\s*ও\s*আরবি|আরবি\s*ও\s*বাংলা|বাংলা\s*অর্থ|অর্থ\s*সহ|অর্থসহ|arabic.*bangla|bangla.*arabic|arbi.*bangla|bangla.*arbi|bangla\s*and\s*arabic|arabic\s*and\s*bangla|(?:ortho|orthho)\s*(?:soho|shoho)|meaning\s*(?:soho|shoho)|with\s+meaning)/i.test(norm);

  if (/(শুধু\s*আরবি|arabic\s*only|only\s*arabic)/i.test(norm)) {
    result.audioMode = 'arabic';
    result.matched = true;
  } else if (
    /(আরবি.*ইংরেজি|ইংরেজি\s*অর্থ|arabic.*english|english\s*meaning)/i.test(norm)
  ) {
    result.audioMode = 'arabic-english';
    result.matched = true;
  } else if (asksArabicBangla) {
    result.audioMode = 'arabic-bangla';
    result.tab = result.tab ?? 'quran';
    result.matched = true;
  }

  // 5. Serial range extraction
  const range = extractSerialRange(norm);
  if (range.start !== undefined && range.end !== undefined) {
    result.rangeStart = range.start;
    result.rangeEnd = range.end;
    result.action = result.action ?? 'play';
    result.matched = true;
  }

  // Quran recitation commands commonly arrive as short Romanized Bangla phrases.
  // Treat "tilwat koro", "tilawat korun", "poro", and similar forms as Quran playback.
  const asksQuranRecitation =
    /(তিলাওয়াত|তিলাওয়াত|তেলাওয়াত|তেলাওয়াত|কুরআন.*(?:পড়|পড়|শোন)|কোরআন.*(?:পড়|পড়|শোন))/i.test(norm) ||
    /\b(?:tilwat|tilawat|tilawaat|tilawatun|poro|porun|poren|recite)\b/i.test(norm);

  if (asksQuranRecitation) {
    result.tab = result.tab ?? 'quran';
    result.action = result.action ?? 'play';
    result.matched = true;
  }

  // Preserve existing play triggers for Dua and other audio sections.
  if (
    !result.action &&
    /(শোনা|শোনাও|চালা|চালাও|পড়|পড়|পড়াও|পড়াও|\bplay\b|\brecite\b|\bshuno\b|\bshonaw\b)/i.test(norm)
  ) {
    result.action = 'play';
    result.matched = true;
  }

  // 6. Hifz progressive hiding & difficulty stage.
  // Digit boundaries are required: without them, "50 percent" also matches "0 percent".
  if (
    /(সব\s*দেখাও|show\s*all|(?:^|[^0-9])0\s*(?:%|পার্সেন্ট|পারসেন্ট|percent)(?![0-9]))/i.test(norm)
  ) {
    result.hifzHidePercent = 0;
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  } else if (
    /(?:^|[^0-9])20\s*(?:%|পার্সেন্ট|পারসেন্ট|percent)(?![0-9])/i.test(norm)
  ) {
    result.hifzHidePercent = 20;
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  } else if (
    /(?:^|[^0-9])50\s*(?:%|পার্সেন্ট|পারসেন্ট|percent)(?![0-9])/i.test(norm)
  ) {
    result.hifzHidePercent = 50;
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  } else if (
    /(সব\s*লুকা|hide\s*all|blind|(?:^|[^0-9])100\s*(?:%|পার্সেন্ট|পারসেন্ট|percent)(?![0-9]))/i.test(norm)
  ) {
    result.hifzHidePercent = 100;
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  }

  if (/(সহজ\s*লেভেল|নতুন\s*ছাত্র|\beasy\b|\bbeginner\b)/i.test(norm)) {
    result.hifzDifficulty = 'easy';
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  } else if (/(মাঝারি\s*লেভেল|\bmedium\b|\bintermediate\b)/i.test(norm)) {
    result.hifzDifficulty = 'medium';
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  } else if (/(প্রফেশনাল|প্রো\s*লেভেল|\bpro\b|\bprofessional\b|\bstrict\b)/i.test(norm)) {
    result.hifzDifficulty = 'pro';
    result.tab = result.tab ?? 'hifz';
    result.matched = true;
  }

  // Friendly confirmation summary
  if (result.matched) {
    const partsBn: string[] = [];
    const partsEn: string[] = [];
    if (result.duaSection) {
      const secBn =
        result.duaSection === 'rabbana'
          ? '৪০ রাব্বানা'
          : result.duaSection === 'asma'
          ? '৯৯ নাম'
          : 'ডেইলি আজকার';
      const secEn =
        result.duaSection === 'rabbana'
          ? '40 Rabbana'
          : result.duaSection === 'asma'
          ? '99 Names'
          : 'Daily Azkar';
      partsBn.push(secBn);
      partsEn.push(secEn);
    } else if (result.tab) {
      const tabNamesBn: Record<NavTab, string> = {
        prayers: 'নামাজ',
        qibla: 'কেবলা',
        quran: 'কুরআন',
        hifz: 'হিফজ',
        qaida: 'কায়দা',
        dua: 'দোয়া',
        settings: 'সেটিংস',
      };
      partsBn.push(`${tabNamesBn[result.tab]} ট্যাব`);
      partsEn.push(`${result.tab} tab`);
    }
    if (result.audioMode) {
      partsBn.push(
        result.audioMode === 'arabic'
          ? 'শুধু আরবি'
          : result.audioMode === 'arabic-bangla'
          ? 'আরবি ও বাংলা'
          : 'আরবি ও ইংরেজি'
      );
      partsEn.push(result.audioMode);
    }
    if (result.rangeStart !== undefined && result.rangeEnd !== undefined) {
      partsBn.push(`#${result.rangeStart}–#${result.rangeEnd}`);
      partsEn.push(`#${result.rangeStart}–#${result.rangeEnd}`);
    }
    if (result.hifzHidePercent !== undefined) {
      partsBn.push(`${result.hifzHidePercent}% হাইড`);
      partsEn.push(`${result.hifzHidePercent}% hide`);
    }
    if (result.hifzDifficulty) {
      partsBn.push(`লেভেল: ${result.hifzDifficulty}`);
      partsEn.push(`stage: ${result.hifzDifficulty}`);
    }
    if (result.action === 'stop') {
      partsBn.push('অডিও থামানো হয়েছে');
      partsEn.push('stopped');
    } else if (result.action === 'play') {
      partsBn.push('চালু হচ্ছে');
      partsEn.push('playing');
    }
    result.summaryBn = partsBn.join(' · ') || 'নির্দেশ কার্যকর হয়েছে';
    result.summaryEn = partsEn.join(' · ') || 'Command applied';
  }

  return result;
}
