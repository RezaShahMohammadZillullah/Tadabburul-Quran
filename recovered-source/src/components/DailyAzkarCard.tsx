import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  BookOpen,
  Check,
  GripVertical,
  ListOrdered,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  AzkarAudioVerseSegment,
  DAILY_AZKAR,
  DailyAzkarItem,
} from '../data/dailyAzkar';
import { fetchChapterAudio } from '../services/quranApi';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { selectEnglishMaleVoice, stopEnglishSpeech } from '../utils/englishSpeech';
import { ParsedVoiceCommand } from '../utils/voiceCommandParser';
import { consumePendingDuaCommand, subscribeVoiceCommand } from '../voiceAppBridge';
import { DuaShareModal } from './DuaShareModal';
import { getBnAudioCandidates, loadBnAudioTimestamps } from './QuranReader';

interface DailyAzkarCardProps {
  lang: LanguageCode;
  onOpenQuranLocation: (chapterId: number, verseNumber?: number | null) => void;
}

type AzkarAudioMode = 'arabic' | 'arabic-bangla' | 'arabic-english';
type AzkarAudioPhase = 'arabic' | 'meaning';

interface AzkarFontPrefs {
  arabicSize: number;
  pronSize: number;
  meaningSize: number;
}

interface StoredAzkarPrefs {
  script: ArabicScriptType;
  fonts: AzkarFontPrefs;
  showArabic: boolean;
  showPronunciation: boolean;
  showMeaning: boolean;
  audioMode: AzkarAudioMode;
  playbackRate: number;
  orderedIds: number[];
  rangeStartPos?: number;
  rangeEndPos?: number;
}

const PREFS_STORAGE_KEY = 'tadabbur_daily_azkar_prefs_v1';

const DEFAULT_FONTS: AzkarFontPrefs = {
  arabicSize: 28,
  pronSize: 15,
  meaningSize: 14,
};

const DEFAULT_ORDERED_IDS: number[] = DAILY_AZKAR.map((d) => d.id);

function normalizeOrder(raw: unknown): number[] {
  if (!Array.isArray(raw)) return DEFAULT_ORDERED_IDS;
  const validSet = new Set(DEFAULT_ORDERED_IDS);
  const seen = new Set<number>();
  const cleaned: number[] = [];
  for (const val of raw) {
    const num = Number(val);
    if (validSet.has(num) && !seen.has(num)) {
      seen.add(num);
      cleaned.push(num);
    }
  }
  for (const id of DEFAULT_ORDERED_IDS) {
    if (!seen.has(id)) {
      cleaned.push(id);
    }
  }
  return cleaned;
}

function readPrefs(): Partial<StoredAzkarPrefs> {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<StoredAzkarPrefs>) : {};
  } catch {
    return {};
  }
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function azkarArabicVerseUrl(ch: number, v: number): string {
  return `https://verses.quran.foundation/Alafasy/mp3/${pad3(ch)}${pad3(v)}.mp3`;
}

function azkarPlayClip(
  url: string,
  startSec: number,
  endSec: number,
  rateRef: React.MutableRefObject<number>,
  audioRef: React.MutableRefObject<HTMLAudioElement | null>,
  sidRef: React.MutableRefObject<number>,
  sid: number,
  timerRef: React.MutableRefObject<number | null>,
  clearTimerFn: () => void,
  onDone: () => void,
  onErr?: () => void
): void {
  if (sidRef.current !== sid) return;
  clearTimerFn();

  let el = audioRef.current;
  if (!el) {
    el = new Audio();
    audioRef.current = el;
  }

  el.onended = null;
  el.onerror = null;
  el.onseeked = null;
  el.onloadedmetadata = null;
  el.oncanplay = null;
  el.muted = true;
  el.pause();
  el.preload = 'auto';
  el.preservesPitch = true;
  el.playbackRate = rateRef.current || 1;

  let absUrl = url;
  try {
    absUrl = new URL(url, window.location.href).href;
  } catch {
    // keep url as is
  }
  let srcChanged = false;
  if (el.src !== absUrl && el.src !== url) {
    srcChanged = true;
    el.src = url;
    try {
      el.load();
    } catch {
      // ignore
    }
  }

  let done = false;
  const finish = (ok: boolean) => {
    if (done) return;
    done = true;
    clearTimerFn();
    if (el) {
      el.onended = null;
      el.onerror = null;
      el.onseeked = null;
      el.onloadedmetadata = null;
      el.oncanplay = null;
      el.muted = true;
      el.pause();
    }
    if (sidRef.current !== sid) return;
    if (ok) onDone();
    else if (onErr) onErr();
  };

  const startWatch = () => {
    if (done || sidRef.current !== sid || !el) return;
    el.muted = false;
    el.playbackRate = rateRef.current || 1;
    el.onended = () => finish(true);
    el.onerror = () => finish(false);
    if (endSec > 0) {
      clearTimerFn();
      timerRef.current = window.setInterval(() => {
        if (done || sidRef.current !== sid || !el) {
          clearTimerFn();
          return;
        }
        if (!el.seeking && el.currentTime >= endSec - 0.015) {
          finish(true);
        }
      }, 30);
    }
    el.play().catch(() => finish(false));
  };

  const seekAndStart = () => {
    if (done || sidRef.current !== sid || !el) return;
    const safeStart =
      el.duration && Number.isFinite(el.duration) && startSec >= el.duration - 0.35
        ? 0
        : startSec;
    if (safeStart <= 0.05 || Math.abs((el.currentTime || 0) - safeStart) < 0.08) {
      startWatch();
      return;
    }
    let seekDone = false;
    let seekWaitTimer: number | null = null;
    const go = () => {
      if (seekDone || done || sidRef.current !== sid || !el) return;
      seekDone = true;
      if (seekWaitTimer !== null) {
        window.clearTimeout(seekWaitTimer);
        seekWaitTimer = null;
      }
      el.onseeked = null;
      startWatch();
    };
    el.onseeked = go;
    try {
      el.currentTime = safeStart;
    } catch {
      go();
      return;
    }
    seekWaitTimer = window.setTimeout(go, 3200);
  };

  if (!srcChanged && el.readyState >= 1) {
    seekAndStart();
    return;
  }

  let metaDone = false;
  let metaTimer: number | null = null;
  const onMeta = () => {
    if (metaDone || done || sidRef.current !== sid || !el) return;
    metaDone = true;
    if (metaTimer !== null) {
      window.clearTimeout(metaTimer);
      metaTimer = null;
    }
    el.onloadedmetadata = null;
    el.oncanplay = null;
    seekAndStart();
  };

  el.onloadedmetadata = onMeta;
  el.oncanplay = onMeta;
  el.onerror = () => finish(false);
  metaTimer = window.setTimeout(() => {
    if (!metaDone) {
      if (el && el.readyState >= 1) onMeta();
      else finish(false);
    }
  }, 5000);
}

