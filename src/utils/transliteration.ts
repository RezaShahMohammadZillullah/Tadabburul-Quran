/**
 * Islamic Foundation & Noorani Tajweed-aware Bangla pronunciation engine.
 * Converts Quran.com Latin word transliterations + Uthmani Arabic script cues
 * into natural, accurate Bangla pronunciation.
 *
 * Conventions:
 * - Arabic ج (Jeem) -> বর্গীয় 'জ'
 * - Arabic ذ (Dhal), ز (Zay), ظ (Dha/Tafkheem) -> অন্তঃস্থ 'য'
 * - Arabic ق (Qaaf) -> 'ক্ব' (ক + ্ + ব), Arabic ك (Kaaf) -> 'ক'
 * - Anti য-ফলা (্য) & Tashdeed protection: doubled 'য' renders as 'য্‌য' (with ZWNJ)
 * - Qalqalah letters (ق ط ب ج د) with sukoon receive explicit hasanta ('্‌')
 * - Separate Tajweed rules: Iqlab (ইক্বলাব), Idgham Ba-Ghunnah (ইদগামে বা-গুন্নাহ),
 *   Idgham Bila-Ghunnah (ইদগামে বিলা-গুন্নাহ)
 * - Sun-letter assimilation (শামসি হরফ) & Hamzatul Wasl elision
 */

const SUN_LETTERS_ARABIC = new Set([
  'ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن',
]);

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u08F0-\u08F2]/g;
const PAUSE_SIGNS_RE = /[\u06D6-\u06DC]/;
const ZWNJ = '\u200C';
const HASANTA_ZWNJ = `\u09CD${ZWNJ}`;

const ARABIC_TO_LATIN_KEY: Record<string, string> = {
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'ḥ',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 'ṣ',
  ض: 'ḍ',
  ط: 'ṭ',
  ظ: 'ẓ',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'w',
  ي: 'y',
  ى: 'y',
};

const QALQALAH_LATIN_KEYS = new Set(['q', 'ṭ', 'b', 'j', 'd']);

export function hasHamzatulWasl(arabicWord: string): boolean {
  if (!arabicWord) return false;
  return arabicWord.trim().startsWith('\u0671');
}

export function getAssimilatedSunLatinPrefix(arabicWord: string): string | null {
  if (!arabicWord) return null;
  const clean = arabicWord.replace(ARABIC_DIACRITICS_RE, '');
  const match = clean.match(/^[بوفلك]?[ٱا]ل(.)/);
  if (!match) return null;
  const letter = match[1];
  if (!SUN_LETTERS_ARABIC.has(letter)) return null;

  const map: Record<string, string> = {
    ت: 't',
    ث: 'th',
    د: 'd',
    ذ: 'dh',
    ر: 'r',
    ز: 'z',
    س: 's',
    ش: 'sh',
    ص: 's',
    ض: 'ḍ',
    ط: 'ṭ',
    ظ: 'z',
    ل: 'l',
    ن: 'n',
  };
  return map[letter] ?? null;
}

export function endsWithPauseSign(arabicWord: string): boolean {
  return PAUSE_SIGNS_RE.test(arabicWord || '');
}

function endsWithOpenVowel(latin: string): boolean {
  const s = latin.trim().toLowerCase();
  return /[aāiīuūeo]$/.test(s);
}

function getFirstArabicConsonant(arabicWord: string): string | null {
  if (!arabicWord) return null;
  const clean = arabicWord.replace(ARABIC_DIACRITICS_RE, '').trim();
  return clean ? clean[0] : null;
}

function endsWithNoonSakinOrTanwin(arabicWord: string, latinText: string): boolean {
  if (!arabicWord || !latinText) return false;
  if (endsWithPauseSign(arabicWord)) return false;

  const latinTrim = latinText.trim().toLowerCase();
  if (!/[aāiīuū]n$/.test(latinTrim)) return false;

  // Strip trailing non-pause Quranic ornament marks (e.g. ۭ \u06ED, ۟ \u06DF) and spaces
  const trimmedAr = arabicWord.trim().replace(/[\u06DF-\u06ED\s]+$/g, '');
  if (!trimmedAr) return false;

  // Check if original (unstripped of ۢ) ends with small high Meem (Iqlab mark ۢ)
  if (arabicWord.trim().endsWith('\u06E2')) return true;

  // Ends with Tanwin (ً ٍ ٌ) optionally followed by silent ornaments and silent Alif / Alif Maksura (ا / ى)
  if (/[\u064B\u064C\u064D\u08F0-\u08F2][\u06DF-\u06ED]*[اى]?[\u06DF-\u06ED]*$/.test(arabicWord.trim())) {
    return true;
  }

  // Ends with Noon (ن) either bare or with sukoon (ْ / ۡ), NOT with vowel/shaddah-vowel
  if (/ن[\u0652\u06E1]?$/.test(trimmedAr)) {
    return true;
  }

  return false;
}

