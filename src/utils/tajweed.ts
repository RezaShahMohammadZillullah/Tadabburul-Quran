export type TajweedRule = 'ghunnah' | 'ikhfa' | 'qalqalah' | 'madd' | 'silent';

export interface TajweedSegment {
  text: string;
  rule: TajweedRule | null;
}

export interface ParsedTajweedWord {
  segments: TajweedSegment[];
  primaryRule: TajweedRule | null;
}

const RULE_PRIORITY: Record<TajweedRule, number> = {
  ghunnah: 5,
  ikhfa: 4,
  qalqalah: 3,
  madd: 2,
  silent: 1,
};

function mapRawTajweedClass(rawClass: string): TajweedRule | null {
  const c = rawClass.trim().toLowerCase();
  if (!c) return null;
  if (
    c === 'ghunnah' ||
    c === 'idgham_ghunnah' ||
    c === 'idgham_shafawi' ||
    c === 'idgham_mutajanisayn' ||
    c === 'idgham_mutaqaribayn'
  ) {
    return 'ghunnah';
  }
  if (c === 'ikhafa' || c === 'ikhafa_shafawi' || c === 'iqlab') {
    return 'ikhfa';
  }
  if (c === 'qalqalah' || c === 'qalaqah') {
    return 'qalqalah';
  }
  if (c.startsWith('madda_')) {
    return 'madd';
  }
  if (c === 'idgham_wo_ghunnah') {
    return 'silent';
  }
  return null;
}

export const TAJWEED_ARABIC_CLASS: Record<TajweedRule, string> = {
  ghunnah: 'text-emerald-600 dark:text-emerald-400',
  ikhfa: 'text-amber-600 dark:text-amber-400',
  qalqalah: 'text-blue-600 dark:text-sky-400',
  madd: 'text-rose-600 dark:text-rose-400',
  silent: 'text-purple-500 dark:text-purple-300',
};

export const TAJWEED_BANGLA_WORD_CLASS: Record<TajweedRule, string> = {
  ghunnah: 'text-emerald-700 dark:text-emerald-300 font-semibold',
  ikhfa: 'text-amber-700 dark:text-amber-300 font-semibold',
  qalqalah: 'text-blue-700 dark:text-sky-300 font-semibold',
  madd: 'text-rose-700 dark:text-rose-300 font-semibold',
  silent: 'text-purple-600 dark:text-purple-300',
};

export const TAJWEED_LEGEND_ITEMS: Array<{
  rule: TajweedRule;
  dotClass: string;
  labelBn: string;
  labelEn: string;
}> = [
  {
    rule: 'ghunnah',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    labelBn: 'গুন্নাহ ও ইদগাম বা-গুন্নাহ',
    labelEn: 'Ghunnah & Idgham w/ Ghunnah',
  },
  {
    rule: 'ikhfa',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    labelBn: 'ইখফা ও ইক্বলাব',
    labelEn: 'Ikhfa & Iqlab',
  },
  {
    rule: 'qalqalah',
    dotClass: 'bg-blue-600 dark:bg-sky-400',
    labelBn: 'কলক্বলাহ',
    labelEn: 'Qalqalah',
  },
  {
    rule: 'madd',
    dotClass: 'bg-rose-600 dark:bg-rose-400',
    labelBn: 'মাদ্দ (টান)',
    labelEn: 'Madd (Elongation)',
  },
  {
    rule: 'silent',
    dotClass: 'bg-purple-500 dark:bg-purple-300',
    labelBn: 'ইদগাম বিলা-গুন্নাহ',
    labelEn: 'Idgham Bila-Ghunnah',
  },
];

function appendSegment(target: TajweedSegment[], text: string, rule: TajweedRule | null): void {
  if (!text) return;
  const last = target[target.length - 1];
  if (last && last.rule === rule) {
    last.text += text;
  } else {
    target.push({ text, rule });
  }
}

export function getPrimaryTajweedRule(segments: TajweedSegment[]): TajweedRule | null {
  let best: TajweedRule | null = null;
  let bestScore = 0;
  for (const seg of segments) {
    if (!seg.rule) continue;
    const score = RULE_PRIORITY[seg.rule] ?? 0;
    if (score > bestScore) {
      bestScore = score;
      best = seg.rule;
    }
  }
  return best;
}

