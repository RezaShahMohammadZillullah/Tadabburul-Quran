import {
  AyahSearchResult,
  ChapterAudioData,
  LanguageCode,
  QuranVerse,
  QuranWord,
  ReciterInfo,
  SurahSummary,
  TranslationSegment,
} from '../types/app';
import { SURAH_NAMES_BN } from '../data/surahNamesBn';
import {
  applyBanglaWaqfEnding,
  endsWithPauseSign,
  wordToBanglaPronunciation,
} from '../utils/transliteration';
import { parseVerseTajweedToWords, sanitizeIndoPakText } from '../utils/tajweed';
import {
  loadQuranSearchIndex,
  normalizeBanglaDigits,
  searchFullQuranIndex,
} from '../utils/phoneticSearch';
import {
  getCachedAudioMeta,
  getCachedChapters,
  getCachedFootnote,
  getCachedTafsir,
  getCachedVerses,
  markChapterTafsirDone,
  resolveCanonicalWordAudioUrl,
  searchOfflineVerses,
  setCachedAudioMeta,
  setCachedChapters,
  setCachedFootnote,
  setCachedTafsir,
  setCachedVerses,
} from './offlineDb';

export { resolveCanonicalWordAudioUrl };

const API_BASE = 'https://api.quran.com/api/v4';
const AUDIO_CDN_PREFIX = 'https://audio.qurancdn.com/';

export const RECITERS: ReciterInfo[] = [
  {
    id: 3,
    nameEn: 'Sheikh Abdur-Rahman as-Sudais',
    nameBn: 'শায়খ আবদুর রহমান আস-সুদাইস',
    titleEn: 'Imam of Masjid al-Haram (Kaaba)',
    titleBn: 'ইমাম, মসজিদুল হারাম (মক্কা)',
    isHaramain: true,
  },
  {
    id: 10,
    nameEn: "Sheikh Sa'ud ash-Shuraim",
    nameBn: 'শায়খ সৌদ আশ-শুরাইম',
    titleEn: 'Imam of Masjid al-Haram (Kaaba)',
    titleBn: 'ইমাম, মসজিদুল হারাম (মক্কা)',
    isHaramain: true,
  },
  {
    id: 97,
    nameEn: 'Sheikh Yasser ad-Dosari',
    nameBn: 'শায়খ ইয়াসির আদ-দোসারি',
    titleEn: 'Imam of Masjid al-Haram (Kaaba)',
    titleBn: 'ইমাম, মসজিদুল হারাম (মক্কা)',
    isHaramain: true,
  },
  {
    id: 7,
    nameEn: 'Sheikh Mishari Rashid al-Afasy',
    nameBn: 'শায়খ মিশারি রশিদ আল-আফাসি',
    titleEn: 'Grand Mosque, Kuwait · Murattal',
    titleBn: 'গ্র্যান্ড মসজিদ, কুয়েত · মুরাত্তাল',
    isHaramain: false,
  },
  {
    id: 6,
    nameEn: 'Sheikh Mahmoud Khalil al-Husary',
    nameBn: 'শায়খ মাহমুদ খলিল আল-হুসারি',
    titleEn: 'Classical Tajweed Clarity',
    titleBn: 'ক্লাসিক্যাল তাজউইদ ও স্পষ্ট উচ্চারণ',
    isHaramain: false,
  },
  {
    id: 2,
    nameEn: 'Sheikh AbdulBasit AbdulSamad',
    nameBn: 'শায়খ আবদুল বাসিত আবদুস সামাদ',
    titleEn: 'Renowned Classical Murattal',
    titleBn: 'বিখ্যাত ক্লাসিক্যাল মুরাত্তাল',
    isHaramain: false,
  },
];

export const EN_TRANSLATIONS = [
  { id: 20, label: 'Saheeh International' },
  { id: 85, label: 'M.A.S. Abdel Haleem' },
  { id: 84, label: 'Mufti Taqi Usmani' },
];

