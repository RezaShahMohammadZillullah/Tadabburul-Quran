import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Download,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { CONTEXTUAL_CLARIFICATIONS } from '../data/contextualNotes';
import { SURAH_NAMES_BN, formatSurahDisplayName } from '../data/surahNamesBn';
import { THEMATIC_QURAN_INDEX } from '../data/thematicIndex';
import { TRANSLATIONS } from '../i18n/translations';
import {
  getAudioOfflineBlobUrl,
  getOfflineStats,
  isSurahAudioCached,
  removeSurahAudioOffline,
  resolveCanonicalWordAudioUrl,
  saveSurahAudioOffline,
} from '../services/offlineDb';
import {
  BN_TRANSLATIONS,
  EN_TRANSLATIONS,
  RECITERS,
  fetchChapterAudio,
  fetchChapterVerses,
  fetchChapters,
  searchQuranAyahs,
} from '../services/quranApi';
import {
  AyahSearchResult,
  BookmarkItem,
  ChapterAudioData,
  LanguageCode,
  QuranPrefs,
  QuranTypography,
  QuranVerse,
  QuranWord,
  SurahSummary,
} from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { consumePendingQuranCommand, subscribeVoiceCommand } from '../voiceAppBridge';
import { ParsedVoiceCommand } from '../utils/voiceCommandParser';
import {
  alignTajweedToBangla,
  alignTajweedToIndoPak,
  joinArabicTajweedSegments,
  sanitizeIndoPakText,
  TAJWEED_ARABIC_CLASS,
  TAJWEED_BANGLA_WORD_CLASS,
} from '../utils/tajweed';
import { analyzeQuranicWordGrammar } from '../utils/arabicGrammar';
import {
  QuranDisplayToggles,
  normalizeDisplayVisibility,
} from './QuranDisplayToggles';
import { AyahShareModal } from './AyahShareModal';
import { PreludeAndRulesSection } from './PreludeAndRulesSection';
import { TafsirModal } from './TafsirModal';
import { speakEnglishMale, stopEnglishSpeech } from '../utils/englishSpeech';

type AudioSyncMode = 'arabic' | 'arabic-bangla' | 'bangla';
type AudioPhase = 'idle' | 'arabic' | 'bangla';

const QURAN_SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75] as const;

const getShortBnCompareLabel = (translationId: number): string => {
  switch (translationId) {
    case 161:
      return 'তাইসিরুল';
    case 163:
      return 'মুজিবুর রহমান';
    case 162:
      return 'আল বয়ান';
    case 213:
      return 'যাকারিয়া';
    default:
      return 'সিলেক্টেড অনুবাদ';
  }
};

const getRangeIndices = (
  list: QuranVerse[],
  startAyah: number,
  endAyah: number
): { startIdx: number; endIdx: number } => {
  if (!list.length) return { startIdx: 0, endIdx: -1 };
  const safeStart = Math.max(1, startAyah);
  const safeEnd = Math.max(safeStart, endAyah);
  let startIdx = list.findIndex((v) => v.verseNumber >= safeStart);
  if (startIdx < 0) startIdx = 0;
  let endIdx = -1;
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].verseNumber <= safeEnd) {
      endIdx = i;
      break;
    }
  }
  if (endIdx < startIdx) endIdx = startIdx;
  return { startIdx, endIdx };
};

export interface BnVerseTiming {
  startMs: number;
  endMs: number;
  text: string;
}

const BN_AUDIO_CANDIDATE_BASES = [
  'https://tadabbur.vartexengg.com/audio/',
  '/audio/',
  'https://tadabbur.vartexengg.com/bn-audio/',
  'https://tadabbur.vartexengg.com/demo-bn/',
  '/demo-bn/',
];

export function getBnAudioCandidates(chapterId: number): string[] {
  const padded = String(chapterId).padStart(3, '0');
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const base of BN_AUDIO_CANDIDATE_BASES) {
    const url = `${base}${padded}_bn.mp3`;
    if (!seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  }
  return urls;
}
let bnAudioJsonCache: Record<string, Array<[number, number, number, string?]>> | null = null;
let bnAudioJsonPromise: Promise<Record<string, Array<[number, number, number, string?]>> | null> | null = null;

export function loadBnAudioTimestamps(): Promise<Record<string, Array<[number, number, number, string?]>> | null> {
  if (bnAudioJsonCache) return Promise.resolve(bnAudioJsonCache);
  if (bnAudioJsonPromise) return bnAudioJsonPromise;

  const tryFetchJson = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === 'object' ? data : null;
  };

  bnAudioJsonPromise = (async () => {
    try {
      const candidates = [
        '/demo-bn/bn-audio-data.json?v=20',
        '/demo-bn/bn-timestamps.json?v=20',
        'https://tadabbur.vartexengg.com/demo-bn/bn-audio-data.json?v=20',
        '/demo-bn/bn-audio-data.json',
        '/demo-bn/bn-timestamps.json',
      ];
      for (const url of candidates) {
        try {
          const data = await tryFetchJson(url);
          if (data) {
            bnAudioJsonCache = data;
            return bnAudioJsonCache;
          }
        } catch {
          // try next candidate
        }
      }
      return null;
    } catch {
      return null;
    }
  })();

  return bnAudioJsonPromise;
}

interface QuranReaderProps {
  lang: LanguageCode;
  typography: QuranTypography;
  onChangeTypography: (next: QuranTypography) => void;
  prefs: QuranPrefs;
  onChangePrefs: (next: QuranPrefs) => void;
  selectedChapterId: number | null;
  targetVerseNumber: number | null;
  onOpenLocation: (chapterId: number | null, verseNumber?: number | null) => void;
  onClearTargetVerse: () => void;
  bookmarks: BookmarkItem[];
  onToggleBookmark: (item: BookmarkItem) => void;
  onRemoveBookmark: (verseKey: string) => void;
  autoOpenTafsirKey?: string | null;
  onClearAutoOpenTafsir?: () => void;
}