async function azkarPlayArabicSegs(
  segs: AzkarAudioVerseSegment[],
  rateRef: React.MutableRefObject<number>,
  audioRef: React.MutableRefObject<HTMLAudioElement | null>,
  sidRef: React.MutableRefObject<number>,
  timerRef: React.MutableRefObject<number | null>,
  clearTimerFn: () => void,
  onDone: () => void,
  onErr?: () => void
): Promise<void> {
  const sid = sidRef.current;

  const step = async (i: number): Promise<void> => {
    if (sidRef.current !== sid) return;
    if (i >= segs.length) {
      onDone();
      return;
    }
    const seg = segs[i];
    const vk = `${seg.ch}:${seg.v}`;
    const singleUrl = azkarArabicVerseUrl(seg.ch, seg.v);

    const playFullFallback = async () => {
      try {
        const meta = await fetchChapterAudio(7, seg.ch);
        if (sidRef.current !== sid) return;
        const ts = meta?.timestamps?.find((t) => t.verseKey === vk);
        if (meta?.audioUrl && ts) {
          azkarPlayClip(
            meta.audioUrl,
            ts.timestampFrom / 1000,
            ts.timestampTo / 1000,
            rateRef,
            audioRef,
            sidRef,
            sid,
            timerRef,
            clearTimerFn,
            () => step(i + 1),
            onErr
          );
          return;
        }
      } catch {
        // fallback failed
      }
      if (onErr) onErr();
    };

    if (!seg.wFrom && !seg.wTo) {
      azkarPlayClip(
        singleUrl,
        0,
        0,
        rateRef,
        audioRef,
        sidRef,
        sid,
        timerRef,
        clearTimerFn,
        () => step(i + 1),
        playFullFallback
      );
      return;
    }

    try {
      const meta = await fetchChapterAudio(7, seg.ch);
      if (sidRef.current !== sid) return;
      const ts = meta?.timestamps?.find((t) => t.verseKey === vk);
      if (ts) {
        const allSegs = ts.segments || [];
        const sFrom = seg.wFrom
          ? allSegs.find((s) => s.wordPosition === seg.wFrom) ||
            allSegs.find((s) => s.wordPosition >= seg.wFrom!)
          : null;
        const sTo = seg.wTo
          ? [...allSegs].reverse().find((s) => s.wordPosition === seg.wTo) ||
            [...allSegs].reverse().find((s) => s.wordPosition <= seg.wTo!)
          : null;
        const fromOffsetSec = sFrom
          ? Math.max(0, (sFrom.startMs - ts.timestampFrom - 50) / 1000)
          : 0;
        const toOffsetSec = sTo
          ? Math.max(
              fromOffsetSec + 0.35,
              (sTo.endMs - ts.timestampFrom + 110) / 1000
            )
          : 0;

        azkarPlayClip(
          singleUrl,
          fromOffsetSec,
          toOffsetSec,
          rateRef,
          audioRef,
          sidRef,
          sid,
          timerRef,
          clearTimerFn,
          () => step(i + 1),
          () => {
            if (!meta?.audioUrl) {
              if (onErr) onErr();
              return;
            }
            const fromMs = sFrom
              ? Math.max(ts.timestampFrom, sFrom.startMs - 50)
              : ts.timestampFrom;
            const toMs = sTo
              ? Math.min(ts.timestampTo, sTo.endMs + 110)
              : ts.timestampTo;
            azkarPlayClip(
              meta.audioUrl,
              fromMs / 1000,
              toMs / 1000,
              rateRef,
              audioRef,
              sidRef,
              sid,
              timerRef,
              clearTimerFn,
              () => step(i + 1),
              onErr
            );
          }
        );
        return;
      }
    } catch {
      // ignore metadata error
    }

    if (sidRef.current !== sid) return;
    azkarPlayClip(
      singleUrl,
      0,
      0,
      rateRef,
      audioRef,
      sidRef,
      sid,
      timerRef,
      clearTimerFn,
      () => step(i + 1),
      playFullFallback
    );
  };

  await step(0);
}

function azkarSpeakBn(
  text: string,
  rate: number,
  sidRef: React.MutableRefObject<number>,
  sid: number,
  onDone: () => void
): boolean {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }
    const voices = window.speechSynthesis.getVoices() || [];
    const bnVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('bn-bd')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('bn'));
    if (!bnVoice) return false;

    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = bnVoice.lang || 'bn-BD';
    u.voice = bnVoice;
    u.rate = Math.max(0.75, Math.min(1.6, rate || 1));

    let done = false;
    let timer: number | null = null;
    const fin = () => {
      if (done) return;
      done = true;
      if (timer !== null) window.clearTimeout(timer);
      if (sidRef.current === sid) onDone();
    };
    u.onend = fin;
    u.onerror = fin;
    timer = window.setTimeout(fin, Math.max(5000, Math.min(45000, text.length * 120)));
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

async function azkarPlayBnSegs(
  itemId: number,
  segs: AzkarAudioVerseSegment[],
  fallbackText: string,
  rateRef: React.MutableRefObject<number>,
  audioRef: React.MutableRefObject<HTMLAudioElement | null>,
  sidRef: React.MutableRefObject<number>,
  timerRef: React.MutableRefObject<number | null>,
  clearTimerFn: () => void,
  onDone: () => void
): Promise<void> {
  const sid = sidRef.current;
  const clipUrls = [
    `/azkar-audio/bn/${itemId}.mp3?v=27`,
    `https://tadabbur.vartexengg.com/azkar-audio/bn/${itemId}.mp3?v=27`,
  ];

  const tryChapterAudio = async () => {
    try {
      const bnAll = await loadBnAudioTimestamps();
      if (sidRef.current !== sid) return;
      if (bnAll) {
        const clips: Array<{ urls: string[]; startSec: number; endSec: number }> = [];
        for (const s of segs) {
          const rows = bnAll[String(s.ch)];
          const row = Array.isArray(rows)
            ? rows.find((r) => Array.isArray(r) && Number(r[0]) === Number(s.v))
            : null;
          if (row && Number(row[1]) >= 0 && Number(row[2]) > Number(row[1])) {
            const urls = getBnAudioCandidates(s.ch).map(
              (u) => `${u}${u.includes('?') ? '&az=1' : '?az=1'}`
            );
            clips.push({
              urls,
              startSec: Math.max(0, (Number(row[1]) - 60) / 1000),
              endSec: (Number(row[2]) + 140) / 1000,
            });
          }
        }
        if (clips.length > 0) {
          const playClipIdx = (idx: number) => {
            if (sidRef.current !== sid) return;
            if (idx >= clips.length) {
              onDone();
              return;
            }
            const c = clips[idx];
            const tryUrl = (uIdx: number) => {
              if (sidRef.current !== sid) return;
              if (uIdx >= c.urls.length) {
                if (!azkarSpeakBn(fallbackText, rateRef.current, sidRef, sid, onDone)) {
                  onDone();
                }
                return;
              }
              azkarPlayClip(
                c.urls[uIdx],
                c.startSec,
                c.endSec,
                rateRef,
                audioRef,
                sidRef,
                sid,
                timerRef,
                clearTimerFn,
                () => playClipIdx(idx + 1),
                () => tryUrl(uIdx + 1)
              );
            };
            tryUrl(0);
          };
          playClipIdx(0);
          return;
        }
      }
    } catch {
      // fallback to TTS
    }

    if (sidRef.current !== sid) return;
    if (!azkarSpeakBn(fallbackText, rateRef.current, sidRef, sid, onDone)) {
      window.setTimeout(() => {
        if (sidRef.current === sid) onDone();
      }, 400);
    }
  };

  const trySliced = (uIdx: number) => {
    if (sidRef.current !== sid) return;
    if (uIdx < clipUrls.length) {
      azkarPlayClip(
        clipUrls[uIdx],
        0,
        0,
        rateRef,
        audioRef,
        sidRef,
        sid,
        timerRef,
        clearTimerFn,
        onDone,
        () => trySliced(uIdx + 1)
      );
      return;
    }
    void tryChapterAudio();
  };

  trySliced(0);
}