/**
 * Parses Quran.com `text_uthmani_tajweed` markup into per-word TajweedSegment arrays,
 * skipping the trailing verse-end marker (<span class=end>...</span>).
 */
export function parseVerseTajweedToWords(rawTajweedHtml: string): ParsedTajweedWord[] {
  if (!rawTajweedHtml) return [];
  const cleaned = rawTajweedHtml
    .replace(/<span\s+class\s*=\s*["']?end["']?[^>]*>[\s\S]*?<\/span>/gi, '')
    .trim();

  const rawWords: Array<TajweedSegment[] & { _markerOnly?: boolean }> = [];
  let currentWord: TajweedSegment[] = [];
  const ruleStack: Array<TajweedRule | null> = [];
  const tokenRegex = /(<\/?(?:tajweed|span|rule)[^>]*>)|(\s+)|([^<\s]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const [, tag, space, text] = match;
    if (tag) {
      if (tag.startsWith('</')) {
        if (ruleStack.length > 0) ruleStack.pop();
      } else {
        const classMatch = tag.match(/class\s*=\s*["']?([a-z0-9_-]+)["']?/i);
        const mapped = classMatch ? mapRawTajweedClass(classMatch[1]) : null;
        ruleStack.push(mapped);
      }
      continue;
    }
    if (space) {
      if (currentWord.length > 0) {
        rawWords.push(currentWord);
        currentWord = [];
      }
      continue;
    }
    if (text) {
      let activeRule: TajweedRule | null = null;
      for (let i = ruleStack.length - 1; i >= 0; i--) {
        if (ruleStack[i]) {
          activeRule = ruleStack[i];
          break;
        }
      }
      appendSegment(currentWord, text, activeRule);
    }
  }

  if (currentWord.length > 0) rawWords.push(currentWord);

  // Merge standalone Quranic pause/hizb markers (e.g. ۞) onto the following word so word count aligns with Quran.com words[]
  const mergedWords: TajweedSegment[][] = [];
  for (let w of rawWords) {
    const plain = w.map((x) => x.text).join('');
    if (mergedWords.length > 0 && (mergedWords[mergedWords.length - 1] as { _markerOnly?: boolean })._markerOnly) {
      const prev = mergedWords.pop()!;
      w = [...prev, { text: ' ', rule: null }, ...w];
    }
    if (/^[\u06DE\u06D6-\u06ED\s]+$/.test(plain)) {
      (w as TajweedSegment[] & { _markerOnly?: boolean })._markerOnly = true;
    }
    mergedWords.push(w);
  }

  return mergedWords.map((segments) => ({
    segments,
    primaryRule: getPrimaryTajweedRule(segments),
  }));
}

const NON_LEFT_JOINING_AR = new Set([
  'ا',
  'أ',
  'إ',
  'آ',
  'ٱ',
  'ٲ',
  'د',
  'ذ',
  'ر',
  'ز',
  'و',
  'ؤ',
  'ة',
  'ى',
  'ە',
  '\u06E5',
  '\u06E6',
]);

/**
 * Inserts Zero-Width Joiner (\u200D) across colored Tajweed <span> boundaries
 * whenever the preceding Arabic letter connects leftward, preventing broken cursives.
 */
export function joinArabicTajweedSegments(segments: TajweedSegment[]): TajweedSegment[] {
  if (!segments || segments.length <= 1) return segments;
  const lastBaseChar = (text: string): string | null => {
    let found: string | null = null;
    for (const ch of Array.from(text)) {
      if (AR_BASE_LETTER_RE.test(ch) || ch === '\u0640' || ch === '\u06E5' || ch === '\u06E6') {
        found = ch;
      }
    }
    return found;
  };
  const firstBaseChar = (text: string): string | null => {
    for (const ch of Array.from(text)) {
      if (AR_BASE_LETTER_RE.test(ch) || ch === '\u0640' || ch === '\u06E5' || ch === '\u06E6') {
        return ch;
      }
    }
    return null;
  };

  const out = segments.map((s) => ({ text: s.text, rule: s.rule }));
  for (let i = 0; i < out.length - 1; i++) {
    const a = lastBaseChar(out[i].text);
    const b = firstBaseChar(out[i + 1].text);
    if (a && b && !NON_LEFT_JOINING_AR.has(a) && b !== '\u06E5' && b !== '\u06E6') {
      out[i].text += '\u200D';
      out[i + 1].text = '\u200D' + out[i + 1].text;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Letter-level Tajweed alignment for Indo-Pak Arabic script
// ---------------------------------------------------------------------------

const AR_BASE_LETTER_RE =
  /[\u0621-\u064A\u066E\u066F\u0671-\u06D3\u06EE\u06EF\u06FA-\u06FC\u06FF]/;
const AR_COMBINING_MARK_RE =
  /[\u064B-\u065F\u0670\u06DF-\u06E8\u06EA-\u06ED\u08F0-\u08F2]/;

function canonicalArabicBase(ch: string): string {
  switch (ch) {
    case '\u0671': // ٱ
    case '\u0623': // أ
    case '\u0625': // إ
    case '\u0622': // آ
    case '\u0672':
    case '\u0673':
    case '\u0675':
      return 'ا';
    case '\u06AA': // ڪ
    case '\u06A9': // ک
      return 'ك';
    case '\u06CC': // ی
    case '\u0649': // ى
    case '\u0626': // ئ
    case '\u066E': // ٮ
      return 'ي';
    case '\u0629': // ة
    case '\u06C1':
    case '\u06BE':
      return 'ه';
    case '\u0624': // ؤ
      return 'و';
    default:
      return ch;
  }
}

interface ArabicClusterUnit {
  text: string;
  base: string;
  canonical: string;
  isBase: boolean;
  isTatweel: boolean;
  hasDaggerAlif: boolean;
  rule: TajweedRule | null;
}

function tokenizeArabicWithRules(
  segments: TajweedSegment[]
): ArabicClusterUnit[] {
  const units: ArabicClusterUnit[] = [];

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx];
    const hasFollowingBaseInWord = segments
      .slice(sIdx)
      .some((later, offset) => {
        const txt = offset === 0 ? later.text : later.text;
        return Array.from(txt).some((c) => AR_BASE_LETTER_RE.test(c));
      });

    const segChars = Array.from(seg.text);
    for (let cIdx = 0; cIdx < segChars.length; cIdx++) {
      const ch = segChars[cIdx];
      if (AR_COMBINING_MARK_RE.test(ch)) {
        const last = units[units.length - 1];
        if (last && last.isBase) {
          last.text += ch;
          if (ch === '\u0670') last.hasDaggerAlif = true;

          // Check if any base letter follows this mark inside the remaining word
          const baseAfterThisMark =
            segChars.slice(cIdx + 1).some((c) => AR_BASE_LETTER_RE.test(c)) ||
            (sIdx + 1 < segments.length && hasFollowingBaseInWord &&
              segments.slice(sIdx + 1).some((later) =>
                Array.from(later.text).some((c) => AR_BASE_LETTER_RE.test(c))
              ));

          // Only standalone Tajweed diacritics (dagger alif, maddah, small waw/ya, iqlab meem)
          // or terminal tanween with NO trailing alif/base letter should color an uncolored base letter.
          // Leading short vowels (َ ِ ُ ْ ّ) inside <tajweed> tags must NOT bleed onto preceding consonants (e.g. ش in 67:1).
          const isStandaloneTajweedMark =
            ch === '\u0670' ||
            ch === '\u0653' ||
            ch === '\u06E5' ||
            ch === '\u06E6' ||
            ch === '\u06E2' ||
            ch === '\u06ED';
          const isTerminalTanweenOnly =
            !baseAfterThisMark &&
            (ch === '\u064B' || ch === '\u064C' || ch === '\u064D');

          if (isStandaloneTajweedMark || isTerminalTanweenOnly) {
            if (!last.rule && seg.rule) {
              last.rule = seg.rule;
            } else if (
              seg.rule &&
              last.rule &&
              RULE_PRIORITY[seg.rule] > RULE_PRIORITY[last.rule]
            ) {
              last.rule = seg.rule;
            }
          }
          continue;
        }
      }

      if (AR_BASE_LETTER_RE.test(ch)) {
        units.push({
          text: ch,
          base: ch,
          canonical: canonicalArabicBase(ch),
          isBase: true,
          isTatweel: ch === '\u0640',
          hasDaggerAlif: false,
          rule: seg.rule,
        });
      } else {
        units.push({
          text: ch,
          base: ch,
          canonical: ch,
          isBase: false,
          isTatweel: false,
          hasDaggerAlif: false,
          rule: null,
        });
      }
    }
  }

  return units;
}

/**
 * Strips Quran.com font-specific Private Use Area glyphs (U+E000–U+F8FF, e.g. U+E01A)
 * and BOM/zero-width spacers that render as missing-glyph tofu boxes in standard Unicode fonts,
 * while preserving all standard Unicode Arabic letters, harakat, and Waqf stop marks (ۖ ۗ ۘ ۙ ۚ ۛ ۜ ؕ).
 */
export function sanitizeIndoPakText(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\uE000-\uF8FF\uFEFF\u200B]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Aligns Quran.com Uthmani letter-level Tajweed rules onto Indo-Pak word text
 * via minimum-edit-distance skeleton alignment so Indo-Pak gets exact letter-by-letter
 * colors (e.g. rose Madd, amber Ikhfa, emerald Ghunnah, purple Idgham Bila-Ghunnah).
 */
export function alignTajweedToIndoPak(
  uthmaniSegments: TajweedSegment[] | undefined,
  rawIndopakText: string
): TajweedSegment[] {
  const indopakText = sanitizeIndoPakText(rawIndopakText);
  if (!indopakText) return [];
  if (!uthmaniSegments || uthmaniSegments.length === 0) {
    return [{ text: indopakText, rule: null }];
  }

  const uBase = tokenizeArabicWithRules(uthmaniSegments).filter((u) => u.isBase);
  const ipTokens = tokenizeArabicWithRules([{ text: indopakText, rule: null }]);
  const ipBaseIndices: number[] = [];
  ipTokens.forEach((tok, idx) => {
    if (tok.isBase) ipBaseIndices.push(idx);
  });

  if (uBase.length === 0 || ipBaseIndices.length === 0) {
    return [{ text: indopakText, rule: null }];
  }

  const m = uBase.length;
  const n = ipBaseIndices.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array<number>(n + 1).fill(0)
  );

  for (let i = 1; i <= m; i++) {
    dp[i][0] = dp[i - 1][0] + (uBase[i - 1].isTatweel ? 0.6 : 1.4);
  }
  for (let j = 1; j <= n; j++) {
    dp[0][j] = dp[0][j - 1] + 1.4;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const u = uBase[i - 1];
      const ip = ipTokens[ipBaseIndices[j - 1]];
      let subCost = 2.2;
      if (u.canonical === ip.canonical) {
        subCost = 0;
      } else if (
        (u.isTatweel && u.hasDaggerAlif && ip.canonical === 'ا') ||
        (ip.isTatweel && ip.hasDaggerAlif && u.canonical === 'ا')
      ) {
        subCost = 0.05;
      } else if (
        (u.canonical === 'ء' || u.canonical === 'ا' || u.canonical === 'ي' || u.canonical === 'و') &&
        (ip.canonical === 'ء' || ip.canonical === 'ا' || ip.canonical === 'ي' || ip.canonical === 'و')
      ) {
        subCost = 0.8;
      }

      const diag = dp[i - 1][j - 1] + subCost;
      const delU = dp[i - 1][j] + (u.isTatweel ? 0.6 : 1.4);
      const insIp = dp[i][j - 1] + 1.4;
      dp[i][j] = Math.min(diag, delU, insIp);
    }
  }

  // Backtrack alignment
  let i = m;
  let j = n;
  const ipAssignedFromU = new Array<number>(n).fill(-1);
  const uSkippedAfterIp = new Map<number, ArabicClusterUnit[]>();

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const u = uBase[i - 1];
      const ip = ipTokens[ipBaseIndices[j - 1]];
      let subCost = 2.2;
      if (u.canonical === ip.canonical) {
        subCost = 0;
      } else if (
        (u.isTatweel && u.hasDaggerAlif && ip.canonical === 'ا') ||
        (ip.isTatweel && ip.hasDaggerAlif && u.canonical === 'ا')
      ) {
        subCost = 0.05;
      } else if (
        (u.canonical === 'ء' || u.canonical === 'ا' || u.canonical === 'ي' || u.canonical === 'و') &&
        (ip.canonical === 'ء' || ip.canonical === 'ا' || ip.canonical === 'ي' || ip.canonical === 'و')
      ) {
        subCost = 0.8;
      }
      if (Math.abs(dp[i][j] - (dp[i - 1][j - 1] + subCost)) < 1e-6) {
        ipAssignedFromU[j - 1] = i - 1;
        i--;
        j--;
        continue;
      }
    }

    if (i > 0) {
      const u = uBase[i - 1];
      const delCost = u.isTatweel ? 0.6 : 1.4;
      if (Math.abs(dp[i][j] - (dp[i - 1][j] + delCost)) < 1e-6) {
        if (j > 0) {
          const list = uSkippedAfterIp.get(j - 1) || [];
          list.push(u);
          uSkippedAfterIp.set(j - 1, list);
        }
        i--;
        continue;
      }
    }

    j--;
  }

  for (let k = 0; k < n; k++) {
    const tok = ipTokens[ipBaseIndices[k]];
    const uIdx = ipAssignedFromU[k];
    if (uIdx >= 0) {
      tok.rule = uBase[uIdx].rule;
    }

    // Handle Uthmani tatweel/alif + dagger alif (ـٰ or َٲ) that lives directly on the preceding consonant in Indo-Pak (e.g. الرَّحۡمٰنِ, مٰلِكِ, ذٰلِكَ)
    const skipped = uSkippedAfterIp.get(k);
    if (skipped && tok.hasDaggerAlif) {
      const maddSkipped = skipped.find(
        (su) =>
          su.rule &&
          ((su.isTatweel && su.hasDaggerAlif) || su.canonical === 'ا')
      );
      if (maddSkipped?.rule) {
        tok.rule = maddSkipped.rule;
      }
    }
  }

  const result: TajweedSegment[] = [];
  for (const tok of ipTokens) {
    appendSegment(result, tok.text, tok.rule);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Akshara (syllable)-level Tajweed alignment for Bangla pronunciation
// ---------------------------------------------------------------------------

interface BanglaAkshara {
  text: string;
  isHyphen: boolean;
  isLongIorU: boolean;
  hasAaKarOrAa: boolean;
  hasDiphthongOrOo: boolean;
  hasNasalConsonant: boolean;
  hasHasanta: boolean;
  banglaConsonants: string;
  rule: TajweedRule | null;
}

const BN_VOWEL_SIGN_RE = /[\u09BE-\u09CC\u09D7]/;
const BN_MODIFIER_RE = /[\u09BC\u0981-\u0983]/;
const BN_CONSONANT_RE = /[\u0995-\u09B9\u09DC-\u09DF]/;

function splitBanglaAksharas(input: string): BanglaAkshara[] {
  const chars = Array.from(input);
  const aksharas: BanglaAkshara[] = [];
  let idx = 0;

  while (idx < chars.length) {
    const ch = chars[idx];
    if (ch === '-') {
      aksharas.push({
        text: '-',
        isHyphen: true,
        isLongIorU: false,
        hasAaKarOrAa: false,
        hasDiphthongOrOo: false,
        hasNasalConsonant: false,
        hasHasanta: false,
        banglaConsonants: '',
        rule: null,
      });
      idx++;
      continue;
    }

    let chunk = ch;
    idx++;

    // Gather conjuncts when halant (\u09CD) is NOT followed by ZWNJ (\u200C)
    while (idx < chars.length) {
      const cur = chars[idx];
      if (cur === '\u09CD') {
        if (chars[idx + 1] === '\u200C') {
          chunk += '\u09CD\u200C';
          idx += 2;
          break;
        }
        if (chars[idx + 1] && BN_CONSONANT_RE.test(chars[idx + 1])) {
          chunk += cur + chars[idx + 1];
          idx += 2;
          continue;
        }
        chunk += cur;
        idx++;
        continue;
      }

      if (BN_MODIFIER_RE.test(cur) || BN_VOWEL_SIGN_RE.test(cur)) {
        chunk += cur;
        idx++;
        continue;
      }

      break;
    }

    // Consume trailing ZWNJ or anusvara/candrabindu if any remained after vowel sign
    while (idx < chars.length && (BN_MODIFIER_RE.test(chars[idx]) || chars[idx] === '\u200C')) {
      chunk += chars[idx];
      idx++;
    }

    const isLongIorU = /[\u0988\u098A\u09C0\u09C2]/.test(chunk);
    const hasAaKarOrAa = /[\u0986\u09BE]/.test(chunk);
    const hasDiphthongOrOo = /[\u098F\u0993\u09C7\u09CB\u0987\u0989\u09BF\u09C1]/.test(chunk);
    const hasNasalConsonant = /[নমঙঞণংঁ]/.test(chunk);
    const hasHasanta = chunk.includes('\u09CD\u200C');
    const banglaConsonants = (chunk.match(/[\u0995-\u09B9\u09DC-\u09DF]/g) || []).join('');

    aksharas.push({
      text: chunk,
      isHyphen: false,
      isLongIorU,
      hasAaKarOrAa,
      hasDiphthongOrOo,
      hasNasalConsonant,
      hasHasanta,
      banglaConsonants,
      rule: null,
    });
  }

  return aksharas;
}

const AR_CONSONANT_TO_BN: Record<string, string[]> = {
  ب: ['ব'],
  ت: ['ত'],
  ث: ['স'],
  ج: ['জ'],
  ح: ['হ'],
  خ: ['খ'],
  د: ['দ'],
  ذ: ['য'],
  ر: ['র'],
  ز: ['য'],
  س: ['স'],
  ش: ['শ'],
  ص: ['স'],
  ض: ['দ', 'দ্ব'],
  ط: ['ত', 'ত্ব'],
  ظ: ['য'],
  غ: ['গ'],
  ف: ['ফ'],
  ق: ['ক', 'ক্ব'],
  ك: ['ক'],
  ڪ: ['ক'],
  ل: ['ল'],
  م: ['ম'],
  ن: ['ন'],
  ه: ['হ'],
  ة: ['হ', 'ত'],
  و: ['ও', 'য়', 'উ', 'ঊ'],
  ي: ['ই', 'য়', 'ঈ'],
  ى: ['আ', 'ই', 'য়'],
  ا: ['আ', 'ই', 'উ', 'এ', 'ও'],
  ٱ: ['আ', 'ই', 'উ'],
  أ: ['আ', 'ই', 'উ'],
  إ: ['ই'],
  آ: ['আ'],
  ء: ['আ', 'ই', 'উ'],
  ع: ['আ', 'ই', 'উ', 'এ', 'ও'],
};

function aksharaMatchesArabicHint(ak: BanglaAkshara, arConsonants: string[]): boolean {
  for (const ar of arConsonants) {
    const bnHints = AR_CONSONANT_TO_BN[ar];
    if (!bnHints) continue;
    for (const h of bnHints) {
      if (ak.text.includes(h)) return true;
    }
  }
  return false;
}

function extractArabicConsonants(text: string): string[] {
  const out: string[] = [];
  for (const ch of Array.from(text)) {
    if (AR_BASE_LETTER_RE.test(ch) && ch !== '\u0640') {
      out.push(ch);
    }
  }
  return out;
}

/**
 * Maps word-internal Arabic Tajweed segments onto Bangla Aksharas (syllables)
 * so each rule highlights only its corresponding Bangla sound/prefix/madd
 * rather than coloring an entire multi-rule Bangla word a single color.
 */
export function alignTajweedToBangla(
  cleanBanglaText: string,
  uthmaniSegments: TajweedSegment[] | undefined
): TajweedSegment[] {
  if (!cleanBanglaText) return [];
  if (!uthmaniSegments || uthmaniSegments.length === 0) {
    return [{ text: cleanBanglaText, rule: null }];
  }

  const hasAnyRule = uthmaniSegments.some((s) => !!s.rule);
  if (!hasAnyRule) {
    return [{ text: cleanBanglaText, rule: null }];
  }

  const aksharas = splitBanglaAksharas(cleanBanglaText);
  if (aksharas.length === 0) {
    return [{ text: cleanBanglaText, rule: null }];
  }

  // Track Arabic consonant immediately preceding each segment (used for Madd/Dagger Alif matching)
  const segLastConsonant: Array<string | null> = [];
  let runningLastCons: string | null = null;
  for (const seg of uthmaniSegments) {
    segLastConsonant.push(runningLastCons);
    const segCons = extractArabicConsonants(seg.text);
    if (segCons.length > 0) {
      runningLastCons = segCons[segCons.length - 1];
    }
  }

  let cursor = 0;

  for (let sIdx = 0; sIdx < uthmaniSegments.length; sIdx++) {
    const seg = uthmaniSegments[sIdx];
    const segCons = extractArabicConsonants(seg.text);
    const hasTrailingTanween = /[\u064B\u064C\u064D]/.test(seg.text);

    if (!seg.rule) {
      // Advance cursor modestly across preceding uncolored Arabic syllables so later rules don't steal earlier ones
      if (cursor === 0 && sIdx === 0 && segCons.length >= 2) {
        const nonWaslCons = segCons.filter(
          (c) => c !== 'ٱ' && c !== 'ا' && c !== 'و' && c !== 'ي'
        );
        if (nonWaslCons.length >= 2 && aksharas.length > 2) {
          cursor = Math.min(aksharas.length - 1, nonWaslCons.length - 1);
        }
      }
      continue;
    }

    const rule = seg.rule;
    const isTrailingSeg = sIdx === uthmaniSegments.length - 1;

    // 1. Idgham Bila-Ghunnah (trailing Noon/Tanween before Ra/Lam)
    if (rule === 'silent') {
      if (isTrailingSeg && (segCons.includes('ن') || hasTrailingTanween)) {
        for (let k = aksharas.length - 1; k >= cursor; k--) {
          if (!aksharas[k].isHyphen && /[রলন]/.test(aksharas[k].text)) {
            aksharas[k].rule = 'silent';
            break;
          }
        }
      }
      continue;
    }

    // 2. Madd (elongated vowel)
    if (rule === 'madd') {
      const muqattaatCons = segCons.filter(
        (c) => c !== 'ا' && c !== 'و' && c !== 'ي' && c !== 'ى'
      );
      // Special handling for Muqatta'at like لٓمٓ / حم / كهيعص spelled out in Bangla (আলিফ-লাম-মীম)
      if (
        muqattaatCons.length >= 2 ||
        (cleanBanglaText.includes('আলিফ-') && segCons.length >= 2)
      ) {
        if (cleanBanglaText.startsWith('আলিফ-')) {
          const firstHyphen = aksharas.findIndex((a) => a.isHyphen);
          if (firstHyphen !== -1) cursor = Math.max(cursor, firstHyphen + 1);
        }
        for (const mc of segCons) {
          for (let k = cursor; k < aksharas.length; k++) {
            if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharaMatchesArabicHint(aksharas[k], [mc])) {
              aksharas[k].rule = 'madd';
              // For letter names ending in nasal/consonant like লা-ম, মী-ম, include following closing consonant of the same letter name
              if (
                k + 1 < aksharas.length &&
                !aksharas[k + 1].isHyphen &&
                !aksharas[k + 1].rule &&
                /^(ম|ন|ফ|দ|স)$/.test(aksharas[k + 1].text)
              ) {
                aksharas[k + 1].rule = 'madd';
              }
              cursor = k + 1;
              break;
            }
          }
        }
        continue;
      }

      const hintCons: string[] = [];
      if (segLastConsonant[sIdx]) hintCons.push(segLastConsonant[sIdx]!);
      for (const c of muqattaatCons) {
        hintCons.push(c);
      }

      // Note: Alif Maqsurah (ى) represents Alif (া/আ), NOT Ya (ী)
      const expectsLongIorU =
        segCons.includes('ي') ||
        segCons.includes('و') ||
        seg.text.includes('\u06E6') ||
        seg.text.includes('\u06E5');

      let matchedIdx = -1;

      if (expectsLongIorU) {
        // Exact match on দীর্ঘ ঈ/ী or ঊ/ূ + preceding consonant hint
        for (let k = cursor; k < aksharas.length; k++) {
          if (aksharas[k].isLongIorU && !aksharas[k].rule) {
            if (hintCons.length === 0 || aksharaMatchesArabicHint(aksharas[k], hintCons)) {
              matchedIdx = k;
              break;
            }
            if (matchedIdx === -1) matchedIdx = k;
          }
        }
        if (matchedIdx === -1) {
          for (let k = cursor; k < aksharas.length; k++) {
            if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharas[k].hasDiphthongOrOo) {
              if (hintCons.length === 0 || aksharaMatchesArabicHint(aksharas[k], hintCons)) {
                matchedIdx = k;
                break;
              }
            }
          }
        }
      } else {
        // Alif / Dagger Alif / Alif Maqsurah (আ / া)
        for (let k = cursor; k < aksharas.length; k++) {
          if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharas[k].hasAaKarOrAa) {
            if (hintCons.length === 0 || aksharaMatchesArabicHint(aksharas[k], hintCons)) {
              matchedIdx = k;
              break;
            }
          }
        }
        if (matchedIdx === -1) {
          for (let k = cursor; k < aksharas.length; k++) {
            if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharas[k].hasAaKarOrAa) {
              matchedIdx = k;
              break;
            }
          }
        }
      }

      if (matchedIdx !== -1) {
        aksharas[matchedIdx].rule = 'madd';
        cursor = matchedIdx + 1;
      }
      continue;
    }

    // 3. Qalqalah (ق ط ب ج د)
    if (rule === 'qalqalah') {
      let matchedIdx = -1;
      for (let k = cursor; k < aksharas.length; k++) {
        if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharaMatchesArabicHint(aksharas[k], segCons)) {
          if (aksharas[k].hasHasanta) {
            matchedIdx = k;
            break;
          }
          if (matchedIdx === -1) matchedIdx = k;
        }
      }
      if (matchedIdx !== -1) {
        aksharas[matchedIdx].rule = 'qalqalah';
        cursor = matchedIdx + 1;
      }
      continue;
    }

    // 4. Ghunnah & Ikhfa / Iqlab
    if (rule === 'ghunnah' || rule === 'ikhfa') {
      // Trailing Tanween (e.g. مَرَضًا -> মারাদ্বান, غِشَاوَةٌ -> গিশাওয়াতুন): search from the END for final nasal 'ন'/'ং'/'ম'
      if (isTrailingSeg && (hasTrailingTanween || /[\u06E2]/.test(seg.text))) {
        let matchedEndIdx = -1;
        for (let k = aksharas.length - 1; k >= cursor; k--) {
          if (!aksharas[k].isHyphen && !aksharas[k].rule && /[নংম]/.test(aksharas[k].text)) {
            matchedEndIdx = k;
            break;
          }
        }
        if (matchedEndIdx !== -1) {
          aksharas[matchedEndIdx].rule = rule;
          cursor = matchedEndIdx + 1;
          continue;
        }
      }

      const hasNasalInSeg =
        segCons.includes('ن') ||
        segCons.includes('م') ||
        hasTrailingTanween ||
        /\u06E2/.test(seg.text);

      if (hasNasalInSeg) {
        let matchedIdx = -1;
        for (let k = cursor; k < aksharas.length; k++) {
          if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharas[k].hasNasalConsonant) {
            matchedIdx = k;
            break;
          }
        }
        if (matchedIdx !== -1) {
          aksharas[matchedIdx].rule = rule;
          const secondCons = segCons.filter((c) => c !== 'ن' && c !== 'م');
          if (
            secondCons.length > 0 &&
            matchedIdx + 1 < aksharas.length &&
            !aksharas[matchedIdx + 1].isHyphen &&
            !aksharas[matchedIdx + 1].rule &&
            aksharaMatchesArabicHint(aksharas[matchedIdx + 1], secondCons)
          ) {
            aksharas[matchedIdx + 1].rule = rule;
            cursor = matchedIdx + 2;
          } else {
            cursor = matchedIdx + 1;
          }
          continue;
        }
      }

      // Cross-word start/end rule (e.g. قَبْلِكَ, فَزَادَهُمُ, بِمُؤْمِنِينَ, ওয়ালাহুম)
      let matchedIdx = -1;
      for (let k = cursor; k < aksharas.length; k++) {
        if (!aksharas[k].isHyphen && !aksharas[k].rule && aksharaMatchesArabicHint(aksharas[k], segCons)) {
          matchedIdx = k;
          break;
        }
      }
      if (matchedIdx !== -1) {
        aksharas[matchedIdx].rule = rule;
        cursor = matchedIdx + 1;
      } else if (cursor < aksharas.length && !aksharas[cursor].isHyphen && !aksharas[cursor].rule) {
        aksharas[cursor].rule = rule;
        cursor++;
      }
    }
  }

  const out: TajweedSegment[] = [];
  for (const ak of aksharas) {
    appendSegment(out, ak.text, ak.rule);
  }
  return out;
}