export const BN_TRANSLATIONS = [
  { id: 161, label: 'তাইসিরুল কোরআন (Taisirul Quran)' },
  { id: 163, label: 'শায়খ মুজিবুর রহমান (Darussalam)' },
  { id: 162, label: 'রাওয়ায়ে আল-বায়ান (Bayaan Foundation)' },
  { id: 213, label: 'ড. আবু বকর মুহাম্মদ যাকারিয়া' },
];

export const EN_TAFSIRS = [
  { slug: 'en-tafisr-ibn-kathir', label: 'Tafsir Ibn Kathir (Abridged)' },
  { slug: 'en-tafsir-maarif-ul-quran', label: "Ma'arif al-Qur'an" },
];

export const BN_TAFSIRS = [
  { slug: 'tafisr-fathul-majid-bn', label: 'তাফসির ফাতহুল মাজিদ' },
  { slug: 'bn-tafsir-ahsanul-bayaan', label: 'তাফসির আহসানুল বায়ান' },
  { slug: 'bn-tafsir-abu-bakr-zakaria', label: 'তাফসির ড. আবু বকর যাকারিয়া' },
];

export function parseTranslationHtml(rawHtml: string): TranslationSegment[] {
  if (!rawHtml) return [];
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const segments: TranslationSegment[] = [];

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = node.textContent ?? '';
      if (val) {
        segments.push({ type: 'text', content: val });
      }
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.tagName.toLowerCase() === 'sup') {
        const fnId = el.getAttribute('foot_note') ?? undefined;
        const label = (el.textContent ?? '*').trim();
        segments.push({
          type: 'footnote',
          content: `${label}*`,
          footnoteId: fnId,
        });
        return;
      }
      el.childNodes.forEach(walk);
    }
  };

  doc.body.childNodes.forEach(walk);
  return segments;
}

export function stripHtmlToPlainText(rawHtml: string): string {
  if (!rawHtml) return '';
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  return (doc.body.textContent ?? '').trim();
}