/**
 * Inspect Uthmani Arabic letters + diacritics to determine:
 * 1) Shaddah counts per Latin consonant key (excluding word-initial Idgham shaddah and Al- sun-letter shaddah)
 * 2) Qalqalah sukoon letters per Latin consonant key
 */
function extractArabicTajweedCues(arabicWord: string): {
  shaddahTokens: string[];
  qalqalahSukoonTokens: string[];
} {
  const shaddahTokens: string[] = [];
  const qalqalahSukoonTokens: string[] = [];
  if (!arabicWord) return { shaddahTokens, qalqalahSukoonTokens };

  const chars = Array.from(arabicWord.trim());
  const groups: Array<{ base: string; marks: string }> = [];

  for (const ch of chars) {
    if (ARABIC_DIACRITICS_RE.test(ch)) {
      ARABIC_DIACRITICS_RE.lastIndex = 0;
      if (groups.length > 0) {
        groups[groups.length - 1].marks += ch;
      }
    } else if (!/\s/.test(ch)) {
      groups.push({ base: ch, marks: '' });
    }
  }
  ARABIC_DIACRITICS_RE.lastIndex = 0;

  // Determine index of Sun-letter after Al- (already assimilated via getAssimilatedSunLatinPrefix)
  let sunLetterGroupIdx = -1;
  if (groups.length >= 3 && (groups[0].base === 'ٱ' || groups[0].base === 'ا') && groups[1].base === 'ل') {
    if (SUN_LETTERS_ARABIC.has(groups[2].base)) sunLetterGroupIdx = 2;
  } else if (
    groups.length >= 4 &&
    'بوفلك'.includes(groups[0].base) &&
    (groups[1].base === 'ٱ' || groups[1].base === 'ا') &&
    groups[2].base === 'ل'
  ) {
    if (SUN_LETTERS_ARABIC.has(groups[3].base)) sunLetterGroupIdx = 3;
  }

  for (let idx = 0; idx < groups.length; idx++) {
    const g = groups[idx];
    const key = ARABIC_TO_LATIN_KEY[g.base];
    if (!key) continue;

    // Skip Allah (ٱللَّهُ) lam shaddah which has dedicated handling
    const isAllahLam =
      g.base === 'ل' &&
      idx >= 2 &&
      groups[idx - 1]?.base === 'ل' &&
      groups[idx + 1]?.base === 'ه';

    // 1. Word-internal Shaddah (skip idx===0 cross-word Idgham shaddah and sun-letter Al- shaddah)
    if (g.marks.includes('\u0651') && idx > 0 && idx !== sunLetterGroupIdx && !isAllahLam) {
      shaddahTokens.push(key);
    }

    // 2. Qalqalah sukoon (ق ط ب ج د with sukoon ْ / ۡ and not shaddah)
    if (
      QALQALAH_LATIN_KEYS.has(key) &&
      !g.marks.includes('\u0651') &&
      (g.marks.includes('\u0652') || g.marks.includes('\u06E1'))
    ) {
      qalqalahSukoonTokens.push(key);
    }
  }

  return { shaddahTokens, qalqalahSukoonTokens };
}

/**
 * Restore internal Arabic Shaddah into Quran.com Latin transliteration
 * when Quran.com omits doubled letters (e.g. وَكَذَّبُوا۟ -> wakadhabū -> wakadhdhabū).
 */
