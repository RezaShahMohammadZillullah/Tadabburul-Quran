import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Flame,
  Mic,
  MicOff,
  Pause,
  Play,
  PlusCircle,
  Repeat,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Target,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  JUZ_BOUNDARIES,
  SURAH_NAMES_BN,
  SURAH_VERSE_COUNTS,
  TOTAL_QURAN_AYAHS,
  formatSurahDisplayName,
} from '../data/surahNamesBn';
import { getLocalDateStamp } from '../data/dailyAyahs';
import { TRANSLATIONS } from '../i18n/translations';
import {
  getNotificationPermission,
  sendHifzReminderNotification,
} from '../services/dailyNotifications';
import {
  getAudioOfflineBlobUrl,
  isSurahAudioCached,
  resolveCanonicalWordAudioUrl,
  saveSurahAudioOffline,
} from '../services/offlineDb';
import {
  RECITERS,
  fetchChapterAudio,
  fetchChapterVerses,
  fetchChapters,
} from '../services/quranApi';
import {
  ChapterAudioData,
  HifzScoringStage,
  HifzState,
  LanguageCode,
  QuranPrefs,
  QuranVerse,
  QuranWord,
  SurahSummary,
} from '../types/app';
import {
  RecitationEvaluation,
  evaluateRecitation,
  normalizeArabicForMatch,
} from '../utils/arabicMatch';
import { analyzeQuranicWordGrammar } from '../utils/arabicGrammar';
import { toLocalizedDigits } from '../utils/astronomy';
import { ParsedVoiceCommand } from '../utils/voiceCommandParser';
import { consumePendingHifzCommand, subscribeVoiceCommand } from '../voiceAppBridge';
import {
  alignTajweedToBangla,
  alignTajweedToIndoPak,
  sanitizeIndoPakText,
  TAJWEED_ARABIC_CLASS,
  TAJWEED_BANGLA_WORD_CLASS,
} from '../utils/tajweed';
import {
  QuranDisplayToggles,
  normalizeDisplayVisibility,
} from './QuranDisplayToggles';

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<
    ArrayLike<{ transcript: string }> & {
      isFinal: boolean;
    }
  >;
}

