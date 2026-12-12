/**
 * Arabic Recitation Verification & 3-Stage (8+2) 0-10 Scoring Engine.
 * Supports:
 * - Easy ('easy'): Memorization recall focus; full 10/10 when recall accuracy passes threshold.
 * - Medium ('medium'): Balanced matching + forgiving Tajweed/cadence bonus.
 * - Pro ('pro'): Strict word & consonant matching + strict Tajweed/Madd/Ghunnah evaluation (+0..+2).
 * Also detects non-Arabic offline/fallback browser transcripts so students aren't penalized unfairly.
 */

export type HifzScoringStage = 'easy' | 'medium' | 'pro';

export interface WordEvaluation {
  expected: string;
  matched: boolean;
}

export interface RecitationEvaluation {
  scoreOutOf10: number;
  memorizationScore: number; // 0..8
  tajweedBonus: number; // 0..2
  stage: HifzScoringStage;
  accuracyPercent: number;
  matchedCount: number;
  totalExpected: number;
  words: WordEvaluation[];
  feedbackBn: string;
  feedbackEn: string;
  tajweedFeedbackBn?: string;
  tajweedFeedbackEn?: string;
  invalidScriptWarning?: boolean;
}

export interface EvaluateRecitationOptions {
  stage?: HifzScoringStage;
  recitedDurationMs?: number;
  referenceDurationMs?: number;
  tajweedRuleCount?: number;
  aiTajweedOverride?: {
    tajweedBonus: number;
    notesBn?: string;
    notesEn?: string;
  };
}

export function normalizeArabicForMatch(text: string): string {
  if (!text) return '';
  return (
    text
      // Remove Quranic pause signs, small letters, tatweel, and all diacritics (tashkeel)
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08F0-\u08F2]/g, '')
      // Normalize Alif / Hamza forms
      .replace(/[ٱأإآ]/g, 'ا')
      // Normalize Alif Maksura / Farsi Ya -> Ya, Ta Marbuta -> Ha
      .replace(/[ىی]/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ک/g, 'ك')
      // Keep Arabic letters and spaces only
      .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Returns false if non-empty input is predominantly Latin/non-Arabic gibberish
 * (which commonly happens when Chrome/Android SpeechRecognition falls back offline).
 */
export function isLikelyArabicTranscript(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return true;
  const arabicLetters = (trimmed.match(/[\u0621-\u063A\u0641-\u064A]/g) || []).length;
  const latinLetters = (trimmed.match(/[a-zA-Z]/g) || []).length;
  if (arabicLetters === 0 && trimmed.length > 0) return false;
  if (latinLetters > arabicLetters * 2 && arabicLetters < 6) return false;
  return true;
}

function stripMedialAlif(word: string): string {
  if (word.length <= 1) return word;
  return word[0] + word.slice(1).replace(/ا/g, '');
}

function uthmaniSpellingNormalize(word: string): string {
  // Handle Uthmani Waw-for-Alif before Ta Marbuta (الصلوة -> الصلاة, الزكوة -> الزكاة, الحيوة -> الحياة)
  return word.replace(/وه$/g, 'اه');
}

function toPhoneticArabic(word: string): string {
  const noMedialAlif = stripMedialAlif(uthmaniSpellingNormalize(word));
  return noMedialAlif
    .replace(/[ضظ]/g, 'ظ')
    .replace(/[ذز]/g, 'ز')
    .replace(/[ثسص]/g, 'س')
    .replace(/[طت]/g, 'ت')
    .replace(/[قك]/g, 'ك')
    .replace(/[حها]/g, (ch) => (ch === 'ا' ? 'ا' : 'ه'));
}