export function parsePlainParagraphs(rawHtml: string): string[] {
  if (!rawHtml) return [];
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  doc.body.querySelectorAll('hr, script, style').forEach((el) => el.remove());

  const isSeparatorOnly = (txt: string) => /^[\s\-–—−_─═*~•·.=|]+$/.test(txt);
  const cleanLine = (txt: string) =>
    txt
      .replace(/[-–—−_─═]{3,}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const blockSelector = 'p, div, h1, h2, h3, h4, li, blockquote';
  const blocks = Array.from(doc.body.querySelectorAll(blockSelector))
    .filter((el) => {
      if (el.tagName.toLowerCase() === 'div' && el.querySelector(blockSelector)) {
        return false;
      }
      return true;
    })
    .map((el) => cleanLine(el.textContent ?? ''))
    .filter((txt) => txt.length > 0 && !isSeparatorOnly(txt));

  if (blocks.length > 0) return blocks;
  const text = cleanLine(doc.body.textContent ?? '');
  if (!text) return [];
  return text
    .split(/\n{2,}/)
    .map(cleanLine)
    .filter((txt) => txt.length > 0 && !isSeparatorOnly(txt));
}

// normalizeBanglaDigits imported from ../utils/phoneticSearch

const FALLBACK_SURAH_1: SurahSummary = {
  id: 1,
  revelationPlace: 'makkah',
  nameSimple: 'Al-Fatihah',
  nameArabic: 'الفاتحة',
  nameBangla: 'সূরা ফাতিহা',
  translatedNameEn: 'The Opener',
  translatedNameBn: 'সূচনা',
  versesCount: 7,
  bismillahPre: false,
};

export async function fetchChapters(): Promise<SurahSummary[]> {
  const cached = await getCachedChapters();
  if (cached && cached.length === 114) {
    if (navigator.onLine) {
      refreshChaptersInBackground().catch(() => {});
    }
    return cached;
  }

  try {
    return await refreshChaptersInBackground();
  } catch {
    return cached ?? [FALLBACK_SURAH_1];
  }
}

async function refreshChaptersInBackground(): Promise<SurahSummary[]> {
  const [resEn, resBn] = await Promise.all([
    fetch(`${API_BASE}/chapters?language=en`).then((r) => {
      if (!r.ok) throw new Error('chapters en failed');
      return r.json();
    }),
    fetch(`${API_BASE}/chapters?language=bn`).then((r) => {
      if (!r.ok) throw new Error('chapters bn failed');
      return r.json();
    }),
  ]);

  const bnMap = new Map<number, { name: string; translated: string }>();
  for (const ch of resBn.chapters || []) {
    bnMap.set(ch.id, {
      name: ch.name_simple,
      translated: ch.translated_name?.name ?? ch.name_simple,
    });
  }

  const chapters: SurahSummary[] = (resEn.chapters || []).map((ch: any) => {
    const bn = bnMap.get(ch.id);
    return {
      id: ch.id,
      revelationPlace: ch.revelation_place === 'madinah' ? 'madinah' : 'makkah',
      nameSimple: ch.name_simple,
      nameArabic: ch.name_arabic,
      nameBangla: SURAH_NAMES_BN[ch.id] ?? ch.name_simple,
      translatedNameEn: ch.translated_name?.name ?? ch.name_simple,
      translatedNameBn: bn?.translated ?? ch.name_simple,
      versesCount: ch.verses_count,
      bismillahPre: !!ch.bismillah_pre,
    };
  });

  if (chapters.length > 0) {
    await setCachedChapters(chapters);
  }
  return chapters;
}

export async function fetchChapterVerses(
  chapterId: number,
  enTranslationId: number,
  bnTranslationId: number
): Promise<QuranVerse[]> {
  const cached = await getCachedVerses(chapterId, enTranslationId, bnTranslationId);
  if (cached && cached.length > 0) {
    return cached;
  }

  const allVerses: QuranVerse[] = [];
  let page = 1;
  let totalPages = 1;

  try {
    do {
      const bnUrl =
        `${API_BASE}/verses/by_chapter/${chapterId}` +
        `?language=bn&words=true&translations=${enTranslationId},${bnTranslationId}` +
        `&fields=text_uthmani,text_indopak,text_uthmani_tajweed&word_fields=text_uthmani,text_indopak,transliteration,translation,audio_url` +
        `&per_page=50&page=${page}`;
      const enUrl =
        `${API_BASE}/verses/by_chapter/${chapterId}` +
        `?language=en&words=true&word_fields=translation` +
        `&per_page=50&page=${page}`;

      const [resBn, enData] = await Promise.all([
        fetch(bnUrl),
        fetch(enUrl)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      if (!resBn.ok) throw new Error(`Failed verses for chapter ${chapterId}`);
      const data = await resBn.json();
      totalPages = data.pagination?.total_pages ?? 1;

      const enVerseMap = new Map<string, any>();
      for (const ev of enData?.verses || []) {
        if (ev?.verse_key) {
          enVerseMap.set(String(ev.verse_key), ev);
        }
      }

      for (const v of data.verses || []) {
        const rawWords: any[] = v.words || [];
        const enWords: any[] = enVerseMap.get(String(v.verse_key))?.words || [];
        const tajweedWords = parseVerseTajweedToWords(v.text_uthmani_tajweed ?? '');
        const nonEndCount = rawWords.filter((rw) => rw.char_type_name !== 'end').length;
        const canAttachTajweed =
          tajweedWords.length > 0 && tajweedWords.length === nonEndCount;
        let nonEndIdx = 0;

        const words: QuranWord[] = rawWords.map((w: any, idx: number) => {
          const enTr = w.transliteration?.text ?? '';
          const arabicWord = w.text_uthmani ?? w.text ?? '';
          const indopakWord = sanitizeIndoPakText(w.text_indopak ?? arabicWord) || arabicWord;
          const isEnd = w.char_type_name === 'end';
          const prevRaw = idx > 0 ? rawWords[idx - 1] : null;
          const prevValid = prevRaw && prevRaw.char_type_name !== 'end' ? prevRaw : null;
          const nextRaw = idx + 1 < rawWords.length ? rawWords[idx + 1] : null;
          const nextValid = nextRaw && nextRaw.char_type_name !== 'end' ? nextRaw : null;
          const matchedEnWord =
            enWords[idx]?.position === w.position
              ? enWords[idx]
              : enWords.find((ew: any) => ew.position === w.position);

          const baseBn = isEnd
            ? ''
            : wordToBanglaPronunciation(
                enTr,
                arabicWord,
                prevValid?.transliteration?.text ?? '',
                prevValid?.text_uthmani ?? prevValid?.text ?? '',
                nextValid?.transliteration?.text ?? '',
                nextValid?.text_uthmani ?? nextValid?.text ?? ''
              );

          const waqfBn =
            !isEnd && (!nextValid || endsWithPauseSign(arabicWord))
              ? applyBanglaWaqfEnding(baseBn, arabicWord)
              : baseBn;

          let tajweedSegments = undefined;
          let primaryTajweedRule = undefined;
          let spokenPos = 0;
          if (!isEnd) {
            if (canAttachTajweed) {
              const tw = tajweedWords[nonEndIdx];
              tajweedSegments = tw.segments;
              primaryTajweedRule = tw.primaryRule;
            }
            nonEndIdx++;
            spokenPos = nonEndIdx;
          }

          return {
            id: w.id,
            position: w.position,
            textUthmani: arabicWord,
            textIndopak: indopakWord,
            transliterationEn: enTr,
            transliterationBn: baseBn,
            transliterationBnWaqf: waqfBn,
            translationBn: isEnd ? '' : (w.translation?.text ?? '').trim(),
            translationEn: isEnd
              ? ''
              : (matchedEnWord?.translation?.text ?? '').trim(),
            tajweedSegments,
            primaryTajweedRule,
            audioUrl: isEnd
              ? null
              : resolveCanonicalWordAudioUrl(String(v.verse_key), spokenPos, w.audio_url),
            charTypeName: w.char_type_name ?? 'word',
          };
        });

        const trEnObj = (v.translations || []).find(
          (t: any) => t.resource_id === enTranslationId
        );
        const trBnObj = (v.translations || []).find(
          (t: any) => t.resource_id === bnTranslationId
        );

        allVerses.push({
          id: v.id,
          verseNumber: v.verse_number,
          verseKey: v.verse_key,
          textUthmani: v.text_uthmani ?? '',
          textIndopak: sanitizeIndoPakText(v.text_indopak ?? v.text_uthmani ?? ''),
          textUthmaniTajweed: v.text_uthmani_tajweed ?? '',
          words,
          enSegments: parseTranslationHtml(trEnObj?.text ?? ''),
          bnSegments: parseTranslationHtml(trBnObj?.text ?? ''),
          enAuthor: trEnObj?.resource_name ?? 'English',
          bnAuthor: trBnObj?.resource_name ?? 'বাংলা',
        });
      }

      page++;
    } while (page <= totalPages);
  } catch (err) {
    const legacyCached = await getCachedVerses(
      chapterId,
      enTranslationId,
      bnTranslationId,
      true
    );
    if (legacyCached && legacyCached.length > 0) {
      return legacyCached;
    }
    throw err;
  }

  if (allVerses.length > 0) {
    await setCachedVerses(chapterId, enTranslationId, bnTranslationId, allVerses);
  }

  return allVerses;
}

export async function fetchSingleVerseByKey(
  verseKey: string,
  enTranslationId: number,
  bnTranslationId: number
): Promise<QuranVerse | null> {
  const parts = verseKey.trim().split(':');
  const chapterId = Number(parts[0]);
  const verseNum = Number(parts[1]);
  if (!Number.isFinite(chapterId) || chapterId < 1 || chapterId > 114 || !Number.isFinite(verseNum) || verseNum < 1) {
    return null;
  }

  const cached = await getCachedVerses(chapterId, enTranslationId, bnTranslationId, true);
  const foundCached = cached?.find((v) => v.verseKey === verseKey || v.verseNumber === verseNum);
  if (foundCached) {
    return foundCached;
  }

  try {
    const url =
      `${API_BASE}/verses/by_key/${encodeURIComponent(verseKey)}` +
      `?language=bn&words=true&translations=${enTranslationId},${bnTranslationId}` +
      `&fields=text_uthmani,text_indopak,text_uthmani_tajweed&word_fields=text_uthmani,text_indopak,transliteration,translation,audio_url`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const v = data.verse;
    if (!v) return null;

    const rawWords: any[] = v.words || [];
    const tajweedWords = parseVerseTajweedToWords(v.text_uthmani_tajweed ?? '');
    const nonEndCount = rawWords.filter((rw) => rw.char_type_name !== 'end').length;
    const canAttachTajweed =
      tajweedWords.length > 0 && tajweedWords.length === nonEndCount;
    let nonEndIdx = 0;

    const words: QuranWord[] = rawWords.map((w: any, idx: number) => {
      const enTr = w.transliteration?.text ?? '';
      const arabicWord = w.text_uthmani ?? w.text ?? '';
      const indopakWord = sanitizeIndoPakText(w.text_indopak ?? arabicWord) || arabicWord;
      const isEnd = w.char_type_name === 'end';
      const prevRaw = idx > 0 ? rawWords[idx - 1] : null;
      const prevValid = prevRaw && prevRaw.char_type_name !== 'end' ? prevRaw : null;
      const nextRaw = idx + 1 < rawWords.length ? rawWords[idx + 1] : null;
      const nextValid = nextRaw && nextRaw.char_type_name !== 'end' ? nextRaw : null;

      const baseBn = isEnd
        ? ''
        : wordToBanglaPronunciation(
            enTr,
            arabicWord,
            prevValid?.transliteration?.text ?? '',
            prevValid?.text_uthmani ?? prevValid?.text ?? '',
            nextValid?.transliteration?.text ?? '',
            nextValid?.text_uthmani ?? nextValid?.text ?? ''
          );

      const waqfBn =
        !isEnd && (!nextValid || endsWithPauseSign(arabicWord))
          ? applyBanglaWaqfEnding(baseBn, arabicWord)
          : baseBn;

      let tajweedSegments = undefined;
      let primaryTajweedRule = undefined;
      let spokenPos = 0;
      if (!isEnd) {
        if (canAttachTajweed) {
          const tw = tajweedWords[nonEndIdx];
          tajweedSegments = tw.segments;
          primaryTajweedRule = tw.primaryRule;
        }
        nonEndIdx++;
        spokenPos = nonEndIdx;
      }

      return {
        id: w.id,
        position: w.position,
        textUthmani: arabicWord,
        textIndopak: indopakWord,
        transliterationEn: enTr,
        transliterationBn: baseBn,
        transliterationBnWaqf: waqfBn,
        translationBn: isEnd ? '' : (w.translation?.text ?? '').trim(),
        tajweedSegments,
        primaryTajweedRule,
        audioUrl: isEnd
          ? null
          : resolveCanonicalWordAudioUrl(String(v.verse_key), spokenPos, w.audio_url),
        charTypeName: w.char_type_name ?? 'word',
      };
    });

    const trEnObj = (v.translations || []).find(
      (t: any) => t.resource_id === enTranslationId
    );
    const trBnObj = (v.translations || []).find(
      (t: any) => t.resource_id === bnTranslationId
    );

    return {
      id: v.id,
      verseNumber: v.verse_number,
      verseKey: v.verse_key,
      textUthmani: v.text_uthmani ?? '',
      textIndopak: sanitizeIndoPakText(v.text_indopak ?? v.text_uthmani ?? ''),
      textUthmaniTajweed: v.text_uthmani_tajweed ?? '',
      words,
      enSegments: parseTranslationHtml(trEnObj?.text ?? ''),
      bnSegments: parseTranslationHtml(trBnObj?.text ?? ''),
      enAuthor: trEnObj?.resource_name ?? 'English',
      bnAuthor: trBnObj?.resource_name ?? 'বাংলা',
    };
  } catch {
    return null;
  }
}

async function fetchApiSearchForLang(
  query: string,
  searchLang: LanguageCode,
  uiLang: LanguageCode
): Promise<AyahSearchResult[]> {
  try {
    const res = await fetch(
      `${API_BASE}/search?q=${encodeURIComponent(query)}&size=15&page=1&language=${searchLang}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const rawResults = data.search?.results || [];
    return rawResults
      .map((r: any) => {
        const [chStr, vStr] = String(r.verse_key || '').split(':');
        const chId = Number(chStr);
        const vNum = Number(vStr);
        if (!chId || !vNum) return null;

        const trList = r.translations || [];
        const preferredTr =
          trList.find((t: any) =>
            uiLang === 'bn'
              ? (t.language_name || '').toLowerCase() === 'bengali'
              : (t.language_name || '').toLowerCase() === 'english'
          ) ?? trList[0];

        return {
          verseKey: r.verse_key,
          chapterId: chId,
          verseNumber: vNum,
          textArabic: r.text ?? '',
          snippet: stripHtmlToPlainText(preferredTr?.text ?? ''),
          sourceName: preferredTr?.name ?? '',
        } as AyahSearchResult;
      })
      .filter(Boolean) as AyahSearchResult[];
  } catch {
    return [];
  }
}

export async function searchQuranAyahs(
  rawQuery: string,
  lang: LanguageCode,
  enTranslationId: number,
  bnTranslationId: number
): Promise<{ results: AyahSearchResult[]; usedOfflineFallback: boolean }> {
  const normalized = normalizeBanglaDigits(rawQuery.trim());
  if (!normalized) return { results: [], usedOfflineFallback: false };

  // 1. Check direct Surah:Ayah reference (e.g. "2:223", "36 12", "৩৬:১২")
  const refMatch = normalized.match(/^(\d{1,3})\s*[:\s]\s*(\d{1,3})$/);
  if (refMatch) {
    const chId = Number(refMatch[1]);
    const vNum = Number(refMatch[2]);
    if (chId >= 1 && chId <= 114 && vNum >= 1) {
      const targetKey = `${chId}:${vNum}`;
      const cached = await getCachedVerses(chId, enTranslationId, bnTranslationId, true);
      const cachedHit = cached?.find((v) => v.verseNumber === vNum);
      if (cachedHit) {
        const text = (lang === 'bn' ? cachedHit.bnSegments : cachedHit.enSegments)
          .map((s) => s.content)
          .join('');
        return {
          results: [
            {
              verseKey: cachedHit.verseKey,
              chapterId: chId,
              verseNumber: vNum,
              textArabic: cachedHit.textUthmani,
              snippet: text,
              sourceName: lang === 'bn' ? cachedHit.bnAuthor : cachedHit.enAuthor,
              isOfflineResult: true,
            },
          ],
          usedOfflineFallback: false,
        };
      }

      // Also check full local 6,236-ayah search index for instant offline ref lookup
      const fullIdx = await loadQuranSearchIndex();
      const idxHit = fullIdx.find((item) => item.verseKey === targetKey);
      if (idxHit && !navigator.onLine) {
        return {
          results: [
            {
              verseKey: idxHit.verseKey,
              chapterId: idxHit.chapterId,
              verseNumber: idxHit.verseNumber,
              textArabic: idxHit.textArabic,
              snippet: lang === 'bn' ? idxHit.meaningBn || idxHit.meaningEn : idxHit.meaningEn || idxHit.meaningBn,
              sourceName: lang === 'bn' ? 'তাইসিরুল কোরআন' : 'Saheeh International',
              isOfflineResult: true,
            },
          ],
          usedOfflineFallback: true,
        };
      }

      if (navigator.onLine) {
        try {
          const res = await fetch(
            `${API_BASE}/verses/by_key/${chId}:${vNum}?translations=${enTranslationId},${bnTranslationId}&fields=text_uthmani`
          );
          if (res.ok) {
            const data = await res.json();
            const v = data.verse;
            if (v) {
              const targetTrId = lang === 'bn' ? bnTranslationId : enTranslationId;
              const tr =
                (v.translations || []).find((t: any) => t.resource_id === targetTrId) ??
                v.translations?.[0];
              return {
                results: [
                  {
                    verseKey: v.verse_key,
                    chapterId: chId,
                    verseNumber: vNum,
                    textArabic: v.text_uthmani ?? '',
                    snippet: stripHtmlToPlainText(tr?.text ?? ''),
                    sourceName: tr?.resource_name ?? '',
                  },
                ],
                usedOfflineFallback: false,
              };
            }
          }
        } catch {
          // fallback below
        }
      }

      if (idxHit) {
        return {
          results: [
            {
              verseKey: idxHit.verseKey,
              chapterId: idxHit.chapterId,
              verseNumber: idxHit.verseNumber,
              textArabic: idxHit.textArabic,
              snippet: lang === 'bn' ? idxHit.meaningBn || idxHit.meaningEn : idxHit.meaningEn || idxHit.meaningBn,
              sourceName: lang === 'bn' ? 'তাইসিরুল কোরআন' : 'Saheeh International',
              isOfflineResult: true,
            },
          ],
          usedOfflineFallback: true,
        };
      }
    }
  }

  // 2. Fuzzy phonetic, cross-language, synonym & situational search across all 6,236 Ayahs
  const smartIndexHits = await searchFullQuranIndex(normalized, lang, 25);
  if (smartIndexHits.length > 0) {
    return { results: smartIndexHits.slice(0, 25), usedOfflineFallback: !navigator.onLine };
  }

  const offlineCachedHits = await searchOfflineVerses(normalized, lang);
  const merged: AyahSearchResult[] = [];
  const seen = new Set<string>();
  for (const item of offlineCachedHits) {
    if (seen.has(item.verseKey)) continue;
    seen.add(item.verseKey);
    merged.push(item);
  }

  if (merged.length >= 2) {
    return { results: merged.slice(0, 25), usedOfflineFallback: !navigator.onLine };
  }

  if (navigator.onLine) {
    const cleanedApiQuery = normalized.replace(/['’‘`ʻʾʿ]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanedApiQuery) {
      const secondaryLang: LanguageCode = lang === 'bn' ? 'en' : 'bn';
      const [primaryApi, secondaryApi] = await Promise.all([
        fetchApiSearchForLang(cleanedApiQuery, lang, lang),
        fetchApiSearchForLang(cleanedApiQuery, secondaryLang, lang),
      ]);

      for (const item of [...primaryApi, ...secondaryApi]) {
        if (seen.has(item.verseKey)) continue;
        seen.add(item.verseKey);
        merged.push(item);
        if (merged.length >= 25) break;
      }

      if (merged.length > 0) {
        return { results: merged, usedOfflineFallback: false };
      }
    }
  }

  return { results: merged.slice(0, 25), usedOfflineFallback: true };
}

export async function fetchChapterAudio(
  reciterId: number,
  chapterId: number
): Promise<ChapterAudioData> {
  const cached = await getCachedAudioMeta(reciterId, chapterId);
  if (cached && cached.audioUrl) {
    return cached;
  }

  const res = await fetch(
    `${API_BASE}/chapter_recitations/${reciterId}/${chapterId}?segments=true`
  );
  if (!res.ok) throw new Error('Audio metadata fetch failed');
  const json = await res.json();
  const af = json.audio_file;

  const data: ChapterAudioData = {
    reciterId,
    chapterId,
    audioUrl: af?.audio_url ?? '',
    timestamps: (af?.timestamps || []).map((ts: any) => {
      const segs = (ts.segments || [])
        .filter((seg: any) => Array.isArray(seg) && seg.length >= 3)
        .map((seg: number[]) => ({
          wordPosition: seg[0],
          startMs: seg[1],
          endMs: seg[2],
        }));
      if (segs.length >= 2) {
        const last = segs[segs.length - 1];
        const prev = segs[segs.length - 2];
        const expectedNext = prev.wordPosition + 1;
        if (
          prev.wordPosition >= 10 &&
          last.wordPosition > 0 &&
          last.wordPosition < prev.wordPosition &&
          String(expectedNext).startsWith(String(last.wordPosition))
        ) {
          segs[segs.length - 1] = { ...last, wordPosition: expectedNext };
        }
      }
      return {
        verseKey: ts.verse_key,
        timestampFrom: ts.timestamp_from,
        timestampTo: ts.timestamp_to,
        segments: segs,
      };
    }),
  };

  if (data.audioUrl) {
    await setCachedAudioMeta(data);
  }
  return data;
}

export async function fetchFootnoteText(footnoteId: string): Promise<string> {
  const cached = await getCachedFootnote(footnoteId);
  if (cached) return cached;

  const res = await fetch(`${API_BASE}/foot_notes/${footnoteId}`);
  if (!res.ok) throw new Error('Footnote fetch failed');
  const data = await res.json();
  const raw = data.foot_note?.text ?? '';
  const paragraphs = parsePlainParagraphs(raw);
  const clean = paragraphs.join('\n\n');
  if (clean) {
    await setCachedFootnote(footnoteId, clean);
  }
  return clean;
}

export async function fetchTafsirForAyah(
  tafsirSlug: string,
  verseKey: string
): Promise<string[]> {
  const cached = await getCachedTafsir(tafsirSlug, verseKey);
  if (cached && cached.length > 0) return cached;

  const res = await fetch(
    `https://api.qurancdn.com/api/v4/tafsirs/${tafsirSlug}/by_ayah/${verseKey}`
  );
  if (!res.ok) throw new Error('Tafsir fetch failed');
  const data = await res.json();
  const rawHtml = data.tafsir?.text ?? '';
  const paragraphs = parsePlainParagraphs(rawHtml);
  if (paragraphs.length > 0) {
    await setCachedTafsir(tafsirSlug, verseKey, paragraphs);
  }
  return paragraphs;
}

export async function downloadAllChaptersOffline(
  enTranslationId: number,
  bnTranslationId: number,
  onProgress: (completed: number, total: number) => void,
  signal: AbortSignal
): Promise<void> {
  await fetchChapters();
  const total = 114;
  let completed = 0;

  const queue = Array.from({ length: total }, (_, idx) => idx + 1);
  const concurrency = 3;

  async function worker() {
    while (queue.length > 0) {
      if (signal.aborted) return;
      const chapterId = queue.shift();
      if (!chapterId) return;
      try {
        await fetchChapterVerses(chapterId, enTranslationId, bnTranslationId);
      } catch {
        // continue with remaining chapters
      } finally {
        completed++;
        onProgress(completed, total);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
}

export async function downloadChapterTafsir(
  tafsirSlug: string,
  chapterId: number
): Promise<void> {
  let page = 1;
  let totalPages = 1;
  const collected: Array<{ verseKey: string; paragraphs: string[] }> = [];

  do {
    const res = await fetch(
      `https://api.qurancdn.com/api/v4/tafsirs/${tafsirSlug}/by_chapter/${chapterId}?per_page=50&page=${page}`
    );
    if (!res.ok) throw new Error(`Tafsir chapter ${chapterId} failed`);
    const data = await res.json();
    totalPages = data.pagination?.total_pages ?? 1;

    for (const item of data.tafsirs || []) {
      const verseKey = String(item.verse_key || '');
      if (!verseKey) continue;
      const paragraphs = parsePlainParagraphs(item.text ?? '');
      collected.push({ verseKey, paragraphs });
    }
    page++;
  } while (page <= totalPages);

  // Quran.com groups sequential Ayahs by putting empty text on preceding keys and combined text on the group's ending key.
  let pendingEmptyKeys: string[] = [];
  for (const entry of collected) {
    if (entry.paragraphs.length === 0) {
      pendingEmptyKeys.push(entry.verseKey);
    } else {
      for (const emptyKey of pendingEmptyKeys) {
        await setCachedTafsir(tafsirSlug, emptyKey, entry.paragraphs);
      }
      pendingEmptyKeys = [];
      await setCachedTafsir(tafsirSlug, entry.verseKey, entry.paragraphs);
    }
  }

  await markChapterTafsirDone(tafsirSlug, chapterId);
}

export async function downloadAllTafsirsOffline(
  tafsirSlug: string,
  onProgress: (completed: number, total: number) => void,
  signal: AbortSignal
): Promise<void> {
  const total = 114;
  let completed = 0;
  const queue = Array.from({ length: total }, (_, idx) => idx + 1);
  const concurrency = 2;

  async function worker() {
    while (queue.length > 0) {
      if (signal.aborted) return;
      const chapterId = queue.shift();
      if (!chapterId) return;
      try {
        await downloadChapterTafsir(tafsirSlug, chapterId);
      } catch {
        // continue remaining chapters gracefully
      } finally {
        completed++;
        onProgress(completed, total);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
}