function restoreMissingShaddah(latin: string, shaddahTokens: string[]): string {
  if (!latin || shaddahTokens.length === 0) return latin;
  let result = latin;

  for (const token of shaddahTokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const doubledRegex = new RegExp(`${escaped}${escaped}`, 'i');
    if (doubledRegex.test(result)) continue;

    // Single occurrence after a vowel (typical missing shaddah in Quran.com data)
    const singleRegex = new RegExp(`([aāiīuūeo])${escaped}([aāiīuūeo])`, 'i');
    if (singleRegex.test(result)) {
      result = result.replace(singleRegex, `$1${token}${token}$2`);
    }
  }

  return result;
}

const CONSONANTS: Array<[string, string]> = [
  ['kh', 'খ'],
  ['gh', 'গ'],
  ['sh', 'শ'],
  ['th', 'স'],
  ['dh', 'য'],
  ['zh', 'য'],
  ['ph', 'ফ'],
  ['ch', 'চ'],
  ['b', 'ব'],
  ['d', 'দ'],
  ['ḍ', 'দ্ব'],
  ['f', 'ফ'],
  ['g', 'গ'],
  ['h', 'হ'],
  ['ḥ', 'হ'],
  ['j', 'জ'],
  ['k', 'ক'],
  ['l', 'ল'],
  ['m', 'ম'],
  ['n', 'ন'],
  ['p', 'প'],
  ['q', 'ক্ব'],
  ['r', 'র'],
  ['s', 'স'],
  ['ṣ', 'স'],
  ['t', 'ত'],
  ['ṭ', 'ত্ব'],
  ['v', 'ভ'],
  ['w', 'ওয়'],
  ['y', 'ইয়'],
  ['z', 'য'],
  ['ẓ', 'য'],
];

const VOWELS: Array<[string, { standalone: string; sign: string }]> = [
  ['ay', { standalone: 'আই', sign: 'াই' }],
  ['ai', { standalone: 'আই', sign: 'াই' }],
  ['aw', { standalone: 'আউ', sign: 'াও' }],
  ['au', { standalone: 'আউ', sign: 'াও' }],
  ['aa', { standalone: 'আ', sign: 'া' }],
  ['ee', { standalone: 'ঈ', sign: 'ী' }],
  ['oo', { standalone: 'ঊ', sign: 'ূ' }],
  ['ā', { standalone: 'আ', sign: 'া' }],
  ['ī', { standalone: 'ঈ', sign: 'ী' }],
  ['ū', { standalone: 'ঊ', sign: 'ূ' }],
  ['a', { standalone: 'আ', sign: 'া' }],
  ['i', { standalone: 'ই', sign: 'ি' }],
  ['u', { standalone: 'উ', sign: 'ু' }],
  ['e', { standalone: 'এ', sign: 'ে' }],
  ['o', { standalone: 'ও', sign: 'ো' }],
];

function isVowelStart(str: string, idx: number): boolean {
  return VOWELS.some(([v]) => str.startsWith(v, idx));
}

function matchConsonant(str: string, idx: number): { token: string; bangla: string } | null {
  for (const [token, bangla] of CONSONANTS) {
    if (str.startsWith(token, idx)) {
      return { token, bangla };
    }
  }
  return null;
}

function matchVowel(
  str: string,
  idx: number
): { token: string; standalone: string; sign: string } | null {
  for (const [token, pair] of VOWELS) {
    if (str.startsWith(token, idx)) {
      if (token.length === 2 && (token[1] === 'y' || token[1] === 'w' || token[1] === 'i' || token[1] === 'u')) {
        if (isVowelStart(str, idx + token.length)) {
          continue;
        }
      }
      return { token, ...pair };
    }
  }
  return null;
}