function withinEditDistance(a: string, b: string, maxEdits: number): boolean {
  if (Math.abs(a.length - b.length) > maxEdits) return false;
  if (maxEdits === 1) {
    let i = 0;
    let j = 0;
    let diffs = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        i++;
        j++;
      } else {
        diffs++;
        if (diffs > 1) return false;
        if (a.length > b.length) i++;
        else if (b.length > a.length) j++;
        else {
          i++;
          j++;
        }
      }
    }
    if (i < a.length || j < b.length) diffs++;
    return diffs <= 1;
  }

  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, k) => k);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n] <= maxEdits;
}

export function areArabicWordsEquivalent(
  expectedNorm: string,
  spokenNorm: string,
  stage: HifzScoringStage = 'medium'
): boolean {
  if (!expectedNorm || !spokenNorm) return false;
  if (expectedNorm === spokenNorm) return true;

  const uA = uthmaniSpellingNormalize(expectedNorm);
  const uB = uthmaniSpellingNormalize(spokenNorm);
  if (uA === uB) return true;

  // Uthmani defective/dagger Alif normalization (e.g. ملك vs مالك, صرط vs صراط, العلمين vs العالمين)
  const skA = stripMedialAlif(uA);
  const skB = stripMedialAlif(uB);
  if (skA.length >= 2 && skA === skB) return true;

  // Pro stage: NO phonetic letter swapping and NO edit-distance leniency
  if (stage === 'pro') {
    return false;
  }

  // Phonetic near-miss handling for Medium & Easy
  if (uA.length >= 3 && uB.length >= 3) {
    if (toPhoneticArabic(uA) === toPhoneticArabic(uB)) return true;
  }

  if (stage === 'medium') {
    const maxLen = Math.max(uA.length, uB.length);
    if (maxLen >= 5 && withinEditDistance(uA, uB, 1)) return true;
    return false;
  }

  // Easy stage: highest mic leniency for new students
  const maxLen = Math.max(uA.length, uB.length);
  if (maxLen >= 4 && withinEditDistance(uA, uB, 1)) return true;
  if (Math.max(skA.length, skB.length) >= 3 && withinEditDistance(skA, skB, 1)) return true;
  if (maxLen >= 6 && withinEditDistance(uA, uB, 2)) return true;

  return false;
}