export const QuranReader: React.FC<QuranReaderProps> = ({
  lang,
  typography,
  onChangeTypography,
  prefs,
  onChangePrefs,
  selectedChapterId,
  targetVerseNumber,
  onOpenLocation,
  onClearTargetVerse,
  bookmarks,
  onToggleBookmark,
  onRemoveBookmark,
  autoOpenTafsirKey,
  onClearAutoOpenTafsir,
}) => {
  const t = TRANSLATIONS[lang].quran;

  const [chapters, setChapters] = useState<SurahSummary[]>([]);
  const [cachedChapterIds, setCachedChapterIds] = useState<number[]>([]);
  const [searchMode, setSearchMode] = useState<'surah' | 'ayah' | 'index' | 'clarifications'>('surah');
  const [searchQuery, setSearchQuery] = useState('');
  const [topicQuery, setTopicQuery] = useState('');
  const [clarificationQuery, setClarificationQuery] = useState('');
  const [showPreludeModal, setShowPreludeModal] = useState(false);
  const pendingTafsirKeyRef = useRef<string | null>(null);
  const [ayahQuery, setAyahQuery] = useState('');
  const [ayahResults, setAyahResults] = useState<AyahSearchResult[]>([]);
  const [searchingAyah, setSearchingAyah] = useState(false);
  const [hasSearchedAyah, setHasSearchedAyah] = useState(false);
  const [ayahSearchOffline, setAyahSearchOffline] = useState(false);

  const [backdropFailed, setBackdropFailed] = useState(false);
  const [jumpAyahInput, setJumpAyahInput] = useState('');
  const [rangeStartAyah, setRangeStartAyah] = useState<number>(1);
  const [rangeEndAyah, setRangeEndAyah] = useState<number>(7);
  const lastRangeChapterRef = useRef<number | null>(null);

  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [audioData, setAudioData] = useState<ChapterAudioData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [showSliders, setShowSliders] = useState(false);
  const [highlightedTargetKey, setHighlightedTargetKey] = useState<string | null>(null);

  // Audio playback & word-by-word highlight state
  const chapterAudioRef = useRef<HTMLAudioElement | null>(null);
  const bismillahAudioRef = useRef<HTMLAudioElement | null>(null);
  const bismillahInfoRef = useRef<{
    reciterId: number;
    url: string;
    fromMs: number;
    toMs: number;
  } | null>(null);
  const bnAudioRef = useRef<HTMLAudioElement | null>(null);
  const v1MissingAudioRef = useRef<HTMLAudioElement | null>(null);
  const bnFileInputRef = useRef<HTMLInputElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const verseRefs = useRef<Record<string, HTMLElement | null>>({});

  const [bismillahSrc, setBismillahSrc] = useState<string>('');
  const [bnMode, setBnMode] = useState<AudioSyncMode>(
    () => prefs.audioSyncMode || (lang === 'bn' ? 'arabic-bangla' : 'arabic')
  );
  const [bnPhase, setBnPhase] = useState<AudioPhase>('idle');
  const [bnMap, setBnMap] = useState<Record<number, BnVerseTiming> | null>(null);
  const [bnCandidateIdx, setBnCandidateIdx] = useState<Record<number, number>>({});
  const [bnCustomUrls, setBnCustomUrls] = useState<Record<number, string>>({});
  const [bnNotice, setBnNotice] = useState<string | null>(null);
  const [bnErrChapter, setBnErrChapter] = useState<number | null>(null);
  const [bnMp3Unavailable, setBnMp3Unavailable] = useState(false);
  const [showTaisirCompare, setShowTaisirCompare] = useState(false);

  const primingAudioSetRef = useRef<WeakSet<HTMLAudioElement>>(new WeakSet());
  const lastArKeyRef = useRef<string | null>(null);
  const lastWordPosRef = useRef<number | null>(null);
  const lastProgressKeyRef = useRef<string>('');

  const dualEngineRef = useRef<{
    sid: number;
    mode: AudioSyncMode;
    phase: AudioPhase;
    playing: boolean;
    seeking: boolean;
    verseKey: string | null;
    verseIdx: number;
    singleVerseIdx: number | null;
    bnEndMs: number;
    bnMp3Failed: boolean;
    ttsTimer: number | null;
    seekTimer: number | null;
  }>({
    sid: 0,
    mode: prefs.audioSyncMode || (lang === 'bn' ? 'arabic-bangla' : 'arabic'),
    phase: 'idle',
    playing: false,
    seeking: false,
    verseKey: null,
    verseIdx: 0,
    singleVerseIdx: null,
    bnEndMs: 0,
    bnMp3Failed: false,
    ttsTimer: null,
    seekTimer: null,
  });

  const [audioSrc, setAudioSrc] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const pendingVoiceCommandRef = useRef<ParsedVoiceCommand | null>(null);
  const [singlePlayingKey, setSinglePlayingKey] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [activeVerseKey, setActiveVerseKey] = useState<string | null>(null);
  const [activeWordPos, setActiveWordPos] = useState<number | null>(null);
  const [tappedWordKey, setTappedWordKey] = useState<string | null>(null);
  const [inspectedWord, setInspectedWord] = useState<{
    verseKey: string;
    word: QuranWord;
  } | null>(null);
  const [audioProgress, setAudioProgress] = useState<{ current: number; duration: number }>({
    current: 0,
    duration: 0,
  });

  // Offline audio pinning state
  const [isAudioSaved, setIsAudioSaved] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);

  // Tafsir, footnote & share modal state
  const [tafsirVerse, setTafsirVerse] = useState<QuranVerse | null>(null);
  const [activeFootnoteId, setActiveFootnoteId] = useState<string | null>(null);
  const [shareVerse, setShareVerse] = useState<QuranVerse | null>(null);

  useEffect(() => {
    fetchChapters().then(setChapters).catch(() => {});
    getOfflineStats().then((s) => setCachedChapterIds(s.cachedChapterIds));
  }, []);

  const selectedChapter = useMemo(
    () =>
      selectedChapterId !== null
        ? chapters.find((c) => c.id === selectedChapterId) ?? null
        : null,
    [chapters, selectedChapterId]
  );

  const totalSurahAyahs = selectedChapter?.versesCount || verses.length || 1;
  const safeRangeStart = Math.max(1, Math.min(rangeStartAyah, totalSurahAyahs));
  const safeRangeEnd = Math.max(
    safeRangeStart,
    Math.min(rangeEndAyah, totalSurahAyahs)
  );
  const isCustomAyahRange = safeRangeStart > 1 || safeRangeEnd < totalSurahAyahs;

  useEffect(() => {
    if (selectedChapterId === null) {
      lastRangeChapterRef.current = null;
      return;
    }
    const maxAyah = selectedChapter?.versesCount ?? verses.length;
    if (!maxAyah) return;
    if (lastRangeChapterRef.current !== selectedChapterId) {
      lastRangeChapterRef.current = selectedChapterId;
      setRangeStartAyah(1);
      setRangeEndAyah(maxAyah);
    }
  }, [selectedChapterId, selectedChapter?.versesCount, verses.length]);

  // Keep latest prefs in ref for clean callbacks
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const displayVisibility = useMemo(
    () =>
      normalizeDisplayVisibility({
        showArabic: prefs.showArabic,
        showPronunciation: prefs.showPronunciation,
        showMeaning: prefs.showMeaning,
        showTajweedColors: prefs.showTajweedColors,
        useWaqfPronunciation: prefs.useWaqfPronunciation,
        arabicScript: prefs.arabicScript,
      }),
    [
      prefs.showArabic,
      prefs.showPronunciation,
      prefs.showMeaning,
      prefs.showTajweedColors,
      prefs.useWaqfPronunciation,
      prefs.arabicScript,
    ]
  );

  const updateLastReadVerse = useCallback(
    (chapter: SurahSummary, verseNumber: number) => {
      const current = prefsRef.current;
      if (
        current.lastRead.chapterId === chapter.id &&
        current.lastRead.verseNumber === verseNumber
      ) {
        return;
      }
      onChangePrefs({
        ...current,
        lastRead: {
          chapterId: chapter.id,
          verseNumber,
          surahNameEn: `${chapter.nameSimple} (${chapter.translatedNameEn})`,
          surahNameBn: formatSurahDisplayName(chapter, 'bn'),
          updatedAt: Date.now(),
        },
      });
    },
    [onChangePrefs]
  );

  const dualCtxRef = useRef({
    chapterId: selectedChapterId,
    selectedChapter,
    verses,
    audioData,
    audioSrc,
    bnMap,
    playbackRate,
    lang,
    rangeStartAyah: safeRangeStart,
    rangeEndAyah: safeRangeEnd,
    updateLastReadVerse,
  });
  dualCtxRef.current = {
    chapterId: selectedChapterId,
    selectedChapter,
    verses,
    audioData,
    audioSrc,
    bnMap,
    playbackRate,
    lang,
    rangeStartAyah: safeRangeStart,
    rangeEndAyah: safeRangeEnd,
    updateLastReadVerse,
  };

  useEffect(() => {
    dualEngineRef.current.mode = bnMode;
  }, [bnMode]);

  // Preload Surah 1 Ayah 1 (Bismillah) for current reciter when Bismillah precedes the Surah
  useEffect(() => {
    if (!selectedChapter?.bismillahPre || bnMode === 'arabic') return;
    if (bismillahInfoRef.current?.reciterId === prefs.reciterId) {
      setBismillahSrc(bismillahInfoRef.current.url);
      return;
    }
    let cancelled = false;
    fetchChapterAudio(prefs.reciterId, 1)
      .then(async (aData) => {
        if (cancelled || !aData?.audioUrl) return;
        const ts1 =
          aData.timestamps?.find((t) => t.verseKey === '1:1') ?? aData.timestamps?.[0];
        if (!ts1) return;
        const resolved = await getAudioOfflineBlobUrl(aData.audioUrl);
        if (!cancelled) {
          bismillahInfoRef.current = {
            reciterId: prefs.reciterId,
            url: resolved,
            fromMs: ts1.timestampFrom,
            toMs: ts1.timestampTo,
          };
          setBismillahSrc(resolved);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedChapter?.bismillahPre, bnMode, prefs.reciterId]);

  const clearAudioHooks = useCallback((el: HTMLAudioElement | null) => {
    if (!el) return;
    el.onseeked = null;
    el.onloadedmetadata = null;
    el.oncanplay = null;
  }, []);

  const unlockAllAudio = useCallback((exceptEl: HTMLAudioElement | null) => {
    const els = [chapterAudioRef.current, bismillahAudioRef.current, bnAudioRef.current];
    for (const el of els) {
      if (!el || el === exceptEl || !el.src || !el.paused) continue;
      try {
        el.muted = true;
        primingAudioSetRef.current.add(el);
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (primingAudioSetRef.current.has(el)) {
              primingAudioSetRef.current.delete(el);
              el.pause();
              el.muted = false;
            }
          }).catch(() => {
            primingAudioSetRef.current.delete(el);
            el.muted = false;
          });
        } else {
          primingAudioSetRef.current.delete(el);
          el.pause();
          el.muted = false;
        }
      } catch {
        primingAudioSetRef.current.delete(el);
        el.muted = false;
      }
    }
  }, []);

  const stopDualPlayback = useCallback(
    (resetPhase = true) => {
      const eng = dualEngineRef.current;
      eng.sid += 1;
      eng.playing = false;
      eng.seeking = false;
      if (eng.ttsTimer !== null) {
        window.clearTimeout(eng.ttsTimer);
        eng.ttsTimer = null;
      }
      if (eng.seekTimer !== null) {
        window.clearTimeout(eng.seekTimer);
        eng.seekTimer = null;
      }
      if (resetPhase) {
        eng.phase = 'idle';
        eng.singleVerseIdx = null;
        setBnPhase('idle');
        setSinglePlayingKey(null);
      }
      try {
        stopEnglishSpeech();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore
      }
      for (const el of [
        chapterAudioRef.current,
        bismillahAudioRef.current,
        bnAudioRef.current,
        v1MissingAudioRef.current,
      ]) {
        if (!el) continue;
        clearAudioHooks(el);
        primingAudioSetRef.current.delete(el);
        el.muted = false;
        el.pause();
      }
      lastWordPosRef.current = null;
      setIsPlaying(false);
      setActiveWordPos(null);
    },
    [clearAudioHooks]
  );

  const safePlayAt = useCallback(
    (el: HTMLAudioElement | null, targetSec: number, sid: number, onFail: () => void) => {
      const eng = dualEngineRef.current;
      if (!el) {
        onFail();
        return;
      }
      clearAudioHooks(el);
      if (eng.seekTimer !== null) {
        window.clearTimeout(eng.seekTimer);
        eng.seekTimer = null;
      }
      primingAudioSetRef.current.delete(el);
      el.muted = false;
      el.playbackRate = dualCtxRef.current.playbackRate || 1;

      let done = false;
      const finish = () => {
        if (done || eng.sid !== sid || !eng.playing) return;
        done = true;
        if (eng.seekTimer !== null) {
          window.clearTimeout(eng.seekTimer);
          eng.seekTimer = null;
        }
        clearAudioHooks(el);
        eng.seeking = false;
        primingAudioSetRef.current.delete(el);
        el.muted = false;
        el.playbackRate = dualCtxRef.current.playbackRate || 1;
        try {
          const p = el.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              if (eng.sid === sid) onFail();
            });
          }
        } catch {
          if (eng.sid === sid) onFail();
        }
      };

      const doSeek = () => {
        if (done || eng.sid !== sid || !eng.playing) return;
        lastWordPosRef.current = null;
        setActiveWordPos(null);
        if (Math.abs((el.currentTime || 0) - targetSec) < 0.08 && !el.seeking) {
          finish();
          return;
        }
        eng.seeking = true;
        el.onseeked = () => {
          if (done || eng.sid !== sid || !eng.playing) return;
          if (targetSec > 0.25 && Math.abs((el.currentTime || 0) - targetSec) > 0.5) {
            try {
              el.currentTime = targetSec;
              return;
            } catch {
              // proceed to finish
            }
          }
          el.onseeked = null;
          finish();
        };
        try {
          el.currentTime = targetSec;
        } catch {
          finish();
          return;
        }
        eng.seekTimer = window.setTimeout(() => {
          eng.seekTimer = null;
          if (done || eng.sid !== sid || !eng.playing) return;
          if (targetSec > 0.25 && Math.abs((el.currentTime || 0) - targetSec) > 0.5) {
            try {
              el.currentTime = targetSec;
            } catch {
              // ignore
            }
          }
          finish();
        }, 920);
      };

      if (el.readyState >= 1) {
        doSeek();
        return;
      }

      eng.seeking = true;
      el.muted = targetSec > 0.25;
      try {
        const p0 = el.play();
        if (p0 && typeof p0.catch === 'function') {
          p0.catch(() => {});
        }
      } catch {
        // ignore
      }

      const onReady = () => {
        if (done || eng.sid !== sid || !eng.playing) return;
        if (el.readyState >= 1) {
          clearAudioHooks(el);
          doSeek();
        }
      };
      el.onloadedmetadata = onReady;
      el.oncanplay = onReady;
      if (el.networkState === 0) {
        el.load();
      }
      eng.seekTimer = window.setTimeout(() => {
        eng.seekTimer = null;
        if (done || eng.sid !== sid || !eng.playing) return;
        if (el.readyState >= 1) {
          doSeek();
        } else {
          onFail();
        }
      }, 2400);
    },
    [clearAudioHooks]
  );

  const startArabicAtRef = useRef<(idx: number) => void>(() => {});
  const startBanglaAtRef = useRef<(idx: number, verseNumber: number) => void>(() => {});

  const startBanglaForVerse = useCallback(
    (verseIdx: number, verseNumber: number) => {
      const ctx = dualCtxRef.current;
      const eng = dualEngineRef.current;
      const entry = ctx.bnMap?.[verseNumber];
      const bnEl = bnAudioRef.current;
      const verse = ctx.verses[verseIdx];
      const verseKey = verse?.verseKey ?? `${ctx.chapterId}:${verseNumber}`;

      const advanceAfterBangla = () => {
        const { endIdx } = getRangeIndices(
          ctx.verses,
          ctx.rangeStartAyah,
          ctx.rangeEndAyah
        );
        const effectiveEndIdx =
          eng.singleVerseIdx !== null ? eng.singleVerseIdx : endIdx;
        if (eng.mode === 'arabic-bangla' && verseIdx + 1 <= effectiveEndIdx) {
          startArabicAtRef.current(verseIdx + 1);
        } else if (eng.mode === 'bangla' && verseIdx + 1 <= effectiveEndIdx) {
          const nextV = ctx.verses[verseIdx + 1];
          startBanglaAtRef.current(verseIdx + 1, nextV.verseNumber);
        } else {
          stopDualPlayback(true);
        }
      };

      const speakFallback = () => {
        const spokenText =
          ctx.lang === 'en'
            ? verseIdx === -1
              ? 'In the name of Allah, the Entirely Merciful, the Especially Merciful.'
              : verse?.enSegments
                  ?.filter((s) => s.type === 'text')
                  .map((s) => s.content)
                  .join(' ')
                  .replace(/\s+/g, ' ')
                  .trim() ?? ''
            : entry?.text ||
              (verse?.bnSegments
                ?.filter((s) => s.type === 'text')
                .map((s) => s.content)
                .join(' ')
                .trim() ?? '');

        if (!spokenText) {
          advanceAfterBangla();
          return;
        }

        chapterAudioRef.current?.pause();
        bismillahAudioRef.current?.pause();
        bnAudioRef.current?.pause();
        v1MissingAudioRef.current?.pause();

        const sid = ++eng.sid;
        eng.phase = 'bangla';
        eng.playing = true;
        eng.seeking = false;
        eng.verseIdx = verseIdx;
        eng.verseKey = verseKey;
        eng.bnEndMs = -1;
        setBnPhase('bangla');
        setActiveVerseKey(verseKey);
        lastWordPosRef.current = null;
        setActiveWordPos(null);
        setIsPlaying(true);

        const el = verseRefs.current[verseKey];
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });

        if (ctx.lang === 'en') {
          speakEnglishMale(spokenText, ctx.playbackRate || 1, () => {
            if (eng.sid !== sid || !eng.playing) return;
            advanceAfterBangla();
          });
          return;
        }

        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          advanceAfterBangla();
          return;
        }

        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(spokenText);
          utter.lang = 'bn-BD';
          utter.rate = Math.max(0.75, Math.min(1.75, ctx.playbackRate || 1));
          const voices = window.speechSynthesis.getVoices();
          const bnVoice =
            voices.find((v) => v.lang.toLowerCase().startsWith('bn-bd')) ||
            voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
          if (bnVoice) utter.voice = bnVoice;

          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (eng.ttsTimer !== null) {
              window.clearTimeout(eng.ttsTimer);
              eng.ttsTimer = null;
            }
            if (eng.sid !== sid || !eng.playing) return;
            advanceAfterBangla();
          };

          utter.onend = finish;
          utter.onerror = finish;
          const estMs = Math.max(4000, Math.min(35000, spokenText.length * 95));
          eng.ttsTimer = window.setTimeout(finish, estMs);
          window.speechSynthesis.speak(utter);
        } catch {
          advanceAfterBangla();
        }
      };

      // English UI mode uses English Male SpeechSynthesis directly
      if (ctx.lang === 'en') {
        speakFallback();
        return;
      }

      // Single-verse omitted in server MP3 (e.g. Muqatta'at Verse 1): play standalone male clip if present or TTS without poisoning subsequent verses
      if (entry && entry.startMs < 0) {
        chapterAudioRef.current?.pause();
        bismillahAudioRef.current?.pause();
        bnAudioRef.current?.pause();

        const sid = ++eng.sid;
        eng.phase = 'bangla';
        eng.playing = true;
        eng.seeking = false;
        eng.verseIdx = verseIdx;
        eng.verseKey = verseKey;
        eng.bnEndMs = -1;
        setBnPhase('bangla');
        setActiveVerseKey(verseKey);
        lastWordPosRef.current = null;
        setActiveWordPos(null);
        setIsPlaying(true);

        verseRefs.current[verseKey]?.scrollIntoView({ behavior: 'smooth', block: 'center' });

        let clipEl = v1MissingAudioRef.current;
        if (!clipEl) {
          clipEl = new Audio();
          v1MissingAudioRef.current = clipEl;
        }
        clipEl.onended = () => {
          if (eng.sid === sid && eng.playing) advanceAfterBangla();
        };
        clipEl.onerror = () => {
          if (eng.sid === sid && eng.playing) speakFallback();
        };
        clipEl.src = `/demo-bn/v1/${ctx.chapterId}.mp3`;
        clipEl.playbackRate = ctx.playbackRate || 1;
        clipEl.play().catch(() => {
          if (eng.sid === sid && eng.playing) speakFallback();
        });
        return;
      }

      if (!entry || !bnEl || eng.bnMp3Failed) {
        if (eng.bnMp3Failed && (entry?.text || verse)) {
          speakFallback();
          return;
        }
        advanceAfterBangla();
        return;
      }

      chapterAudioRef.current?.pause();
      bismillahAudioRef.current?.pause();
      v1MissingAudioRef.current?.pause();
      clearAudioHooks(bnEl);
      bnEl.pause();

      const sid = ++eng.sid;
      eng.phase = 'bangla';
      eng.playing = true;
      eng.seeking = true;
      eng.verseIdx = verseIdx;
      eng.verseKey = verseKey;
      eng.bnEndMs = entry.endMs;
      setBnPhase('bangla');
      setActiveVerseKey(verseKey);
      lastWordPosRef.current = null;
      setActiveWordPos(null);
      setIsPlaying(true);

      const vEl = verseRefs.current[verseKey];
      vEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      safePlayAt(bnEl, entry.startMs / 1000, sid, () => {
        if (eng.sid === sid) {
          eng.bnMp3Failed = true;
          setBnErrChapter(ctx.chapterId);
          speakFallback();
        }
      });
    },
    [clearAudioHooks, safePlayAt, stopDualPlayback]
  );

  const startArabicForVerse = useCallback(
    (verseIdx: number) => {
      const ctx = dualCtxRef.current;
      const eng = dualEngineRef.current;
      const list = ctx.verses || [];
      if (verseIdx < -1 || verseIdx >= list.length) {
        stopDualPlayback(true);
        return;
      }

      const hasMeaningFor = (vNum: number) =>
        ctx.lang === 'en' || Boolean(ctx.bnMap?.[vNum]);

      if (verseIdx === -1) {
        if (eng.mode === 'bangla') {
          startBanglaForVerse(-1, 0);
          return;
        }
        const bInfo =
          bismillahInfoRef.current?.reciterId === prefsRef.current.reciterId
            ? bismillahInfoRef.current
            : null;
        const bEl = bismillahAudioRef.current;
        const bKey = `${ctx.chapterId}:0`;
        if (!bInfo || !bEl || eng.mode !== 'arabic-bangla') {
          if (eng.mode === 'arabic-bangla' && hasMeaningFor(0)) {
            startBanglaForVerse(-1, 0);
          } else {
            const { startIdx } = getRangeIndices(
              list,
              ctx.rangeStartAyah,
              ctx.rangeEndAyah
            );
            startArabicAtRef.current(startIdx);
          }
          return;
        }
        stopDualPlayback(false);
        const sid = ++eng.sid;
        eng.phase = 'arabic';
        eng.playing = true;
        eng.seeking = true;
        eng.verseIdx = -1;
        eng.verseKey = bKey;
        setBnPhase('arabic');
        setActiveVerseKey(bKey);
        setIsPlaying(true);
        verseRefs.current[bKey]?.scrollIntoView({ behavior: 'smooth', block: 'center' });

        if (bEl.src !== bInfo.url) {
          bEl.src = bInfo.url;
          setBismillahSrc(bInfo.url);
        }
        safePlayAt(bEl, bInfo.fromMs / 1000, sid, () => {
          if (eng.sid === sid) {
            if (hasMeaningFor(0)) {
              startBanglaForVerse(-1, 0);
            } else {
              const { startIdx } = getRangeIndices(
                list,
                ctx.rangeStartAyah,
                ctx.rangeEndAyah
              );
              startArabicAtRef.current(startIdx);
            }
          }
        });
        return;
      }

      const verse = list[verseIdx];
      if (ctx.selectedChapter) {
        ctx.updateLastReadVerse(ctx.selectedChapter, verse.verseNumber);
      }

      if (eng.mode === 'bangla') {
        startBanglaForVerse(verseIdx, verse.verseNumber);
        return;
      }

      const arEl = chapterAudioRef.current;
      const ts = ctx.audioData?.timestamps?.find((x) => x.verseKey === verse.verseKey);
      if (!arEl || !ctx.audioSrc || !ts) {
        if (eng.mode === 'arabic-bangla' && hasMeaningFor(verse.verseNumber)) {
          startBanglaForVerse(verseIdx, verse.verseNumber);
          return;
        }
        stopDualPlayback(true);
        return;
      }

      stopDualPlayback(false);
      const sid = ++eng.sid;
      eng.phase = 'arabic';
      eng.playing = true;
      eng.verseIdx = verseIdx;
      eng.verseKey = verse.verseKey;
      setBnPhase('arabic');
      setActiveVerseKey(verse.verseKey);
      setIsPlaying(true);

      const vEl = verseRefs.current[verse.verseKey];
      vEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      safePlayAt(arEl, ts.timestampFrom / 1000, sid, () => {
        if (eng.sid === sid) {
          if (eng.mode === 'arabic-bangla' && hasMeaningFor(verse.verseNumber)) {
            startBanglaForVerse(verseIdx, verse.verseNumber);
          } else {
            stopDualPlayback(true);
          }
        }
      });
    },
    [safePlayAt, startBanglaForVerse, stopDualPlayback]
  );

  startArabicAtRef.current = startArabicForVerse;
  startBanglaAtRef.current = startBanglaForVerse;

  // Load Bangla audio timing & translation map for current Surah
  useEffect(() => {
    stopDualPlayback(true);
    dualEngineRef.current.bnMp3Failed = false;
    setBnNotice(null);
    setBnErrChapter(null);
    setBnMp3Unavailable(false);

    if (selectedChapterId === null) {
      setBnMap(null);
      return;
    }

    let cancelled = false;
    loadBnAudioTimestamps().then((allData) => {
      if (cancelled || !allData) return;
      const list = allData[String(selectedChapterId)];
      if (!Array.isArray(list)) {
        setBnMap(null);
        return;
      }
      const nextMap: Record<number, BnVerseTiming> = {};
      for (const row of list) {
        if (Array.isArray(row) && row.length >= 3) {
          nextMap[Number(row[0])] = {
            startMs: Number(row[1]),
            endMs: Number(row[2]),
            text: String(row[3] || ''),
          };
        }
      }
      setBnMap(nextMap);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedChapterId, stopDualPlayback]);

  // Cleanup local Bangla MP3 blob URLs and stop audio on unmount
  useEffect(() => {
    return () => {
      stopDualPlayback(true);
      Object.values(bnCustomUrls).forEach((u) => {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopDualPlayback]);

  // Load verses & audio when selectedChapterId or translation/reciter changes
  useEffect(() => {
    if (selectedChapterId === null) {
      stopDualPlayback(true);
      setVerses([]);
      setAudioData(null);
      setAudioSrc('');
      setActiveVerseKey(null);
      setActiveWordPos(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    setIsPlaying(false);
    setActiveVerseKey(null);
    setActiveWordPos(null);
    setTappedWordKey(null);
    setInspectedWord(null);

    Promise.all([
      fetchChapterVerses(
        selectedChapterId,
        prefs.enTranslationId,
        prefs.bnTranslationId
      ),
      fetchChapterAudio(prefs.reciterId, selectedChapterId).catch(() => null),
    ])
      .then(async ([vData, aData]) => {
        if (cancelled) return;
        setVerses(vData);
        setAudioData(aData);

        if (aData?.audioUrl) {
          const saved = await isSurahAudioCached(aData.audioUrl);
          if (!cancelled) setIsAudioSaved(saved);
          const resolvedSrc = await getAudioOfflineBlobUrl(aData.audioUrl);
          if (!cancelled) setAudioSrc(resolvedSrc);
        } else {
          setIsAudioSaved(false);
          setAudioSrc('');
        }

        getOfflineStats().then((s) => {
          if (!cancelled) setCachedChapterIds(s.cachedChapterIds);
        });
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedChapterId,
    prefs.reciterId,
    prefs.enTranslationId,
    prefs.bnTranslationId,
  ]);

  // Scroll to target verse (and auto-open Tafsir if requested from Daily Ayah notification)
  useEffect(() => {
    if (loading || !selectedChapterId || verses.length === 0) {
      return;
    }

    const requestedTafsirKey = autoOpenTafsirKey || pendingTafsirKeyRef.current;
    if (requestedTafsirKey) {
      const targetV = verses.find((v) => v.verseKey === requestedTafsirKey);
      if (targetV) {
        setTafsirVerse(targetV);
        if (autoOpenTafsirKey) onClearAutoOpenTafsir?.();
        if (pendingTafsirKeyRef.current === requestedTafsirKey) {
          pendingTafsirKeyRef.current = null;
        }
      }
    }

    if (!targetVerseNumber) return;
    const key = `${selectedChapterId}:${targetVerseNumber}`;
    const timer = window.setTimeout(() => {
      const el = verseRefs.current[key];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedTargetKey(key);
        window.setTimeout(() => setHighlightedTargetKey(null), 2400);
      }
      onClearTargetVerse();
    }, 150);

    return () => window.clearTimeout(timer);
  }, [
    loading,
    selectedChapterId,
    targetVerseNumber,
    verses,
    onClearTargetVerse,
    autoOpenTafsirKey,
    onClearAutoOpenTafsir,
  ]);

  // Automatic Last Read tracking via IntersectionObserver as user scrolls through a Surah
  useEffect(() => {
    if (!selectedChapter || loading || verses.length === 0) return;

    let debounceTimer: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .map((e) => Number(e.target.getAttribute('data-verse-number')))
          .filter((n) => !Number.isNaN(n));

        if (visible.length > 0) {
          const topVerse = Math.min(...visible);
          if (debounceTimer) window.clearTimeout(debounceTimer);
          debounceTimer = window.setTimeout(() => {
            updateLastReadVerse(selectedChapter, topVerse);
          }, 500);
        }
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: 0.1 }
    );

    verses.forEach((v) => {
      const el = verseRefs.current[v.verseKey];
      if (el) observer.observe(el);
    });

    return () => {
      observer.disconnect();
      if (debounceTimer) window.clearTimeout(debounceTimer);
    };
  }, [selectedChapter, loading, verses, updateLastReadVerse]);

  // Cleanup blob URLs and animation frames
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audioSrc.startsWith('blob:')) {
        URL.revokeObjectURL(audioSrc);
      }
    };
  }, [audioSrc]);

  const syncTick = useCallback(() => {
    const eng = dualEngineRef.current;
    const ctx = dualCtxRef.current;
    const arEl = chapterAudioRef.current;
    const bnEl = bnAudioRef.current;
    const bEl = bismillahAudioRef.current;
    const bInfo = bismillahInfoRef.current;

    if (!eng.playing) return;

    const updateProgressThrottled = (curSec: number, durSec: number) => {
      const c = Number.isFinite(curSec) ? curSec : 0;
      const d = Number.isFinite(durSec) ? durSec : 0;
      const key = `${Math.floor(c * 4)}_${Math.floor(d)}`;
      if (lastProgressKeyRef.current !== key) {
        lastProgressKeyRef.current = key;
        setAudioProgress({ current: c, duration: d });
      }
    };

    const updateWordPos = (pos: number | null) => {
      if (lastWordPosRef.current !== pos) {
        lastWordPosRef.current = pos;
        setActiveWordPos(pos);
      }
    };

    const findActiveWordPos = (
      segments: Array<{ wordPosition: number; startMs: number; endMs: number }>,
      ms: number
    ): number | null => {
      if (!segments || segments.length === 0) return null;
      const exact = segments.find((s) => ms >= s.startMs && ms <= s.endMs);
      if (exact) return exact.wordPosition;
      // Bridge small <=70ms inter-word gaps or slight pre-attack jitter without highlighting wrong words
      for (let i = 0; i < segments.length; i++) {
        const s = segments[i];
        if (ms >= s.startMs - 35 && ms <= s.endMs + 70) {
          return s.wordPosition;
        }
      }
      return null;
    };

    const { startIdx: rangeStartIdx, endIdx: rangeEndIdx } = getRangeIndices(
      ctx.verses || [],
      ctx.rangeStartAyah,
      ctx.rangeEndAyah
    );
    const isSingleMode = eng.singleVerseIdx !== null;
    const effectiveStartIdx = isSingleMode ? eng.singleVerseIdx! : rangeStartIdx;
    const effectiveEndIdx = isSingleMode ? eng.singleVerseIdx! : rangeEndIdx;
    const effectiveEndVerse = (ctx.verses || [])[effectiveEndIdx];
    const effectiveEndAyahNum = effectiveEndVerse?.verseNumber ?? ctx.rangeEndAyah;
    const totalVersesInChapter =
      ctx.selectedChapter?.versesCount || ctx.verses?.length || 0;
    const isBoundedEnd = Boolean(
      ctx.verses &&
        ctx.verses.length > 0 &&
        (isSingleMode
          ? effectiveEndIdx < ctx.verses.length - 1
          : effectiveEndAyahNum < totalVersesInChapter)
    );

    if (eng.phase === 'bangla' && eng.bnEndMs >= 0 && ctx.lang === 'bn' && !eng.seeking && bnEl) {
      const ms = bnEl.currentTime * 1000;
      updateProgressThrottled(bnEl.currentTime || 0, bnEl.duration || 0);

      if (eng.mode === 'arabic-bangla') {
        if (ms >= eng.bnEndMs + 25 || bnEl.ended) {
          bnEl.pause();
          if (eng.verseIdx + 1 <= effectiveEndIdx) {
            startArabicAtRef.current(eng.verseIdx + 1);
          } else {
            stopDualPlayback(true);
          }
        }
      } else {
        const vList = ctx.verses || [];
        const map = ctx.bnMap || {};
        const endVerseBn = vList[effectiveEndIdx];
        const endTimingBn = endVerseBn ? map[endVerseBn.verseNumber] : null;
        if (
          isBoundedEnd &&
          endTimingBn &&
          endTimingBn.endMs >= 0 &&
          ms >= endTimingBn.endMs + 25
        ) {
          bnEl.pause();
          stopDualPlayback(true);
          return;
        }
        const bisTiming =
          !isSingleMode && ctx.rangeStartAyah === 1 && map[0] && map[0].startMs >= 0
            ? map[0]
            : null;
        let firstTiming: BnVerseTiming | null = null;
        for (let k = effectiveStartIdx; k <= effectiveEndIdx && k < vList.length; k++) {
          const itemT = map[vList[k].verseNumber];
          if (itemT && itemT.startMs >= 0) {
            firstTiming = itemT;
            break;
          }
        }
        if (bisTiming && (!firstTiming || ms < firstTiming.startMs - 40)) {
          const bKey = `${ctx.chapterId}:0`;
          if (eng.verseIdx !== -1 || eng.verseKey !== bKey) {
            eng.verseIdx = -1;
            eng.verseKey = bKey;
            setActiveVerseKey(bKey);
            verseRefs.current[bKey]?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            });
          }
        } else {
          const foundIdx = vList.findIndex((item, idx) => {
            if (idx < effectiveStartIdx || idx > effectiveEndIdx) return false;
            const curTiming = map[item.verseNumber];
            if (!curTiming || curTiming.startMs < 0) return false;
            let nextTiming: BnVerseTiming | null = null;
            for (let j = idx + 1; j < vList.length; j++) {
              const cand = map[vList[j].verseNumber];
              if (cand && cand.startMs >= 0) {
                nextTiming = cand;
                break;
              }
            }
            return (
              ms >= curTiming.startMs - 60 &&
              (!nextTiming || ms < nextTiming.startMs - 40)
            );
          });
          if (foundIdx !== -1) {
            const curVerse = vList[foundIdx];
            if (foundIdx !== eng.verseIdx || eng.verseKey !== curVerse.verseKey) {
              eng.verseIdx = foundIdx;
              eng.verseKey = curVerse.verseKey;
              setActiveVerseKey(curVerse.verseKey);
              const el = verseRefs.current[curVerse.verseKey];
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (ctx.selectedChapter) {
                ctx.updateLastReadVerse(ctx.selectedChapter, curVerse.verseNumber);
              }
            }
          }
        }
      }
    } else if (
      eng.mode === 'arabic-bangla' &&
      eng.phase === 'arabic' &&
      eng.verseIdx === -1 &&
      !eng.seeking &&
      bEl &&
      bInfo
    ) {
      updateProgressThrottled(bEl.currentTime || 0, bEl.duration || 0);
      if (bEl.currentTime * 1000 >= bInfo.toMs - 45 || bEl.ended) {
        bEl.pause();
        if (ctx.lang === 'en' || ctx.bnMap?.[0]) {
          startBanglaAtRef.current(-1, 0);
        } else {
          startArabicAtRef.current(effectiveStartIdx);
        }
      }
    } else if (arEl && ctx.audioData && !eng.seeking && !arEl.seeking) {
      const ms = arEl.currentTime * 1000;
      updateProgressThrottled(arEl.currentTime || 0, arEl.duration || 0);

      if (eng.mode === 'arabic-bangla' && eng.phase === 'arabic') {
        const curVerse = ctx.verses[eng.verseIdx];
        const ts = curVerse
          ? ctx.audioData.timestamps.find((t) => t.verseKey === curVerse.verseKey)
          : null;
        if (ts) {
          updateWordPos(findActiveWordPos(ts.segments, ms));
          if (ms >= ts.timestampTo - 45 || arEl.ended) {
            arEl.pause();
            updateWordPos(null);
            if (ctx.lang === 'en' || ctx.bnMap?.[curVerse.verseNumber]) {
              startBanglaAtRef.current(eng.verseIdx, curVerse.verseNumber);
            } else if (eng.verseIdx + 1 <= effectiveEndIdx) {
              startArabicAtRef.current(eng.verseIdx + 1);
            } else {
              stopDualPlayback(true);
            }
          }
        }
      } else if (eng.mode === 'arabic') {
        const endVerseAr = ctx.verses[effectiveEndIdx];
        const endTsAr = endVerseAr
          ? ctx.audioData.timestamps.find((t) => t.verseKey === endVerseAr.verseKey)
          : null;
        if (
          isBoundedEnd &&
          endTsAr &&
          ms >= endTsAr.timestampTo - 35
        ) {
          arEl.pause();
          stopDualPlayback(true);
          return;
        }

        const activeTs = ctx.audioData.timestamps.find(
          (ts) => ms >= ts.timestampFrom && ms <= ts.timestampTo
        );

        if (activeTs) {
          const vNum = Number(activeTs.verseKey.split(':')[1]);
          if (!Number.isNaN(vNum) && isBoundedEnd && vNum > effectiveEndAyahNum) {
            arEl.pause();
            stopDualPlayback(true);
            return;
          }
          const matchedIdx = (ctx.verses || []).findIndex(
            (v) => v.verseKey === activeTs.verseKey
          );
          if (matchedIdx >= 0) {
            eng.verseIdx = matchedIdx;
          }
          eng.verseKey = activeTs.verseKey;

          if (lastArKeyRef.current !== activeTs.verseKey) {
            lastArKeyRef.current = activeTs.verseKey;
            setActiveVerseKey(activeTs.verseKey);
            const el = verseRefs.current[activeTs.verseKey];
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (ctx.selectedChapter && !Number.isNaN(vNum)) {
              ctx.updateLastReadVerse(ctx.selectedChapter, vNum);
            }
          }

          updateWordPos(findActiveWordPos(activeTs.segments, ms));
        } else {
          updateWordPos(null);
        }
      }
    }
  }, [stopDualPlayback]);

  // 60fps Word-by-Word & Dual Audio (Arabic + Bangla) Timestamp Synchronization Loop
  useEffect(() => {
    if (!isPlaying) {
      lastArKeyRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const loop = () => {
      syncTick();
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, audioData, selectedChapter, updateLastReadVerse, syncTick]);

  const handleSearchAyahs = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = ayahQuery.trim();
    if (!q) return;
    setSearchingAyah(true);
    setHasSearchedAyah(true);
    try {
      const { results, usedOfflineFallback } = await searchQuranAyahs(
        q,
        lang,
        prefs.enTranslationId,
        prefs.bnTranslationId
      );
      setAyahResults(results);
      setAyahSearchOffline(usedOfflineFallback);
    } catch {
      setAyahResults([]);
    } finally {
      setSearchingAyah(false);
    }
  };

  const handleJumpToAyahInSurah = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChapter) return;
    const bn = '০১২৩৪৫৬৭৮৯';
    const normalized = jumpAyahInput.replace(/[০-৯]/g, (c) => String(bn.indexOf(c)));
    const num = Math.max(1, Math.min(selectedChapter.versesCount, Number(normalized)));
    if (Number.isNaN(num)) return;
    const key = `${selectedChapter.id}:${num}`;
    const el = verseRefs.current[key];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedTargetKey(key);
      window.setTimeout(() => setHighlightedTargetKey(null), 2200);
      updateLastReadVerse(selectedChapter, num);
    }
    setJumpAyahInput('');
  };

  const applyPlaybackRate = useCallback((nextRate: number) => {
    setPlaybackRate(nextRate);
    if (chapterAudioRef.current) chapterAudioRef.current.playbackRate = nextRate;
    if (bismillahAudioRef.current) bismillahAudioRef.current.playbackRate = nextRate;
    if (bnAudioRef.current) bnAudioRef.current.playbackRate = nextRate;
    if (v1MissingAudioRef.current) v1MissingAudioRef.current.playbackRate = nextRate;
  }, []);

  const handleRangeChange = useCallback(
    (nextStart: number, nextEnd: number) => {
      const clampedStart = Math.max(1, Math.min(nextStart, totalSurahAyahs));
      const clampedEnd = Math.max(
        clampedStart,
        Math.min(nextEnd, totalSurahAyahs)
      );
      setRangeStartAyah(clampedStart);
      setRangeEndAyah(clampedEnd);
      dualCtxRef.current.rangeStartAyah = clampedStart;
      dualCtxRef.current.rangeEndAyah = clampedEnd;

      const eng = dualEngineRef.current;
      if (eng.phase !== 'idle') {
        const curV =
          eng.verseIdx >= 0 ? verses[eng.verseIdx]?.verseNumber ?? 0 : 0;
        const outside =
          eng.verseIdx === -1
            ? clampedStart > 1
            : curV < clampedStart || curV > clampedEnd;
        if (outside) {
          stopDualPlayback(true);
        }
      }
    },
    [stopDualPlayback, totalSurahAyahs, verses]
  );

  const togglePlayChapter = async () => {
    const eng = dualEngineRef.current;
    if (isPlaying) {
      stopDualPlayback(false);
      return;
    }

    eng.singleVerseIdx = null;
    setSinglePlayingKey(null);

    const { startIdx, endIdx } = getRangeIndices(
      verses,
      safeRangeStart,
      safeRangeEnd
    );
    const pausedInsideRange =
      eng.phase !== 'idle' &&
      (eng.verseIdx === -1
        ? safeRangeStart === 1 && bnMode !== 'arabic' && Boolean(selectedChapter?.bismillahPre)
        : eng.verseIdx >= startIdx && eng.verseIdx <= endIdx);

    if (pausedInsideRange) {
      if (eng.phase === 'bangla' && lang === 'en') {
        const curV = eng.verseIdx >= 0 ? verses[eng.verseIdx] : null;
        startBanglaForVerse(eng.verseIdx, curV ? curV.verseNumber : 0);
        return;
      }

      if (eng.phase === 'bangla' && eng.bnEndMs < 0 && v1MissingAudioRef.current) {
        ++eng.sid;
        eng.playing = true;
        eng.seeking = false;
        setIsPlaying(true);
        v1MissingAudioRef.current.playbackRate = playbackRate;
        v1MissingAudioRef.current.play().catch(() => startArabicForVerse(eng.verseIdx));
        return;
      }

      if (eng.phase === 'bangla' && bnAudioRef.current && !eng.bnMp3Failed) {
        unlockAllAudio(bnAudioRef.current);
        ++eng.sid;
        eng.playing = true;
        eng.seeking = false;
        primingAudioSetRef.current.delete(bnAudioRef.current);
        bnAudioRef.current.muted = false;
        setIsPlaying(true);
        bnAudioRef.current.playbackRate = playbackRate;
        bnAudioRef.current.play().catch(() => startArabicForVerse(eng.verseIdx));
        return;
      }

      if (
        eng.phase === 'arabic' &&
        eng.verseIdx === -1 &&
        bismillahAudioRef.current &&
        bismillahInfoRef.current
      ) {
        unlockAllAudio(bismillahAudioRef.current);
        ++eng.sid;
        eng.playing = true;
        eng.seeking = false;
        primingAudioSetRef.current.delete(bismillahAudioRef.current);
        bismillahAudioRef.current.muted = false;
        setIsPlaying(true);
        bismillahAudioRef.current.playbackRate = playbackRate;
        bismillahAudioRef.current.play().catch(() => startArabicForVerse(startIdx));
        return;
      }

      if (eng.phase === 'arabic' && chapterAudioRef.current && audioSrc) {
        unlockAllAudio(chapterAudioRef.current);
        ++eng.sid;
        eng.playing = true;
        eng.seeking = false;
        primingAudioSetRef.current.delete(chapterAudioRef.current);
        chapterAudioRef.current.muted = false;
        setIsPlaying(true);
        chapterAudioRef.current.playbackRate = playbackRate;
        chapterAudioRef.current.play().catch(() => startArabicForVerse(eng.verseIdx));
        return;
      }
    } else if (eng.phase !== 'idle') {
      stopDualPlayback(true);
    }

    const startWithBismillah =
      safeRangeStart === 1 && bnMode !== 'arabic' && Boolean(selectedChapter?.bismillahPre);
    const startAt = startWithBismillah ? -1 : startIdx;
    unlockAllAudio(
      bnMode === 'bangla'
        ? bnAudioRef.current
        : startAt === -1
        ? bismillahAudioRef.current
        : chapterAudioRef.current
    );
    startArabicForVerse(startAt);
  };

  const playFromVerse = async (verseKey: string, _verseNumber: number) => {
    const idx = verses.findIndex((v) => v.verseKey === verseKey);
    const targetIdx = idx >= 0 ? idx : 0;
    const eng = dualEngineRef.current;

    if (isPlaying && eng.singleVerseIdx === targetIdx) {
      stopDualPlayback(true);
      return;
    }

    eng.singleVerseIdx = targetIdx;
    setSinglePlayingKey(verseKey);
    unlockAllAudio(bnMode === 'bangla' ? bnAudioRef.current : chapterAudioRef.current);
    startArabicForVerse(targetIdx);
  };

  const handleBnModeChange = (nextMode: AudioSyncMode) => {
    dualEngineRef.current.mode = nextMode;
    setBnMode(nextMode);
    onChangePrefs({ ...prefs, audioSyncMode: nextMode });
    const eng = dualEngineRef.current;
    if (isPlaying) {
      unlockAllAudio(null);
      const idx = eng.verseIdx === -1 ? -1 : Math.max(0, eng.verseIdx);
      if (nextMode === 'bangla') {
        startArabicForVerse(idx);
      } else if (nextMode === 'arabic') {
        if (eng.phase === 'bangla') {
          startArabicForVerse(Math.max(0, eng.verseIdx));
        }
      } else if (nextMode === 'arabic-bangla' && eng.phase === 'bangla') {
        startArabicForVerse(idx);
      }
    } else if (eng.phase !== 'idle') {
      stopDualPlayback(true);
    }
  };

  // Consume queued Quran voice commands after navigation, and also listen while
  // the reader is already open. Playback waits until the selected Surah/audio is ready.
  useEffect(() => {
    const pending = consumePendingQuranCommand();
    if (pending) pendingVoiceCommandRef.current = pending;

    return subscribeVoiceCommand((cmd) => {
      if (cmd.action === 'stop') {
        pendingVoiceCommandRef.current = null;
        stopDualPlayback(true);
        return;
      }
      if (
        cmd.tab === 'quran' &&
        (cmd.action !== undefined ||
          cmd.audioMode !== undefined ||
          cmd.rangeStart !== undefined ||
          cmd.rangeEnd !== undefined)
      ) {
        pendingVoiceCommandRef.current = cmd;
      }
    });
  }, [stopDualPlayback]);

  useEffect(() => {
    const pending = pendingVoiceCommandRef.current;
    if (!pending) return;

    if (pending.audioMode) {
      const nextMode: AudioSyncMode =
        pending.audioMode === 'arabic' || pending.audioMode === 'arabic-english'
          ? 'arabic'
          : 'arabic-bangla';
      if (bnMode !== nextMode) {
        handleBnModeChange(nextMode);
        return;
      }
    }

    if (pending.rangeStart !== undefined || pending.rangeEnd !== undefined) {
      setRangeStartAyah(pending.rangeStart ?? safeRangeStart);
      setRangeEndAyah(pending.rangeEnd ?? safeRangeEnd);
      pendingVoiceCommandRef.current = {
        ...pending,
        rangeStart: undefined,
        rangeEnd: undefined,
      };
      return;
    }

    if (pending.action === 'stop') {
      pendingVoiceCommandRef.current = null;
      stopDualPlayback(true);
      return;
    }

    if (pending.action === 'play') {
      if (loading || verses.length === 0 || !audioSrc) return;
      pendingVoiceCommandRef.current = null;
      void togglePlayChapter();
      return;
    }

    pendingVoiceCommandRef.current = null;
  }, [
    bnMode,
    loading,
    verses.length,
    audioSrc,
    safeRangeStart,
    safeRangeEnd,
    togglePlayChapter,
    handleBnModeChange,
    stopDualPlayback,
  ]);

  const playSingleWord = (word: QuranWord, verseKey: string) => {
    const uniqueKey = `${verseKey}_${word.position}`;
    setTappedWordKey(uniqueKey);
    setInspectedWord({ verseKey, word });
    if (word.charTypeName === 'end') return;
    const resolvedAudioUrl = resolveCanonicalWordAudioUrl(
      verseKey,
      word.position,
      word.audioUrl
    );
    if (!resolvedAudioUrl) return;
    if (!wordAudioRef.current) {
      wordAudioRef.current = new Audio();
    }
    wordAudioRef.current.src = resolvedAudioUrl;
    wordAudioRef.current.play().catch(() => {});
  };

  const handleToggleAudioOffline = async () => {
    if (!audioData?.audioUrl || savingAudio) return;
    setSavingAudio(true);
    if (isAudioSaved) {
      await removeSurahAudioOffline(audioData.audioUrl);
      setIsAudioSaved(false);
    } else {
      const ok = await saveSurahAudioOffline(audioData.audioUrl);
      setIsAudioSaved(ok);
      if (ok) {
        const blobUrl = await getAudioOfflineBlobUrl(audioData.audioUrl);
        setAudioSrc(blobUrl);
      }
    }
    setSavingAudio(false);
  };

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      (c) =>
        String(c.id) === q ||
        c.nameSimple.toLowerCase().includes(q) ||
        c.nameBangla.toLowerCase().includes(q) ||
        (SURAH_NAMES_BN[c.id] || '').toLowerCase().includes(q) ||
        c.translatedNameEn.toLowerCase().includes(q) ||
        c.translatedNameBn.toLowerCase().includes(q) ||
        c.nameArabic.includes(q)
    );
  }, [chapters, searchQuery]);

  const filteredTopics = useMemo(() => {
    const q = topicQuery.trim().toLowerCase();
    if (!q) return THEMATIC_QURAN_INDEX;
    return THEMATIC_QURAN_INDEX.filter(
      (topic) =>
        topic.titleBn.toLowerCase().includes(q) ||
        topic.titleEn.toLowerCase().includes(q) ||
        topic.categoryBn.toLowerCase().includes(q) ||
        topic.categoryEn.toLowerCase().includes(q) ||
        topic.descriptionBn.toLowerCase().includes(q) ||
        topic.descriptionEn.toLowerCase().includes(q) ||
        topic.references.some(
          (r) =>
            r.verseKey.includes(q) ||
            r.summaryBn.toLowerCase().includes(q) ||
            r.summaryEn.toLowerCase().includes(q)
        )
    );
  }, [topicQuery]);

  const sortedClarifications = useMemo(() => {
    const entries = Object.values(CONTEXTUAL_CLARIFICATIONS).sort((a, b) => {
      const [ac, av] = a.verseKey.split(':').map(Number);
      const [bc, bv] = b.verseKey.split(':').map(Number);
      return ac !== bc ? ac - bc : av - bv;
    });
    const q = clarificationQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((note) => {
      const hay = [
        note.verseKey,
        note.categoryBn || '',
        note.categoryEn || '',
        note.titleBn,
        note.titleEn,
        note.metaphorBn,
        note.metaphorEn,
        note.contextBn,
        note.contextEn,
        note.misconceptionVsTruthBn,
        note.misconceptionVsTruthEn,
        ...(note.pairedVerseKeys || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [clarificationQuery]);

  const lastReadSurah = useMemo(
    () => chapters.find((c) => c.id === prefs.lastRead.chapterId),
    [chapters, prefs.lastRead.chapterId]
  );

  const activeReciter = useMemo(
    () => RECITERS.find((r) => r.id === prefs.reciterId) ?? RECITERS[0],
    [prefs.reciterId]
  );

  const bookmarkedKeys = useMemo(
    () => new Set(bookmarks.map((b) => b.verseKey)),
    [bookmarks]
  );

  const formatAudioTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Directory View (Surah List + Global Ayah Search + Last Read + Bookmarks)
  if (!selectedChapter) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10 space-y-6">
        {/* Header Visual Card */}
        <section className="relative overflow-hidden rounded-3xl border border-emerald-950/10 dark:border-emerald-200/10 bg-emerald-950 text-white">
          {!backdropFailed ? (
            <img
              src="/src/assets/images/quran_sanctuary_backdrop_1795241308205.jpg"
              alt="Illuminated Quran Sanctuary"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="w-full h-44 sm:h-52 object-cover"
            />
          ) : (
            <div className="w-full h-44 sm:h-52 bg-gradient-to-r from-emerald-900 to-emerald-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#04140E]/95 via-[#04140E]/65 to-[#04140E]/30" />
          <div className="absolute inset-0 p-5 sm:p-7 flex flex-col justify-end">
            <h1 className="text-xl sm:text-3xl font-bold text-white text-balance">
              {t.title}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-xl">
              {t.subtitle}
            </p>
          </div>
        </section>

        {/* Last Read & Saved Bookmarks Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {lastReadSurah && (
            <button
              type="button"
              onClick={() =>
                onOpenLocation(lastReadSurah.id, prefs.lastRead.verseNumber)
              }
              className="lg:col-span-5 min-h-[72px] p-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white flex items-center justify-between gap-3 transition-colors cursor-pointer text-left"
            >
              <div className="min-w-0">
                <p className="text-xs text-emerald-100">{t.continueReading}</p>
                <p className="text-base font-bold truncate mt-0.5">
                  {toLocalizedDigits(lastReadSurah.id, lang)}.{' '}
                  {formatSurahDisplayName(lastReadSurah, lang)}{' '}
                  · {t.lastReadAyahPrefix}{' '}
                  {toLocalizedDigits(prefs.lastRead.verseNumber, lang)}
                </p>
              </div>
              <BookOpen className="w-5 h-5 shrink-0" />
            </button>
          )}

          {/* Bookmarks Box */}
          <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
                <Bookmark className="w-4 h-4 shrink-0" />
                <h2 className="text-sm font-bold">{t.bookmarksTitle}</h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {toLocalizedDigits(bookmarks.length, lang)}
              </span>
            </div>

            {bookmarks.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.noBookmarks}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.verseKey}
                    className="inline-flex items-center rounded-xl bg-emerald-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenLocation(bm.chapterId, bm.verseNumber)}
                      className="min-h-[40px] px-3 text-xs font-semibold text-emerald-900 dark:text-amber-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 cursor-pointer text-left"
                    >
                      {(() => {
                        const matchedCh = chapters.find((c) => c.id === bm.chapterId);
                        if (matchedCh) return formatSurahDisplayName(matchedCh, lang);
                        return lang === 'bn' ? bm.surahNameBn : bm.surahNameEn;
                      })()} · {toLocalizedDigits(bm.verseKey, lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(bm.verseKey)}
                      className="min-h-[40px] px-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      aria-label={t.removeBookmark}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Search Mode Switch + Input */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/70 dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10">
              <button
                type="button"
                onClick={() => setSearchMode('surah')}
                className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  searchMode === 'surah'
                    ? 'bg-white dark:bg-emerald-700 text-emerald-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.searchModeSurah}
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('ayah')}
                className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  searchMode === 'ayah'
                    ? 'bg-white dark:bg-emerald-700 text-emerald-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.searchModeAyah}
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('index')}
                className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  searchMode === 'index'
                    ? 'bg-white dark:bg-emerald-700 text-emerald-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.searchModeIndex}
              </button>
              <button
                type="button"
                onClick={() => setSearchMode('clarifications')}
                className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  searchMode === 'clarifications'
                    ? 'bg-white dark:bg-emerald-700 text-emerald-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{t.searchModeClarifications}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPreludeModal(true)}
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 text-xs font-semibold text-emerald-800 dark:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ScrollText className="w-4 h-4 shrink-0" />
              <span>{t.preludeAndRulesBtn}</span>
            </button>
          </div>

          {searchMode === 'surah' && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
              />
            </div>
          )}

          {searchMode === 'index' && (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={topicQuery}
                  onChange={(e) => setTopicQuery(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'বিষয় খুঁজুন (যেমন: সুদ, রিবা, নামাজ, যাকাত, রোজা, পিতা-মাতা, ধৈর্য)...'
                      : 'Search topic (e.g. Riba, Salah, Zakat, Parents, Sabr)...'
                  }
                  className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 gap-4">
                {filteredTopics.map((topic, tIdx) => (
                  <section
                    key={topic.id}
                    className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300">
                          {lang === 'bn' ? topic.categoryBn : topic.categoryEn}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5 flex items-center gap-2">
                          <span className="inline-flex items-center justify-center min-w-[26px] h-[22px] px-1.5 rounded-md bg-emerald-700/10 dark:bg-amber-400/15 text-emerald-800 dark:text-amber-300 text-xs font-bold tabular-nums">
                            #{toLocalizedDigits(tIdx + 1, lang)}
                          </span>
                          <span>{lang === 'bn' ? topic.titleBn : topic.titleEn}</span>
                        </h3>
                      </div>
                      <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-700/20 text-xs font-bold text-emerald-900 dark:text-amber-300 tabular-nums">
                        {lang === 'bn'
                          ? `কোরআনে উল্লেখ: ${toLocalizedDigits(topic.occurrencesCount, lang)} বার`
                          : `Mentions: ${topic.occurrencesCount}×`}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? topic.descriptionBn : topic.descriptionEn}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {topic.references.map((ref) => {
                        const matchedCh = chapters.find((c) => c.id === ref.chapterId);
                        const surahLabel = matchedCh
                          ? formatSurahDisplayName(matchedCh, lang)
                          : SURAH_NAMES_BN[ref.chapterId] || `Surah ${ref.chapterId}`;
                        return (
                          <button
                            key={ref.verseKey}
                            type="button"
                            onClick={() => onOpenLocation(ref.chapterId, ref.verseNumber)}
                            className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 p-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-emerald-800 dark:text-amber-300 tabular-nums">
                                {toLocalizedDigits(ref.verseKey, lang)} · {surahLabel}
                              </p>
                              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-snug">
                                {lang === 'bn' ? ref.summaryBn : ref.summaryEn}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-semibold shrink-0">
                              {lang === 'bn' ? 'পড়ুন' : 'Read'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          )}

          {searchMode === 'clarifications' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-600/20 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-200 leading-relaxed">
                  {t.clarificationsIntro}
                </p>
                <span className="px-3 py-1 rounded-xl bg-white dark:bg-[#0E1D18] border border-amber-600/25 text-xs font-bold text-amber-900 dark:text-amber-300 tabular-nums shrink-0">
                  {lang === 'bn'
                    ? `মোট ${toLocalizedDigits(sortedClarifications.length, lang)}টি আয়াত ও সমন্বয়`
                    : `${sortedClarifications.length} Clarifications`}
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clarificationQuery}
                  onChange={(e) => setClarificationQuery(e.target.value)}
                  placeholder={t.clarificationsSearchPlaceholder}
                  className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                />
              </div>

              {sortedClarifications.length === 0 ? (
                <div className="p-6 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.ayahNoResults}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {sortedClarifications.map((note) => {
                    const [chStr, vStr] = note.verseKey.split(':');
                    const chId = Number(chStr);
                    const vNum = Number(vStr);
                    const matchedCh = chapters.find((c) => c.id === chId);
                    const surahLabel = matchedCh
                      ? formatSurahDisplayName(matchedCh, lang)
                      : SURAH_NAMES_BN[chId] || `Surah ${chId}`;

                    return (
                      <section
                        key={note.verseKey}
                        className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="px-2.5 py-0.5 rounded-lg bg-emerald-700/10 dark:bg-amber-400/15 font-bold text-emerald-800 dark:text-amber-300 tabular-nums">
                                {toLocalizedDigits(note.verseKey, lang)} · {surahLabel}
                              </span>
                              {(note.categoryBn || note.categoryEn) && (
                                <span className="text-slate-500 dark:text-slate-400 font-medium">
                                  {lang === 'bn' ? note.categoryBn : note.categoryEn}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                              {lang === 'bn' ? note.titleBn : note.titleEn}
                            </h3>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                pendingTafsirKeyRef.current = note.verseKey;
                                onOpenLocation(chId, vNum);
                              }}
                              className="min-h-[38px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.openFullTafsirNotes}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLocation(chId, vNum)}
                              className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                            >
                              {t.ayahResultJump}
                            </button>
                          </div>
                        </div>

                        {note.arabicFocus && (
                          <p
                            dir="rtl"
                            className="font-arabic text-lg sm:text-xl text-right text-emerald-950 dark:text-amber-200 bg-slate-50 dark:bg-[#07110E] px-3.5 py-2 rounded-xl border border-emerald-950/10 dark:border-emerald-200/10"
                          >
                            {note.arabicFocus}
                          </p>
                        )}

                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {lang === 'bn' ? note.misconceptionVsTruthBn : note.misconceptionVsTruthEn}
                        </p>

                        {note.pairedVerseKeys && note.pairedVerseKeys.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              {t.pairedVersesLabel}
                            </span>
                            {note.pairedVerseKeys.map((pk) => {
                              const [pCh, pV] = pk.split(':').map(Number);
                              return (
                                <button
                                  key={pk}
                                  type="button"
                                  onClick={() => onOpenLocation(pCh, pV)}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 dark:bg-[#07110E] dark:hover:bg-emerald-900/50 border border-emerald-950/10 dark:border-emerald-200/15 text-xs font-bold text-emerald-800 dark:text-amber-300 tabular-nums cursor-pointer"
                                >
                                  {toLocalizedDigits(pk, lang)}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {searchMode === 'ayah' && (
            <div className="space-y-4">
              <form onSubmit={handleSearchAyahs} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ayahQuery}
                    onChange={(e) => setAyahQuery(e.target.value)}
                    placeholder={t.ayahSearchPlaceholder}
                    className="w-full min-h-[48px] pl-11 pr-4 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchingAyah}
                  className="min-h-[48px] px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {t.ayahSearchButton}
                </button>
              </form>

              {searchingAyah && (
                <div className="p-6 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.ayahSearching}
                </div>
              )}

              {!searchingAyah && hasSearchedAyah && ayahResults.length === 0 && (
                <div className="p-6 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t.ayahNoResults}
                </div>
              )}

              {!searchingAyah && ayahResults.length > 0 && (
                <div className="space-y-3">
                  {ayahSearchOffline && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      {t.ayahOfflineNote}
                    </p>
                  )}
                  {ayahResults.map((res) => {
                    const ch = chapters.find((c) => c.id === res.chapterId);
                    return (
                      <div
                        key={res.verseKey}
                        className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-bold text-emerald-800 dark:text-amber-300 tabular-nums">
                            {res.verseKey}
                            {ch ? ` · ${formatSurahDisplayName(ch, lang)}` : ''}
                            {res.sourceName ? ` · ${res.sourceName}` : ''}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenLocation(res.chapterId, res.verseNumber)
                            }
                            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.ayahResultJump}
                          </button>
                        </div>
                        <p
                          className="font-arabic text-xl leading-loose text-right text-slate-900 dark:text-slate-100"
                          dir="rtl"
                        >
                          {res.textArabic}
                        </p>
                        {res.snippet && (
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {res.snippet}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 114 Surah Grid (shown in Surah search mode) */}
        {searchMode === 'surah' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredChapters.map((ch) => {
              const isCached = cachedChapterIds.includes(ch.id);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => onOpenLocation(ch.id, null)}
                  className="text-left rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 dark:hover:border-amber-400/40 p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer min-h-[76px]"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-800 dark:text-amber-300 font-bold text-sm tabular-nums flex items-center justify-center shrink-0">
                      {toLocalizedDigits(ch.id, lang)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {formatSurahDisplayName(ch, lang)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {ch.revelationPlace === 'makkah' ? t.makkah : t.madinah} ·{' '}
                        {toLocalizedDigits(ch.versesCount, lang)} {t.ayahsCount}
                        {isCached ? ` · ${t.offlineSaved}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="font-arabic text-xl text-emerald-900 dark:text-amber-200 shrink-0" dir="rtl">
                    {ch.nameArabic}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* Prelude & Transliteration Basis Note Modal */}
        {showPreludeModal && (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowPreludeModal(false)}
          >
            <div
              className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-3xl bg-[#F8FAF9] dark:bg-[#07110E] border border-emerald-950/15 dark:border-emerald-200/15 p-5 sm:p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t.preludeAndRulesBtn}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowPreludeModal(false)}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <PreludeAndRulesSection lang={lang} />
            </div>
          </div>
        )}
      </div>
    );
  }

  // Active Surah Reader View
  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 pb-36 md:pb-28 space-y-5">
      <audio
        ref={chapterAudioRef}
        preload="auto"
        src={audioSrc || undefined}
        onTimeUpdate={syncTick}
        onEnded={() => {
          const eng = dualEngineRef.current;
          const ctx = dualCtxRef.current;
          if (eng.mode === 'arabic') {
            stopDualPlayback(true);
            return;
          }
          if (eng.playing && eng.phase === 'arabic' && eng.verseIdx >= 0) {
            const v = ctx.verses?.[eng.verseIdx];
            const { endIdx } = getRangeIndices(
              ctx.verses || [],
              ctx.rangeStartAyah,
              ctx.rangeEndAyah
            );
            const effectiveEndIdx =
              eng.singleVerseIdx !== null ? eng.singleVerseIdx : endIdx;
            lastWordPosRef.current = null;
            setActiveWordPos(null);
            if (v && (ctx.lang === 'en' || ctx.bnMap?.[v.verseNumber])) {
              startBanglaAtRef.current(eng.verseIdx, v.verseNumber);
            } else if (eng.verseIdx + 1 <= effectiveEndIdx) {
              startArabicAtRef.current(eng.verseIdx + 1);
            } else {
              stopDualPlayback(true);
            }
          }
        }}
        onError={() => {
          const eng = dualEngineRef.current;
          const ctx = dualCtxRef.current;
          if (!eng.playing || eng.phase !== 'arabic' || eng.verseIdx < 0) return;
          const v = ctx.verses?.[eng.verseIdx];
          if (eng.mode === 'arabic-bangla' && v && (ctx.lang === 'en' || ctx.bnMap?.[v.verseNumber])) {
            startBanglaAtRef.current(eng.verseIdx, v.verseNumber);
          } else {
            stopDualPlayback(true);
          }
        }}
      />
      <audio
        ref={bismillahAudioRef}
        preload="auto"
        src={bismillahSrc || undefined}
        onTimeUpdate={syncTick}
        onEnded={() => {
          const eng = dualEngineRef.current;
          const ctx = dualCtxRef.current;
          if (eng.playing && eng.phase === 'arabic' && eng.verseIdx === -1) {
            if (ctx.lang === 'en' || ctx.bnMap?.[0]) {
              startBanglaAtRef.current(-1, 0);
            } else {
              const { startIdx } = getRangeIndices(
                ctx.verses || [],
                ctx.rangeStartAyah,
                ctx.rangeEndAyah
              );
              startArabicAtRef.current(startIdx);
            }
          }
        }}
        onError={() => {
          const eng = dualEngineRef.current;
          const ctx = dualCtxRef.current;
          if (eng.playing && eng.phase === 'arabic' && eng.verseIdx === -1) {
            if (ctx.lang === 'en' || ctx.bnMap?.[0]) {
              startBanglaAtRef.current(-1, 0);
            } else {
              const { startIdx } = getRangeIndices(
                ctx.verses || [],
                ctx.rangeStartAyah,
                ctx.rangeEndAyah
              );
              startArabicAtRef.current(startIdx);
            }
          }
        }}
      />
      <audio
        ref={bnAudioRef}
        preload="auto"
        src={
          selectedChapterId
            ? bnCustomUrls[selectedChapterId] ||
              getBnAudioCandidates(selectedChapterId)[
                bnCandidateIdx[selectedChapterId] ?? 0
              ]
            : undefined
        }
        onTimeUpdate={syncTick}
        onEnded={() => {
          const eng = dualEngineRef.current;
          const ctx = dualCtxRef.current;
          if (!eng.playing) return;
          const { endIdx } = getRangeIndices(
            ctx.verses || [],
            ctx.rangeStartAyah,
            ctx.rangeEndAyah
          );
          const effectiveEndIdx =
            eng.singleVerseIdx !== null ? eng.singleVerseIdx : endIdx;
          if (eng.mode === 'arabic-bangla' && eng.verseIdx + 1 <= effectiveEndIdx) {
            startArabicAtRef.current(eng.verseIdx + 1);
          } else {
            stopDualPlayback(true);
          }
        }}
        onError={() => {
          if (!selectedChapterId) return;
          const candidates = getBnAudioCandidates(selectedChapterId);
          const curIdx = bnCandidateIdx[selectedChapterId] ?? 0;
          if (!bnCustomUrls[selectedChapterId] && curIdx + 1 < candidates.length) {
            setBnCandidateIdx((prev) => ({
              ...prev,
              [selectedChapterId]: curIdx + 1,
            }));
            return;
          }
          dualEngineRef.current.bnMp3Failed = true;
          setBnMp3Unavailable(true);
          setBnErrChapter(selectedChapterId);
          if (dualEngineRef.current.playing) {
            const curVerse = verses[dualEngineRef.current.verseIdx];
            const { endIdx } = getRangeIndices(
              verses,
              dualCtxRef.current.rangeStartAyah,
              dualCtxRef.current.rangeEndAyah
            );
            const effectiveEndIdx =
              dualEngineRef.current.singleVerseIdx !== null
                ? dualEngineRef.current.singleVerseIdx
                : endIdx;
            if (dualEngineRef.current.phase === 'bangla') {
              startBanglaForVerse(
                dualEngineRef.current.verseIdx,
                curVerse ? curVerse.verseNumber : 0
              );
            } else if (
              dualEngineRef.current.mode === 'arabic-bangla' &&
              dualEngineRef.current.verseIdx + 1 <= effectiveEndIdx
            ) {
              startArabicForVerse(dualEngineRef.current.verseIdx + 1);
            }
          }
        }}
      />
      <input
        ref={bnFileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(ev) => {
          const file = ev.target.files?.[0];
          if (!file || !selectedChapterId) return;
          stopDualPlayback(true);
          const url = URL.createObjectURL(file);
          setBnCustomUrls((prev) => ({ ...prev, [selectedChapterId]: url }));
          dualEngineRef.current.bnMp3Failed = false;
          setBnMp3Unavailable(false);
          setBnErrChapter(null);
          setBnNotice(
            lang === 'bn'
              ? `লোকাল বাংলা MP3 লোড হয়েছে: ${file.name}`
              : `Loaded local Bangla MP3: ${file.name}`
          );
          ev.target.value = '';
        }}
      />

      {/* Sticky Opening Reader Header + Quick Playback Bar */}
      <div className="sticky top-14 z-20 -mx-1 px-3 py-2.5 rounded-2xl bg-white/95 dark:bg-[#0E1D18]/95 backdrop-blur-md border border-emerald-950/10 dark:border-emerald-200/15 shadow-md space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onOpenLocation(null, null)}
              className="min-h-[38px] px-2.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-emerald-950/50 inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.backToSurahs}</span>
            </button>

            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                {toLocalizedDigits(selectedChapter.id, lang)}.{' '}
                {formatSurahDisplayName(selectedChapter, lang)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(audioSrc || (bnMode === 'bangla' && (lang === 'en' || bnMap))) && (
              <button
                type="button"
                onClick={togglePlayChapter}
                className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {isPlaying
                    ? t.pauseAudio
                    : isCustomAyahRange
                    ? lang === 'bn'
                      ? `আয়াত ${toLocalizedDigits(safeRangeStart, lang)}–${toLocalizedDigits(safeRangeEnd, lang)}`
                      : `Ayah ${safeRangeStart}–${safeRangeEnd}`
                    : t.playSurah}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSliders((v) => !v)}
              aria-expanded={showSliders}
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                showSliders
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-emerald-950/50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.fontSettings}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleAudioOffline}
              disabled={!audioData?.audioUrl || savingAudio}
              title={
                savingAudio
                  ? t.savingAudio
                  : isAudioSaved
                  ? t.audioSaved
                  : t.saveAudioOffline
              }
              className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50 ${
                isAudioSaved
                  ? 'bg-emerald-50 dark:bg-emerald-900/40 border-emerald-600/30 text-emerald-800 dark:text-emerald-200'
                  : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200'
              }`}
            >
              {isAudioSaved ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">
                {savingAudio
                  ? t.savingAudio
                  : isAudioSaved
                  ? t.audioSaved
                  : t.saveAudioOffline}
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10">
          {(bnMap || lang === 'en') ? (
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10">
              {(
                [
                  { id: 'arabic', bn: 'আরবি', en: 'Arabic' },
                  { id: 'arabic-bangla', bn: 'আরবি + বাংলা', en: 'Arabic + English' },
                  { id: 'bangla', bn: 'শুধু বাংলা', en: 'English' },
                ] as Array<{ id: AudioSyncMode; bn: string; en: string }>
              ).map((modeOpt) => (
                <button
                  key={modeOpt.id}
                  type="button"
                  onClick={() => handleBnModeChange(modeOpt.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    bnMode === modeOpt.id
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'bn' ? modeOpt.bn : modeOpt.en}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? activeReciter.nameBn : activeReciter.nameEn}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            {lang === 'bn' && bnMap && (() => {
              const compareShortName = getShortBnCompareLabel(prefs.bnTranslationId);
              return (
                <button
                  type="button"
                  onClick={() => setShowTaisirCompare((prev) => !prev)}
                  className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    showTaisirCompare
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                      : 'border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#07110E] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {showTaisirCompare
                    ? `${compareShortName} তুলনা: চালু`
                    : `${compareShortName} তুলনা`}
                </button>
              );
            })()}

            <select
              aria-label={lang === 'bn' ? 'অডিও স্পিড' : 'Playback speed'}
              value={playbackRate}
              onChange={(e) => applyPlaybackRate(Number(e.target.value))}
              className="min-h-[32px] px-2 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#07110E] text-[11px] font-bold tabular-nums text-emerald-800 dark:text-amber-300 cursor-pointer"
            >
              {QURAN_SPEED_OPTIONS.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}×
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Surah Info, Jump-to-Ayah, Ayah Range, Reciter, Translation, Sliders & Display Toggles */}
      <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-arabic text-2xl sm:text-3xl text-emerald-900 dark:text-amber-200" dir="rtl">
              {selectedChapter.nameArabic}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedChapter.revelationPlace === 'makkah' ? t.makkah : t.madinah} ·{' '}
              {toLocalizedDigits(selectedChapter.versesCount, lang)} {t.ayahsCount}
            </p>
          </div>

          <form onSubmit={handleJumpToAyahInSurah} className="flex items-center gap-1.5">
            <input
              type="text"
              inputMode="numeric"
              value={jumpAyahInput}
              onChange={(e) => setJumpAyahInput(e.target.value)}
              placeholder={t.jumpToAyahPlaceholder}
              className="w-28 sm:w-32 min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
            />
            <button
              type="submit"
              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              {t.jumpToAyahBtn}
            </button>
          </form>
        </div>

        {/* Ayah Range Selection for Surah Audio Playback */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-emerald-900 dark:text-amber-200 whitespace-nowrap">
              {lang === 'bn' ? 'শোনার আয়াত পরিসর:' : 'Ayah Range:'}
            </span>
            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <span>{lang === 'bn' ? 'শুরু' : 'From'}</span>
              <select
                aria-label={lang === 'bn' ? 'শুরু আয়াত নম্বর' : 'Start ayah number'}
                value={safeRangeStart}
                onChange={(e) => {
                  const nextStart = Number(e.target.value);
                  const nextEnd = safeRangeEnd < nextStart ? nextStart : safeRangeEnd;
                  handleRangeChange(nextStart, nextEnd);
                }}
                className="min-h-[34px] px-2 rounded-lg bg-slate-100 dark:bg-[#07110E] border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-bold text-emerald-900 dark:text-amber-200 tabular-nums cursor-pointer"
              >
                {Array.from({ length: totalSurahAyahs }, (_, idx) => idx + 1).map((num) => (
                  <option key={num} value={num}>
                    #{toLocalizedDigits(num, lang)}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-slate-400">–</span>
            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <span>{lang === 'bn' ? 'শেষ' : 'To'}</span>
              <select
                aria-label={lang === 'bn' ? 'শেষ আয়াত নম্বর' : 'End ayah number'}
                value={safeRangeEnd}
                onChange={(e) => {
                  const nextEnd = Number(e.target.value);
                  const nextStart = safeRangeStart > nextEnd ? nextEnd : safeRangeStart;
                  handleRangeChange(nextStart, nextEnd);
                }}
                className="min-h-[34px] px-2 rounded-lg bg-slate-100 dark:bg-[#07110E] border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-bold text-emerald-900 dark:text-amber-200 tabular-nums cursor-pointer"
              >
                {Array.from({ length: totalSurahAyahs }, (_, idx) => idx + 1).map((num) => (
                  <option key={num} value={num} disabled={num < safeRangeStart}>
                    #{toLocalizedDigits(num, lang)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isCustomAyahRange && (
              <button
                type="button"
                onClick={() => handleRangeChange(1, totalSurahAyahs)}
                className="min-h-[34px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#07110E] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 text-[11px] font-semibold cursor-pointer"
              >
                {lang === 'bn'
                  ? `পূর্ণ সূরা (${toLocalizedDigits(totalSurahAyahs, lang)})`
                  : `Full Surah (${totalSurahAyahs})`}
              </button>
            )}
            {(audioSrc || (bnMode === 'bangla' && (lang === 'en' || bnMap))) && (
              <button
                type="button"
                onClick={togglePlayChapter}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {isPlaying
                    ? t.pauseAudio
                    : isCustomAyahRange
                    ? lang === 'bn'
                      ? `আয়াত ${toLocalizedDigits(safeRangeStart, lang)}–${toLocalizedDigits(safeRangeEnd, lang)} শুনুন`
                      : `Play Ayah ${safeRangeStart}–${safeRangeEnd}`
                    : t.playSurah}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Reciter (Haramain Imams + Classic) & Translation Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10">
          <div>
            <label
              htmlFor="reciter-select"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1"
            >
              {t.reciterLabel}
            </label>
            <select
              id="reciter-select"
              value={prefs.reciterId}
              onChange={(e) =>
                onChangePrefs({ ...prefs, reciterId: Number(e.target.value) })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs sm:text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {lang === 'bn'
                    ? `${r.nameBn} — ${r.titleBn}`
                    : `${r.nameEn} — ${r.titleEn}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="translation-select"
              className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1"
            >
              {t.translationLabel}
            </label>
            {lang === 'bn' ? (
              <select
                id="translation-select"
                value={prefs.bnTranslationId}
                onChange={(e) =>
                  onChangePrefs({
                    ...prefs,
                    bnTranslationId: Number(e.target.value),
                  })
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs sm:text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
              >
                {BN_TRANSLATIONS.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                id="translation-select"
                value={prefs.enTranslationId}
                onChange={(e) =>
                  onChangePrefs({
                    ...prefs,
                    enTranslationId: Number(e.target.value),
                  })
                }
                className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs sm:text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
              >
                {EN_TRANSLATIONS.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* 3 Independent Font Size Sliders */}
        {showSliders && (
          <div className="pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {t.arabicFont}
                </span>
                <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                  {typography.arabicSize}px
                </span>
              </div>
              <input
                type="range"
                min={24}
                max={48}
                value={typography.arabicSize}
                onChange={(e) =>
                  onChangeTypography({
                    ...typography,
                    arabicSize: Number(e.target.value),
                  })
                }
                className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {t.translitFont}
                </span>
                <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                  {typography.translitSize}px
                </span>
              </div>
              <input
                type="range"
                min={12}
                max={36}
                value={typography.translitSize}
                onChange={(e) =>
                  onChangeTypography({
                    ...typography,
                    translitSize: Number(e.target.value),
                  })
                }
                className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {t.meaningFont}
                </span>
                <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                  {typography.translationSize}px
                </span>
              </div>
              <input
                type="range"
                min={13}
                max={24}
                value={typography.translationSize}
                onChange={(e) =>
                  onChangeTypography({
                    ...typography,
                    translationSize: Number(e.target.value),
                  })
                }
                className="w-full h-2 accent-emerald-700 dark:accent-amber-400 cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* Independent Reading Layer Toggles (Arabic / Pronunciation / Meaning) */}
        <div className="pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10">
          <QuranDisplayToggles
            lang={lang}
            value={displayVisibility}
            onChange={(next) =>
              onChangePrefs({
                ...prefs,
                showArabic: next.showArabic,
                showPronunciation: next.showPronunciation,
                showMeaning: next.showMeaning,
                showTajweedColors: next.showTajweedColors,
                useWaqfPronunciation: next.useWaqfPronunciation,
                arabicScript: next.arabicScript,
              })
            }
          />
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
          <Volume2 className="w-3.5 h-3.5 text-emerald-700 dark:text-amber-300 shrink-0" />
          <span>{t.tapWordHint}</span>
        </div>

        {lang === 'bn' && (bnNotice || (bnMode !== 'arabic' && bnMp3Unavailable)) && (
          <div className="w-full px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/60 dark:border-amber-700/50 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              {bnNotice ||
                'এই সূরার বাংলা MP3 সার্ভারে এখনো আপলোড হয়নি — বাংলা ভয়েস দিয়ে শোনানো হচ্ছে। চাইলে ডিভাইস থেকে লোকাল MP3 লোড করতে পারেন।'}
            </span>
            {bnErrChapter === selectedChapterId && bnMp3Unavailable && (
              <button
                type="button"
                onClick={() => bnFileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer"
              >
                লোকাল MP3 লোড করুন
              </button>
            )}
          </div>
        )}
      </section>

      {/* Bismillah Header */}
      {displayVisibility.showArabic &&
        selectedChapter.bismillahPre &&
        !loading &&
        !loadError && (
        <div
          ref={(el) => {
            verseRefs.current[`${selectedChapter.id}:0`] = el;
          }}
          className={`text-center py-3 px-4 rounded-2xl transition-colors ${
            activeVerseKey === `${selectedChapter.id}:0`
              ? 'bg-emerald-50/85 dark:bg-emerald-950/70 border border-emerald-600/60 dark:border-amber-400/60'
              : ''
          }`}
        >
          <p
            className={`${
              displayVisibility.arabicScript === 'indopak'
                ? 'font-arabic-indopak'
                : 'font-arabic'
            } text-2xl sm:text-3xl text-emerald-900 dark:text-amber-200`}
            dir="rtl"
          >
            {displayVisibility.arabicScript === 'indopak'
              ? 'بِسۡمِ اللهِ الرَّحۡمٰنِ الرَّحِيۡمِ'
              : 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ'}
          </p>
        </div>
      )}

      {/* Loading / Error States */}
      {loading && (
        <div className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-10 text-center text-sm text-slate-600 dark:text-slate-300">
          {t.loadingSurah}
        </div>
      )}

      {loadError && !loading && (
        <div className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-red-500/25 p-8 text-center space-y-3">
          <p className="text-sm text-slate-700 dark:text-slate-300">{t.loadError}</p>
          <button
            type="button"
            onClick={() => onOpenLocation(selectedChapter.id, null)}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t.retry}</span>
          </button>
        </div>
      )}

      {/* Verses List */}
      {!loading && !loadError && (
        <div className="space-y-4">
          {verses.map((v) => {
            const isVerseActive = activeVerseKey === v.verseKey;
            const isJumpHighlight = highlightedTargetKey === v.verseKey;
            const isBookmarked = bookmarkedKeys.has(v.verseKey);
            const hasContextual = !!CONTEXTUAL_CLARIFICATIONS[v.verseKey];
            const segments = lang === 'bn' ? v.bnSegments : v.enSegments;

            return (
              <article
                key={v.id}
                data-verse-number={v.verseNumber}
                ref={(el) => {
                  verseRefs.current[v.verseKey] = el;
                }}
                className={`rounded-2xl border p-4 sm:p-6 transition-colors ${
                  isVerseActive || isJumpHighlight
                    ? 'bg-emerald-50/85 dark:bg-emerald-950/70 border-emerald-600/60 dark:border-amber-400/60'
                    : 'bg-white dark:bg-[#0E1D18] border-emerald-950/10 dark:border-emerald-200/10'
                }`}
              >
                {/* Verse Header Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-950/10 dark:border-emerald-100/10">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="text-emerald-800 dark:text-amber-300">
                      {toLocalizedDigits(v.verseKey, lang)}
                    </span>
                    {hasContextual && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            updateLastReadVerse(selectedChapter, v.verseNumber);
                            setActiveFootnoteId(null);
                            setTafsirVerse(v);
                          }}
                          className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{t.contextualBadge}</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {(audioSrc || (bnMode === 'bangla' && (lang === 'en' || bnMap))) && (() => {
                      const isThisSinglePlaying =
                        isPlaying && singlePlayingKey === v.verseKey;
                      return (
                        <button
                          type="button"
                          onClick={() => playFromVerse(v.verseKey, v.verseNumber)}
                          className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            isThisSinglePlaying
                              ? 'bg-emerald-700 text-white'
                              : 'hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-emerald-800 dark:text-emerald-200'
                          }`}
                        >
                          {isThisSinglePlaying ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isThisSinglePlaying ? t.pauseAudio : t.playAyah}
                          </span>
                        </button>
                      );
                    })()}

                    <button
                      type="button"
                      onClick={() => {
                        updateLastReadVerse(selectedChapter, v.verseNumber);
                        onToggleBookmark({
                          verseKey: v.verseKey,
                          chapterId: selectedChapter.id,
                          verseNumber: v.verseNumber,
                          surahNameEn: `${selectedChapter.nameSimple} (${selectedChapter.translatedNameEn})`,
                          surahNameBn: formatSurahDisplayName(selectedChapter, 'bn'),
                          arabicSnippet: v.textUthmani.slice(0, 60),
                          meaningSnippetEn: v.enSegments.map((s) => s.content).join('').slice(0, 90),
                          meaningSnippetBn: v.bnSegments.map((s) => s.content).join('').slice(0, 90),
                          createdAt: Date.now(),
                        });
                      }}
                      className={`min-h-[44px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        isBookmarked
                          ? 'bg-amber-100/80 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                      />
                      <span>{isBookmarked ? t.bookmarkSaved : t.bookmarkAdd}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        updateLastReadVerse(selectedChapter, v.verseNumber);
                        setActiveFootnoteId(null);
                        setTafsirVerse(v);
                      }}
                      className="min-h-[44px] px-2.5 rounded-xl hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{t.tafsirButton}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        // Open the share UI first. A failure while persisting the
                        // optional last-read preference must never block sharing.
                        setShareVerse(v);
                        try {
                          updateLastReadVerse(selectedChapter, v.verseNumber);
                        } catch (error) {
                          console.warn('Could not update last-read position before sharing ayah:', error);
                        }
                      }}
                      className="min-h-[44px] px-2.5 rounded-xl hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.shareAyah}</span>
                    </button>
                  </div>
                </div>

                {/* 1. Arabic Ayah with Interactive Word-by-Word Highlighting & Tap-to-Inspect */}
                {displayVisibility.showArabic && (
                  <div
                    dir="rtl"
                    className={`pt-4 pb-3 flex flex-wrap gap-x-2 gap-y-2 leading-[2.1] text-right ${
                      displayVisibility.arabicScript === 'indopak'
                        ? 'font-arabic-indopak'
                        : 'font-arabic'
                    }`}
                    style={{ fontSize: `${typography.arabicSize}px` }}
                  >
                    {v.words.map((w) => {
                      const isRecitedWord =
                        isVerseActive && activeWordPos === w.position;
                      const wordKey = `${v.verseKey}_${w.position}`;
                      const isTapped = tappedWordKey === wordKey;
                      const isIndoPak = displayVisibility.arabicScript === 'indopak';

                      if (w.charTypeName === 'end') {
                        return (
                          <span
                            key={w.id}
                            className="text-emerald-700 dark:text-amber-300 px-1 select-none"
                          >
                            {isIndoPak ? sanitizeIndoPakText(w.textIndopak || w.textUthmani) : w.textUthmani}
                          </span>
                        );
                      }

                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => playSingleWord(w, v.verseKey)}
                          className={`inline-block rounded-lg px-1.5 py-0.5 transition-colors cursor-pointer ${
                            isRecitedWord || isTapped
                              ? 'bg-amber-300/80 dark:bg-amber-400/35 text-emerald-950 dark:text-amber-100 ring-1 ring-amber-500/50'
                              : 'text-slate-950 dark:text-slate-50 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10'
                          }`}
                        >
                          {isIndoPak ? (
                            displayVisibility.showTajweedColors &&
                            w.tajweedSegments &&
                            w.tajweedSegments.length > 0 ? (
                              joinArabicTajweedSegments(
                                alignTajweedToIndoPak(
                                  w.tajweedSegments,
                                  w.textIndopak || w.textUthmani
                                )
                              ).map((seg, sIdx) => (
                                <span
                                  key={sIdx}
                                  className={
                                    seg.rule && !(isRecitedWord || isTapped)
                                      ? TAJWEED_ARABIC_CLASS[seg.rule]
                                      : undefined
                                  }
                                >
                                  {seg.text}
                                </span>
                              ))
                            ) : (
                              <span
                                className={
                                  displayVisibility.showTajweedColors &&
                                  w.primaryTajweedRule &&
                                  !(isRecitedWord || isTapped)
                                    ? TAJWEED_ARABIC_CLASS[w.primaryTajweedRule]
                                    : undefined
                                }
                              >
                                {sanitizeIndoPakText(w.textIndopak || w.textUthmani)}
                              </span>
                            )
                          ) : displayVisibility.showTajweedColors &&
                            w.tajweedSegments &&
                            w.tajweedSegments.length > 0 ? (
                            joinArabicTajweedSegments(w.tajweedSegments).map((seg, sIdx) => (
                              <span
                                key={sIdx}
                                className={
                                  seg.rule && !(isRecitedWord || isTapped)
                                    ? TAJWEED_ARABIC_CLASS[seg.rule]
                                    : undefined
                                }
                              >
                                {seg.text}
                              </span>
                            ))
                          ) : (
                            w.textUthmani
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Tapped Word Pronunciation, Meaning & Nahw/Sarf Card */}
                {inspectedWord?.verseKey === v.verseKey && (() => {
                  const tw = inspectedWord.word;
                  const bnPronRaw = displayVisibility.useWaqfPronunciation
                    ? tw.transliterationBnWaqf || tw.transliterationBn
                    : tw.transliterationBn;
                  const bnPron = (bnPronRaw || '').replace(/^\u2060/, '').trim();
                  const enPron = (tw.transliterationEn || '').trim();
                  const primaryPron =
                    lang === 'bn' ? bnPron || enPron : enPron || bnPron;
                  const primaryMeaning =
                    lang === 'bn'
                      ? tw.translationBn || tw.translationEn
                      : tw.translationEn || tw.translationBn;
                  const wIdx = v.words.findIndex((x) => x.position === tw.position);
                  const grammar = analyzeQuranicWordGrammar(tw, v.words, wIdx);

                  return (
                    <div
                      role="region"
                      aria-label={
                        lang === 'bn'
                          ? 'শব্দের উচ্চারণ, অর্থ, নাহু ও সরফ'
                          : 'Word pronunciation, meaning, Nahw & Sarf'
                      }
                      className="mb-3 rounded-2xl bg-emerald-50/95 dark:bg-[#07110E] border border-emerald-600/30 dark:border-amber-400/35 p-3.5 sm:p-4 space-y-2.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            dir="rtl"
                            className={`${
                              displayVisibility.arabicScript === 'indopak'
                                ? 'font-arabic-indopak'
                                : 'font-arabic'
                            } text-2xl sm:text-3xl text-emerald-950 dark:text-amber-200 leading-normal`}
                          >
                            {displayVisibility.arabicScript === 'indopak' ? (
                              displayVisibility.showTajweedColors &&
                              tw.tajweedSegments &&
                              tw.tajweedSegments.length > 0 ? (
                                joinArabicTajweedSegments(
                                  alignTajweedToIndoPak(
                                    tw.tajweedSegments,
                                    tw.textIndopak || tw.textUthmani
                                  )
                                ).map((seg, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className={
                                      seg.rule ? TAJWEED_ARABIC_CLASS[seg.rule] : undefined
                                    }
                                  >
                                    {seg.text}
                                  </span>
                                ))
                              ) : (
                                <span
                                  className={
                                    displayVisibility.showTajweedColors && tw.primaryTajweedRule
                                      ? TAJWEED_ARABIC_CLASS[tw.primaryTajweedRule]
                                      : undefined
                                  }
                                >
                                  {sanitizeIndoPakText(tw.textIndopak || tw.textUthmani)}
                                </span>
                              )
                            ) : displayVisibility.showTajweedColors &&
                              tw.tajweedSegments &&
                              tw.tajweedSegments.length > 0 ? (
                              joinArabicTajweedSegments(tw.tajweedSegments).map((seg, sIdx) => (
                                <span
                                  key={sIdx}
                                  className={
                                    seg.rule ? TAJWEED_ARABIC_CLASS[seg.rule] : undefined
                                  }
                                >
                                  {seg.text}
                                </span>
                              ))
                            ) : (
                              tw.textUthmani
                            )}
                          </span>
                          {tw.audioUrl && (
                            <button
                              type="button"
                              onClick={() => playSingleWord(tw, v.verseKey)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'শুনুন' : 'Listen'}</span>
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectedWord(null);
                            setTappedWordKey(null);
                          }}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-white/80 dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                          aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-emerald-950/10 dark:border-emerald-200/10">
                        <div>
                          <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            {lang === 'bn' ? 'শব্দের উচ্চারণ' : 'Word Pronunciation'}
                          </p>
                          <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                            {lang === 'bn' &&
                            bnPron &&
                            displayVisibility.showTajweedColors &&
                            tw.tajweedSegments &&
                            tw.tajweedSegments.length > 0
                              ? alignTajweedToBangla(bnPron, tw.tajweedSegments).map(
                                  (seg, sIdx) => (
                                    <span
                                      key={sIdx}
                                      className={
                                        seg.rule
                                          ? TAJWEED_BANGLA_WORD_CLASS[seg.rule]
                                          : undefined
                                      }
                                    >
                                      {seg.text}
                                    </span>
                                  )
                                )
                              : primaryPron || '—'}
                            {lang === 'bn' && enPron && bnPron && enPron !== bnPron && (
                              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                ({enPron})
                              </span>
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            {lang === 'bn' ? 'শব্দের অর্থ' : 'Word Meaning'}
                          </p>
                          <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                            {primaryMeaning ||
                              (lang === 'bn'
                                ? 'অনলাইনে সূরাটি একবার লোড করলে শব্দার্থ সংরক্ষিত হবে'
                                : 'Open once online to load word meaning')}
                          </p>
                        </div>
                      </div>

                      {/* Nahw (Syntax/Grammar) & Sarf (Morphology/Root) */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-emerald-950/10 dark:border-emerald-200/10 text-xs">
                        <div className="rounded-xl bg-white/80 dark:bg-[#0E1D18]/90 border border-emerald-950/10 dark:border-emerald-200/10 p-2.5 space-y-1">
                          <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                            {lang === 'bn'
                              ? 'নাহু (বাক্যতত্ত্ব ও অবস্থা)'
                              : 'Nahw (Syntax & Case)'}
                          </p>
                          <p className="text-slate-900 dark:text-slate-100 font-semibold">
                            {lang === 'bn' ? grammar.kalimaTypeBn : grammar.kalimaTypeEn}{' '}
                            <span className="font-normal text-slate-600 dark:text-slate-300">
                              · {lang === 'bn' ? grammar.kalimaSubBn : grammar.kalimaSubEn}
                            </span>
                          </p>
                          <p className="text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-emerald-900 dark:text-amber-200">
                              {lang === 'bn' ? "ই'রাব:" : 'Case:'}
                            </span>{' '}
                            {lang === 'bn' ? grammar.irabBn : grammar.irabEn}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-emerald-900 dark:text-amber-200">
                              {lang === 'bn' ? 'অবস্থান / ভূমিকা:' : 'Syntactic Role:'}
                            </span>{' '}
                            {lang === 'bn' ? grammar.nahwRoleBn : grammar.nahwRoleEn}
                          </p>
                        </div>

                        <div className="rounded-xl bg-white/80 dark:bg-[#0E1D18]/90 border border-emerald-950/10 dark:border-emerald-200/10 p-2.5 space-y-1">
                          <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            {lang === 'bn'
                              ? 'সরফ (শব্দতত্ত্ব ও মূল ধাতু)'
                              : 'Sarf (Morphology & Root)'}
                          </p>
                          {(grammar.rootBn || grammar.rootEn) && (
                            <p className="text-slate-900 dark:text-slate-100">
                              <span className="font-semibold text-emerald-900 dark:text-amber-200">
                                {lang === 'bn' ? 'মূল ধাতু (মাদ্দাহ):' : 'Root:'}
                              </span>{' '}
                              <span className="font-arabic text-base font-bold text-emerald-900 dark:text-amber-200 mx-1">
                                {lang === 'bn' ? grammar.rootBn : grammar.rootEn}
                              </span>
                            </p>
                          )}
                          {(grammar.waznBn || grammar.waznEn) && (
                            <p className="text-slate-700 dark:text-slate-300">
                              <span className="font-semibold text-emerald-900 dark:text-amber-200">
                                {lang === 'bn' ? 'ওযন / বাব:' : 'Pattern / Form:'}
                              </span>{' '}
                              {lang === 'bn' ? grammar.waznBn : grammar.waznEn}
                            </p>
                          )}
                          {(grammar.numberBn || grammar.genderBn || grammar.definitenessBn) && (
                            <p className="text-slate-600 dark:text-slate-300">
                              {[
                                lang === 'bn' ? grammar.numberBn : grammar.numberEn,
                                lang === 'bn' ? grammar.genderBn : grammar.genderEn,
                                lang === 'bn' ? grammar.definitenessBn : grammar.definitenessEn,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          {(grammar.breakdownBn || grammar.breakdownEn) && (
                            <p className="text-[11px] text-emerald-800 dark:text-emerald-300 pt-0.5">
                              <span className="font-semibold">
                                {lang === 'bn' ? 'শব্দ বিশ্লেষণ:' : 'Segments:'}
                              </span>{' '}
                              {lang === 'bn' ? grammar.breakdownBn : grammar.breakdownEn}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* 2. Pronunciation (উচ্চারণ) Synchronized with Word Highlight */}
                {displayVisibility.showPronunciation && (
                  <div
                    className={`pt-3 ${
                      displayVisibility.showArabic
                        ? 'border-t border-emerald-950/10 dark:border-emerald-100/10'
                        : ''
                    }`}
                  >
                    <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 mb-1">
                      {t.pronunciationLabel}
                    </p>
                    <p
                      className="leading-relaxed text-slate-700 dark:text-slate-300 flex flex-wrap items-baseline"
                      style={{ fontSize: `${typography.translitSize}px` }}
                    >
                      {v.words
                        .filter((w) => w.charTypeName !== 'end')
                        .map((w, idx, filteredWords) => {
                          const isRecitedWord =
                            isVerseActive && activeWordPos === w.position;
                          const isTapped = tappedWordKey === `${v.verseKey}_${w.position}`;
                          const getWordBn = (word: QuranWord) =>
                            displayVisibility.useWaqfPronunciation
                              ? word.transliterationBnWaqf || word.transliterationBn
                              : word.transliterationBn;
                          const rawLabel =
                            lang === 'bn'
                              ? getWordBn(w) || w.transliterationEn
                              : w.transliterationEn;
                          if (!rawLabel) return null;
                          const connectsToPrev = idx > 0 && rawLabel.startsWith('\u2060');
                          const nextWord =
                            idx + 1 < filteredWords.length ? filteredWords[idx + 1] : null;
                          const nextRaw = nextWord
                            ? lang === 'bn'
                              ? getWordBn(nextWord) || nextWord.transliterationEn
                              : nextWord.transliterationEn
                            : '';
                          const nextConnects =
                            lang === 'bn' && !!nextRaw && nextRaw.startsWith('\u2060');
                          const cleanLabel = rawLabel.replace(/^\u2060/, '');
                          const spacingClass = connectsToPrev
                            ? nextConnects
                              ? ''
                              : 'pr-0.5'
                            : `${idx > 0 ? 'ml-1.5 ' : ''}${nextConnects ? 'pl-0.5' : 'px-0.5'}`;
                          const hasSegments =
                            lang === 'bn' &&
                            displayVisibility.showTajweedColors &&
                            !(isRecitedWord || isTapped) &&
                            w.tajweedSegments &&
                            w.tajweedSegments.length > 0;
                          const tajweedWordClass =
                            !hasSegments &&
                            lang === 'bn' &&
                            displayVisibility.showTajweedColors &&
                            w.primaryTajweedRule &&
                            !(isRecitedWord || isTapped)
                              ? TAJWEED_BANGLA_WORD_CLASS[w.primaryTajweedRule]
                              : '';
                          return (
                            <span
                              key={w.id}
                              className={`rounded transition-colors ${spacingClass} ${
                                isRecitedWord || isTapped
                                  ? 'bg-amber-200/80 dark:bg-amber-500/30 text-slate-950 dark:text-amber-100 font-semibold'
                                  : tajweedWordClass
                              }`}
                            >
                              {hasSegments
                                ? alignTajweedToBangla(cleanLabel, w.tajweedSegments).map(
                                    (seg, sIdx) => (
                                      <span
                                        key={sIdx}
                                        className={
                                          seg.rule
                                            ? TAJWEED_BANGLA_WORD_CLASS[seg.rule]
                                            : undefined
                                        }
                                      >
                                        {seg.text}
                                      </span>
                                    )
                                  )
                                : cleanLabel}
                            </span>
                          );
                        })}
                    </p>
                  </div>
                )}

                {/* 3. Meaning / Translation with Interactive (*) Footnotes & Dual Bangla Audio Sync */}
                {displayVisibility.showMeaning && (() => {
                  const audioBnText = lang === 'bn' ? bnMap?.[v.verseNumber]?.text : '';
                  const renderedSegments = segments.map((seg, idx) =>
                    seg.type === 'text' ? (
                      <React.Fragment key={idx}>{seg.content}</React.Fragment>
                    ) : (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          updateLastReadVerse(selectedChapter, v.verseNumber);
                          setActiveFootnoteId(seg.footnoteId ?? null);
                          setTafsirVerse(v);
                        }}
                        className="inline-flex items-center justify-center mx-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 text-xs font-bold hover:bg-amber-200 dark:hover:bg-amber-500/35 cursor-pointer align-super"
                        title={t.footnotesTitle}
                      >
                        {seg.content}
                      </button>
                    )
                  );

                  return (
                    <div
                      className={`pt-3 transition-colors ${
                        displayVisibility.showArabic || displayVisibility.showPronunciation
                          ? 'mt-3 border-t border-emerald-950/10 dark:border-emerald-100/10'
                          : ''
                      } ${
                        isVerseActive && isPlaying && bnPhase === 'bangla'
                          ? 'bg-emerald-100/85 dark:bg-emerald-900/45 -mx-2 px-3 py-2.5 rounded-xl ring-1 ring-emerald-500/40'
                          : ''
                      }`}
                    >
                      {audioBnText ? (
                        <>
                          <p className="text-[11px] font-semibold text-emerald-800 dark:text-amber-300 mb-1">
                            {t.meaningLabel} · সাধু ভাষা (অডিও অনুবাদ)
                          </p>
                          <p
                            className="leading-relaxed text-slate-900 dark:text-slate-100"
                            style={{ fontSize: `${typography.translationSize}px` }}
                          >
                            {audioBnText}
                          </p>
                          {showTaisirCompare && (
                            <div className="mt-2.5 pt-2 border-t border-dashed border-emerald-950/15 dark:border-emerald-200/15">
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                                {BN_TRANSLATIONS.find((tr) => tr.id === prefs.bnTranslationId)?.label ||
                                  v.bnAuthor}
                              </p>
                              <p
                                className="leading-relaxed text-slate-700 dark:text-slate-300"
                                style={{ fontSize: `${Math.max(13, typography.translationSize - 1)}px` }}
                              >
                                {renderedSegments}
                              </p>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            {t.meaningLabel} ·{' '}
                            {lang === 'bn'
                              ? BN_TRANSLATIONS.find((tr) => tr.id === prefs.bnTranslationId)?.label ||
                                v.bnAuthor
                              : v.enAuthor}
                          </p>
                          <p
                            className="leading-relaxed text-slate-900 dark:text-slate-100"
                            style={{ fontSize: `${typography.translationSize}px` }}
                          >
                            {renderedSegments}
                          </p>
                        </>
                      )}
                    </div>
                  );
                })()}
              </article>
            );
          })}
        </div>
      )}

      {/* Previous & Next Surah Bottom Navigation */}
      {!loading && !loadError && (
        <nav
          aria-label="Surah Navigation"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2"
        >
          {selectedChapter.id > 1 ? (
            (() => {
              const prevCh = chapters.find((c) => c.id === selectedChapter.id - 1);
              return (
                <button
                  type="button"
                  onClick={() => {
                    onOpenLocation(selectedChapter.id - 1, null);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ArrowLeft className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {t.prevSurah}
                      </p>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {toLocalizedDigits(selectedChapter.id - 1, lang)}.{' '}
                        {prevCh ? formatSurahDisplayName(prevCh, lang) : SURAH_NAMES_BN[selectedChapter.id - 1]}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })()
          ) : (
            <div className="hidden sm:block" />
          )}

          {selectedChapter.id < 114 && (
            (() => {
              const nextCh = chapters.find((c) => c.id === selectedChapter.id + 1);
              return (
                <button
                  type="button"
                  onClick={() => {
                    onOpenLocation(selectedChapter.id + 1, null);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[56px] p-4 rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {t.nextSurah}
                    </p>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {toLocalizedDigits(selectedChapter.id + 1, lang)}.{' '}
                      {nextCh ? formatSurahDisplayName(nextCh, lang) : SURAH_NAMES_BN[selectedChapter.id + 1]}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
                </button>
              );
            })()
          )}
        </nav>
      )}

      {/* Compact Sticky Audio Mini-Player */}
      {(audioSrc || (bnMode !== 'arabic' && (lang === 'en' || bnMap))) &&
        (isPlaying || audioProgress.current > 0 || bnPhase !== 'idle') && (
        <div className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-auto md:right-6 md:w-96 z-30 rounded-2xl bg-emerald-950/95 dark:bg-[#0D211B]/95 text-white border border-amber-400/30 px-4 py-2.5 shadow-xl backdrop-blur-md flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={togglePlayChapter}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label={isPlaying ? t.pauseAudio : t.playSurah}
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">
              {bnMode === 'bangla'
                ? lang === 'bn'
                  ? 'বাংলা অনুবাদ অডিও'
                  : 'English Translation Audio (Male)'
                : lang === 'bn'
                ? activeReciter.nameBn
                : activeReciter.nameEn}
            </p>
            <p className="text-[11px] text-emerald-200 tabular-nums truncate">
              {activeVerseKey
                ? activeVerseKey.endsWith(':0')
                  ? lang === 'bn'
                    ? 'বিসমিল্লাহ · '
                    : 'Bismillah · '
                  : `${activeVerseKey} · `
                : ''}
              {bnMode === 'arabic-bangla'
                ? bnPhase === 'bangla'
                  ? lang === 'bn'
                    ? 'বাংলা অনুবাদ · '
                    : 'English Meaning · '
                  : bnPhase === 'arabic'
                  ? lang === 'bn'
                    ? 'আরবি তিলাওয়াত · '
                    : 'Arabic · '
                  : ''
                : bnMode === 'bangla'
                ? lang === 'bn'
                  ? 'শুধু বাংলা · '
                  : 'English · '
                : ''}
              {formatAudioTime(audioProgress.current)} /{' '}
              {formatAudioTime(audioProgress.duration)}
            </p>
          </div>

          <select
            aria-label={lang === 'bn' ? 'অডিও স্পিড' : 'Playback speed'}
            value={playbackRate}
            onChange={(e) => applyPlaybackRate(Number(e.target.value))}
            className="min-h-[44px] px-2 rounded-xl bg-emerald-900 dark:bg-emerald-950 hover:bg-emerald-800 border border-white/15 text-xs font-bold tabular-nums text-white shrink-0 cursor-pointer"
          >
            {QURAN_SPEED_OPTIONS.map((rate) => (
              <option key={rate} value={rate} className="bg-emerald-950 text-white">
                {rate}×
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Tafsir & Contextual Clarity Modal */}
      <TafsirModal
        lang={lang}
        verse={tafsirVerse}
        activeFootnoteId={activeFootnoteId}
        arabicScript={displayVisibility.arabicScript}
        onClose={() => {
          setTafsirVerse(null);
          setActiveFootnoteId(null);
        }}
      />

      {/* Ayah Share & PNG Card Generator Modal */}
      <AyahShareModal
        lang={lang}
        verse={shareVerse}
        chapter={selectedChapter}
        arabicScript={displayVisibility.arabicScript}
        useWaqfPronunciation={displayVisibility.useWaqfPronunciation}
        onClose={() => setShareVerse(null)}
      />
    </div>
  );
};
