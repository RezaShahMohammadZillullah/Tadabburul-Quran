import { CONTEXTUAL_CLARIFICATIONS } from '../data/contextualNotes';
import {
  buildElidedLatin,
  normalizeArabicPlain,
  normalizeBanglaDigits,
  normalizeLatinPlain,
  toPhoneticBangla,
} from '../utils/phoneticSearch';
import {
  AyahSearchResult,
  ChapterAudioData,
  LanguageCode,
  QuranVerse,
  SurahSummary,
} from '../types/app';

const DB_NAME = 'noor_companion_vartex_db';
const DB_VERSION = 1;
const AUDIO_CACHE_NAME = 'noor-audio-offline-v1';

const STORES = {
  chapters: 'chapters',
  verses: 'verses',
  footnotes: 'footnotes',
  audioMeta: 'audioMeta',
  tafsirs: 'tafsirs',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      Object.values(STORES).forEach((storeName) => {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idbGet<T>(store: string, key: string): Promise<T | undefined> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

async function idbSet<T>(store: string, key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

async function idbGetAllKeys(store: string): Promise<string[]> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAllKeys();
      req.onsuccess = () => resolve((req.result as string[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

async function idbGetAllValues<T>(store: string): Promise<T[]> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function getCachedChapters(): Promise<SurahSummary[] | undefined> {
  return idbGet<SurahSummary[]>(STORES.chapters, 'all_chapters_v2');
}

export async function setCachedChapters(chapters: SurahSummary[]): Promise<void> {
  return idbSet(STORES.chapters, 'all_chapters_v2', chapters);
}

export function resolveCanonicalWordAudioUrl(
  verseKey: string,
  wordPosition: number,
  fallbackRawOrFullUrl?: string | null
): string | null {
  const parts = String(verseKey || '').split(':');
  const ch = Number(parts[0]);
  const vs = Number(parts[1]);
  if (
    Number.isInteger(ch) &&
    ch >= 1 &&
    ch <= 114 &&
    Number.isInteger(vs) &&
    vs >= 1 &&
    Number.isInteger(wordPosition) &&
    wordPosition >= 1
  ) {
    const s3 = String(ch).padStart(3, '0');
    const a3 = String(vs).padStart(3, '0');
    const w3 = String(wordPosition).padStart(3, '0');
    return `https://audio.qurancdn.com/wbw/${s3}_${a3}_${w3}.mp3`;
  }
  if (!fallbackRawOrFullUrl) return null;
  return fallbackRawOrFullUrl.startsWith('http')
    ? fallbackRawOrFullUrl
    : `https://audio.qurancdn.com/${fallbackRawOrFullUrl}`;
}

function normalizeCachedVersesAudio(
  verses: QuranVerse[] | undefined
): QuranVerse[] | undefined {
  if (!verses || verses.length === 0) return verses;
  return verses.map((v) => {
    let spokenPos = 0;
    return {
      ...v,
      words: (v.words || []).map((w) => {
        if (w.charTypeName === 'end' || w.charTypeName === 'pause') {
          return { ...w, audioUrl: null };
        }
        spokenPos += 1;
        return {
          ...w,
          audioUrl: resolveCanonicalWordAudioUrl(v.verseKey, spokenPos, w.audioUrl),
        };
      }),
    };
  });
}

export function makeVersesKey(chapterId: number, enId: number, bnId: number): string {
  return `${chapterId}_${enId}_${bnId}_v10`;
}

export async function getCachedVerses(
  chapterId: number,
  enId: number,
  bnId: number,
  allowLegacy = false
): Promise<QuranVerse[] | undefined> {
  const fresh = await idbGet<QuranVerse[]>(STORES.verses, makeVersesKey(chapterId, enId, bnId));
  if (fresh && fresh.length > 0) return normalizeCachedVersesAudio(fresh);
  if (allowLegacy) {
    for (const suffix of ['v9', 'v8', 'v7', 'v6', 'v5', 'v4']) {
      const legacy = await idbGet<QuranVerse[]>(
        STORES.verses,
        `${chapterId}_${enId}_${bnId}_${suffix}`
      );
      if (legacy && legacy.length > 0) return normalizeCachedVersesAudio(legacy);
    }
  }
  return undefined;
}

export async function setCachedVerses(
  chapterId: number,
  enId: number,
  bnId: number,
  verses: QuranVerse[]
): Promise<void> {
  return idbSet(STORES.verses, makeVersesKey(chapterId, enId, bnId), verses);
}

export async function searchOfflineVerses(
  query: string,
  lang: LanguageCode
): Promise<AyahSearchResult[]> {
  const cleanQuery = normalizeBanglaDigits(query.trim());
  const q = cleanQuery.toLowerCase();
  if (!q) return [];

  const qLat = normalizeLatinPlain(cleanQuery);
  const qElided = buildElidedLatin(cleanQuery);
  const qAr = normalizeArabicPlain(cleanQuery);
  const qBn = toPhoneticBangla(cleanQuery).toLowerCase();

  const results: AyahSearchResult[] = [];
  const seenKeys = new Set<string>();

  // 1. Search all cached chapter verse arrays in IndexedDB
  const cachedBatches = await idbGetAllValues<QuranVerse[]>(STORES.verses);
  for (const verses of cachedBatches) {
    if (!Array.isArray(verses)) continue;
    for (const v of verses) {
      if (seenKeys.has(v.verseKey)) continue;
      const bnText = v.bnSegments.map((s) => s.content).join('');
      const enText = v.enSegments.map((s) => s.content).join('');
      const bnTr = v.words.map((w) => w.transliterationBn).join(' ');
      const enTr = v.words.map((w) => w.transliterationEn).join(' ');

      const hit =
        v.verseKey.includes(q) ||
        v.textUthmani.includes(q) ||
        (qAr.length >= 2 && normalizeArabicPlain(v.textUthmani).includes(qAr)) ||
        bnText.toLowerCase().includes(q) ||
        (qBn.length >= 2 && toPhoneticBangla(`${bnTr} ${bnText}`).toLowerCase().includes(qBn)) ||
        enText.toLowerCase().includes(q) ||
        (qLat.length >= 3 && normalizeLatinPlain(enText).includes(qLat)) ||
        enTr.toLowerCase().includes(q) ||
        (qElided.length >= 3 && buildElidedLatin(enTr).includes(qElided));

      if (hit) {
        seenKeys.add(v.verseKey);
        const [chStr, vStr] = v.verseKey.split(':');
        results.push({
          verseKey: v.verseKey,
          chapterId: Number(chStr),
          verseNumber: Number(vStr),
          textArabic: v.textUthmani,
          snippet: lang === 'bn' ? bnText || enText : enText || bnText,
          sourceName: lang === 'bn' ? v.bnAuthor : v.enAuthor,
          isOfflineResult: true,
        });
        if (results.length >= 25) return results;
      }
    }
  }

  // 2. Also include matches from curated contextual notes
  for (const note of Object.values(CONTEXTUAL_CLARIFICATIONS)) {
    if (seenKeys.has(note.verseKey)) continue;
    const hay = `${note.titleEn} ${note.titleBn} ${note.metaphorEn} ${note.metaphorBn} ${note.contextEn} ${note.contextBn}`.toLowerCase();
    if (hay.includes(q) || note.verseKey === q) {
      seenKeys.add(note.verseKey);
      const [chStr, vStr] = note.verseKey.split(':');
      results.push({
        verseKey: note.verseKey,
        chapterId: Number(chStr),
        verseNumber: Number(vStr),
        textArabic: note.arabicFocus,
        snippet: lang === 'bn' ? note.titleBn : note.titleEn,
        sourceName: lang === 'bn' ? 'প্রাসঙ্গিক ও রূপক নোট' : 'Contextual Note',
        isOfflineResult: true,
      });
    }
  }

  return results;
}

export async function getCachedFootnote(footnoteId: string): Promise<string | undefined> {
  return idbGet<string>(STORES.footnotes, footnoteId);
}

export async function setCachedFootnote(footnoteId: string, text: string): Promise<void> {
  return idbSet(STORES.footnotes, footnoteId, text);
}

export async function getCachedAudioMeta(
  reciterId: number,
  chapterId: number
): Promise<ChapterAudioData | undefined> {
  return idbGet<ChapterAudioData>(STORES.audioMeta, `${reciterId}_${chapterId}`);
}

export async function setCachedAudioMeta(data: ChapterAudioData): Promise<void> {
  return idbSet(STORES.audioMeta, `${data.reciterId}_${data.chapterId}`, data);
}

export async function getCachedTafsir(
  tafsirSlug: string,
  verseKey: string
): Promise<string[] | undefined> {
  return idbGet<string[]>(STORES.tafsirs, `${tafsirSlug}_${verseKey}`);
}

export async function setCachedTafsir(
  tafsirSlug: string,
  verseKey: string,
  paragraphs: string[]
): Promise<void> {
  return idbSet(STORES.tafsirs, `${tafsirSlug}_${verseKey}`, paragraphs);
}

export async function markChapterTafsirDone(
  tafsirSlug: string,
  chapterId: number
): Promise<void> {
  return idbSet(STORES.tafsirs, `__chapter_done_${tafsirSlug}_${chapterId}`, ['1']);
}

export async function isSurahAudioCached(audioUrl: string): Promise<boolean> {
  if (!('caches' in window) || !audioUrl) return false;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(audioUrl);
    return !!match;
  } catch {
    return false;
  }
}

export async function saveSurahAudioOffline(audioUrl: string): Promise<boolean> {
  if (!('caches' in window) || !audioUrl) return false;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const res = await fetch(audioUrl, { mode: 'cors' });
    if (!res.ok) return false;
    await cache.put(audioUrl, res);
    return true;
  } catch {
    return false;
  }
}

export async function removeSurahAudioOffline(audioUrl: string): Promise<void> {
  if (!('caches' in window) || !audioUrl) return;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    await cache.delete(audioUrl);
  } catch {
    // ignore
  }
}

export async function getOfflineStats(tafsirSlug?: string): Promise<{
  cachedVersesChapters: number;
  cachedAudioFiles: number;
  cachedChapterIds: number[];
  cachedTafsirChapters: number;
}> {
  const keys = await idbGetAllKeys(STORES.verses);
  const chapterIds = Array.from(
    new Set(keys.map((k) => Number(String(k).split('_')[0])).filter((n) => !Number.isNaN(n)))
  );

  const tafsirKeys = await idbGetAllKeys(STORES.tafsirs);
  const prefix = tafsirSlug ? `__chapter_done_${tafsirSlug}_` : '__chapter_done_';
  const doneTafsirIds = new Set<number>();
  for (const k of tafsirKeys) {
    const sk = String(k);
    if (sk.startsWith(prefix)) {
      const ch = Number(sk.split('_').pop());
      if (!Number.isNaN(ch) && ch >= 1 && ch <= 114) {
        doneTafsirIds.add(ch);
      }
    }
  }

  let cachedAudioFiles = 0;
  if ('caches' in window) {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const reqs = await cache.keys();
      cachedAudioFiles = reqs.length;
    } catch {
      cachedAudioFiles = 0;
    }
  }

  return {
    cachedVersesChapters: chapterIds.length,
    cachedAudioFiles,
    cachedChapterIds: chapterIds,
    cachedTafsirChapters: doneTafsirIds.size,
  };
}

export async function clearAllOfflineData(): Promise<void> {
  try {
    const db = await openDb();
    await Promise.all(
      Object.values(STORES).map(
        (storeName) =>
          new Promise<void>((resolve) => {
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
          })
      )
    );
    if ('caches' in window) {
      await caches.delete(AUDIO_CACHE_NAME);
    }
  } catch {
    // ignore
  }
}

export async function getAudioOfflineBlobUrl(audioUrl: string): Promise<string> {
  if (!('caches' in window) || !audioUrl) return audioUrl;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(audioUrl);
    if (match) {
      const blob = await match.blob();
      return URL.createObjectURL(blob);
    }
  } catch {
    // fall through
  }
  return audioUrl;
}