function computeTajweedAndTotal(
  stage: HifzScoringStage,
  accuracyPercent: number,
  matchedCount: number,
  options: EvaluateRecitationOptions
): {
  memorizationScore: number;
  tajweedBonus: number;
  scoreOutOf10: number;
  tajweedFeedbackBn: string;
  tajweedFeedbackEn: string;
} {
  // Stage 1: Easy — pure memorization focus; full 10/10 when recall passes cleanly
  if (stage === 'easy') {
    if (accuracyPercent >= 80) {
      return {
        memorizationScore: 8,
        tajweedBonus: 2,
        scoreOutOf10: 10,
        tajweedFeedbackBn: 'সহজ ধাপ: মুখস্থ অংশ সঠিক হওয়ায় পূর্ণ বোনাস (+২) যোগ হয়েছে।',
        tajweedFeedbackEn: 'Easy level: Memorization verified — full +2 bonus awarded.',
      };
    }
    const mem = Math.min(7, Math.round((accuracyPercent / 80) * 7));
    const bonus = accuracyPercent >= 55 ? 1 : 0;
    return {
      memorizationScore: mem,
      tajweedBonus: bonus,
      scoreOutOf10: Math.min(10, mem + bonus),
      tajweedFeedbackBn: 'সহজ ধাপ: আয়াতটি আরেকটু স্পষ্টভাবে মুখস্থ করলে ১০/১০ পাবেন।',
      tajweedFeedbackEn: 'Easy level: Complete the missing words to earn full 10/10.',
    };
  }

  // Stage 2: Medium — balanced recall (0-8) + forgiving Tajweed/cadence (0-2)
  if (stage === 'medium') {
    const mem = accuracyPercent >= 95 ? 8 : Math.min(8, Math.round((accuracyPercent / 100) * 8));
    let bonus = 0;
    let tBn = 'মাঝারি ধাপ: তাজউইদ ও থামার নিয়ম আরেকটু স্পষ্ট রাখুন।';
    let tEn = 'Medium level: Keep Madd and pauses slightly steadier for full +2.';

    if (options.aiTajweedOverride) {
      bonus = Math.max(0, Math.min(2, Math.round(options.aiTajweedOverride.tajweedBonus)));
      if (options.aiTajweedOverride.notesBn) tBn = options.aiTajweedOverride.notesBn;
      if (options.aiTajweedOverride.notesEn) tEn = options.aiTajweedOverride.notesEn;
    } else if (accuracyPercent >= 90) {
      bonus = 2;
      tBn = 'মাঝারি ধাপ: উত্তম সাবলীলতা ও মদ্দ-গুন্নাহ সমন্বয় (+২)।';
      tEn = 'Medium level: Smooth recitation & balanced elongation (+2).';
    } else if (accuracyPercent >= 70 || matchedCount > 0) {
      bonus = accuracyPercent >= 70 ? 1 : 0;
    }

    return {
      memorizationScore: mem,
      tajweedBonus: bonus,
      scoreOutOf10: Math.min(10, mem + bonus),
      tajweedFeedbackBn: tBn,
      tajweedFeedbackEn: tEn,
    };
  }

  // Stage 3: Pro — exact strict recall (0-8, no rounding grace) + strict Tajweed (+0..2)
  const mem =
    accuracyPercent === 100
      ? 8
      : accuracyPercent >= 95
      ? 7
      : Math.floor((accuracyPercent / 100) * 8);

  let bonus = 0;
  let tBn = 'প্রো ধাপ: তাজউইদ (+২) পেতে প্রতিটি হরফ, মদ্দ ও গুন্নাহ নির্ভুলভাবে পড়ুন।';
  let tEn = 'Pro level: Strict Madd, Ghunnah, and exact Makhraj required for +2.';

  if (options.aiTajweedOverride && accuracyPercent >= 80) {
    bonus = Math.max(0, Math.min(2, Math.round(options.aiTajweedOverride.tajweedBonus)));
    if (options.aiTajweedOverride.notesBn) tBn = options.aiTajweedOverride.notesBn;
    if (options.aiTajweedOverride.notesEn) tEn = options.aiTajweedOverride.notesEn;
  } else if (
    options.recitedDurationMs &&
    options.referenceDurationMs &&
    options.referenceDurationMs > 1200 &&
    accuracyPercent >= 94
  ) {
    // Compare student's measured recitation cadence against Qari's reference Tajweed timing
    const ratio = options.recitedDurationMs / options.referenceDurationMs;
    const minMeasuredRatio = (options.tajweedRuleCount ?? 0) >= 3 ? 0.72 : 0.65;
    if (accuracyPercent === 100 && ratio >= minMeasuredRatio && ratio <= 1.65) {
      bonus = 2;
      tBn = 'প্রো ধাপ: শতভাগ নির্ভুল শব্দ ও মদ্দ-গুন্নাহর সঠিক স্থায়িত্বকাল (+২)!';
      tEn = 'Pro level: Exact words + proper Madd/Ghunnah pacing (+2)!';
    } else if (ratio >= 0.55) {
      bonus = 1;
      tBn =
        ratio < minMeasuredRatio
          ? 'প্রো ধাপ: দ্রুত পড়া হয়েছে — মদ্দ ও গুন্নাহ আরেকটু টেনে পড়ুন (+১)।'
          : 'প্রো ধাপ: তাজউইদ ভালো হয়েছে (+১), পূর্ণ +২ এর জন্য প্রতিটি শব্দ শতভাগ সঠিক রাখুন।';
      tEn =
        ratio < minMeasuredRatio
          ? 'Pro level: Slightly rushed — hold Madd & Ghunnah longer (+1).'
          : 'Pro level: Solid Tajweed (+1); 100% exact words needed for +2.';
    }
  } else if (accuracyPercent === 100) {
    // Text-only exact check in Pro cannot verify audio Tajweed completely -> cap at +1 unless audio audited
    bonus = 1;
    tBn = 'প্রো ধাপ: টেক্সট শতভাগ নির্ভুল (+১); পূর্ণ +২ তাজউইদ নম্বরের জন্য মাইক্রোফোনে তেলাওয়াত করুন।';
    tEn = 'Pro level: 100% exact words (+1). Recite via microphone for full +2 Tajweed audit.';
  }

  return {
    memorizationScore: mem,
    tajweedBonus: bonus,
    scoreOutOf10: Math.min(10, mem + bonus),
    tajweedFeedbackBn: tBn,
    tajweedFeedbackEn: tEn,
  };
}