const azEnState: { timer: number | null } = { timer: null };

function azCancelEn(): void {
  if (azEnState.timer !== null && typeof window !== 'undefined') {
    window.clearTimeout(azEnState.timer);
    azEnState.timer = null;
  }
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

function azSpeakEn(
  text: string,
  rate: number,
  sidRef: React.MutableRefObject<number>,
  sid: number,
  onDone: () => void
): void {
  azCancelEn();
  const cleaned = String(text || '')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    !cleaned ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window)
  ) {
    azEnState.timer = window.setTimeout(() => {
      azEnState.timer = null;
      if (sidRef.current === sid) onDone();
    }, 250);
    return;
  }

  let parts = (cleaned.match(/[^.!?]+(?:[.!?]+|$)/g) || [cleaned])
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) parts = [cleaned];

  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  const speakIdx = (idx: number) => {
    if (sidRef.current !== sid) return;
    if (idx >= parts.length) {
      onDone();
      return;
    }
    const part = parts[idx];
    let done = false;
    const fin = () => {
      if (done) return;
      done = true;
      if (azEnState.timer !== null) {
        window.clearTimeout(azEnState.timer);
        azEnState.timer = null;
      }
      if (sidRef.current !== sid) return;
      azEnState.timer = window.setTimeout(() => {
        azEnState.timer = null;
        speakIdx(idx + 1);
      }, 60);
    };

    try {
      const u = new SpeechSynthesisUtterance(part);
      const { voice, pitch } = selectEnglishMaleVoice();
      u.lang = voice?.lang || 'en-US';
      if (voice) u.voice = voice;
      u.pitch = pitch;
      u.rate = Math.max(0.75, Math.min(2, rate || 1));
      u.onend = fin;
      u.onerror = fin;
      const maxMs = Math.max(
        6000,
        Math.min(45000, Math.round((part.length * 165) / Math.max(0.7, u.rate)) + 3000)
      );
      azEnState.timer = window.setTimeout(fin, maxMs);
      window.speechSynthesis.speak(u);
    } catch {
      fin();
    }
  };

  speakIdx(0);
}