function convertChunkToBangla(
  raw: string,
  arabicWord = '',
  qalqalahTokens: string[] = []
): string {
  if (!raw) return '';

  let s = raw
    .toLowerCase()
    .trim()
    // Preserve syllable break when ʿ (ع) or ʾ (ء) sits between two vowels (e.g. yashfaʿu -> yashfa|u -> ইয়াশফাউ)
    .replace(/([aāiīuūeo])[ʿʾ‘’'`]+([aāiīuūeo])/gi, '$1|$2')
    .replace(/ʿ|‘|`/g, '')
    .replace(/ʾ|’|'/g, '');

  // Handle mid-word Hamzatul Wasl compounds cleanly (e.g. وَٱتَّقُوا۟ wa-ittaqū -> wattaqū)
  // Only when the Arabic word actually has a medial Hamzatul Wasl (ٱ), not real Hamza (إِ as in بِإِذْنِهِ)
  const cleanArabic = arabicWord ? arabicWord.replace(ARABIC_DIACRITICS_RE, '') : '';
  if (!cleanArabic || /[بوفلك]ٱ/.test(cleanArabic)) {
    s = s
      .replace(/([aā])-i([bcdfghjklmnpqrstvwxyzḍḥṣṭẓ])/gi, '$1$2')
      .replace(/([iī])-i([bcdfghjklmnpqrstvwxyzḍḥṣṭẓ])/gi, '$1$2')
      .replace(/([uū])-i([bcdfghjklmnpqrstvwxyzḍḥṣṭẓ])/gi, '$1$2');
  }

  // Word-internal Iqlab: نۢب (e.g. لَيُنۢبَذَنَّ -> layunbadhanna -> layumbadhanna)
  if (arabicWord.includes('\u06E2')) {
    s = s.replace(/nb/g, 'mb');
  }

  // Handle Allah variants cleanly (both connected l-lah and standalone al-lah)
  s = s
    .replace(/\b(a?)l-lah/g, '$1llah')
    .replace(/\ballāh/g, 'allah')
    .replace(/\blillāh/g, 'lillah')
    // Sun-letter assimilation prefix before hyphen for ṭ/ḍ (e.g. ḍ-ḍālīna -> d-ḍālīna -> দ-দ্বাল্লীনা)
    .replace(/(^|[aāiīuūeo])ḍ-ḍ/g, '$1d-ḍ')
    .replace(/(^|[aāiīuūeo])ṭ-ṭ/g, '$1t-ṭ');

  // Track which Qalqalah tokens still remain to be matched
  const pendingQalqalah = [...qalqalahTokens];

  let out = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    // Special Tajweed nasal Idgham ending markers injected for ي / و
    if (ch === 'ĩ') {
      out = out.endsWith('ই') ? `${out.slice(0, -1)}ইঁ` : `${out}ইঁ`;
      i++;
      continue;
    }
    if (ch === 'õ') {
      out += 'ওঁ';
      i++;
      continue;
    }

    if (ch === '|') {
      i++;
      continue;
    }

    if (ch === ' ' || ch === '-') {
      out += ch;
      i++;
      continue;
    }

    const vMatch = matchVowel(s, i);
    if (vMatch) {
      out += vMatch.standalone;
      i += vMatch.token.length;
      continue;
    }

    const c1 = matchConsonant(s, i);
    if (c1) {
      let banglaCons = c1.bangla;
      let consumed = c1.token.length;
      let isDoubled = false;

      // After 'ā', 'i', or 'ī', single 'y' glides cleanly as 'য়' (e.g. āyātinā -> আয়াতিনা, ṣiyāmin -> সিয়ামিন)
      // After short 'a' (wa-yaqṭaʿūna, la-yunbadhanna), keep 'ইয়' (ওয়াইয়াক্ব্‌তাঊনা, লাইয়ুমবাযান্না)
      const prevChar = i > 0 ? s[i - 1] : '';
      const afterSmoothY = prevChar === 'ā' || prevChar === 'i' || prevChar === 'ī';

      const c2 = matchConsonant(s, i + consumed);
      if (c2 && c2.bangla === c1.bangla && c1.token !== 'w' && c1.token !== 'y') {
        isDoubled = true;
        if (c1.token === 'q') {
          banglaCons = 'ক্ক্ব';
        } else if (c1.token === 'ṭ') {
          banglaCons = 'ত্ত্ব';
        } else if (c1.token === 'ḍ') {
          banglaCons = 'দ্দ্ব';
        } else if (c1.bangla === 'য') {
          // Never fuse doubled য into য-ফলা (য্য); separate cleanly with hasanta + ZWNJ
          banglaCons = `য${HASANTA_ZWNJ}য`;
        } else if (c1.bangla === 'র') {
          // Render doubled র cleanly as র্‌র rather than ref over র
          banglaCons = `র${HASANTA_ZWNJ}র`;
        } else {
          banglaCons = `${c1.bangla}্${c1.bangla}`;
        }
        consumed += c2.token.length;
      } else if (c2 && c1.token === 'y' && c2.token === 'y') {
        isDoubled = true;
        banglaCons = afterSmoothY ? '\u09DF\u09CD\u09AF' : 'ই\u09DF\u09CD\u09AF';
        consumed += c2.token.length;
      } else if (c2 && c1.token === 'w' && c2.token === 'w') {
        isDoubled = true;
        banglaCons = 'ওওয়';
        consumed += c2.token.length;
      } else if (c1.token === 'y' && afterSmoothY) {
        banglaCons = '\u09DF';
      }

      const nextVowel = matchVowel(s, i + consumed);
      if (nextVowel) {
        out += banglaCons + nextVowel.sign;
        consumed += nextVowel.token.length;
      } else {
        out += banglaCons;
        // Apply explicit Qalqalah hasanta (্‌) when a Qalqalah letter has confirmed sukoon
        if (!isDoubled && QALQALAH_LATIN_KEYS.has(c1.token)) {
          const qIdx = pendingQalqalah.indexOf(c1.token);
          if (qIdx !== -1) {
            pendingQalqalah.splice(qIdx, 1);
            out += HASANTA_ZWNJ;
          }
        }
      }

      i += consumed;
      continue;
    }

    out += ch;
    i++;
  }

  // Final safety pass: never allow accidental য-ফলা (bare ্ followed directly by য),
  // EXCEPT intentionally valid য়্য (\u09DF\u09CD\u09AF, e.g. কুরসিয়্যুহু)
  out = out.replace(/([^\u09DF\u09BC])\u09CD\u09AF/g, `$1${HASANTA_ZWNJ}\u09AF`);

  return out;
}

export function wordToBanglaPronunciation(
  latinText: string,
  arabicWord = '',
  prevLatinText = '',
  prevArabicWord = '',
  nextLatinText = '',
  nextArabicWord = ''
): string {
  if (!latinText) return '';

  let working = latinText.trim();
  let connectedPrefixElided = false;

  // 1. Extract Arabic Tajweed cues (internal Shaddah + Qalqalah sukoon)
  const { shaddahTokens, qalqalahSukoonTokens } = extractArabicTajweedCues(arabicWord);
  working = restoreMissingShaddah(working, shaddahTokens);

  // 2. Sun-letter assimilation inside Arabic word (e.g., ٱلصِّرَٰطَ, بِٱلصَّبْرِ, ٱلرَّحْمَـٰنِ)
  const sunChar = getAssimilatedSunLatinPrefix(arabicWord);
  if (sunChar) {
    working = working.replace(/l-/i, `${sunChar}-`);
  }

  // 3. Hamzatul Wasl (ٱ) elision when connected smoothly from previous vowel-ending word
  const isConnectedFromPrev =
    !!prevLatinText &&
    hasHamzatulWasl(arabicWord) &&
    endsWithOpenVowel(prevLatinText) &&
    !endsWithPauseSign(prevArabicWord);

  if (isConnectedFromPrev) {
    if (/^al-/i.test(working)) {
      working = working.replace(/^al-/i, 'l-');
      connectedPrefixElided = true;
    } else if (/^all/i.test(working)) {
      working = working.replace(/^a/i, '');
      connectedPrefixElided = true;
    } else if (/^[iu]/i.test(working)) {
      working = working.replace(/^[iu]/i, '');
      connectedPrefixElided = true;
    } else if (/^[a-zḍṭṣḥẓ]+-/i.test(working)) {
      connectedPrefixElided = true;
    }
  } else if (hasHamzatulWasl(arabicWord) && /^l-/i.test(working)) {
    working = `a${working}`;
  } else if (hasHamzatulWasl(arabicWord) && sunChar && new RegExp(`^${sunChar}-`, 'i').test(working)) {
    working = `a${working}`;
  }

  // 4. Separate Tajweed Cross-Word Rules: Iqlab (ইক্বলাব) & Idgham (ইদগাম)
  if (nextArabicWord && endsWithNoonSakinOrTanwin(arabicWord, working)) {
    const nextFirst = getFirstArabicConsonant(nextArabicWord);
    if (nextFirst === 'ب') {
      // Iqlab: ن / তানউইন + ب -> ম
      working = working.replace(/n$/i, 'm');
    } else if (nextFirst === 'ر') {
      // Idgham Bila-Ghunnah: ন -> র
      working = working.replace(/n$/i, 'r');
    } else if (nextFirst === 'ل') {
      // Idgham Bila-Ghunnah: ন -> ল
      working = working.replace(/n$/i, 'l');
    } else if (nextFirst === 'م') {
      // Idgham Ba-Ghunnah: ন -> ম
      working = working.replace(/n$/i, 'm');
    } else if (nextFirst === 'ي') {
      // Idgham Ba-Ghunnah: ন -> ইঁ (গুন্নাহ)
      working = working.replace(/n$/i, 'ĩ');
    } else if (nextFirst === 'و') {
      // Idgham Ba-Ghunnah: ন -> ওঁ (গুন্নাহ)
      working = working.replace(/n$/i, 'õ');
    }
    // Note: nextFirst === 'ن' naturally remains 'ন' (মিন্ন-...)
  }

  // Suppress false standalone leading 'u'/'i' if nextLatinText was just checked; convert cleanly
  void nextLatinText;
  let result = convertChunkToBangla(working, arabicWord, qalqalahSukoonTokens);

  if (connectedPrefixElided) {
    // Prefix with zero-width join marker \u2060 so QuranReader knows this connects seamlessly to the previous word
    result = `\u2060${result.replace(/^-/, '')}`;
  }

  return result;
}

export function latinTranslitToBangla(input: string): string {
  return wordToBanglaPronunciation(input);
}

export function applyBanglaWaqfEnding(banglaText: string, arabicWord: string): string {
  if (!banglaText || !arabicWord) return banglaText;
  const trimmedAr = arabicWord
    .trim()
    .replace(/[\u06D6-\u06ED\u06DF-\u06E8\s]+$/g, '');
  if (!trimmedAr) return banglaText;

  const hasPrefixJoin = banglaText.startsWith('\u2060');
  let body = hasPrefixJoin ? banglaText.slice(1) : banglaText;

  // Taa Marbutah (ة) stops as silent 'হ্‌'
  if (/\u0629[\u064B-\u065F]*$/.test(trimmedAr)) {
    body = body.replace(/ত(?:[িুােো]?ন?)?$/, `হ${HASANTA_ZWNJ}`);
    return hasPrefixJoin ? `\u2060${body}` : body;
  }

  // Fathatan (ً) stops on Madd 'আ' (drop trailing 'ন')
  if (/\u064B[\u06DF-\u06ED]*[اى]?$/.test(trimmedAr)) {
    if (body.endsWith('ন')) body = body.slice(0, -1);
    return hasPrefixJoin ? `\u2060${body}` : body;
  }

  // Dammatan / Kasratan (ٌ / ٍ) drop Tanwin 'ন' + trailing short vowel
  if (/[\u064C\u064D]$/.test(trimmedAr)) {
    body = body.replace(/(?:[িু]?ন|ইন|উন)$/, '');
    const baseClean = trimmedAr.replace(ARABIC_DIACRITICS_RE, '');
    const lastBase = baseClean[baseClean.length - 1];
    if (lastBase && 'قطبجد'.includes(lastBase) && !body.endsWith(HASANTA_ZWNJ)) {
      body += HASANTA_ZWNJ;
    }
    return hasPrefixJoin ? `\u2060${body}` : body;
  }

  // Short vowel on final consonant (َ / ُ / ِ) drops on Waqf stop
  const lastMarksMatch = trimmedAr.match(/(.)([\u064E\u064F\u0650\u0651\u0670]*)$/);
  if (lastMarksMatch) {
    const lastBase = lastMarksMatch[1];
    const lastMarks = lastMarksMatch[2];
    if (
      /[\u064E\u064F\u0650]/.test(lastMarks) &&
      !lastMarks.includes('\u0670') &&
      lastBase !== 'ا' &&
      lastBase !== 'ى'
    ) {
      if (/[িুােো]$/.test(body)) {
        body = body.slice(0, -1);
        if (lastBase === 'ه' && !body.endsWith('হ')) body += 'হ';
        if (
          'قطبجد'.includes(lastBase) &&
          !lastMarks.includes('\u0651') &&
          !body.endsWith(HASANTA_ZWNJ)
        ) {
          body += HASANTA_ZWNJ;
        }
      }
    }
  }

  return hasPrefixJoin ? `\u2060${body}` : body;
}