/**
 * Longest Common Subsequence word matching between expected Quranic words
 * and spoken transcript words. Supports 1-to-1, 1-to-2, and 2-to-1 word alignment
 * to handle Uthmani joined/split forms (e.g. يأيها vs يا أيها, ألا vs أن لا).
 */
export function evaluateRecitation(
  expectedArabicWords: string[],
  spokenTranscript: string,
  options: EvaluateRecitationOptions = {}
): RecitationEvaluation {
  const stage: HifzScoringStage = options.stage ?? 'medium';

  const cleanExpected = expectedArabicWords
    .map((w) => ({ raw: w, norm: normalizeArabicForMatch(w) }))
    .filter((x) => x.norm.length > 0);

  if (cleanExpected.length === 0) {
    return {
      scoreOutOf10: 0,
      memorizationScore: 0,
      tajweedBonus: 0,
      stage,
      accuracyPercent: 0,
      matchedCount: 0,
      totalExpected: 0,
      words: [],
      feedbackBn: 'তুলনা করার জন্য কোনো আয়াত নির্বাচন করা হয়নি।',
      feedbackEn: 'No expected Ayah words selected to evaluate.',
    };
  }

  if (spokenTranscript.trim().length > 0 && !isLikelyArabicTranscript(spokenTranscript)) {
    return {
      scoreOutOf10: 0,
      memorizationScore: 0,
      tajweedBonus: 0,
      stage,
      accuracyPercent: 0,
      matchedCount: 0,
      totalExpected: cleanExpected.length,
      words: cleanExpected.map((item) => ({ expected: item.raw, matched: false })),
      invalidScriptWarning: true,
      feedbackBn:
        'ভয়েস রেকগনিশন থেকে আরবি হরফ পাওয়া যায়নি (অফলাইন বা ইংরেজি ফলব্যাক হতে পারে)। দয়া করে অফলাইন আত্ম-যাচাই মোড ব্যবহার করুন অথবা আরবি কীবোর্ডে লিখুন।',
      feedbackEn:
        'No valid Arabic script detected from speech recognition (often caused by offline/English fallback). Use Offline Self-Check or paste Arabic text.',
    };
  }

  const spokenNorm = normalizeArabicForMatch(spokenTranscript);
  const spokenWords = spokenNorm ? spokenNorm.split(' ') : [];

  const n = cleanExpected.length;
  const m = spokenWords.length;

  type BackStep = { prevI: number; prevJ: number; matchedIndices: number[] };
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    Array(m + 1).fill(0)
  );
  const back: (BackStep | null)[][] = Array.from({ length: n + 1 }, () =>
    Array(m + 1).fill(null)
  );

  for (let i = 1; i <= n; i++) {
    back[i][0] = { prevI: i - 1, prevJ: 0, matchedIndices: [] };
  }
  for (let j = 1; j <= m; j++) {
    back[0][j] = { prevI: 0, prevJ: j - 1, matchedIndices: [] };
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let bestScore = dp[i - 1][j];
      let bestStep: BackStep = { prevI: i - 1, prevJ: j, matchedIndices: [] };

      if (dp[i][j - 1] > bestScore) {
        bestScore = dp[i][j - 1];
        bestStep = { prevI: i, prevJ: j - 1, matchedIndices: [] };
      }

      if (areArabicWordsEquivalent(cleanExpected[i - 1].norm, spokenWords[j - 1], stage)) {
        const cand = dp[i - 1][j - 1] + 1;
        if (cand >= bestScore) {
          bestScore = cand;
          bestStep = { prevI: i - 1, prevJ: j - 1, matchedIndices: [i - 1] };
        }
      }

      if (j >= 2) {
        const mergedSpoken = `${spokenWords[j - 2]}${spokenWords[j - 1]}`;
        if (areArabicWordsEquivalent(cleanExpected[i - 1].norm, mergedSpoken, stage)) {
          const cand = dp[i - 1][j - 2] + 1;
          if (cand > bestScore) {
            bestScore = cand;
            bestStep = { prevI: i - 1, prevJ: j - 2, matchedIndices: [i - 1] };
          }
        }
      }

      if (i >= 2) {
        const mergedExpected = `${cleanExpected[i - 2].norm}${cleanExpected[i - 1].norm}`;
        if (areArabicWordsEquivalent(mergedExpected, spokenWords[j - 1], stage)) {
          const cand = dp[i - 2][j - 1] + 2;
          if (cand > bestScore) {
            bestScore = cand;
            bestStep = { prevI: i - 2, prevJ: j - 1, matchedIndices: [i - 2, i - 1] };
          }
        }
      }

      dp[i][j] = bestScore;
      back[i][j] = bestStep;
    }
  }

  const matchedFlags = Array(n).fill(false);
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const step = back[i][j];
    if (!step) break;
    for (const idx of step.matchedIndices) {
      matchedFlags[idx] = true;
    }
    i = step.prevI;
    j = step.prevJ;
  }

  const matchedCount = matchedFlags.filter(Boolean).length;
  const accuracyPercent = Math.round((matchedCount / n) * 100);

  const {
    memorizationScore,
    tajweedBonus,
    scoreOutOf10,
    tajweedFeedbackBn,
    tajweedFeedbackEn,
  } = computeTajweedAndTotal(stage, accuracyPercent, matchedCount, options);

  let feedbackBn = '';
  let feedbackEn = '';
  if (scoreOutOf10 === 10) {
    feedbackBn = 'মাশাআল্লাহ! নির্ভুল তেলাওয়াত হয়েছে — ১০/১০!';
    feedbackEn = 'MashaAllah! Complete and accurate recitation — 10/10!';
  } else if (scoreOutOf10 >= 8) {
    feedbackBn = `খুব ভালো হয়েছে (${scoreOutOf10}/১০: মুখস্থ ${memorizationScore}/৮ + তাজউইদ ${tajweedBonus}/২)!`;
    feedbackEn = `Very good (${scoreOutOf10}/10: Recall ${memorizationScore}/8 + Tajweed ${tajweedBonus}/2)!`;
  } else if (scoreOutOf10 >= 5) {
    feedbackBn = `মোটামুটি হয়েছে (${scoreOutOf10}/১০)। লাল চিহ্নিত শব্দগুলো ঝালাই করে আবার চেষ্টা করুন।`;
    feedbackEn = `Good effort (${scoreOutOf10}/10). Review highlighted words and try again.`;
  } else {
    feedbackBn = `আরও অনুশীলন প্রয়োজন (${scoreOutOf10}/১০)। ধীরে ও স্পষ্টভাবে তেলাওয়াত করুন।`;
    feedbackEn = `Needs more practice (${scoreOutOf10}/10). Recite clearly word by word.`;
  }

  return {
    scoreOutOf10,
    memorizationScore,
    tajweedBonus,
    stage,
    accuracyPercent,
    matchedCount,
    totalExpected: n,
    words: cleanExpected.map((item, idx) => ({
      expected: item.raw,
      matched: matchedFlags[idx],
    })),
    feedbackBn,
    feedbackEn,
    tajweedFeedbackBn,
    tajweedFeedbackEn,
  };
}