export const DailyAzkarCard: React.FC<DailyAzkarCardProps> = ({
  lang,
  onOpenQuranLocation,
}) => {
  const initial = useMemo(() => readPrefs(), []);

  const [arabicScript, setArabicScript] = useState<ArabicScriptType>(
    initial.script === 'indopak' ? 'indopak' : 'uthmani'
  );
  const [fontPrefs, setFontPrefs] = useState<AzkarFontPrefs>(() => ({
    arabicSize: Number(initial.fonts?.arabicSize) || DEFAULT_FONTS.arabicSize,
    pronSize: Number(initial.fonts?.pronSize) || DEFAULT_FONTS.pronSize,
    meaningSize: Number(initial.fonts?.meaningSize) || DEFAULT_FONTS.meaningSize,
  }));
  const [showArabic, setShowArabic] = useState<boolean>(
    initial.showArabic !== undefined ? Boolean(initial.showArabic) : true
  );
  const [showPronunciation, setShowPronunciation] = useState<boolean>(
    initial.showPronunciation !== undefined
      ? Boolean(initial.showPronunciation)
      : true
  );
  const [showMeaning, setShowMeaning] = useState<boolean>(
    initial.showMeaning !== undefined ? Boolean(initial.showMeaning) : true
  );
  const [audioMode, setAudioMode] = useState<AzkarAudioMode>(
    initial.audioMode === 'arabic'
      ? 'arabic'
      : initial.audioMode === 'arabic-english'
      ? 'arabic-english'
      : 'arabic-bangla'
  );
  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    const r = Number(initial.playbackRate);
    return Number.isFinite(r) && r >= 0.75 && r <= 2.0 ? r : 1.0;
  });
  const [orderedIds, setOrderedIds] = useState<number[]>(() =>
    normalizeOrder(initial.orderedIds)
  );

  const totalAzkar = DAILY_AZKAR.length;
  const [rangeStartPos, setRangeStartPos] = useState<number>(() => {
    const s = Number(initial.rangeStartPos);
    return Number.isInteger(s) && s >= 1 && s <= DAILY_AZKAR.length ? s : 1;
  });
  const [rangeEndPos, setRangeEndPos] = useState<number>(() => {
    const s = Number(initial.rangeStartPos);
    const startVal = Number.isInteger(s) && s >= 1 && s <= DAILY_AZKAR.length ? s : 1;
    const e = Number(initial.rangeEndPos);
    return Number.isInteger(e) && e >= startVal && e <= DAILY_AZKAR.length
      ? e
      : DAILY_AZKAR.length;
  });

  const [showFontControls, setShowFontControls] = useState(false);
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [query, setQuery] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const sequentialRef = useRef(false);
  const playbackRateRef = useRef(playbackRate);
  const audioModeRef = useRef(audioMode);
  const voiceExplicitBnRef = useRef(false);
  const orderedIdsRef = useRef(orderedIds);
  const rangeStartRef = useRef(rangeStartPos);
  const rangeEndRef = useRef(rangeEndPos);
  const listRef = useRef<HTMLDivElement | null>(null);
  const sidRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const gapTimerRef = useRef<number | null>(null);

  const [playingId, setPlayingId] = useState<number | null>(null);
  const [audioPhase, setAudioPhase] = useState<AzkarAudioPhase>('arabic');
  const [isSequential, setIsSequential] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [shareItem, setShareItem] = useState<DailyAzkarItem | null>(null);
  const [listShared, setListShared] = useState(false);

  const clearWatchTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearGapTimer = useCallback(() => {
    if (gapTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
  }, []);

  const clearTimer = useCallback(() => {
    clearWatchTimer();
    clearGapTimer();
  }, [clearWatchTimer, clearGapTimer]);

  const preloadAudio = useCallback((url: string) => {
    try {
      if (!url) return;
      let pa = preloadRef.current;
      if (pa && pa.dataset && pa.dataset.azUrl === url) return;
      if (!pa) {
        pa = new Audio();
        preloadRef.current = pa;
      }
      pa.preload = 'auto';
      pa.muted = true;
      if (pa.dataset) pa.dataset.azUrl = url;
      pa.src = url;
      pa.load();
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    audioModeRef.current = audioMode;
  }, [audioMode]);

  useEffect(() => {
    orderedIdsRef.current = orderedIds;
  }, [orderedIds]);

  useEffect(() => {
    rangeStartRef.current = rangeStartPos;
    rangeEndRef.current = rangeEndPos;
  }, [rangeStartPos, rangeEndPos]);

  useEffect(() => {
    try {
      const payload: StoredAzkarPrefs = {
        script: arabicScript,
        fonts: fontPrefs,
        showArabic,
        showPronunciation,
        showMeaning,
        audioMode,
        playbackRate,
        orderedIds,
        rangeStartPos,
        rangeEndPos,
      };
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [
    arabicScript,
    fontPrefs,
    showArabic,
    showPronunciation,
    showMeaning,
    audioMode,
    playbackRate,
    orderedIds,
    rangeStartPos,
    rangeEndPos,
  ]);

  const stopAudio = useCallback(() => {
    sidRef.current += 1;
    clearTimer();
    sequentialRef.current = false;
    setIsSequential(false);
    setPlayingId(null);
    setAudioPhase('arabic');
    setIsPaused(false);
    setAudioError(null);
    stopEnglishSpeech();
    azCancelEn();
    const el = audioRef.current;
    if (el) {
      el.onended = null;
      el.onerror = null;
      el.onseeked = null;
      el.onloadedmetadata = null;
      el.oncanplay = null;
      el.muted = true;
      el.pause();
      try {
        el.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }, [clearTimer]);

  const playAzkarClip = useCallback(
    (id: number, phase: AzkarAudioPhase, continueSequential: boolean) => {
      const item = DAILY_AZKAR.find((x) => x.id === id);
      if (!item) {
        stopAudio();
        return;
      }
      setAudioError(null);
      clearTimer();
      stopEnglishSpeech();
      azCancelEn();

      const el = audioRef.current;
      if (el) {
        el.onended = null;
        el.onerror = null;
        el.onseeked = null;
        el.onloadedmetadata = null;
        el.oncanplay = null;
        el.muted = true;
        el.pause();
      }

      const sid = ++sidRef.current;
      sequentialRef.current = continueSequential;
      setIsSequential(continueSequential);
      setPlayingId(id);
      setAudioPhase(phase);
      setIsPaused(false);

      const getNextOrderedId = (currentId: number): number | null => {
        const arr = orderedIdsRef.current;
        const idx = arr.indexOf(currentId);
        const maxIdx = Math.min(arr.length - 1, Math.max(0, rangeEndRef.current - 1));
        if (idx === -1 || idx >= maxIdx) return null;
        return arr[idx + 1];
      };

      const afterPhase = () => {
        if (sidRef.current !== sid) return;
        if (
          phase === 'arabic' &&
          (audioModeRef.current === 'arabic-bangla' ||
            audioModeRef.current === 'arabic-english')
        ) {
          gapTimerRef.current = window.setTimeout(() => {
            gapTimerRef.current = null;
            if (sidRef.current === sid) {
              playAzkarClip(id, 'meaning', sequentialRef.current);
            }
          }, 500);
          return;
        }
        const nx = sequentialRef.current ? getNextOrderedId(id) : null;
        if (nx === null) {
          stopAudio();
          return;
        }
        gapTimerRef.current = window.setTimeout(() => {
          gapTimerRef.current = null;
          if (sidRef.current === sid) {
            playAzkarClip(nx, 'arabic', true);
          }
        }, 350);
      };

      if (phase === 'meaning') {
        if (sequentialRef.current) {
          const nxId = getNextOrderedId(id);
          const nxItem =
            nxId !== null ? DAILY_AZKAR.find((x) => x.id === nxId) : null;
          if (nxItem && nxItem.audioVerses?.[0]) {
            preloadAudio(
              azkarArabicVerseUrl(nxItem.audioVerses[0].ch, nxItem.audioVerses[0].v)
            );
          }
        }
        const speakEnMeaning =
          audioModeRef.current === 'arabic-english' ||
          (audioModeRef.current === 'arabic-bangla' &&
            lang === 'en' &&
            !voiceExplicitBnRef.current);
        if (speakEnMeaning) {
          azSpeakEn(
            item.meaningEn || '',
            playbackRateRef.current,
            sidRef,
            sid,
            afterPhase
          );
          return;
        }
        void azkarPlayBnSegs(
          item.id,
          item.audioVerses,
          item.meaningBn || '',
          playbackRateRef,
          audioRef,
          sidRef,
          timerRef,
          clearWatchTimer,
          afterPhase
        );
        return;
      }

      if (
        audioModeRef.current === 'arabic-bangla' &&
        (lang === 'bn' || voiceExplicitBnRef.current)
      ) {
        preloadAudio(`/azkar-audio/bn/${item.id}.mp3?v=27`);
      }

      void azkarPlayArabicSegs(
        item.audioVerses,
        playbackRateRef,
        audioRef,
        sidRef,
        timerRef,
        clearWatchTimer,
        afterPhase,
        () => {
          if (sidRef.current !== sid) return;
          setAudioError(
            lang === 'bn'
              ? 'অডিও চালাতে ইন্টারনেট সংযোগ অথবা পেজ রিলোড প্রয়োজন।'
              : 'Audio failed to load. Please check your connection.'
          );
          stopAudio();
        }
      );
    },
    [lang, stopAudio, clearTimer, clearWatchTimer, preloadAudio]
  );

  const applyVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      if (cmd.duaSection && cmd.duaSection !== 'azkar') return;
      if (cmd.action === 'stop') {
        stopAudio();
        return;
      }
      if (cmd.audioMode) {
        voiceExplicitBnRef.current = cmd.audioMode === 'arabic-bangla';
        audioModeRef.current = cmd.audioMode;
        setAudioMode(cmd.audioMode);
      }
      let nextStart = rangeStartRef.current;
      if (cmd.rangeStart !== undefined) {
        nextStart = Math.max(1, Math.min(DAILY_AZKAR.length, cmd.rangeStart));
        const nextEnd = Math.max(
          nextStart,
          Math.min(DAILY_AZKAR.length, cmd.rangeEnd ?? nextStart)
        );
        rangeStartRef.current = nextStart;
        rangeEndRef.current = nextEnd;
        setRangeStartPos(nextStart);
        setRangeEndPos(nextEnd);
      }
      if (cmd.action === 'play' || cmd.rangeStart !== undefined) {
        const startId = orderedIdsRef.current[nextStart - 1] ?? orderedIdsRef.current[0] ?? 1;
        playAzkarClip(startId, 'arabic', true);
      }
    },
    [playAzkarClip, stopAudio]
  );

  useEffect(() => {
    const pending = consumePendingDuaCommand('azkar');
    if (pending) applyVoiceCommand(pending);
    return subscribeVoiceCommand(applyVoiceCommand);
  }, [applyVoiceCommand]);

  useEffect(() => {
    const handleExit = () => stopAudio();
    window.addEventListener('tadabbur-app-exit', handleExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', handleExit);
      stopAudio();
    };
  }, [stopAudio]);

  useEffect(() => {
    if (!playingId || !listRef.current) return;
    const card = listRef.current.querySelector<HTMLElement>(
      `[data-azkar-id="${playingId}"]`
    );
    if (card) {
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [playingId]);

  const azkarMap = useMemo(() => {
    const m = new Map<number, DailyAzkarItem>();
    for (const item of DAILY_AZKAR) m.set(item.id, item);
    return m;
  }, []);

  const orderedAzkar = useMemo(
    () =>
      orderedIds
        .map((id) => azkarMap.get(id))
        .filter((d): d is DailyAzkarItem => Boolean(d)),
    [orderedIds, azkarMap]
  );

  const filteredAzkar = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orderedAzkar;
    return orderedAzkar.filter(
      (item, idx) =>
        String(idx + 1) === q ||
        toLocalizedDigits(idx + 1, 'bn') === q ||
        item.verseKey.includes(q) ||
        item.titleBn.toLowerCase().includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.refBn.toLowerCase().includes(q) ||
        item.refEn.toLowerCase().includes(q) ||
        item.arabicUthmani.includes(q) ||
        item.arabicIndopak.includes(q) ||
        item.pronunciationBn.toLowerCase().includes(q) ||
        item.pronunciationEn.toLowerCase().includes(q) ||
        item.meaningBn.toLowerCase().includes(q) ||
        item.meaningEn.toLowerCase().includes(q)
    );
  }, [orderedAzkar, query]);

  const isCustomOrder = useMemo(
    () => orderedIds.some((id, idx) => id !== DEFAULT_ORDERED_IDS[idx]),
    [orderedIds]
  );

  const moveItem = (id: number, direction: 'up' | 'down' | 'top') => {
    setOrderedIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const next = [...prev];
      if (direction === 'top') {
        if (idx === 0) return prev;
        next.splice(idx, 1);
        next.unshift(id);
        return next;
      }
      if (direction === 'up' && idx > 0) {
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
        return next;
      }
      if (direction === 'down' && idx < next.length - 1) {
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
        return next;
      }
      return prev;
    });
  };

  const reorderByDrop = (sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    setOrderedIds((prev) => {
      const fromIdx = prev.indexOf(sourceId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const moveToPosition = (id: number, targetIndex: number) => {
    setOrderedIds((prev) => {
      const fromIdx = prev.indexOf(id);
      const clampedTo = Math.max(0, Math.min(prev.length - 1, targetIndex));
      if (fromIdx === -1 || fromIdx === clampedTo) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(clampedTo, 0, moved);
      return next;
    });
  };

  const handleTogglePlayAll = () => {
    const startIdx = Math.max(0, Math.min(orderedIds.length - 1, rangeStartPos - 1));
    const endIdx = Math.max(startIdx, Math.min(orderedIds.length - 1, rangeEndPos - 1));
    const playingIdx = playingId !== null ? orderedIds.indexOf(playingId) : -1;
    const inSelectedRange = playingIdx >= startIdx && playingIdx <= endIdx;

    const el = audioRef.current;
    if (isSequential && playingId !== null && inSelectedRange) {
      const isSpeakingEn =
        audioPhase === 'meaning' &&
        (audioModeRef.current === 'arabic-english' ||
          (audioModeRef.current === 'arabic-bangla' &&
            lang === 'en' &&
            !voiceExplicitBnRef.current));
      if (isSpeakingEn) {
        if (isPaused) {
          setIsPaused(false);
          playAzkarClip(playingId, 'meaning', true);
        } else {
          setIsPaused(true);
          clearGapTimer();
          azCancelEn();
        }
        return;
      }
      if (!isPaused) {
        setIsPaused(true);
        clearGapTimer();
        if (el) el.pause();
        return;
      }
      if (el && !el.ended && el.src) {
        setIsPaused(false);
        el.muted = false;
        el.play().catch(() => playAzkarClip(playingId, audioPhase, true));
        return;
      }
      if (
        audioPhase === 'arabic' &&
        (audioModeRef.current === 'arabic-bangla' ||
          audioModeRef.current === 'arabic-english')
      ) {
        playAzkarClip(playingId, 'meaning', true);
        return;
      }
      playAzkarClip(playingId, audioPhase, true);
      return;
    }
    const startId =
      playingId !== null && inSelectedRange
        ? playingId
        : orderedIds[startIdx] ?? orderedIds[0] ?? 1;
    playAzkarClip(startId, 'arabic', true);
  };

  const handleTapItemAudio = (id: number) => {
    if (playingId === id && !isSequential) {
      stopAudio();
      return;
    }
    playAzkarClip(id, 'arabic', isSequential);
  };

  const toggleDisplayField = (field: 'arabic' | 'pron' | 'meaning') => {
    const activeCount =
      Number(showArabic) + Number(showPronunciation) + Number(showMeaning);
    if (field === 'arabic') {
      if (showArabic && activeCount <= 1) return;
      setShowArabic((v) => !v);
    } else if (field === 'pron') {
      if (showPronunciation && activeCount <= 1) return;
      setShowPronunciation((v) => !v);
    } else {
      if (showMeaning && activeCount <= 1) return;
      setShowMeaning((v) => !v);
    }
  };

  const handleShareAll = async () => {
    const title =
      lang === 'bn'
        ? 'দৈনন্দিন আজকার ও কুরআনী দোয়া'
        : 'Daily Azkar & Selected Quranic Duas';
    const lines = orderedAzkar
      .map(
        (it, idx) =>
          `${idx + 1}. ${
            lang === 'bn'
              ? `${it.titleBn} (${it.refBn})`
              : `${it.titleEn} (${it.refEn})`
          }\n${
            arabicScript === 'indopak' ? it.arabicIndopak : it.arabicUthmani
          }\n${lang === 'bn' ? it.meaningBn : it.meaningEn}`
      )
      .join('\n\n');
    const txt = `${title}\n\n${lines}\n\nTadabburul Quran · https://tadabbur.vartexengg.com`;
    try {
      if (navigator.share) {
        await navigator.share({
          title,
          text: txt,
          url: 'https://tadabbur.vartexengg.com',
        });
        return;
      }
    } catch {
      // fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(txt);
      setListShared(true);
      window.setTimeout(() => setListShared(false), 2500);
    } catch {
      // ignore
    }
  };

  const activeItem = useMemo(
    () => (playingId ? azkarMap.get(playingId) ?? null : null),
    [playingId, azkarMap]
  );

  return (
    <section
      aria-label={
        lang === 'bn'
          ? 'দৈনন্দিন আজকার ও নির্বাচিত কুরআনী দোয়া'
          : 'Daily Azkar & Selected Quranic Duas'
      }
      className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bn'
              ? 'দৈনন্দিন আজকার ও কুরআনী দোয়া'
              : 'Daily Azkar & Selected Quranic Duas'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? '৩২টি ফযিলতপূর্ণ কুরআনী দোয়া ও সকাল-সন্ধ্যার আজকার · নিজের মতো ক্রম সাজান ও অডিও শুনুন'
              : '32 daily Quranic duas & morning-evening azkar with audio · Customizable order & speed'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsReorderMode((prev) => !prev)}
            aria-pressed={isReorderMode}
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              isReorderMode
                ? 'bg-amber-100 dark:bg-amber-900/40 border-amber-500/60 text-amber-900 dark:text-amber-200'
                : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/40'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isReorderMode
                ? lang === 'bn'
                  ? 'ক্রম সাজানো শেষ'
                  : 'Done Ordering'
                : lang === 'bn'
                ? 'সিকোয়েন্স সাজান'
                : 'Reorder Duas'}
            </span>
          </button>

          {isCustomOrder && (
            <button
              type="button"
              onClick={() => setOrderedIds(DEFAULT_ORDERED_IDS)}
              className="min-h-[38px] px-2.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#07110E] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'মূল ক্রম' : 'Reset Order'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleShareAll}
            className="min-h-[38px] px-3 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {listShared
                ? lang === 'bn'
                  ? 'কপি হয়েছে ✓'
                  : 'Copied ✓'
                : lang === 'bn'
                ? 'সব শেয়ার'
                : 'Share All'}
            </span>
          </button>
        </div>
      </div>

      {/* Sticky Audio Player Bar */}
      <div className="sticky top-14 z-20 -mx-1 px-3.5 py-3 rounded-xl bg-emerald-50/95 dark:bg-[#07110E]/95 backdrop-blur-md border border-emerald-700/20 dark:border-amber-400/25 shadow-md space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlayAll}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
            >
              {isSequential && !isPaused ? (
                <>
                  <Pause className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'bn' ? 'বিরতি' : 'Pause'}</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isSequential && isPaused
                      ? lang === 'bn'
                        ? 'চালু করুন'
                        : 'Resume'
                      : rangeStartPos === 1 && rangeEndPos === totalAzkar
                      ? lang === 'bn'
                        ? 'ক্রম অনুযায়ী সব শুনুন'
                        : 'Play All in Order'
                      : lang === 'bn'
                      ? `ক্রম ${toLocalizedDigits(rangeStartPos, lang)}–${toLocalizedDigits(
                          rangeEndPos,
                          lang
                        )} শুনুন`
                      : `Play #${rangeStartPos}–${rangeEndPos}`}
                  </span>
                </>
              )}
            </button>

            {playingId !== null && (
              <button
                type="button"
                onClick={stopAudio}
                className="min-h-[38px] px-3 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3 h-3 fill-current shrink-0" />
                <span>{lang === 'bn' ? 'থামান' : 'Stop'}</span>
              </button>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label={lang === 'bn' ? 'অডিও অপশন' : 'Audio Option'}
            className="inline-flex items-center rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5"
          >
            {(
              [
                { id: 'arabic', bn: 'শুধু আরবি শুনুন', en: 'Arabic Only' },
                { id: 'arabic-bangla', bn: 'আরবি ও বাংলা অর্থ শুনুন', en: 'Arabic + English' },
              ] as const
            ).map((opt) => {
              const active =
                opt.id === 'arabic' ? audioMode === 'arabic' : audioMode !== 'arabic';
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    voiceExplicitBnRef.current = false;
                    setAudioMode(opt.id);
                  }}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300'
                  }`}
                >
                  {lang === 'bn' ? opt.bn : opt.en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Range Playback Controls (From #X to To #Y + Quick Presets) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-700/10 dark:border-amber-400/10">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-emerald-900 dark:text-amber-200 whitespace-nowrap">
              {lang === 'bn' ? 'শোনার পরিসর:' : 'Range:'}
            </span>
            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <span>{lang === 'bn' ? 'শুরু' : 'From'}</span>
              <select
                value={rangeStartPos}
                onChange={(e) => {
                  const nextStart = Number(e.target.value);
                  const nextEnd = rangeEndPos < nextStart ? nextStart : rangeEndPos;
                  setRangeStartPos(nextStart);
                  if (rangeEndPos < nextStart) setRangeEndPos(nextStart);
                  if (playingId !== null) {
                    const pIdx = orderedIds.indexOf(playingId);
                    if (pIdx < nextStart - 1 || pIdx > nextEnd - 1) {
                      stopAudio();
                    }
                  }
                }}
                aria-label={lang === 'bn' ? 'শুরু আজকার নম্বর' : 'Start azkar position'}
                className="min-h-[30px] px-1.5 rounded-lg bg-white dark:bg-[#0E1D18] border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-bold text-emerald-900 dark:text-amber-200 tabular-nums cursor-pointer"
              >
                {Array.from({ length: totalAzkar }, (_, idx) => idx + 1).map((pos) => (
                  <option key={pos} value={pos}>
                    #{toLocalizedDigits(pos, lang)}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-slate-400">–</span>
            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <span>{lang === 'bn' ? 'শেষ' : 'To'}</span>
              <select
                value={rangeEndPos}
                onChange={(e) => {
                  const nextEnd = Number(e.target.value);
                  const nextStart = rangeStartPos > nextEnd ? nextEnd : rangeStartPos;
                  setRangeEndPos(nextEnd);
                  if (rangeStartPos > nextEnd) setRangeStartPos(nextEnd);
                  if (playingId !== null) {
                    const pIdx = orderedIds.indexOf(playingId);
                    if (pIdx < nextStart - 1 || pIdx > nextEnd - 1) {
                      stopAudio();
                    }
                  }
                }}
                aria-label={lang === 'bn' ? 'শেষ আজকার নম্বর' : 'End azkar position'}
                className="min-h-[30px] px-1.5 rounded-lg bg-white dark:bg-[#0E1D18] border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-bold text-emerald-900 dark:text-amber-200 tabular-nums cursor-pointer"
              >
                {Array.from({ length: totalAzkar }, (_, idx) => idx + 1).map((pos) => (
                  <option key={pos} value={pos} disabled={pos < rangeStartPos}>
                    #{toLocalizedDigits(pos, lang)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[
              { start: 1, end: 5, labelBn: '১–৫', labelEn: '1–5' },
              { start: 1, end: 10, labelBn: '১–১০', labelEn: '1–10' },
              { start: 1, end: 20, labelBn: '১–২০', labelEn: '1–20' },
              { start: 1, end: totalAzkar, labelBn: 'সব (৩২)', labelEn: 'All (32)' },
            ].map((preset) => {
              const isPresetActive =
                rangeStartPos === preset.start && rangeEndPos === preset.end;
              return (
                <button
                  key={`${preset.start}-${preset.end}`}
                  type="button"
                  onClick={() => {
                    setRangeStartPos(preset.start);
                    setRangeEndPos(preset.end);
                    if (playingId !== null) {
                      const pIdx = orderedIds.indexOf(playingId);
                      if (pIdx < preset.start - 1 || pIdx > preset.end - 1) {
                        stopAudio();
                      }
                    }
                  }}
                  className={`min-h-[28px] px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
                    isPresetActive
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300 hover:border-emerald-600/40'
                  }`}
                >
                  {lang === 'bn' ? preset.labelBn : preset.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-emerald-700/10 dark:border-amber-400/10">
          <label className="flex items-center gap-2.5 flex-1 min-w-0">
            <span className="text-xs font-bold text-emerald-900 dark:text-amber-200 whitespace-nowrap">
              {lang === 'bn' ? 'স্পিড:' : 'Speed:'}
            </span>
            <input
              type="range"
              min={0.75}
              max={2.0}
              step={0.05}
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              aria-label={lang === 'bn' ? 'অডিও গতি স্লাইডার' : 'Audio speed slider'}
              className="w-full max-w-[220px] accent-emerald-700 cursor-pointer"
            />
            <span className="text-xs font-bold tabular-nums text-emerald-800 dark:text-amber-300 min-w-[42px]">
              {toLocalizedDigits(playbackRate.toFixed(2), lang)}×
            </span>
          </label>

          <p className="text-[11px] font-medium text-emerald-900 dark:text-amber-200 truncate">
            {activeItem ? (
              <span className="tabular-nums">
                {lang === 'bn'
                  ? `চলছে: ${activeItem.refBn} (${
                      audioPhase === 'meaning' ? 'বাংলা অর্থ' : 'আরবি'
                    })`
                  : `Playing: ${activeItem.refEn} (${
                      audioPhase === 'meaning' ? 'English Meaning' : 'Arabic'
                    })`}
              </span>
            ) : lang === 'bn' ? (
              'ক্রম নম্বর বদলে ইচ্ছামতো সিরিয়াল সাজান'
            ) : (
              'Use position selector on any card to reorder'
            )}
          </p>
        </div>

        {audioError && (
          <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
            {audioError}
          </p>
        )}
      </div>

      {/* Display Toggles, Script Selector & Font Size */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
            {lang === 'bn' ? 'দেখুন:' : 'Show:'}
          </span>
          {(
            [
              { key: 'arabic', active: showArabic, bn: 'আরবি', en: 'Arabic' },
              { key: 'pron', active: showPronunciation, bn: 'উচ্চারণ', en: 'Pronunciation' },
              { key: 'meaning', active: showMeaning, bn: 'অর্থ', en: 'Meaning' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => toggleDisplayField(f.key)}
              aria-pressed={f.active}
              className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                f.active
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#07110E]'
              }`}
            >
              {f.active && <Check className="w-3 h-3 shrink-0" />}
              <span>{lang === 'bn' ? f.bn : f.en}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label={lang === 'bn' ? 'আরবি লিপি' : 'Arabic Script'}
            className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5"
          >
            {(['uthmani', 'indopak'] as const).map((sc) => {
              const active = arabicScript === sc;
              return (
                <button
                  key={sc}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setArabicScript(sc)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300'
                  }`}
                >
                  {sc === 'uthmani'
                    ? lang === 'bn'
                      ? 'উসমানি'
                      : 'Uthmani'
                    : lang === 'bn'
                    ? 'ইন্দো-পাক'
                    : 'Indo-Pak'}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowFontControls((prev) => !prev)}
            aria-expanded={showFontControls}
            className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showFontControls
                ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-600/40 text-emerald-800 dark:text-amber-300'
                : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#07110E]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ফন্ট সাইজ' : 'Font Size'}</span>
          </button>
        </div>
      </div>

      {showFontControls && (
        <div className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-900 dark:text-amber-300">
              {lang === 'bn'
                ? 'আরবি, উচ্চারণ ও অর্থের ফন্ট সাইজ'
                : 'Arabic, Pronunciation & Meaning Font Sizes'}
            </span>
            <button
              type="button"
              onClick={() => setFontPrefs(DEFAULT_FONTS)}
              className="min-h-[30px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0E1D18] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'bn' ? 'ডিফল্ট' : 'Reset'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'আরবি' : 'Arabic'}
                </span>
                <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                  {fontPrefs.arabicSize}px
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={44}
                value={fontPrefs.arabicSize}
                onChange={(e) =>
                  setFontPrefs((p) => ({ ...p, arabicSize: Number(e.target.value) }))
                }
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'বাংলা উচ্চারণ' : 'Pronunciation'}
                </span>
                <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                  {fontPrefs.pronSize}px
                </span>
              </div>
              <input
                type="range"
                min={12}
                max={36}
                value={fontPrefs.pronSize}
                onChange={(e) =>
                  setFontPrefs((p) => ({ ...p, pronSize: Number(e.target.value) }))
                }
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'অর্থ' : 'Meaning'}
                </span>
                <span className="tabular-nums font-bold text-emerald-800 dark:text-amber-300">
                  {fontPrefs.meaningSize}px
                </span>
              </div>
              <input
                type="range"
                min={11}
                max={24}
                value={fontPrefs.meaningSize}
                onChange={(e) =>
                  setFontPrefs((p) => ({ ...p, meaningSize: Number(e.target.value) }))
                }
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>
          </div>
        </div>
      )}

      {isReorderMode && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-500/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
          <span>
            {lang === 'bn'
              ? 'যেকোনো দোয়া উপরে/নিচে সরান বা টেনে ক্রম সাজান — আপনার সাজানো ক্রম অনুযায়ীই অডিও চলবে এবং সেভ থাকবে।'
              : 'Use arrows or drag cards to customize your order — sequential audio follows your custom order.'}
          </span>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            lang === 'bn'
              ? 'আজকার বা দোয়া খুঁজুন (যেমন: হাসবিয়াল্লাহু, দুশ্চিন্তা, ৩:২৬, হাশর)...'
              : 'Search Daily Azkar by title, text, Surah or verse...'
          }
          className="w-full min-h-[40px] pl-9 pr-8 rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 32 Quranic Duas & Azkar List */}
      <div ref={listRef} className="space-y-3">
        {filteredAzkar.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
            {lang === 'bn' ? 'কোনো দোয়া পাওয়া যায়নি।' : 'No matching azkar found.'}
          </p>
        ) : (
          filteredAzkar.map((item) => {
            const isPlaying = playingId === item.id;
            const pos = orderedIds.indexOf(item.id);
            return (
              <div
                key={item.id}
                data-azkar-id={item.id}
                draggable={isReorderMode && !query.trim()}
                onDragStart={() => setDraggedId(item.id)}
                onDragOver={(e) => {
                  if (isReorderMode && draggedId !== null) e.preventDefault();
                }}
                onDrop={() => {
                  if (isReorderMode && draggedId !== null) {
                    reorderByDrop(draggedId, item.id);
                    setDraggedId(null);
                  }
                }}
                onDragEnd={() => setDraggedId(null)}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  isPlaying
                    ? 'bg-amber-50/85 dark:bg-emerald-900/40 border-amber-500/60 dark:border-amber-400/60 ring-1 ring-amber-400/40'
                    : 'bg-slate-50/75 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isReorderMode && !query.trim() && (
                      <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                    )}
                    <label className="inline-flex items-center gap-1 shrink-0">
                      <span className="sr-only">
                        {lang === 'bn' ? 'ক্রম নম্বর বদলান' : 'Change sequence position'}
                      </span>
                      <select
                        value={pos + 1}
                        onChange={(e) =>
                          moveToPosition(item.id, Number(e.target.value) - 1)
                        }
                        title={
                          lang === 'bn'
                            ? 'ক্রম নম্বর নির্বাচন করে অবস্থান বদলান'
                            : 'Select position to reorder'
                        }
                        className="h-7 pl-2 pr-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold tabular-nums cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
                      >
                        {orderedIds.map((_, kIdx) => (
                          <option
                            key={kIdx}
                            value={kIdx + 1}
                            className="bg-white dark:bg-[#0E1D18] text-slate-900 dark:text-slate-100"
                          >
                            #{toLocalizedDigits(kIdx + 1, lang)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {lang === 'bn' ? item.titleBn : item.titleEn}
                      </p>
                      <span className="text-[11px] font-semibold text-emerald-800 dark:text-amber-300 tabular-nums truncate block">
                        {lang === 'bn' ? item.refBn : item.refEn}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!query.trim() && (
                      <div className="inline-flex items-center gap-1 mr-0.5">
                        {isReorderMode && (
                          <button
                            type="button"
                            onClick={() => moveItem(item.id, 'top')}
                            disabled={pos === 0}
                            title={lang === 'bn' ? 'সবার উপরে নিন' : 'Move to top'}
                            className="min-h-[34px] min-w-[34px] rounded-lg border border-amber-500/40 bg-white dark:bg-[#0E1D18] text-amber-800 dark:text-amber-300 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowUpToLine className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => moveItem(item.id, 'up')}
                          disabled={pos === 0}
                          aria-label={lang === 'bn' ? 'এক ধাপ উপরে' : 'Move up'}
                          title={lang === 'bn' ? 'এক ধাপ উপরে' : 'Move up'}
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(item.id, 'down')}
                          disabled={pos === orderedIds.length - 1}
                          aria-label={lang === 'bn' ? 'এক ধাপ নিচে' : 'Move down'}
                          title={lang === 'bn' ? 'এক ধাপ নিচে' : 'Move down'}
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleTapItemAudio(item.id)}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isPlaying && !isPaused
                          ? 'bg-amber-500 border-amber-500 text-emerald-950'
                          : 'bg-white dark:bg-[#0E1D18] border-emerald-950/15 dark:border-emerald-200/15 text-emerald-800 dark:text-amber-300 hover:border-emerald-600/50'
                      }`}
                    >
                      <Volume2
                        className={`w-3.5 h-3.5 ${
                          isPlaying && !isPaused ? 'animate-pulse' : ''
                        }`}
                      />
                      <span>
                        {isPlaying && !isPaused
                          ? lang === 'bn'
                            ? 'চলছে'
                            : 'Playing'
                          : lang === 'bn'
                          ? 'শুনুন'
                          : 'Play'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareItem(item)}
                      title={lang === 'bn' ? 'দোয়াটি শেয়ার করুন' : 'Share Dua'}
                      className="min-h-[34px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300 hover:border-emerald-600/50 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {lang === 'bn' ? 'শেয়ার' : 'Share'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onOpenQuranLocation(item.chapterId, item.verseNumber)
                      }
                      title={
                        lang === 'bn'
                          ? 'কুরআনে পুরো আয়াত দেখুন'
                          : 'Open full Ayah in Quran'
                      }
                      className="min-h-[34px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {lang === 'bn' ? 'আয়াত' : 'Ayah'}
                      </span>
                    </button>
                  </div>
                </div>

                {showArabic && (
                  <p
                    dir="rtl"
                    style={{ fontSize: `${fontPrefs.arabicSize}px` }}
                    className={`${
                      arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
                    } text-right font-bold leading-[1.8] text-emerald-950 dark:text-slate-50`}
                  >
                    {arabicScript === 'indopak'
                      ? item.arabicIndopak
                      : item.arabicUthmani}
                  </p>
                )}

                {(showPronunciation || showMeaning) && (
                  <div className="space-y-2 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10">
                    {showPronunciation && (
                      <p
                        style={{ fontSize: `${fontPrefs.pronSize}px` }}
                        className="font-semibold text-emerald-900 dark:text-amber-200 leading-relaxed"
                      >
                        {lang === 'bn' ? item.pronunciationBn : item.pronunciationEn}
                      </p>
                    )}
                    {showMeaning && (
                      <p
                        style={{ fontSize: `${fontPrefs.meaningSize}px` }}
                        className="text-slate-700 dark:text-slate-300 leading-relaxed"
                      >
                        {lang === 'bn' ? item.meaningBn : item.meaningEn}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {shareItem && (
        <DuaShareModal
          lang={lang}
          item={shareItem}
          sectionTitle={lang === 'bn' ? 'ডেইলি আজকার' : 'Daily Azkar'}
          arabicScript={arabicScript}
          onClose={() => setShareItem(null)}
        />
      )}
    </section>
  );
};