function mergeTranscriptSegments(
  existing: string,
  incoming: string,
  dedupeSingleWord = false
): string {
  const cleanA = existing.trim().replace(/\s+/g, ' ');
  const cleanB = incoming.trim().replace(/\s+/g, ' ');
  if (!cleanB) return cleanA;
  if (!cleanA) return cleanB;
  if (cleanA === cleanB) return cleanA;

  const wordsA = cleanA.split(' ');
  const wordsB = cleanB.split(' ');
  const normA = wordsA.map((w) => normalizeArabicForMatch(w) || w);
  const normB = wordsB.map((w) => normalizeArabicForMatch(w) || w);

  // Android cumulative prefix growth: new result starts with entire existing text
  if (
    normB.length >= normA.length &&
    normA.every((w, idx) => normB[idx] === w)
  ) {
    return cleanB;
  }

  // Trailing echo duplicate: existing text already ends with incoming phrase
  if (
    (dedupeSingleWord || normB.length >= 2) &&
    normA.length >= normB.length &&
    normB.every((w, idx) => normA[normA.length - normB.length + idx] === w)
  ) {
    return cleanA;
  }

  // Longest suffix-of-A matching prefix-of-B
  const minOverlap = dedupeSingleWord ? 1 : 2;
  const maxCheck = Math.min(normA.length, normB.length);
  for (let k = maxCheck; k >= minOverlap; k--) {
    let matched = true;
    for (let i = 0; i < k; i++) {
      if (normA[normA.length - k + i] !== normB[i]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      const tail = wordsB.slice(k);
      return tail.length > 0 ? `${cleanA} ${tail.join(' ')}` : cleanA;
    }
  }

  return `${cleanA} ${cleanB}`;
}

interface HifzulQuranViewProps {
  lang: LanguageCode;
  prefs: QuranPrefs;
  onChangePrefs: (next: QuranPrefs) => void;
  hifzState: HifzState;
  onChangeHifzState: React.Dispatch<React.SetStateAction<HifzState>>;
  onRecordPractice: (ayahCount?: number) => void;
  onEnableNotifications: () => Promise<boolean>;
  timezone: string;
}

type HifzSubTab = 'loop' | 'recite' | 'report';
type HidePercent = 0 | 20 | 50 | 100;

const STAGE_STORAGE_KEY = 'tadabbur_hifz_scoring_stage_v1';

function shouldMaskWordAtPercent(
  verseNumber: number,
  contentIndex: number,
  hidePercent: HidePercent
): boolean {
  if (hidePercent === 0) return false;
  if (hidePercent === 100) return true;
  const step = hidePercent === 20 ? 5 : 2;
  const offset = (verseNumber - 1) % step;
  return (contentIndex + offset) % step === 0;
}

function getArabicFirstLetterHint(word: QuranWord, useIndopak: boolean): string {
  const raw = useIndopak ? sanitizeIndoPakText(word.textIndopak || word.textUthmani) : word.textUthmani;
  const firstBase = raw.match(/[\u0621-\u064A]/)?.[0];
  return firstBase ? `${firstBase}···` : '···';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function toAsciiDigits(raw: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  return raw.replace(/[০-৯]/g, (c) => String(bn.indexOf(c))).replace(/[^\d]/g, '');
}

interface AyahNumberInputProps {
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  ariaLabel?: string;
  heightClass?: string;
}

const AyahNumberInput: React.FC<AyahNumberInputProps> = ({
  value,
  min,
  max,
  onCommit,
  ariaLabel,
  heightClass = 'min-h-[44px]',
}) => {
  const [draft, setDraft] = useState<string>(() => String(value));
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
    }
  }, [value, isFocused]);

  const commitClamped = (rawText: string) => {
    const ascii = toAsciiDigits(rawText);
    if (ascii.length === 0) {
      const clampedFallback = Math.max(min, Math.min(max, value));
      setDraft(String(clampedFallback));
      if (clampedFallback !== value) onCommit(clampedFallback);
      return;
    }
    const parsed = Number(ascii);
    const clamped = Math.max(min, Math.min(max, Number.isFinite(parsed) ? parsed : value));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  const stepBy = (delta: number) => {
    const ascii = toAsciiDigits(draft);
    const base = ascii.length > 0 ? Number(ascii) : value;
    const next = Math.max(min, Math.min(max, base + delta));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  return (
    <div
      className={`flex items-stretch w-full ${heightClass} rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 focus-within:ring-2 focus-within:ring-emerald-600/40 focus-within:border-emerald-600 overflow-hidden`}
    >
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={draft}
        onFocus={(e) => {
          setIsFocused(true);
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const ascii = toAsciiDigits(e.target.value);
          setDraft(ascii);
          if (ascii.length > 0) {
            const parsed = Number(ascii);
            if (Number.isFinite(parsed) && parsed >= min && parsed <= max && parsed !== value) {
              onCommit(parsed);
            }
          }
        }}
        onBlur={() => {
          setIsFocused(false);
          commitClamped(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            stepBy(1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            stepBy(-1);
          } else if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        className="w-full min-w-0 px-3 bg-transparent text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none"
      />
      <div className="flex flex-col border-l border-emerald-950/10 dark:border-emerald-200/10 shrink-0 w-7">
        <button
          type="button"
          tabIndex={-1}
          aria-label={ariaLabel ? `${ariaLabel} +1` : 'Increase'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(1)}
          className="flex-1 flex items-center justify-center text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-amber-300 hover:bg-emerald-950/5 dark:hover:bg-white/5 cursor-pointer"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={ariaLabel ? `${ariaLabel} -1` : 'Decrease'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepBy(-1)}
          className="flex-1 flex items-center justify-center border-t border-emerald-950/10 dark:border-emerald-200/10 text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-amber-300 hover:bg-emerald-950/5 dark:hover:bg-white/5 cursor-pointer"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

function addDaysStamp(dateStamp: string, delta: number): string {
  const [y, m, d] = dateStamp.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function getLast7DayStamps(): string[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const today = `${y}-${m}-${d}`;
  return Array.from({ length: 7 }, (_, i) => addDaysStamp(today, i - 6));
}

export const HifzulQuranView: React.FC<HifzulQuranViewProps> = ({
  lang,
  prefs,
  onChangePrefs,
  hifzState,
  onChangeHifzState,
  onRecordPractice,
  onEnableNotifications,
  timezone,
}) => {
  const th = TRANSLATIONS[lang].hifz;
  const [subTab, setSubTab] = useState<HifzSubTab>('loop');

  // Shared Surah catalog & loaded Surah verses/audio
  const [chapters, setChapters] = useState<SurahSummary[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<number>(2);
  const [startAyah, setStartAyah] = useState<number>(10);
  const [endAyah, setEndAyah] = useState<number>(25);
  const [repeatCount, setRepeatCount] = useState<number>(13);
  const [repeatInput, setRepeatInput] = useState<string>('13');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [hidePercent, setHidePercent] = useState<HidePercent>(0);
  const [hintFirstLetter, setHintFirstLetter] = useState<boolean>(true);
  const [revealedWordKeys, setRevealedWordKeys] = useState<Set<string>>(() => new Set());
  const [scoringStage, setScoringStage] = useState<HifzScoringStage>(() => {
    try {
      const saved = localStorage.getItem(STAGE_STORAGE_KEY);
      if (saved === 'easy' || saved === 'medium' || saved === 'pro') return saved;
    } catch {
      // ignore
    }
    return 'medium';
  });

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

  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [audioData, setAudioData] = useState<ChapterAudioData | null>(null);
  const [audioSrc, setAudioSrc] = useState<string>('');
  const [isAudioSaved, setIsAudioSaved] = useState<boolean>(false);
  const [savingAudio, setSavingAudio] = useState<boolean>(false);
  const [loadingChapter, setLoadingChapter] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<boolean>(false);

  // Exact Range Loop Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const roundTimerRef = useRef<number | null>(null);
  const isTransitioningRef = useRef<boolean>(false);

  const [isLoopPlaying, setIsLoopPlaying] = useState<boolean>(false);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [activeVerseKey, setActiveVerseKey] = useState<string | null>(null);
  const [activeWordPos, setActiveWordPos] = useState<number | null>(null);
  const [loopDoneBanner, setLoopDoneBanner] = useState<boolean>(false);
  const [inspectedWord, setInspectedWord] = useState<{
    verseKey: string;
    word: QuranWord;
  } | null>(null);

  const currentRoundRef = useRef(currentRound);
  currentRoundRef.current = currentRound;
  const repeatCountRef = useRef(repeatCount);
  repeatCountRef.current = repeatCount;

  // Voice Recitation Test (0-10) State
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const wantsListeningRef = useRef<boolean>(false);
  const committedTranscriptRef = useRef<string>('');
  const sessionTextRef = useRef<string>('');
  const restartTimerRef = useRef<number | null>(null);
  const speechSessionIdRef = useRef<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<string>('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [hideTestArabic, setHideTestArabic] = useState<boolean>(true);
  const [evaluation, setEvaluation] = useState<RecitationEvaluation | null>(null);
  const [auditingTajweed, setAuditingTajweed] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [offlineRecordedUrl, setOfflineRecordedUrl] = useState<string | null>(null);
  const speechStartTimeRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  // Report Quick Marker State
  const [reportFilter, setReportFilter] = useState<'all' | 'started' | 'completed'>('all');
  const [reportSearch, setReportSearch] = useState<string>('');
  const [expandedChapterId, setExpandedChapterId] = useState<number | null>(null);
  const [markChapterId, setMarkChapterId] = useState<number>(1);
  const [markStartAyah, setMarkStartAyah] = useState<number>(1);
  const [markEndAyah, setMarkEndAyah] = useState<number>(7);

  // Hifz Reminder feedback
  const [reminderStatusMsg, setReminderStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STAGE_STORAGE_KEY, scoringStage);
    } catch {
      // ignore
    }
  }, [scoringStage]);

  useEffect(() => {
    const onNet = () => setIsOnline(navigator.onLine !== false);
    window.addEventListener('online', onNet);
    window.addEventListener('offline', onNet);
    return () => {
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    };
  }, []);

  const applyHifzVoiceCommand = useCallback((cmd: ParsedVoiceCommand) => {
    if (cmd.hifzHidePercent !== undefined) {
      setHidePercent(cmd.hifzHidePercent);
      setRevealedWordKeys(new Set());
      setSubTab('loop');
    }
    if (cmd.hifzDifficulty !== undefined) {
      setScoringStage(cmd.hifzDifficulty);
      setSubTab('recite');
    }
  }, []);

  useEffect(() => {
    const pending = consumePendingHifzCommand();
    if (pending) applyHifzVoiceCommand(pending);
    return subscribeVoiceCommand(applyHifzVoiceCommand);
  }, [applyHifzVoiceCommand]);

  useEffect(() => {
    fetchChapters().then(setChapters).catch(() => {});
  }, []);

  const currentSurah = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId) ?? null,
    [chapters, selectedChapterId]
  );

  const maxVersesForSurah = useMemo(
    () =>
      currentSurah?.versesCount ?? SURAH_VERSE_COUNTS[selectedChapterId - 1] ?? 7,
    [currentSurah, selectedChapterId]
  );

  // Clamp Ayah bounds cleanly whenever Surah changes
  const handleSelectSurah = (chId: number) => {
    const total = SURAH_VERSE_COUNTS[chId - 1] ?? 7;
    setSelectedChapterId(chId);
    setStartAyah(1);
    setEndAyah(Math.min(total, chId === 2 ? 25 : Math.min(total, 10)));
    setIsLoopPlaying(false);
    setCurrentRound(1);
    setRevealedWordKeys(new Set());
    setEvaluation(null);
    wantsListeningRef.current = false;
    speechSessionIdRef.current += 1;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    setIsListening(false);
    committedTranscriptRef.current = '';
    sessionTextRef.current = '';
    setTranscript('');
  };

  // Load verses + chapter audio when chapterId / reciter / translations change
  useEffect(() => {
    let cancelled = false;
    setLoadingChapter(true);
    setLoadError(false);
    setIsLoopPlaying(false);
    audioRef.current?.pause();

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
          const resolved = await getAudioOfflineBlobUrl(aData.audioUrl);
          if (!cancelled) setAudioSrc(resolved);
        } else {
          setIsAudioSaved(false);
          setAudioSrc('');
        }
        setLoadingChapter(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
          setLoadingChapter(false);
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

  // Cleanup timers/audio on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (roundTimerRef.current) window.clearTimeout(roundTimerRef.current);
      if (audioSrc.startsWith('blob:')) URL.revokeObjectURL(audioSrc);
      if (offlineRecordedUrl) URL.revokeObjectURL(offlineRecordedUrl);
      recognitionRef.current?.abort();
    };
  }, [audioSrc, offlineRecordedUrl]);

  const safeStartAyah = Math.max(1, Math.min(maxVersesForSurah, startAyah));
  const safeEndAyah = Math.max(safeStartAyah, Math.min(maxVersesForSurah, endAyah));

  const selectedRangeVerses = useMemo(
    () =>
      verses.filter(
        (v) => v.verseNumber >= safeStartAyah && v.verseNumber <= safeEndAyah
      ),
    [verses, safeStartAyah, safeEndAyah]
  );

  // Compute precise timestamp bounds for [safeStartAyah, safeEndAyah]
  const loopBounds = useMemo(() => {
    if (!audioData || audioData.timestamps.length === 0) return null;
    const startTs = audioData.timestamps.find(
      (ts) => ts.verseKey === `${selectedChapterId}:${safeStartAyah}`
    );
    const endTs = audioData.timestamps.find(
      (ts) => ts.verseKey === `${selectedChapterId}:${safeEndAyah}`
    );
    if (!startTs || !endTs) return null;

    const nextAfterEndTs = audioData.timestamps.find(
      (ts) => ts.verseKey === `${selectedChapterId}:${safeEndAyah + 1}`
    );

    // Pre-roll 120ms so first letter is never cut, and add 200ms tail without entering next Ayah
    const startMs = Math.max(0, startTs.timestampFrom - 120);
    const rawEndMs = endTs.timestampTo + 200;
    const endMs = nextAfterEndTs
      ? Math.min(rawEndMs, Math.max(endTs.timestampTo, nextAfterEndTs.timestampFrom - 40))
      : endTs.timestampTo + 350;

    return { startMs, endMs };
  }, [audioData, selectedChapterId, safeStartAyah, safeEndAyah]);

  // Sync playhead cleanly when selected Ayah bounds change while paused
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !loopBounds || isLoopPlaying || isTransitioningRef.current) return;
    try {
      if (
        audio.readyState >= 1 &&
        (audio.currentTime * 1000 < loopBounds.startMs ||
          audio.currentTime * 1000 >= loopBounds.endMs)
      ) {
        audio.currentTime = loopBounds.startMs / 1000;
      }
    } catch {
      // ignore seek errors before metadata load
    }
  }, [loopBounds, isLoopPlaying]);

  // Advance or finish loop cleanly
  const handleRangeRoundBoundary = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !loopBounds || isTransitioningRef.current) return;

    isTransitioningRef.current = true;
    audio.pause();
    if (roundTimerRef.current) {
      window.clearTimeout(roundTimerRef.current);
      roundTimerRef.current = null;
    }

    if (currentRoundRef.current < repeatCountRef.current) {
      const nextRound = currentRoundRef.current + 1;
      currentRoundRef.current = nextRound;
      setCurrentRound(nextRound);

      roundTimerRef.current = window.setTimeout(async () => {
        roundTimerRef.current = null;
        const targetSec = loopBounds.startMs / 1000;
        try {
          audio.currentTime = targetSec;
          // Wait briefly for browser seek to commit so tick/timeupdate never reads stale endMs
          if (audio.currentTime * 1000 >= loopBounds.endMs - 100) {
            await new Promise<void>((resolve) => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                audio.removeEventListener('seeked', finish);
                resolve();
              };
              audio.addEventListener('seeked', finish, { once: true });
              window.setTimeout(finish, 220);
            });
          }
          audio.playbackRate = playbackRate;
          await audio.play();
          setIsLoopPlaying(true);
        } catch {
          setIsLoopPlaying(false);
        } finally {
          isTransitioningRef.current = false;
        }
      }, 320);
    } else {
      try {
        audio.currentTime = loopBounds.startMs / 1000;
      } catch {
        // ignore
      }
      setIsLoopPlaying(false);
      setActiveVerseKey(null);
      setActiveWordPos(null);
      setLoopDoneBanner(true);
      onRecordPractice(Math.max(1, safeEndAyah - safeStartAyah + 1));
      isTransitioningRef.current = false;
    }
  }, [loopBounds, playbackRate, onRecordPractice, safeEndAyah, safeStartAyah]);

  const checkLoopPlaybackPosition = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !loopBounds || !audioData || isTransitioningRef.current || audio.paused) {
      return;
    }

    const ms = audio.currentTime * 1000;
    if (ms >= loopBounds.endMs) {
      handleRangeRoundBoundary();
      return;
    }

    const activeTs = audioData.timestamps.find(
      (ts) => ms >= ts.timestampFrom && ms <= ts.timestampTo
    );
    if (activeTs) {
      setActiveVerseKey(activeTs.verseKey);
      const seg = activeTs.segments.find(
        (s) => ms >= s.startMs && ms <= s.endMs
      );
      setActiveWordPos(seg ? seg.wordPosition : null);
    } else {
      setActiveWordPos(null);
    }
  }, [loopBounds, audioData, handleRangeRoundBoundary]);

  // High-precision loop monitor (60fps RAF + mobile-safe interval backup)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isLoopPlaying || !audioData || !loopBounds) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = () => {
      checkLoopPlaybackPosition();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    const backupTimer = window.setInterval(checkLoopPlaybackPosition, 150);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.clearInterval(backupTimer);
    };
  }, [isLoopPlaying, audioData, loopBounds, checkLoopPlaybackPosition]);

  const startOrToggleLoop = async () => {
    const audio = audioRef.current;
    if (!audio || !audioSrc || !loopBounds) return;

    if (isLoopPlaying) {
      audio.pause();
      if (roundTimerRef.current) window.clearTimeout(roundTimerRef.current);
      isTransitioningRef.current = false;
      setIsLoopPlaying(false);
      return;
    }

    setLoopDoneBanner(false);
    isTransitioningRef.current = false;

    // Seek cleanly to start if not already inside the selected range
    const currentMs = audio.currentTime * 1000;
    if (currentMs < loopBounds.startMs || currentMs >= loopBounds.endMs - 80) {
      audio.currentTime = loopBounds.startMs / 1000;
    }
    if (loopDoneBanner || currentRound > repeatCount) {
      setCurrentRound(1);
      currentRoundRef.current = 1;
      audio.currentTime = loopBounds.startMs / 1000;
    }

    audio.playbackRate = playbackRate;
    try {
      await audio.play();
      setIsLoopPlaying(true);
    } catch {
      setIsLoopPlaying(false);
    }
  };

  const resetLoop = () => {
    if (roundTimerRef.current) window.clearTimeout(roundTimerRef.current);
    isTransitioningRef.current = false;
    if (audioRef.current && loopBounds) {
      audioRef.current.pause();
      audioRef.current.currentTime = loopBounds.startMs / 1000;
    }
    setIsLoopPlaying(false);
    setCurrentRound(1);
    setActiveVerseKey(null);
    setActiveWordPos(null);
    setLoopDoneBanner(false);
  };

  const playSingleWord = (word: QuranWord, verseKey: string) => {
    setInspectedWord({ verseKey, word });
    if (word.charTypeName === 'end') return;
    const resolvedAudioUrl = resolveCanonicalWordAudioUrl(
      verseKey,
      word.position,
      word.audioUrl
    );
    if (!resolvedAudioUrl) return;
    if (!wordAudioRef.current) wordAudioRef.current = new Audio();
    wordAudioRef.current.src = resolvedAudioUrl;
    wordAudioRef.current.play().catch(() => {});
  };

  // Mark or Unmark ranges of Ayahs in memorizedByChapter
  const markAyahRange = useCallback(
    (chapterId: number, fromV: number, toV: number, memorize: boolean) => {
      const total = SURAH_VERSE_COUNTS[chapterId - 1] ?? 1;
      const s = Math.max(1, Math.min(total, fromV));
      const e = Math.max(s, Math.min(total, toV));

      onChangeHifzState((prev) => {
        const existing = new Set<number>(prev.memorizedByChapter[chapterId] || []);
        for (let v = s; v <= e; v++) {
          if (memorize) existing.add(v);
          else existing.delete(v);
        }
        const sorted = Array.from(existing).sort((a, b) => a - b);
        const nextMap = { ...prev.memorizedByChapter };
        if (sorted.length === 0) {
          delete nextMap[chapterId];
        } else {
          nextMap[chapterId] = sorted;
        }
        return {
          ...prev,
          memorizedByChapter: nextMap,
        };
      });
      if (memorize) onRecordPractice(Math.max(1, e - s + 1));
    },
    [onChangeHifzState, onRecordPractice]
  );

  const saveHifzScoreRecord = useCallback(
    (res: RecitationEvaluation) => {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;
      onChangeHifzState((prev) => ({
        ...prev,
        recentScores: [
          {
            id: `${Date.now()}`,
            verseKey: `${selectedChapterId}:${safeStartAyah}-${safeEndAyah}`,
            chapterId: selectedChapterId,
            startVerse: safeStartAyah,
            endVerse: safeEndAyah,
            scoreOutOf10: res.scoreOutOf10,
            accuracyPercent: res.accuracyPercent,
            stage: res.stage,
            memorizationScore: res.memorizationScore,
            tajweedBonus: res.tajweedBonus,
            date: today,
            timestamp: Date.now(),
          },
          ...prev.recentScores.slice(0, 14),
        ],
      }));
      onRecordPractice(Math.max(1, safeEndAyah - safeStartAyah + 1));
    },
    [selectedChapterId, safeStartAyah, safeEndAyah, onChangeHifzState, onRecordPractice]
  );

  const countRangeTajweedRules = useCallback(() => {
    let count = 0;
    for (const v of selectedRangeVerses) {
      for (const w of v.words) {
        if (w.charTypeName !== 'end' && w.primaryTajweedRule) count += 1;
      }
    }
    return count;
  }, [selectedRangeVerses]);

  const stopLocalMediaRecorder = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const mr = mediaRecorderRef.current;
      const stream = mediaStreamRef.current;
      mediaRecorderRef.current = null;
      mediaStreamRef.current = null;

      const releaseTracks = () => {
        if (stream) {
          stream.getTracks().forEach((tr) => {
            try {
              tr.stop();
            } catch {
              // ignore
            }
          });
        }
      };

      if (!mr || mr.state === 'inactive') {
        releaseTracks();
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        resolve(chunks.length > 0 ? new Blob(chunks, { type: mr?.mimeType || 'audio/webm' }) : null);
        return;
      }

      mr.onstop = () => {
        releaseTracks();
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        resolve(chunks.length > 0 ? new Blob(chunks, { type: mr.mimeType || 'audio/webm' }) : null);
      };

      try {
        mr.stop();
      } catch {
        releaseTracks();
        recordedChunksRef.current = [];
        resolve(null);
      }
    });
  }, []);

  const evaluateTranscriptNow = useCallback(
    async (
      spoken: string,
      opts?: {
        recitedDurationMs?: number;
        audioBlob?: Blob | null;
      }
    ) => {
      const expectedWords = selectedRangeVerses.flatMap((v) =>
        v.words
          .filter((w) => w.charTypeName !== 'end')
          .map((w) => w.textUthmani)
      );
      const referenceDurationMs = loopBounds ? loopBounds.endMs - loopBounds.startMs : undefined;
      const tajweedRuleCount = countRangeTajweedRules();

      const res = evaluateRecitation(expectedWords, spoken, {
        stage: scoringStage,
        recitedDurationMs: opts?.recitedDurationMs,
        referenceDurationMs,
        tajweedRuleCount,
      });
      setEvaluation(res);

      if (expectedWords.length > 0 && spoken.trim().length > 0 && !res.invalidScriptWarning) {
        saveHifzScoreRecord(res);
      }

      // Optional Gemini AI Tajweed + audio confirmation for Medium/Pro when online & audio recorded
      if (
        opts?.audioBlob &&
        opts.audioBlob.size > 1500 &&
        opts.audioBlob.size <= 6 * 1024 * 1024 &&
        navigator.onLine !== false &&
        scoringStage !== 'easy'
      ) {
        setAuditingTajweed(true);
        try {
          const base64 = await blobToBase64(opts.audioBlob);
          const resp = await fetch('/api/hifz-tajweed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: opts.audioBlob.type || 'audio/webm',
              expectedArabic: expectedWords.join(' '),
              stage: scoringStage,
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as {
              available?: boolean;
              tajweedBonus?: number;
              transcriptArabic?: string;
              notesBn?: string;
              notesEn?: string;
            };
            if (data.available) {
              const bestTranscript =
                spoken.trim().length > 0 && !res.invalidScriptWarning
                  ? spoken
                  : data.transcriptArabic || '';
              if (bestTranscript) {
                const upgraded = evaluateRecitation(expectedWords, bestTranscript, {
                  stage: scoringStage,
                  recitedDurationMs: opts.recitedDurationMs,
                  referenceDurationMs,
                  tajweedRuleCount,
                  aiTajweedOverride: {
                    tajweedBonus: data.tajweedBonus ?? res.tajweedBonus,
                    notesBn: data.notesBn,
                    notesEn: data.notesEn,
                  },
                });
                setEvaluation(upgraded);
                if (!spoken.trim() || res.invalidScriptWarning) {
                  setTranscript(bestTranscript);
                  saveHifzScoreRecord(upgraded);
                }
              }
            }
          }
        } catch {
          // Gracefully keep local evaluation on static hosting / offline
        } finally {
          setAuditingTajweed(false);
        }
      }
    },
    [
      selectedRangeVerses,
      loopBounds,
      countRangeTajweedRules,
      scoringStage,
      saveHifzScoreRecord,
    ]
  );

  const recordOfflineSelfGrade = useCallback(
    (level: 'full' | 'good' | 'practice') => {
      const expectedWords = selectedRangeVerses.flatMap((v) =>
        v.words.filter((w) => w.charTypeName !== 'end').map((w) => w.textUthmani)
      );
      if (expectedWords.length === 0) return;

      const map: Record<
        'full' | 'good' | 'practice',
        { mem: number; bonus: number; acc: number; bn: string; en: string }
      > = {
        full: {
          mem: 8,
          bonus: 2,
          acc: 100,
          bn: 'অফলাইন আত্ম-যাচাই: পূর্ণ মুখস্থ ও সঠিক তাজউইদ (১০/১০)!',
          en: 'Offline Self-Check: Complete recall & Tajweed (10/10)!',
        },
        good: {
          mem: 7,
          bonus: scoringStage === 'easy' ? 2 : 1,
          acc: 88,
          bn: 'অফলাইন আত্ম-যাচাই: উত্তম তেলাওয়াত — সামান্য পুনরাবৃত্তি করুন।',
          en: 'Offline Self-Check: Good recitation — review minor slips.',
        },
        practice: {
          mem: 5,
          bonus: scoringStage === 'pro' ? 0 : 1,
          acc: 65,
          bn: 'অফলাইন আত্ম-যাচাই: আরও কয়েকবার রিপিট শুনে পাকা করুন।',
          en: 'Offline Self-Check: Replay the loop a few more times to solidify.',
        },
      };

      const pick = map[level];
      const total = Math.min(10, pick.mem + pick.bonus);
      const res: RecitationEvaluation = {
        scoreOutOf10: total,
        memorizationScore: pick.mem,
        tajweedBonus: pick.bonus,
        stage: scoringStage,
        accuracyPercent: pick.acc,
        matchedCount: Math.round((pick.acc / 100) * expectedWords.length),
        totalExpected: expectedWords.length,
        words: expectedWords.map((w) => ({ expected: w, matched: pick.acc >= 85 })),
        feedbackBn: pick.bn,
        feedbackEn: pick.en,
        tajweedFeedbackBn:
          scoringStage === 'easy'
            ? 'সহজ ধাপ (অফলাইন): মুখস্থ অনুযায়ী বোনাস যুক্ত।'
            : scoringStage === 'pro'
            ? 'প্রো ধাপ (অফলাইন): ক্বারীর সাথে আপনার রেকর্ডিং মিলিয়ে যাচাই করুন।'
            : 'মাঝারি ধাপ (অফলাইন): রেকর্ডিং শুনে মদ্দ ও গুন্নাহ মিলিয়ে নিন।',
        tajweedFeedbackEn:
          scoringStage === 'easy'
            ? 'Easy stage (Offline): Bonus granted on recall.'
            : 'Offline Self-Check: Compare your playback closely against Qari.',
      };
      setEvaluation(res);
      saveHifzScoreRecord(res);
    },
    [selectedRangeVerses, scoringStage, saveHifzScoreRecord]
  );

  const cleanupSpeechRecognition = useCallback(() => {
    wantsListeningRef.current = false;
    speechSessionIdRef.current += 1;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    void stopLocalMediaRecorder();
    setIsListening(false);
  }, [stopLocalMediaRecorder]);

  useEffect(() => {
    return () => {
      cleanupSpeechRecognition();
    };
  }, [cleanupSpeechRecognition]);

  useEffect(() => {
    if (subTab !== 'recite' && wantsListeningRef.current) {
      cleanupSpeechRecognition();
    }
  }, [subTab, cleanupSpeechRecognition]);

  const startLocalAudioCapture = async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      if (typeof MediaRecorder !== 'undefined') {
        recordedChunksRef.current = [];
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
        };
        mr.start(500);
        mediaRecorderRef.current = mr;
      }
    } catch {
      // Mic stream optional when STT already active or denied
    }
  };

  const startSpeechTest = async () => {
    cleanupSpeechRecognition();
    setSpeechError(null);
    setEvaluation(null);
    if (offlineRecordedUrl) {
      URL.revokeObjectURL(offlineRecordedUrl);
      setOfflineRecordedUrl(null);
    }
    committedTranscriptRef.current = '';
    sessionTextRef.current = '';
    setTranscript('');
    speechStartTimeRef.current = Date.now();

    const onlineNow = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    setIsOnline(onlineNow);

    // Offline-safe mode: skip browser SpeechRecognition completely & record locally instead
    if (!onlineNow) {
      wantsListeningRef.current = true;
      setIsListening(true);
      await startLocalAudioCapture();
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      // Even without browser SpeechRecognition, record audio locally so AI/playback still works
      wantsListeningRef.current = true;
      setIsListening(true);
      await startLocalAudioCapture();
      setSpeechError(
        lang === 'bn'
          ? 'লাইভ অটো-টেক্সট এই ব্রাউজারে সীমিত; অডিও রেকর্ড হচ্ছে — থামার পর AI/ম্যানুয়াল টেক্সটে মূল্যায়ন করতে পারবেন।'
          : 'Live SpeechRecognition unavailable here; recording audio for playback / Arabic text check.'
      );
      return;
    }

    const sessionId = ++speechSessionIdRef.current;
    wantsListeningRef.current = true;
    setIsListening(true);
    void startLocalAudioCapture();

    const isAndroid =
      typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

    const launchRecognizer = () => {
      if (!wantsListeningRef.current || speechSessionIdRef.current !== sessionId) {
        return;
      }

      const rec = new SR();
      rec.lang = 'ar-SA';
      rec.continuous = !isAndroid;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onresult = (ev: SpeechRecognitionResultEvent) => {
        if (!wantsListeningRef.current || speechSessionIdRef.current !== sessionId) {
          return;
        }
        let sessionFinal = '';
        let sessionInterim = '';
        for (let i = 0; i < ev.results.length; i++) {
          const resultItem = ev.results[i];
          const chunk = (resultItem?.[0]?.transcript || '').trim();
          if (!chunk) continue;
          if (resultItem.isFinal) {
            sessionFinal = mergeTranscriptSegments(sessionFinal, chunk, true);
          } else {
            sessionInterim = mergeTranscriptSegments(sessionInterim, chunk, true);
          }
        }
        const combinedSession = mergeTranscriptSegments(
          sessionFinal,
          sessionInterim,
          true
        );
        sessionTextRef.current = combinedSession;
        const mergedFull = mergeTranscriptSegments(
          committedTranscriptRef.current,
          combinedSession,
          true
        );
        setTranscript(mergedFull);
      };

      rec.onerror = (ev) => {
        if (speechSessionIdRef.current !== sessionId) return;
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          wantsListeningRef.current = false;
          setSpeechError(
            lang === 'bn'
              ? 'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন অনুমতি দিন অথবা নিচে টেক্সট লিখে মূল্যায়ন করুন।'
              : 'Microphone permission denied. Allow mic access or type below.'
          );
          setIsListening(false);
          return;
        }
        if (ev.error === 'network') {
          setIsOnline(false);
          // Gracefully stay recording locally instead of throwing away user's offline recitation
          setSpeechError(
            lang === 'bn'
              ? 'অফলাইন বা দুর্বল নেটওয়ার্ক — লোকাল অডিও রেকর্ড চলছে; থামার পর নিজের তেলাওয়াত শুনে নম্বর দিন।'
              : 'Network unavailable — recording locally so you can self-check on Stop.'
          );
        }
      };

      rec.onend = () => {
        if (speechSessionIdRef.current !== sessionId) return;
        if (sessionTextRef.current) {
          committedTranscriptRef.current = mergeTranscriptSegments(
            committedTranscriptRef.current,
            sessionTextRef.current,
            true
          );
          sessionTextRef.current = '';
          setTranscript(committedTranscriptRef.current);
        }

        if (wantsListeningRef.current && navigator.onLine !== false) {
          restartTimerRef.current = window.setTimeout(
            launchRecognizer,
            isAndroid ? 160 : 120
          );
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        if (wantsListeningRef.current) {
          restartTimerRef.current = window.setTimeout(launchRecognizer, 300);
        }
      }
    };

    launchRecognizer();
  };

  const stopSpeechTestAndScore = async () => {
    wantsListeningRef.current = false;
    speechSessionIdRef.current += 1;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const elapsedMs = speechStartTimeRef.current
      ? Math.max(0, Date.now() - speechStartTimeRef.current)
      : 0;
    const fullText = mergeTranscriptSegments(
      committedTranscriptRef.current,
      sessionTextRef.current,
      true
    );
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setIsListening(false);

    const audioBlob = await stopLocalMediaRecorder();
    if (audioBlob && audioBlob.size > 0) {
      const nextUrl = URL.createObjectURL(audioBlob);
      setOfflineRecordedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    }

    committedTranscriptRef.current = fullText;
    sessionTextRef.current = '';
    setTranscript(fullText);

    if (fullText || audioBlob) {
      await evaluateTranscriptNow(fullText, {
        recitedDurationMs: elapsedMs,
        audioBlob,
      });
    }
  };

  // Comprehensive Hifz Progress Calculation (6,236 Ayahs / 114 Surahs / 30 Juz)
  const progressStats = useMemo(() => {
    let totalMemorized = 0;
    let completedSurahs = 0;

    const perChapter = SURAH_VERSE_COUNTS.map((totalVerses, idx) => {
      const chId = idx + 1;
      const arr = (hifzState.memorizedByChapter[chId] || []).filter(
        (v) => v >= 1 && v <= totalVerses
      );
      const uniqueCount = new Set(arr).size;
      totalMemorized += uniqueCount;
      if (uniqueCount >= totalVerses) completedSurahs++;
      return {
        chapterId: chId,
        memorizedCount: uniqueCount,
        totalVerses,
        percent: Math.round((uniqueCount / totalVerses) * 100),
      };
    });

    const perJuz = JUZ_BOUNDARIES.map((j) => {
      let juzTotal = 0;
      let juzMemorized = 0;
      for (let ch = j.startChapter; ch <= j.endChapter; ch++) {
        const maxV = SURAH_VERSE_COUNTS[ch - 1] ?? 1;
        const fromV = ch === j.startChapter ? j.startVerse : 1;
        const toV = ch === j.endChapter ? j.endVerse : maxV;
        juzTotal += toV - fromV + 1;

        const memArr = hifzState.memorizedByChapter[ch] || [];
        for (const v of memArr) {
          if (v >= fromV && v <= toV) juzMemorized++;
        }
      }
      const pct = juzTotal > 0 ? Math.round((juzMemorized / juzTotal) * 100) : 0;
      return {
        ...j,
        totalAyahs: juzTotal,
        memorizedAyahs: juzMemorized,
        percent: pct,
      };
    });

    const completedJuz = perJuz.filter((j) => j.memorizedAyahs >= j.totalAyahs).length;
    const overallPercent = Number(((totalMemorized / TOTAL_QURAN_AYAHS) * 100).toFixed(2));

    return {
      totalMemorized,
      completedSurahs,
      completedJuz,
      overallPercent,
      perChapter,
      perJuz,
    };
  }, [hifzState.memorizedByChapter]);

  const filteredReportChapters = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return progressStats.perChapter.filter((item) => {
      if (reportFilter === 'completed' && item.memorizedCount < item.totalVerses) {
        return false;
      }
      if (
        reportFilter === 'started' &&
        (item.memorizedCount === 0 || item.memorizedCount >= item.totalVerses)
      ) {
        return false;
      }
      if (!q) return true;
      const ch = chapters.find((c) => c.id === item.chapterId);
      const nameBn = SURAH_NAMES_BN[item.chapterId] || '';
      return (
        String(item.chapterId) === q ||
        nameBn.toLowerCase().includes(q) ||
        (ch?.translatedNameBn || '').toLowerCase().includes(q) ||
        (ch?.nameSimple || '').toLowerCase().includes(q)
      );
    });
  }, [progressStats.perChapter, reportFilter, reportSearch, chapters]);

  const last7Days = useMemo(() => getLast7DayStamps(), []);
  const activeDateSet = useMemo(
    () => new Set(hifzState.activityDates || []),
    [hifzState.activityDates]
  );

  const todayStamp = useMemo(
    () => getLocalDateStamp(new Date(), timezone),
    [timezone]
  );
  const dailyGoal = hifzState.dailyAyahGoal ?? 10;
  const todayPracticedCount = hifzState.dailyPracticeLog?.[todayStamp] ?? 0;
  const dailyGoalPercent = Math.min(
    100,
    Math.round((todayPracticedCount / Math.max(1, dailyGoal)) * 100)
  );

  const needsReviewItems = useMemo(() => {
    const latestByRange = new Map<string, (typeof hifzState.recentScores)[number]>();
    for (const sc of hifzState.recentScores) {
      const key = `${sc.chapterId}:${sc.startVerse}-${sc.endVerse}`;
      if (!latestByRange.has(key)) {
        latestByRange.set(key, sc);
      }
    }
    return Array.from(latestByRange.values()).filter((sc) => sc.scoreOutOf10 < 8);
  }, [hifzState.recentScores]);

  const jumpToReviewRange = (
    chapterId: number,
    fromVerse: number,
    toVerse: number,
    targetTab: HifzSubTab
  ) => {
    const total = SURAH_VERSE_COUNTS[chapterId - 1] ?? 7;
    const s = Math.max(1, Math.min(total, fromVerse));
    const e = Math.max(s, Math.min(total, toVerse));
    setSelectedChapterId(chapterId);
    setStartAyah(s);
    setEndAyah(e);
    setIsLoopPlaying(false);
    setCurrentRound(1);
    setEvaluation(null);
    setSubTab(targetTab);
  };

  const subTabs: Array<{
    id: HifzSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'loop', label: th.tabs.loop, icon: Repeat },
    { id: 'recite', label: th.tabs.recite, icon: Mic },
    { id: 'report', label: th.tabs.report, icon: Award },
  ];

  const handleToggleAudioOffline = async () => {
    if (!audioData?.audioUrl || savingAudio) return;
    setSavingAudio(true);
    const ok = await saveSurahAudioOffline(audioData.audioUrl);
    setIsAudioSaved(ok);
    if (ok) {
      const blob = await getAudioOfflineBlobUrl(audioData.audioUrl);
      setAudioSrc(blob);
    }
    setSavingAudio(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-12 space-y-6">
      <audio
        ref={audioRef}
        src={audioSrc || undefined}
        onTimeUpdate={checkLoopPlaybackPosition}
        onEnded={handleRangeRoundBoundary}
      />

      {/* Hifzul Quran Hero + Duolingo-style Streak & Daily Reminder Card */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-950 via-[#07261C] to-emerald-900 text-white p-5 sm:p-7 border border-amber-400/20 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
              <Sparkles className="w-4 h-4" />
              <span>{lang === 'bn' ? 'ভার্টেক্স ইঞ্জিনিয়ারিং · হিফজ সংস্করণ' : 'Vartex Engineering · Hifz Edition'}</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-bold text-white text-balance">
              {th.title}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl leading-relaxed">
              {th.subtitle}
            </p>
          </div>

          {/* Streak & Total Memorized KPIs */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm px-3.5 py-3 border border-white/10">
              <div className="flex items-center gap-1.5 text-amber-300 text-xs font-semibold">
                <Flame className="w-4 h-4 shrink-0" />
                <span>{th.streakLabel}</span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
                {toLocalizedDigits(hifzState.streakCount, lang)}
              </p>
              <p className="text-[11px] text-emerald-100/80">{th.streakDays}</p>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm px-3.5 py-3 border border-white/10">
              <div className="flex items-center gap-1.5 text-emerald-200 text-xs font-semibold">
                <Target className="w-4 h-4 shrink-0" />
                <span>{th.longestStreak}</span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
                {toLocalizedDigits(hifzState.longestStreak, lang)}
              </p>
              <p className="text-[11px] text-emerald-100/80">
                {lang === 'bn' ? 'দিন' : 'days'}
              </p>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur-sm px-3.5 py-3 border border-white/10">
              <div className="flex items-center gap-1.5 text-amber-200 text-xs font-semibold">
                <Award className="w-4 h-4 shrink-0" />
                <span>{th.memorizedPercent}</span>
              </div>
              <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1">
                {toLocalizedDigits(progressStats.overallPercent, lang)}%
              </p>
              <p className="text-[11px] text-emerald-100/80 tabular-nums">
                {toLocalizedDigits(progressStats.totalMemorized, lang)} / {toLocalizedDigits(TOTAL_QURAN_AYAHS, lang)}
              </p>
            </div>
          </div>
        </div>

        {/* 7-Day Duolingo-style Streak Strip + Daily Hifz Reminder Controls */}
        <div className="pt-4 border-t border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-emerald-100/90 mr-1">
              {lang === 'bn' ? 'সাপ্তাহিক অনুশীলন:' : 'Last 7 Days:'}
            </span>
            {last7Days.map((stamp) => {
              const done = activeDateSet.has(stamp);
              const dayNum = Number(stamp.split('-')[2]);
              return (
                <div
                  key={stamp}
                  title={stamp}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums border transition-colors ${
                    done
                      ? 'bg-amber-400 border-amber-300 text-emerald-950'
                      : 'bg-white/10 border-white/15 text-emerald-100/70'
                  }`}
                >
                  {done ? <Check className="w-4 h-4 stroke-[2.5]" /> : toLocalizedDigits(dayNum, lang)}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                if (hifzState.reminderEnabled) {
                  onChangeHifzState((prev) => ({ ...prev, reminderEnabled: false }));
                } else {
                  const ok = await onEnableNotifications();
                  if (ok) {
                    onChangeHifzState((prev) => ({ ...prev, reminderEnabled: true }));
                    setReminderStatusMsg(
                      lang === 'bn'
                        ? 'দৈনিক হিফজ রিমাইন্ডার চালু হয়েছে!'
                        : 'Daily Hifz reminder enabled!'
                    );
                  } else {
                    setReminderStatusMsg(
                      lang === 'bn'
                        ? 'ব্রাউজার থেকে নোটিফিকেশনের অনুমতি চালু করুন।'
                        : 'Allow notification permission in browser settings.'
                    );
                  }
                  window.setTimeout(() => setReminderStatusMsg(null), 4000);
                }
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                hifzState.reminderEnabled
                  ? 'bg-amber-400 text-emerald-950'
                  : 'bg-white/15 hover:bg-white/20 text-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {hifzState.reminderEnabled
                  ? lang === 'bn'
                    ? 'দৈনিক রিমাইন্ডার চালু'
                    : 'Daily Reminder ON'
                  : lang === 'bn'
                  ? 'দৈনিক হিফজ রিমাইন্ডার চালু করুন'
                  : 'Enable Daily Hifz Reminder'}
              </span>
            </button>

            <input
              type="time"
              aria-label={lang === 'bn' ? 'রিমাইন্ডার সময়' : 'Reminder time'}
              value={`${String(hifzState.reminderHour).padStart(2, '0')}:${String(
                hifzState.reminderMinute
              ).padStart(2, '0')}`}
              onChange={(e) => {
                const [hh, mm] = e.target.value.split(':').map(Number);
                if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
                  onChangeHifzState((prev) => ({
                    ...prev,
                    reminderHour: hh,
                    reminderMinute: mm,
                  }));
                }
              }}
              className="min-h-[40px] px-2.5 rounded-xl bg-white/15 border border-white/20 text-xs text-white tabular-nums"
            />

            <button
              type="button"
              onClick={async () => {
                let perm = getNotificationPermission();
                if (perm !== 'granted') {
                  await onEnableNotifications();
                  perm = getNotificationPermission();
                }
                if (perm === 'granted') {
                  const res = await sendHifzReminderNotification(
                    hifzState.streakCount,
                    lang
                  );
                  setReminderStatusMsg(
                    res.sent
                      ? lang === 'bn'
                        ? 'হিফজ রিমাইন্ডার পাঠানো হয়েছে!'
                        : 'Hifz reminder sent!'
                      : lang === 'bn'
                      ? 'নোটিফিকেশন পাঠানো যায়নি।'
                      : 'Failed to send notification.'
                  );
                } else {
                  setReminderStatusMsg(
                    lang === 'bn'
                      ? 'নোটিফিকেশন অনুমতি ব্লক করা আছে।'
                      : 'Notification permission is blocked.'
                  );
                }
                window.setTimeout(() => setReminderStatusMsg(null), 4000);
              }}
              className="min-h-[40px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'টেস্ট রিমাইন্ডার' : 'Test Reminder'}</span>
            </button>
          </div>
        </div>

        {reminderStatusMsg && (
          <p className="text-xs font-medium text-amber-200">{reminderStatusMsg}</p>
        )}

        {/* Daily Ayah Goal Tracker */}
        <div className="pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-emerald-100">
                {lang === 'bn' ? 'আজকের হিফজ লক্ষ্য' : "Today's Ayah Goal"}
              </span>
              <span className="tabular-nums text-amber-300">
                {toLocalizedDigits(todayPracticedCount, lang)} / {toLocalizedDigits(dailyGoal, lang)}{' '}
                {lang === 'bn' ? 'আয়াত' : 'Ayahs'} ({toLocalizedDigits(dailyGoalPercent, lang)}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${dailyGoalPercent}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-emerald-100/80 mr-1">
              {lang === 'bn' ? 'দৈনিক লক্ষ্য:' : 'Goal:'}
            </span>
            {[5, 10, 20, 30].map((goalVal) => (
              <button
                key={goalVal}
                type="button"
                onClick={() =>
                  onChangeHifzState((prev) => ({ ...prev, dailyAyahGoal: goalVal }))
                }
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                  dailyGoal === goalVal
                    ? 'bg-amber-400 text-emerald-950'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                {toLocalizedDigits(goalVal, lang)}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Weak Range / Needs Review Queue (< 8/10) */}
      {needsReviewItems.length > 0 && (
        <section className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/25 border border-amber-500/35 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                {lang === 'bn'
                  ? 'পুনঃরিভিশন প্রয়োজন (< ৮/১০ নম্বর)'
                  : 'Needs Review (< 8/10 Score)'}
              </h2>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/75 mt-0.5">
                {lang === 'bn'
                  ? 'এই অংশগুলোতে কম নম্বর এসেছে — রিপিট শুনে বা পুনরায় পরীক্ষা দিয়ে পাকা করে নিন।'
                  : 'Practice these ranges again to boost your recitation score to 8/10 or higher.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {needsReviewItems.slice(0, 6).map((item) => (
              <div
                key={`${item.chapterId}:${item.startVerse}-${item.endVerse}`}
                className="p-3 rounded-xl bg-white dark:bg-[#0E1D18] border border-amber-500/25 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {SURAH_NAMES_BN[item.chapterId] || `Surah ${item.chapterId}`} ({toLocalizedDigits(item.startVerse, lang)}–
                    {toLocalizedDigits(item.endVerse, lang)})
                  </p>
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                    {lang === 'bn' ? 'সর্বশেষ নম্বর' : 'Latest'}: {toLocalizedDigits(item.scoreOutOf10, lang)}/{toLocalizedDigits(10, lang)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      jumpToReviewRange(item.chapterId, item.startVerse, item.endVerse, 'loop')
                    }
                    className="min-h-[36px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {lang === 'bn' ? 'রিপিট' : 'Loop'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      jumpToReviewRange(item.chapterId, item.startVerse, item.endVerse, 'recite')
                    }
                    className="min-h-[36px] px-2.5 rounded-lg border border-emerald-700/30 text-emerald-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                  >
                    {lang === 'bn' ? 'পরীক্ষা' : 'Test'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sticky Sub-Navigation & Active Repeat Action Strip */}
      <div className="sticky top-14 z-20 -mx-1 px-3 py-2.5 rounded-2xl bg-white/95 dark:bg-[#0E1D18]/95 backdrop-blur-md border border-emerald-950/10 dark:border-emerald-200/15 shadow-md space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {subTabs.map((item) => {
              const Icon = item.icon;
              const active = subTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-200 hover:border-emerald-600/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {subTab === 'loop' && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 text-xs font-bold tabular-nums text-emerald-900 dark:text-amber-300">
              {lang === 'bn' ? 'রাউন্ড' : 'Round'}:{' '}
              {toLocalizedDigits(currentRound, lang)} / {toLocalizedDigits(repeatCount, lang)}
            </div>
          )}
        </div>

        {subTab === 'loop' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={startOrToggleLoop}
                disabled={!audioSrc || !loopBounds || loadingChapter}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isLoopPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {isLoopPlaying
                    ? lang === 'bn'
                      ? 'বিরতি'
                      : 'Pause Loop'
                    : lang === 'bn'
                    ? `${toLocalizedDigits(repeatCount, lang)} বার রিপিট শুনুন`
                    : `Play ${repeatCount}× Loop`}
                </span>
              </button>

              <button
                type="button"
                onClick={resetLoop}
                className="min-h-[38px] px-2.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-emerald-950/50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
              </button>

              <div
                role="group"
                aria-label={lang === 'bn' ? 'শব্দ লুকানোর মাত্রা' : 'Word hiding percentage'}
                className="inline-flex flex-wrap items-center rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#07110E] p-0.5"
              >
                {([0, 20, 50, 100] as const).map((pct) => {
                  const active = hidePercent === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setHidePercent(pct);
                        setRevealedWordKeys(new Set());
                      }}
                      className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-amber-500 text-emerald-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300'
                      }`}
                    >
                      {pct === 0
                        ? lang === 'bn'
                          ? 'সব দেখান'
                          : 'Show'
                        : pct === 100
                        ? lang === 'bn'
                          ? '১০০% লুকান'
                          : '100% Hide'
                        : `${toLocalizedDigits(pct, lang)}%`}
                    </button>
                  );
                })}
              </div>

              {hidePercent > 0 && (
                <button
                  type="button"
                  onClick={() => setHintFirstLetter((v) => !v)}
                  className={`min-h-[38px] px-2.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                    hintFirstLetter
                      ? 'bg-emerald-50 dark:bg-emerald-900/40 border-emerald-600/40 text-emerald-900 dark:text-amber-200'
                      : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang === 'bn' ? 'প্রথম অক্ষর হিন্ট' : '1st Letter Hint'}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => markAyahRange(selectedChapterId, safeStartAyah, safeEndAyah, true)}
              className="min-h-[38px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মুখস্থ সেভ' : 'Mark Memorized'}</span>
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: EXACT AYAH RANGE LOOP MEMORIZER                                */}
      {/* ===================================================================== */}
      {subTab === 'loop' && (
        <div className="space-y-5">
          {/* Range & Repeat Controls */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Repeat className="w-4 h-4 text-emerald-700 dark:text-amber-300" />
                <span>
                  {lang === 'bn' ? 'রিপিট প্লেয়ার' : 'Repeat Player'}
                </span>
              </h2>
              <button
                type="button"
                onClick={handleToggleAudioOffline}
                disabled={!audioData?.audioUrl || savingAudio}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  isAudioSaved
                    ? 'bg-emerald-50 dark:bg-emerald-900/40 border-emerald-600/30 text-emerald-800 dark:text-emerald-200'
                    : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200'
                }`}
              >
                {isAudioSaved ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span>
                  {savingAudio
                    ? lang === 'bn'
                      ? 'সেভ হচ্ছে...'
                      : 'Saving...'
                    : isAudioSaved
                    ? lang === 'bn'
                      ? 'অডিও অফলাইন সেভড'
                      : 'Audio Cached Offline'
                    : lang === 'bn'
                    ? 'অডিও অফলাইনে সেভ'
                    : 'Save Audio Offline'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {/* Surah Selector */}
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'সূরা নির্বাচন করুন' : 'Select Surah'}
                </label>
                <select
                  value={selectedChapterId}
                  onChange={(e) => handleSelectSurah(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs sm:text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
                >
                  {Array.from({ length: 114 }, (_, i) => i + 1).map((id) => {
                    const ch = chapters.find((c) => c.id === id);
                    const label = ch
                      ? formatSurahDisplayName(ch, lang)
                      : SURAH_NAMES_BN[id] || `Surah ${id}`;
                    return (
                      <option key={id} value={id}>
                        {toLocalizedDigits(id, lang)}. {label}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Start Ayah */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'শুরুর আয়াত' : 'Start Ayah'}
                </label>
                <AyahNumberInput
                  ariaLabel={lang === 'bn' ? 'শুরুর আয়াত' : 'Start Ayah'}
                  min={1}
                  max={maxVersesForSurah}
                  value={safeStartAyah}
                  onCommit={(v) => {
                    setStartAyah(v);
                    if (v > endAyah) setEndAyah(v);
                    resetLoop();
                  }}
                />
              </div>

              {/* End Ayah */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'শেষ আয়াত' : 'End Ayah'}
                </label>
                <AyahNumberInput
                  ariaLabel={lang === 'bn' ? 'শেষ আয়াত' : 'End Ayah'}
                  min={safeStartAyah}
                  max={maxVersesForSurah}
                  value={safeEndAyah}
                  onCommit={(v) => {
                    setEndAyah(v);
                    resetLoop();
                  }}
                />
              </div>

              {/* Repeat Count (Free Numeric Input) */}
              <div>
                <label
                  htmlFor="hifz-repeat-count"
                  className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1"
                >
                  {lang === 'bn' ? 'কতবার রিপিট (ইচ্ছামতো সংখ্যা)' : 'Repeat Count (Custom)'}
                </label>
                <input
                  id="hifz-repeat-count"
                  type="text"
                  inputMode="numeric"
                  value={repeatInput}
                  placeholder={lang === 'bn' ? 'যেমন: ৫ বা ১৫' : 'e.g. 5 or 15'}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setRepeatInput(raw);
                    const bn = '০১২৩৪৫৬৭৮৯';
                    const ascii = raw
                      .replace(/[০-৯]/g, (c) => String(bn.indexOf(c)))
                      .replace(/[^\d]/g, '');
                    if (ascii.length > 0) {
                      const parsed = Math.max(1, Math.min(100, Number(ascii)));
                      setRepeatCount(parsed);
                      setCurrentRound(1);
                      setLoopDoneBanner(false);
                    }
                  }}
                  onBlur={() => {
                    setRepeatInput(String(repeatCount));
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-sm font-bold tabular-nums text-emerald-800 dark:text-amber-300 border border-emerald-950/10 dark:border-emerald-200/10"
                />
              </div>
            </div>

            {/* Reciter & Higher-Range Playback Speed (0.75x - 2x) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'ক্বারী নির্বাচন' : 'Reciter'}
                </label>
                <select
                  value={prefs.reciterId}
                  onChange={(e) =>
                    onChangePrefs({ ...prefs, reciterId: Number(e.target.value) })
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
                >
                  {RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {lang === 'bn' ? r.nameBn : r.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-7">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                  {lang === 'bn' ? 'তেলাওয়াতের গতি' : 'Playback Speed'}
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {[0.75, 1, 1.25, 1.5, 1.75, 2].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        setPlaybackRate(rate);
                        if (audioRef.current) audioRef.current.playbackRate = rate;
                      }}
                      className={`min-h-[40px] px-1.5 rounded-xl text-xs font-bold tabular-nums border cursor-pointer ${
                        playbackRate === rate
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Loop Actions Footer inside Settings Card */}
            <div className="pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {lang === 'bn'
                  ? `নির্বাচিত রেঞ্জ: সূরা ${toLocalizedDigits(selectedChapterId, lang)}, আয়াত ${toLocalizedDigits(
                      safeStartAyah,
                      lang
                    )}–${toLocalizedDigits(safeEndAyah, lang)}`
                  : `Selected Range: Surah ${selectedChapterId}, Ayah ${safeStartAyah}–${safeEndAyah}`}
              </span>
              <button
                type="button"
                onClick={() => markAyahRange(selectedChapterId, safeStartAyah, safeEndAyah, true)}
                className="min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'এই রেঞ্জ মুখস্থ সেভ করুন' : 'Mark Range Memorized'}</span>
              </button>
            </div>

            {hidePercent !== 100 && (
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
            )}

            {loopDoneBanner && (
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/40 border border-emerald-500/30 p-3 text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-2">
                <span>
                  {lang === 'bn'
                    ? `মাশাআল্লাহ! ${toLocalizedDigits(safeStartAyah, lang)}–${toLocalizedDigits(
                        safeEndAyah,
                        lang
                      )} নং আয়াত পুরো ${toLocalizedDigits(repeatCount, lang)} বার নির্ভুলভাবে সম্পন্ন হয়েছে ও আপনার স্ট্রিক আপডেট হয়েছে।`
                    : `MashaAllah! Completed Ayahs ${safeStartAyah}-${safeEndAyah} × ${repeatCount} rounds and updated your streak!`}
                </span>
                <button
                  type="button"
                  onClick={() => setSubTab('recite')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  {lang === 'bn' ? 'এখন পড়া দিন' : 'Test Recitation'}
                </button>
              </div>
            )}
          </section>

          {/* Selected Range Verses Display */}
          {loadingChapter ? (
            <div className="rounded-2xl bg-white dark:bg-[#0E1D18] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'আয়াত ও অডিও টাইমস্ট্যাম্প লোড হচ্ছে...' : 'Loading Ayahs and precision timestamps...'}
            </div>
          ) : loadError ? (
            <div className="rounded-2xl bg-white dark:bg-[#0E1D18] p-8 text-center text-sm text-red-600 dark:text-red-300">
              {lang === 'bn' ? 'আয়াত লোড করা যায়নি। ইন্টারনেট বা অফলাইন ক্যাশ দেখুন।' : 'Failed to load verses.'}
            </div>
          ) : (
            <div className="space-y-3">
              {selectedRangeVerses.map((v) => {
                const isActive = activeVerseKey === v.verseKey;
                const isMemorized = (hifzState.memorizedByChapter[selectedChapterId] || []).includes(
                  v.verseNumber
                );
                return (
                  <article
                    key={v.id}
                    className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                      isActive
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/70 border-emerald-600/60 dark:border-amber-400/60'
                        : 'bg-white dark:bg-[#0E1D18] border-emerald-950/10 dark:border-emerald-200/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-950/10 dark:border-emerald-100/10">
                      <div className="flex items-center gap-2 text-xs font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                        <span>{toLocalizedDigits(v.verseKey, lang)}</span>
                        {isMemorized && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 text-[11px]">
                            <Check className="w-3 h-3" />
                            <span>{lang === 'bn' ? 'মুখস্থ' : 'Memorized'}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            markAyahRange(
                              selectedChapterId,
                              v.verseNumber,
                              v.verseNumber,
                              !isMemorized
                            )
                          }
                          className="min-h-[36px] px-2.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                        >
                          {isMemorized
                            ? lang === 'bn'
                              ? 'মুখস্থ তালিকা থেকে সরান'
                              : 'Unmark'
                            : lang === 'bn'
                            ? 'মুখস্থ চিহ্নিত করুন'
                            : 'Mark Memorized'}
                        </button>
                      </div>
                    </div>

                    <>
                      {hidePercent > 0 && (
                        <p className="pt-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          {lang === 'bn'
                            ? `শব্দ লুকানো মোড (${toLocalizedDigits(hidePercent, lang)}%): মুখস্থ মেলানোর পর যেকোনো ঢাকা শব্দে ট্যাপ করে মিলিয়ে নিন।`
                            : `Cloze Recall Mode (${hidePercent}% hidden): Tap any blank box to peek and verify.`}
                        </p>
                      )}
                      {displayVisibility.showArabic && (
                        <div
                          dir="rtl"
                          className={`pt-3 pb-2 flex flex-wrap gap-x-2 gap-y-2 leading-[2.1] text-right ${
                            displayVisibility.arabicScript === 'indopak'
                              ? 'font-arabic-indopak'
                              : 'font-arabic'
                          } text-2xl sm:text-3xl`}
                        >
                          {(() => {
                            let contentIdx = 0;
                            return v.words.map((w) => {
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
                              const curContentIdx = contentIdx++;
                              const wordMaskKey = `${v.verseKey}:${w.position}`;
                              const masked =
                                shouldMaskWordAtPercent(v.verseNumber, curContentIdx, hidePercent) &&
                                !revealedWordKeys.has(wordMaskKey);
                              const isWordActive = isActive && activeWordPos === w.position;
                              const isWordTapped =
                                inspectedWord?.verseKey === v.verseKey &&
                                inspectedWord.word.position === w.position;

                              if (masked) {
                                return (
                                  <button
                                    key={w.id}
                                    type="button"
                                    onClick={() => {
                                      setRevealedWordKeys((prev) => {
                                        const next = new Set(prev);
                                        next.add(wordMaskKey);
                                        return next;
                                      });
                                    }}
                                    title={lang === 'bn' ? 'শব্দটি দেখতে ট্যাপ করুন' : 'Tap to reveal word'}
                                    className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-xl border border-dashed border-amber-500/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                                  >
                                    {hintFirstLetter
                                      ? getArabicFirstLetterHint(w, isIndoPak)
                                      : '···'}
                                  </button>
                                );
                              }

                              return (
                                <button
                                  key={w.id}
                                  type="button"
                                  onClick={() => playSingleWord(w, v.verseKey)}
                                  className={`inline-block rounded-lg px-1.5 py-0.5 cursor-pointer transition-colors ${
                                    isWordActive || isWordTapped
                                      ? 'bg-amber-300/80 dark:bg-amber-400/35 text-emerald-950 dark:text-amber-100 ring-1 ring-amber-500/50'
                                      : 'text-slate-950 dark:text-slate-50 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10'
                                  }`}
                                >
                                  {isIndoPak ? (
                                    displayVisibility.showTajweedColors &&
                                    w.tajweedSegments &&
                                    w.tajweedSegments.length > 0 ? (
                                      alignTajweedToIndoPak(
                                        w.tajweedSegments,
                                        w.textIndopak || w.textUthmani
                                      ).map((seg, sIdx) => (
                                        <span
                                          key={sIdx}
                                          className={
                                            seg.rule && !(isWordActive || isWordTapped)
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
                                          !(isWordActive || isWordTapped)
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
                                    w.tajweedSegments.map((seg, sIdx) => (
                                      <span
                                        key={sIdx}
                                        className={
                                          seg.rule && !(isWordActive || isWordTapped)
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
                            });
                          })()}
                        </div>
                      )}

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
                              className="mb-2.5 rounded-2xl bg-emerald-50/95 dark:bg-[#07110E] border border-emerald-600/30 dark:border-amber-400/35 p-3 space-y-2 shadow-sm"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    dir="rtl"
                                    className={`${
                                      displayVisibility.arabicScript === 'indopak'
                                        ? 'font-arabic-indopak'
                                        : 'font-arabic'
                                    } text-2xl text-emerald-950 dark:text-amber-200 leading-normal`}
                                  >
                                    {displayVisibility.arabicScript === 'indopak' ? (
                                      displayVisibility.showTajweedColors &&
                                      tw.tajweedSegments &&
                                      tw.tajweedSegments.length > 0 ? (
                                        alignTajweedToIndoPak(
                                          tw.tajweedSegments,
                                          tw.textIndopak || tw.textUthmani
                                        ).map((seg, sIdx) => (
                                          <span
                                            key={sIdx}
                                            className={
                                              seg.rule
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
                                      tw.tajweedSegments.map((seg, sIdx) => (
                                        <span
                                          key={sIdx}
                                          className={
                                            seg.rule
                                              ? TAJWEED_ARABIC_CLASS[seg.rule]
                                              : undefined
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
                                      className="min-h-[32px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                      <span>{lang === 'bn' ? 'শুনুন' : 'Listen'}</span>
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setInspectedWord(null)}
                                  className="min-h-[32px] min-w-[32px] rounded-lg bg-white/80 dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0"
                                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-emerald-950/10 dark:border-emerald-200/10">
                                <div>
                                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                                    {lang === 'bn' ? 'শব্দের উচ্চারণ' : 'Word Pronunciation'}
                                  </p>
                                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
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
                                      <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                                        ({enPron})
                                      </span>
                                    )}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                    {lang === 'bn' ? 'শব্দের অর্থ' : 'Word Meaning'}
                                  </p>
                                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {primaryMeaning ||
                                      (lang === 'bn'
                                        ? 'অনলাইনে সূরাটি একবার লোড করলে শব্দার্থ সংরক্ষিত হবে'
                                        : 'Open once online to load word meaning')}
                                  </p>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 border-t border-emerald-950/10 dark:border-emerald-200/10 text-xs">
                                <div className="rounded-xl bg-white/80 dark:bg-[#0E1D18]/90 border border-emerald-950/10 dark:border-emerald-200/10 p-2 space-y-0.5">
                                  <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                                    {lang === 'bn'
                                      ? 'নাহু (ব্যাকরণ ও অবস্থান)'
                                      : 'Nahw (Syntax & Case)'}
                                  </p>
                                  <p className="text-slate-800 dark:text-slate-100 font-semibold">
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
                                      {lang === 'bn' ? 'ভূমিকা:' : 'Role:'}
                                    </span>{' '}
                                    {lang === 'bn' ? grammar.nahwRoleBn : grammar.nahwRoleEn}
                                  </p>
                                </div>

                                <div className="rounded-xl bg-white/80 dark:bg-[#0E1D18]/90 border border-emerald-950/10 dark:border-emerald-200/10 p-2 space-y-0.5">
                                  <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                                    {lang === 'bn'
                                      ? 'সরফ (শব্দতত্ত্ব ও ধাতু)'
                                      : 'Sarf (Morphology & Root)'}
                                  </p>
                                  {(grammar.rootBn || grammar.rootEn) && (
                                    <p className="text-slate-800 dark:text-slate-100">
                                      <span className="font-semibold text-emerald-900 dark:text-amber-200">
                                        {lang === 'bn' ? 'মূল ধাতু:' : 'Root:'}
                                      </span>{' '}
                                      <span className="font-arabic text-base font-bold text-emerald-900 dark:text-amber-200 mx-1">
                                        {lang === 'bn' ? grammar.rootBn : grammar.rootEn}
                                      </span>
                                    </p>
                                  )}
                                  {(grammar.waznBn || grammar.waznEn) && (
                                    <p className="text-slate-700 dark:text-slate-300">
                                      <span className="font-semibold text-emerald-900 dark:text-amber-200">
                                        {lang === 'bn' ? 'ওযন / বাব:' : 'Form:'}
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
                                        {lang === 'bn' ? 'বিশ্লেষণ:' : 'Parts:'}
                                      </span>{' '}
                                      {lang === 'bn' ? grammar.breakdownBn : grammar.breakdownEn}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {displayVisibility.showPronunciation && (
                          <div
                            className={`pt-2.5 ${
                              displayVisibility.showArabic
                                ? 'border-t border-emerald-950/10 dark:border-emerald-100/10'
                                : ''
                            }`}
                          >
                            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed flex flex-wrap items-baseline gap-x-1">
                              {v.words
                                .filter((w) => w.charTypeName !== 'end')
                                .map((w) => {
                                  const rawBn = displayVisibility.useWaqfPronunciation
                                    ? w.transliterationBnWaqf || w.transliterationBn
                                    : w.transliterationBn;
                                  const label = (
                                    lang === 'bn'
                                      ? rawBn || w.transliterationEn
                                      : w.transliterationEn
                                  ).replace(/^\u2060/, '');
                                  const hasSegments =
                                    lang === 'bn' &&
                                    displayVisibility.showTajweedColors &&
                                    w.tajweedSegments &&
                                    w.tajweedSegments.length > 0;
                                  const tajweedCls =
                                    !hasSegments &&
                                    lang === 'bn' &&
                                    displayVisibility.showTajweedColors &&
                                    w.primaryTajweedRule
                                      ? TAJWEED_BANGLA_WORD_CLASS[w.primaryTajweedRule]
                                      : '';
                                  return (
                                    <span key={w.id} className={tajweedCls}>
                                      {hasSegments
                                        ? alignTajweedToBangla(label, w.tajweedSegments).map(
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
                                        : label}
                                    </span>
                                  );
                                })}
                            </p>
                          </div>
                        )}

                        {hidePercent !== 100 && displayVisibility.showMeaning && (
                          <div
                            className={`pt-2.5 ${
                              displayVisibility.showArabic || displayVisibility.showPronunciation
                                ? 'mt-2.5 border-t border-emerald-950/10 dark:border-emerald-100/10'
                                : ''
                            }`}
                          >
                            <p className="text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                              {(lang === 'bn' ? v.bnSegments : v.enSegments)
                                .map((s) => s.content)
                                .join('')}
                            </p>
                          </div>
                        )}
                      </>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: VOICE RECITATION TEST & 0-10 SCORING ("পড়া নেওয়া")            */}
      {/* ===================================================================== */}
      {subTab === 'recite' && (
        <div className="space-y-5">
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Mic className="w-4 h-4 text-emerald-700 dark:text-amber-300" />
                  <span>
                    {lang === 'bn'
                      ? 'তেলাওয়াত পড়া যাচাই ও ০–১০ মূল্যায়ন'
                      : 'Voice Recitation Test & 0–10 Grading'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'bn'
                    ? 'আপনি মুখস্থ পড়বেন, অ্যাপ তা শুনে সংরক্ষিত কুরআনের শব্দের সাথে মিলিয়ে ০ থেকে ১০ নম্বরে মূল্যায়ন করবে।'
                    : 'Recite selected Ayahs from memory. The app compares your Arabic recitation word-by-word and grades 0–10.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setHideTestArabic((v) => !v)}
                className="min-h-[40px] px-3.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {hideTestArabic ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                <span>
                  {hideTestArabic
                    ? lang === 'bn'
                      ? 'মূল আয়াত দেখে নিন (Peek)'
                      : 'Peek Arabic Text'
                    : lang === 'bn'
                    ? 'মুখস্থ পরীক্ষার জন্য আয়াত লুকান'
                    : 'Hide Arabic for Blind Test'}
                </span>
              </button>
            </div>

            {/* Range Selection for Exam */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'সূরা' : 'Surah'}
                </label>
                <select
                  value={selectedChapterId}
                  onChange={(e) => handleSelectSurah(Number(e.target.value))}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs sm:text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
                >
                  {Array.from({ length: 114 }, (_, i) => i + 1).map((id) => {
                    const ch = chapters.find((c) => c.id === id);
                    return (
                      <option key={id} value={id}>
                        {toLocalizedDigits(id, lang)}.{' '}
                        {ch ? formatSurahDisplayName(ch, lang) : SURAH_NAMES_BN[id]}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'শুরুর আয়াত' : 'Start Ayah'}
                </label>
                <AyahNumberInput
                  ariaLabel={lang === 'bn' ? 'শুরুর আয়াত' : 'Start Ayah'}
                  min={1}
                  max={maxVersesForSurah}
                  value={safeStartAyah}
                  onCommit={(v) => {
                    setStartAyah(v);
                    if (v > endAyah) setEndAyah(v);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'শেষ আয়াত' : 'End Ayah'}
                </label>
                <AyahNumberInput
                  ariaLabel={lang === 'bn' ? 'শেষ আয়াত' : 'End Ayah'}
                  min={safeStartAyah}
                  max={maxVersesForSurah}
                  value={safeEndAyah}
                  onCommit={(v) => {
                    setEndAyah(v);
                  }}
                />
              </div>
            </div>

            {/* 3-Stage Hifz Scoring Level Selector (Easy / Medium / Pro) */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-emerald-900 dark:text-amber-300">
                  {lang === 'bn'
                    ? 'মূল্যায়ন ধাপ (৮ মুখস্থ + ২ তাজউইদ/বোনাস):'
                    : 'Scoring Stage (8 Recall + 2 Tajweed/Bonus):'}
                </p>
                <div className="inline-flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'easy', bn: 'সহজ (নতুন ছাত্র)', en: 'Easy (Beginner)' },
                      { id: 'medium', bn: 'মাঝারি (নিয়মিত)', en: 'Medium (Standard)' },
                      { id: 'pro', bn: 'প্রফেশনাল (কঠোর)', en: 'Pro (Strict)' },
                    ] as const
                  ).map((st) => {
                    const active = scoringStage === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setScoringStage(st.id)}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                            : 'bg-white dark:bg-[#0E1D18] border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {lang === 'bn' ? st.bn : st.en}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {scoringStage === 'easy'
                  ? lang === 'bn'
                    ? 'সহজ ধাপ: শুধু মুখস্থ অংশ ঠিক হলেই পূর্ণ ১০/১০ নম্বর দেওয়া হবে — তাজউইদ বা সামান্য উচ্চারণ ভেদে কাটা হবে না।'
                    : 'Easy Stage: Full 10/10 is awarded once memorization recall passes cleanly.'
                  : scoringStage === 'medium'
                  ? lang === 'bn'
                    ? 'মাঝারি ধাপ: যতটা সম্ভব কাছাকাছি মিল নিয়ে ৮ + ২ পদ্ধতিতে কিছুটা ছাড় দিয়ে মূল্যায়ন।'
                    : 'Medium Stage: Balanced word tolerance + forgiving Tajweed bonus.'
                  : lang === 'bn'
                  ? 'প্রফেশনাল ধাপ: এক্সাক্ট শব্দ-হরফ না মিললে নম্বর কাটা হবে এবং মদ্দ-গুন্নাহ-তাজউইদ অনুযায়ী কঠোর +০..+২ মূল্যায়ন।'
                  : 'Pro Stage: Strict exact word & consonant matching + strict Tajweed/Madd +0..+2 audit.'}
              </p>
            </div>

            {!hideTestArabic && selectedRangeVerses.length > 0 && (
              <div
                dir="rtl"
                className={`p-4 rounded-xl bg-emerald-50/70 dark:bg-[#07110E] ${
                  displayVisibility.arabicScript === 'indopak'
                    ? 'font-arabic-indopak'
                    : 'font-arabic'
                } text-2xl leading-[2.1] text-right text-slate-900 dark:text-slate-100`}
              >
                {selectedRangeVerses
                  .map((v) =>
                    displayVisibility.arabicScript === 'indopak'
                      ? sanitizeIndoPakText(v.textIndopak || v.textUthmani)
                      : v.textUthmani
                  )
                  .join(' ۝ ')}
              </div>
            )}

            {/* Offline Notice + Self-Check Mode */}
            {!isOnline && (
              <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-500/35 p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <MicOff className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? 'অফলাইন হিফজ ও আত্ম-যাচাই মোড সক্রিয়'
                        : 'Offline Hifz Practice & Self-Check Mode Active'}
                    </span>
                  </p>
                  <p className="text-xs text-amber-900/85 dark:text-amber-200/80 leading-relaxed">
                    {lang === 'bn'
                      ? 'ইন্টারনেট না থাকায় ব্রাউজার অটো-স্পিচ টেক্সট এখন পাওয়া যাবে না। নিচের মাইক্রোফোন দিয়ে নিজের তেলাওয়াত অফলাইনে রেকর্ড করে শুনে মিলান এবং সৎভাবে নম্বর রেকর্ড করুন।'
                      : 'Cloud Arabic STT requires internet. Record your voice locally with the mic button below, compare against the Ayah, and log your honest grade.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => recordOfflineSelfGrade('full')}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'bn' ? 'নির্ভুল হয়েছে (১০/১০)' : 'Exact Recall (10/10)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => recordOfflineSelfGrade('good')}
                    className="min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold cursor-pointer"
                  >
                    {lang === 'bn' ? 'ভালো হয়েছে (৮–৯/১০)' : 'Good (8–9/10)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => recordOfflineSelfGrade('practice')}
                    className="min-h-[36px] px-3 rounded-xl border border-amber-700/30 text-amber-950 dark:text-amber-200 text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'bn' ? 'আরও চর্চা দরকার (৬/১০)' : 'Needs Practice (6/10)'}
                  </button>
                </div>
              </div>
            )}

            {/* Microphone Recorder + Manual Fallback Transcript */}
            <div className="flex flex-wrap items-center gap-3">
              {!isListening ? (
                <button
                  type="button"
                  onClick={() => void startSpeechTest()}
                  disabled={loadingChapter || selectedRangeVerses.length === 0}
                  className="min-h-[48px] px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Mic className="w-4 h-4" />
                  <span>
                    {isOnline
                      ? lang === 'bn'
                        ? 'পড়া শুরু করুন (মাইক্রোফোন)'
                        : 'Start Reciting (Mic)'
                      : lang === 'bn'
                      ? 'অফলাইনে তেলাওয়াত রেকর্ড করুন'
                      : 'Record Recitation Offline'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void stopSpeechTestAndScore()}
                  className="min-h-[48px] px-5 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer animate-pulse"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>
                    {lang === 'bn' ? 'থামুন ও নম্বর দেখুন (০–১০)' : 'Stop & Grade (0–10)'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void evaluateTranscriptNow(transcript)}
                disabled={!transcript.trim() || selectedRangeVerses.length === 0}
                className="min-h-[48px] px-4 rounded-2xl border border-emerald-700 text-emerald-800 dark:text-amber-300 text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40"
              >
                {lang === 'bn' ? 'নম্বর যাচাই করুন' : 'Evaluate Transcript'}
              </button>

              {auditingTajweed && (
                <span className="text-xs font-semibold text-emerald-700 dark:text-amber-300">
                  {lang === 'bn' ? 'তাজউইদ বিশ্লেষণ চলছে...' : 'Auditing Tajweed...'}
                </span>
              )}
            </div>

            {offlineRecordedUrl && (
              <div className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'আপনার রেকর্ডকৃত তেলাওয়াত (মিলিয়ে শুনুন):'
                    : 'Your Recorded Recitation (Listen & Compare):'}
                </span>
                <audio controls src={offlineRecordedUrl} className="h-9 max-w-full" />
              </div>
            )}

            {isListening && (
              <p className="text-xs font-medium text-emerald-700 dark:text-amber-300">
                {isOnline
                  ? lang === 'bn'
                    ? 'মাইক্রোফোন সক্রিয় আছে — পড়া শেষ না হওয়া পর্যন্ত বন্ধ হবে না। ধীরে স্পষ্ট আরবি পড়ুন, শেষ হলে লাল "থামুন ও নম্বর দেখুন" বাটনে চাপুন।'
                    : 'Microphone active — stays open continuously until you tap "Stop & Grade". Recite clearly in Arabic.'
                  : lang === 'bn'
                  ? 'অফলাইন রেকর্ডার সক্রিয় — তেলাওয়াত শেষে লাল বাটনে চাপুন ও নিজের রেকর্ডিং মিলিয়ে শুনুন।'
                  : 'Offline recorder active — tap Stop when done to play back and review.'}
              </p>
            )}

            {speechError && (
              <p className="text-xs text-amber-700 dark:text-amber-300">{speechError}</p>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {lang === 'bn'
                  ? 'আপনার পঠিত আরবি টেক্সট (লাইভ ক্যাপচার / ম্যানুয়াল ইনপুট)'
                  : 'Captured Arabic Recitation (Live STT / Manual Input)'}
              </label>
              <textarea
                dir="rtl"
                rows={3}
                value={transcript}
                onChange={(e) => {
                  committedTranscriptRef.current = e.target.value;
                  sessionTextRef.current = '';
                  setTranscript(e.target.value);
                }}
                placeholder={
                  lang === 'bn'
                    ? 'মাইক্রোফোনে আরবি তেলাওয়াত করুন অথবা এখানে আরবি পেস্ট করে নম্বর পরীক্ষা করুন...'
                    : 'Recite in Arabic via microphone or paste Arabic text here...'
                }
                className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 font-arabic text-xl text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {/* 0-10 Score Evaluation Result Card (8+2 Breakdown) */}
            {evaluation && (
              <div
                className={`rounded-2xl border p-5 space-y-4 ${
                  evaluation.invalidScriptWarning
                    ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-500/40'
                    : 'bg-emerald-50/80 dark:bg-[#07110E] border-emerald-600/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-20 h-20 rounded-2xl text-white flex flex-col items-center justify-center shrink-0 ${
                        evaluation.invalidScriptWarning ? 'bg-amber-600' : 'bg-emerald-700'
                      }`}
                    >
                      <span className="text-3xl font-extrabold tabular-nums leading-none">
                        {toLocalizedDigits(evaluation.scoreOutOf10, lang)}
                      </span>
                      <span className="text-[11px] text-emerald-100 mt-1">
                        / {toLocalizedDigits(10, lang)}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-700/10 dark:bg-amber-400/15 text-emerald-900 dark:text-amber-300">
                          {evaluation.stage === 'easy'
                            ? lang === 'bn'
                              ? 'ধাপ: সহজ'
                              : 'Stage: Easy'
                            : evaluation.stage === 'pro'
                            ? lang === 'bn'
                              ? 'ধাপ: প্রফেশনাল'
                              : 'Stage: Pro'
                            : lang === 'bn'
                            ? 'ধাপ: মাঝারি'
                            : 'Stage: Medium'}
                        </span>
                        {!evaluation.invalidScriptWarning && (
                          <>
                            <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-200 tabular-nums">
                              {lang === 'bn'
                                ? `মুখস্থ: ${toLocalizedDigits(evaluation.memorizationScore, lang)}/৮`
                                : `Recall: ${evaluation.memorizationScore}/8`}
                            </span>
                            <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-950 dark:text-amber-200 tabular-nums">
                              {lang === 'bn'
                                ? `তাজউইদ: +${toLocalizedDigits(evaluation.tajweedBonus, lang)}/২`
                                : `Tajweed: +${evaluation.tajweedBonus}/2`}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? evaluation.feedbackBn : evaluation.feedbackEn}
                      </p>
                      {(evaluation.tajweedFeedbackBn || evaluation.tajweedFeedbackEn) && (
                        <p className="text-xs text-emerald-800 dark:text-amber-300">
                          {lang === 'bn' ? evaluation.tajweedFeedbackBn : evaluation.tajweedFeedbackEn}
                        </p>
                      )}
                      {!evaluation.invalidScriptWarning && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                          {lang === 'bn'
                            ? `সঠিক শব্দ: ${toLocalizedDigits(evaluation.matchedCount, lang)} / ${toLocalizedDigits(
                                evaluation.totalExpected,
                                lang
                              )} (${toLocalizedDigits(evaluation.accuracyPercent, lang)}%)`
                            : `Matched Words: ${evaluation.matchedCount} / ${evaluation.totalExpected} (${evaluation.accuracyPercent}%)`}
                        </p>
                      )}
                    </div>
                  </div>

                  {evaluation.scoreOutOf10 >= 8 && (
                    <button
                      type="button"
                      onClick={() => markAyahRange(selectedChapterId, safeStartAyah, safeEndAyah, true)}
                      className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {lang === 'bn'
                          ? 'মুখস্থ রিপোর্টে যুক্ত করুন'
                          : 'Add Range to Memorized Report'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Word-by-word green / red diagnostic chips */}
                {!evaluation.invalidScriptWarning && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'শব্দ-ভিত্তিক মিল (সবুজ = সঠিক, লাল = বাদ পড়েছে বা অস্পষ্ট):'
                        : 'Word-by-Word Comparison (Green = Matched, Red = Missed/Unclear):'}
                    </p>
                    <div dir="rtl" className="flex flex-wrap gap-1.5 font-arabic text-xl">
                      {evaluation.words.map((item, idx) => (
                        <span
                          key={idx}
                          className={`px-2 py-0.5 rounded-lg border ${
                            item.matched
                              ? 'bg-emerald-100 dark:bg-emerald-900/40 border-emerald-500/30 text-emerald-950 dark:text-emerald-100'
                              : 'bg-red-100 dark:bg-red-950/50 border-red-500/40 text-red-900 dark:text-red-200'
                          }`}
                        >
                          {item.expected}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Recent Evaluation History */}
            {hifzState.recentScores.length > 0 && (
              <div className="pt-3 border-t border-emerald-950/10 dark:border-emerald-100/10 space-y-2">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'সাম্প্রতিক তেলাওয়াত পরীক্ষার ফলাফল' : 'Recent Recitation Scores'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {hifzState.recentScores.slice(0, 6).map((sc) => (
                    <div
                      key={sc.id}
                      className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 text-xs flex items-center gap-2"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {SURAH_NAMES_BN[sc.chapterId] || sc.chapterId} ({toLocalizedDigits(sc.startVerse, lang)}–
                        {toLocalizedDigits(sc.endVerse, lang)})
                      </span>
                      {sc.stage && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-emerald-950 text-slate-600 dark:text-amber-300">
                          {sc.stage === 'easy'
                            ? lang === 'bn'
                              ? 'সহজ'
                              : 'Easy'
                            : sc.stage === 'pro'
                            ? lang === 'bn'
                              ? 'প্রো'
                              : 'Pro'
                            : lang === 'bn'
                            ? 'মাঝারি'
                            : 'Med'}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white font-bold tabular-nums">
                        {toLocalizedDigits(sc.scoreOutOf10, lang)}/{toLocalizedDigits(10, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: TILL-DATE PROGRESS REPORT (6,236 AYAHS / 114 SURAHS / 30 JUZ)  */}
      {/* ===================================================================== */}
      {subTab === 'report' && (
        <div className="space-y-6">
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'এ পর্যন্ত মোট মুখস্থ আয়াত' : 'Total Memorized Ayahs'}
              </p>
              <p className="text-2xl font-bold tabular-nums text-emerald-800 dark:text-amber-300 mt-1">
                {toLocalizedDigits(progressStats.totalMemorized, lang)} /{' '}
                {toLocalizedDigits(TOTAL_QURAN_AYAHS, lang)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'শতকরা অগ্রগতি' : 'Overall Percentage'}
              </p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {toLocalizedDigits(progressStats.overallPercent, lang)}%
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'সম্পূর্ণ মুখস্থ সূরা' : 'Completed Surahs'}
              </p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {toLocalizedDigits(progressStats.completedSurahs, lang)} /{' '}
                {toLocalizedDigits(114, lang)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'সম্পূর্ণ মুখস্থ পারা (জুজ)' : 'Completed Juz (Para)'}
              </p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {toLocalizedDigits(progressStats.completedJuz, lang)} /{' '}
                {toLocalizedDigits(30, lang)}
              </p>
            </div>
          </div>

          {/* Quick Add / Remove Memorized Ayah Range */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-3">
            <h2 className="text-sm font-bold text-emerald-800 dark:text-amber-300 flex items-center gap-2">
              <PlusCircle className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? 'দ্রুত মুখস্থ অংশ যুক্ত বা হালনাগাদ করুন'
                  : 'Quickly Log or Update Memorized Verses'}
              </span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'সূরা' : 'Surah'}
                </label>
                <select
                  value={markChapterId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setMarkChapterId(id);
                    setMarkStartAyah(1);
                    setMarkEndAyah(SURAH_VERSE_COUNTS[id - 1] ?? 1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs sm:text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
                >
                  {Array.from({ length: 114 }, (_, i) => i + 1).map((id) => {
                    const ch = chapters.find((c) => c.id === id);
                    return (
                      <option key={id} value={id}>
                        {toLocalizedDigits(id, lang)}.{' '}
                        {ch ? formatSurahDisplayName(ch, lang) : SURAH_NAMES_BN[id]}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'থেকে' : 'From Ayah'}
                </label>
                <AyahNumberInput
                  ariaLabel={lang === 'bn' ? 'থেকে' : 'From Ayah'}
                  heightClass="min-h-[42px]"
                  min={1}
                  max={SURAH_VERSE_COUNTS[markChapterId - 1] ?? 1}
                  value={markStartAyah}
                  onCommit={(v) => {
                    setMarkStartAyah(v);
                    if (v > markEndAyah) setMarkEndAyah(v);
                  }}
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'পর্যন্ত' : 'To Ayah'}
                </label>
                <AyahNumberInput
                  ariaLabel={lang === 'bn' ? 'পর্যন্ত' : 'To Ayah'}
                  heightClass="min-h-[42px]"
                  min={markStartAyah}
                  max={SURAH_VERSE_COUNTS[markChapterId - 1] ?? 1}
                  value={markEndAyah}
                  onCommit={(v) => {
                    setMarkEndAyah(v);
                  }}
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => markAyahRange(markChapterId, markStartAyah, markEndAyah, true)}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'যুক্ত করুন' : 'Mark'}
                </button>
                <button
                  type="button"
                  onClick={() => markAyahRange(markChapterId, markStartAyah, markEndAyah, false)}
                  className="min-h-[42px] px-3 rounded-xl border border-red-500/25 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
                  title={lang === 'bn' ? 'মুছুন' : 'Unmark'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>

          {/* 30 Juz (Para) Progress Overview */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? '৩০ পারা (জুজ) ভিত্তিক হিফজ রিপোর্ট' : '30 Juz (Para) Progress'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {progressStats.perJuz.map((j) => (
                <div
                  key={j.juz}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-emerald-800 dark:text-amber-300">
                      {lang === 'bn' ? `পারা ${toLocalizedDigits(j.juz, lang)}` : `Juz ${j.juz}`}
                    </span>
                    <span className="tabular-nums text-slate-600 dark:text-slate-300">
                      {toLocalizedDigits(j.percent, lang)}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {j.nameBn}
                  </p>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 dark:bg-amber-400"
                      style={{ width: `${j.percent}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {toLocalizedDigits(j.memorizedAyahs, lang)} /{' '}
                    {toLocalizedDigits(j.totalAyahs, lang)}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 114 Surahs Breakdown with Individual Ayah Toggle */}
          <section className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? '১১৪ সূরা ভিত্তিক বিস্তারিত তালিকা' : '114 Surahs Memorization List'}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder={lang === 'bn' ? 'সূরা খুঁজুন...' : 'Filter Surah...'}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-[#07110E] text-xs border border-emerald-950/10 dark:border-emerald-200/10"
                />
                {(['all', 'started', 'completed'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReportFilter(f)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                      reportFilter === f
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-[#07110E] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {f === 'all'
                      ? lang === 'bn'
                        ? 'সব'
                        : 'All'
                      : f === 'started'
                      ? lang === 'bn'
                        ? 'চলমান'
                        : 'In Progress'
                      : lang === 'bn'
                      ? 'সম্পূর্ণ'
                      : 'Completed'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredReportChapters.map((item) => {
                const ch = chapters.find((c) => c.id === item.chapterId);
                const title = ch
                  ? formatSurahDisplayName(ch, lang)
                  : SURAH_NAMES_BN[item.chapterId] || `Surah ${item.chapterId}`;
                const isExpanded = expandedChapterId === item.chapterId;
                const memorizedSet = new Set(
                  hifzState.memorizedByChapter[item.chapterId] || []
                );
                const allDone = item.memorizedCount >= item.totalVerses;

                return (
                  <div
                    key={item.chapterId}
                    className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedChapterId(isExpanded ? null : item.chapterId)
                        }
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {toLocalizedDigits(item.chapterId, lang)}. {title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {toLocalizedDigits(item.memorizedCount, lang)} /{' '}
                          {toLocalizedDigits(item.totalVerses, lang)}{' '}
                          {lang === 'bn' ? 'আয়াত' : 'Ayahs'} ({toLocalizedDigits(item.percent, lang)}%)
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            markAyahRange(
                              item.chapterId,
                              1,
                              item.totalVerses,
                              !allDone
                            )
                          }
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                            allDone
                              ? 'bg-emerald-700 text-white'
                              : 'border border-emerald-700/40 text-emerald-800 dark:text-amber-300'
                          }`}
                        >
                          {allDone
                            ? lang === 'bn'
                              ? 'সম্পূর্ণ মুখস্থ ✓'
                              : 'Completed ✓'
                            : lang === 'bn'
                            ? 'পুরো সূরা মুখস্থ দিন'
                            : 'Mark Full Surah'}
                        </button>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 dark:bg-amber-400"
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>

                    {isExpanded && (
                      <div className="pt-2 flex flex-wrap gap-1.5">
                        {Array.from({ length: item.totalVerses }, (_, i) => i + 1).map(
                          (vNum) => {
                            const mem = memorizedSet.has(vNum);
                            return (
                              <button
                                key={vNum}
                                type="button"
                                onClick={() =>
                                  markAyahRange(item.chapterId, vNum, vNum, !mem)
                                }
                                className={`min-w-[34px] h-8 px-2 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                                  mem
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-white dark:bg-[#0E1D18] border border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {toLocalizedDigits(vNum, lang)}
                              </button>
                            );
                          }
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
