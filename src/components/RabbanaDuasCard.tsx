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
import { RABBANA_DUAS, RabbanaDuaItem } from '../data/rabbanaDuas';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { speakEnglishMale, stopEnglishSpeech } from '../utils/englishSpeech';
import { ParsedVoiceCommand } from '../utils/voiceCommandParser';
import { consumePendingDuaCommand, subscribeVoiceCommand } from '../voiceAppBridge';
import { DuaShareModal } from './DuaShareModal';

interface RabbanaDuasCardProps {
  lang: LanguageCode;
  onOpenQuranLocation: (chapterId: number, verseNumber?: number | null) => void;
}

type RabbanaAudioMode = 'arabic' | 'arabic-bangla' | 'arabic-english';
type RabbanaAudioPhase = 'arabic' | 'meaning';

interface RabbanaFontPrefs {
  arabicSize: number;
  pronSize: number;
  meaningSize: number;
}

interface StoredRabbanaPrefs {
  script: ArabicScriptType;
  fonts: RabbanaFontPrefs;
  showArabic: boolean;
  showPronunciation: boolean;
  showMeaning: boolean;
  audioMode: RabbanaAudioMode;
  playbackRate: number;
  orderedIds: number[];
  rangeStartPos?: number;
  rangeEndPos?: number;
}

const STORAGE_KEY = 'tadabbur_rabbana_prefs_v1';

const DEFAULT_FONTS: RabbanaFontPrefs = {
  arabicSize: 28,
  pronSize: 15,
  meaningSize: 14,
};

const DEFAULT_ORDERED_IDS: number[] = RABBANA_DUAS.map((d) => d.id);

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

function readPrefs(): Partial<StoredRabbanaPrefs> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<StoredRabbanaPrefs>) : {};
  } catch {
    return {};
  }
}

export const RabbanaDuasCard: React.FC<RabbanaDuasCardProps> = ({
  lang,
  onOpenQuranLocation,
}) => {
  const initial = useMemo(() => readPrefs(), []);

  const [arabicScript, setArabicScript] = useState<ArabicScriptType>(
    initial.script === 'indopak' ? 'indopak' : 'uthmani'
  );
  const [fontPrefs, setFontPrefs] = useState<RabbanaFontPrefs>(() => ({
    arabicSize: Number(initial.fonts?.arabicSize) || DEFAULT_FONTS.arabicSize,
    pronSize: Number(initial.fonts?.pronSize) || DEFAULT_FONTS.pronSize,
    meaningSize: Number(initial.fonts?.meaningSize) || DEFAULT_FONTS.meaningSize,
  }));
  const [showArabic, setShowArabic] = useState<boolean>(
    initial.showArabic !== undefined ? Boolean(initial.showArabic) : true
  );
  const [showPronunciation, setShowPronunciation] = useState<boolean>(
    initial.showPronunciation !== undefined ? Boolean(initial.showPronunciation) : true
  );
  const [showMeaning, setShowMeaning] = useState<boolean>(
    initial.showMeaning !== undefined ? Boolean(initial.showMeaning) : true
  );
  const [audioMode, setAudioMode] = useState<RabbanaAudioMode>(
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

  const totalDuas = RABBANA_DUAS.length;
  const [rangeStartPos, setRangeStartPos] = useState<number>(() => {
    const s = Number(initial.rangeStartPos);
    return Number.isInteger(s) && s >= 1 && s <= RABBANA_DUAS.length ? s : 1;
  });
  const [rangeEndPos, setRangeEndPos] = useState<number>(() => {
    const s = Number(initial.rangeStartPos);
    const startVal = Number.isInteger(s) && s >= 1 && s <= RABBANA_DUAS.length ? s : 1;
    const e = Number(initial.rangeEndPos);
    return Number.isInteger(e) && e >= startVal && e <= RABBANA_DUAS.length
      ? e
      : RABBANA_DUAS.length;
  });

  const [showFontControls, setShowFontControls] = useState(false);
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [shareItem, setShareItem] = useState<RabbanaDuaItem | null>(null);
  const [listShared, setListShared] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadedAudioRef = useRef<{ url: string; el: HTMLAudioElement } | null>(null);
  const sequentialRef = useRef(false);
  const playbackRateRef = useRef(playbackRate);
  const audioModeRef = useRef(audioMode);
  const voiceExplicitBnRef = useRef(false);
  const orderedIdsRef = useRef(orderedIds);
  const rangeStartRef = useRef(rangeStartPos);
  const rangeEndRef = useRef(rangeEndPos);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [playingId, setPlayingId] = useState<number | null>(null);
  const [audioPhase, setAudioPhase] = useState<RabbanaAudioPhase>('arabic');
  const [isSequential, setIsSequential] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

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
      const payload: StoredRabbanaPrefs = {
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
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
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
    sequentialRef.current = false;
    setIsSequential(false);
    setPlayingId(null);
    setAudioPhase('arabic');
    setIsPaused(false);
    setAudioError(null);
    stopEnglishSpeech();
    const el = audioRef.current;
    if (el) {
      el.onended = null;
      el.onerror = null;
      el.pause();
      try {
        el.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (preloadedAudioRef.current) {
      preloadedAudioRef.current.el.pause();
      preloadedAudioRef.current = null;
    }
  }, []);

  const preloadAudioUrl = useCallback((url: string) => {
    if (preloadedAudioRef.current?.url === url) return;
    const nextEl = new Audio(url);
    nextEl.preload = 'auto';
    nextEl.preservesPitch = true;
    nextEl.load();
    preloadedAudioRef.current = { url, el: nextEl };
  }, []);

  const playDuaClip = useCallback(
    (duaId: number, phase: RabbanaAudioPhase, continueSequential: boolean) => {
      if (duaId < 1 || duaId > RABBANA_DUAS.length) {
        stopAudio();
        return;
      }
      setAudioError(null);
      stopEnglishSpeech();

      const prevEl = audioRef.current;
      if (prevEl) {
        prevEl.onended = null;
        prevEl.onerror = null;
        prevEl.pause();
      }

      const getNextOrderedId = (currentId: number): number | null => {
        const order = orderedIdsRef.current;
        const idx = order.indexOf(currentId);
        const maxIdx = Math.min(order.length - 1, Math.max(0, rangeEndRef.current - 1));
        if (idx === -1 || idx >= maxIdx) return null;
        return order[idx + 1];
      };

      const speakEnMeaning =
        audioModeRef.current === 'arabic-english' ||
        (audioModeRef.current === 'arabic-bangla' &&
          lang === 'en' &&
          !voiceExplicitBnRef.current);

      if (phase === 'meaning' && speakEnMeaning) {
        const item = RABBANA_DUAS.find((d) => d.id === duaId);
        sequentialRef.current = continueSequential;
        setIsSequential(continueSequential);
        setPlayingId(duaId);
        setAudioPhase('meaning');
        setIsPaused(false);

        if (continueSequential) {
          const nextId = getNextOrderedId(duaId);
          if (nextId !== null) preloadAudioUrl(`/rabbana-audio/ar/${nextId}.mp3`);
        }

        speakEnglishMale(item?.meaningEn || '', playbackRateRef.current, () => {
          const nextId = sequentialRef.current ? getNextOrderedId(duaId) : null;
          if (nextId !== null) {
            playDuaClip(nextId, 'arabic', true);
          } else {
            stopAudio();
          }
        });
        return;
      }

      const localPath =
        phase === 'meaning'
          ? `/rabbana-audio/bn/${duaId}.mp3`
          : `/rabbana-audio/ar/${duaId}.mp3`;
      const fallbackUrl = `https://tadabbur.vartexengg.com${localPath}`;

      let el: HTMLAudioElement;
      if (preloadedAudioRef.current?.url === localPath) {
        el = preloadedAudioRef.current.el;
        preloadedAudioRef.current = null;
      } else {
        el = prevEl ?? new Audio();
        el.preload = 'auto';
        el.src = localPath;
        try {
          el.load();
        } catch {
          // ignore
        }
      }

      el.preservesPitch = true;
      el.playbackRate = playbackRateRef.current;
      audioRef.current = el;

      sequentialRef.current = continueSequential;
      setIsSequential(continueSequential);
      setPlayingId(duaId);
      setAudioPhase(phase);
      setIsPaused(false);

      el.onended = () => {
        if (
          phase === 'arabic' &&
          (audioModeRef.current === 'arabic-bangla' ||
            audioModeRef.current === 'arabic-english')
        ) {
          playDuaClip(duaId, 'meaning', sequentialRef.current);
          return;
        }
        const nextId = sequentialRef.current ? getNextOrderedId(duaId) : null;
        if (nextId !== null) {
          playDuaClip(nextId, 'arabic', true);
        } else {
          stopAudio();
        }
      };

      let triedRemote = false;
      el.onerror = () => {
        if (!triedRemote && el.src !== fallbackUrl) {
          triedRemote = true;
          el.src = fallbackUrl;
          try {
            el.load();
          } catch {
            // ignore
          }
          el.play().catch(() => {
            setAudioError(
              lang === 'bn'
                ? 'অডিও প্লে করতে আবার ট্যাপ করুন।'
                : 'Tap again to play audio.'
            );
            setIsPaused(true);
          });
          return;
        }
        setAudioError(
          lang === 'bn'
            ? 'অডিও চালাতে ইন্টারনেট সংযোগ অথবা পেজ রিলোড প্রয়োজন।'
            : 'Audio failed to load. Please check your connection.'
        );
        stopAudio();
      };

      try {
        el.currentTime = 0;
      } catch {
        // ignore
      }

      el.play().catch(() => {
        setAudioError(
          lang === 'bn'
            ? 'অডিও প্লে করতে আবার ট্যাপ করুন।'
            : 'Tap again to play audio.'
        );
        setIsPaused(true);
      });

      if (
        phase === 'arabic' &&
        (audioModeRef.current === 'arabic-bangla' && (lang === 'bn' || voiceExplicitBnRef.current))
      ) {
        preloadAudioUrl(`/rabbana-audio/bn/${duaId}.mp3`);
      } else if (continueSequential) {
        const nextId = getNextOrderedId(duaId);
        if (nextId !== null) {
          preloadAudioUrl(`/rabbana-audio/ar/${nextId}.mp3`);
        }
      }
    },
    [lang, preloadAudioUrl, stopAudio]
  );

  const applyVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      if (cmd.duaSection && cmd.duaSection !== 'rabbana') return;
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
        nextStart = Math.max(1, Math.min(RABBANA_DUAS.length, cmd.rangeStart));
        const nextEnd = Math.max(
          nextStart,
          Math.min(RABBANA_DUAS.length, cmd.rangeEnd ?? nextStart)
        );
        rangeStartRef.current = nextStart;
        rangeEndRef.current = nextEnd;
        setRangeStartPos(nextStart);
        setRangeEndPos(nextEnd);
      }
      if (cmd.action === 'play' || cmd.rangeStart !== undefined) {
        const startId = orderedIdsRef.current[nextStart - 1] ?? orderedIdsRef.current[0] ?? 1;
        playDuaClip(startId, 'arabic', true);
      }
    },
    [playDuaClip, stopAudio]
  );

  useEffect(() => {
    const pending = consumePendingDuaCommand('rabbana');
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
    const target = listRef.current.querySelector<HTMLElement>(
      `[data-rabbana-id="${playingId}"]`
    );
    if (target) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [playingId]);

  const duaMap = useMemo(() => {
    const m = new Map<number, RabbanaDuaItem>();
    for (const d of RABBANA_DUAS) m.set(d.id, d);
    return m;
  }, []);

  const orderedDuas = useMemo(() => {
    return orderedIds
      .map((id) => duaMap.get(id))
      .filter((d): d is RabbanaDuaItem => Boolean(d));
  }, [orderedIds, duaMap]);

  const filteredDuas = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orderedDuas;
    return orderedDuas.filter(
      (item, idx) =>
        String(idx + 1) === q ||
        toLocalizedDigits(idx + 1, 'bn') === q ||
        item.verseKey.includes(q) ||
        item.refBn.toLowerCase().includes(q) ||
        item.refEn.toLowerCase().includes(q) ||
        item.arabicUthmani.includes(q) ||
        item.arabicIndopak.includes(q) ||
        item.pronunciationBn.toLowerCase().includes(q) ||
        item.pronunciationEn.toLowerCase().includes(q) ||
        item.meaningBn.toLowerCase().includes(q) ||
        item.meaningEn.toLowerCase().includes(q)
    );
  }, [orderedDuas, query]);

  const isCustomOrder = useMemo(
    () => orderedIds.some((id, idx) => id !== DEFAULT_ORDERED_IDS[idx]),
    [orderedIds]
  );

  const moveDua = (id: number, direction: 'up' | 'down' | 'top') => {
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

  const moveDuaToPosition = (id: number, targetIndex: number) => {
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
          playDuaClip(playingId, 'meaning', true);
        } else {
          setIsPaused(true);
          stopEnglishSpeech();
        }
        return;
      }
      if (el) {
        if (isPaused) {
          setIsPaused(false);
          el.play().catch(() => {
            if (playingId !== null) playDuaClip(playingId, audioPhase, true);
          });
        } else {
          setIsPaused(true);
          el.pause();
        }
        return;
      }
    }
    const startId =
      playingId !== null && inSelectedRange
        ? playingId
        : orderedIds[startIdx] ?? orderedIds[0] ?? 1;
    playDuaClip(startId, 'arabic', true);
  };

  const handleTapDuaAudio = (id: number) => {
    if (playingId === id && !isSequential) {
      stopAudio();
      return;
    }
    playDuaClip(id, 'arabic', isSequential);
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

  const activeDua = useMemo(
    () => (playingId ? duaMap.get(playingId) ?? null : null),
    [playingId, duaMap]
  );

  return (
    <section
      aria-label={
        lang === 'bn' ? 'কুরআনের ৪০টি রাব্বানা দোয়া' : '40 Rabbana Duas from the Quran'
      }
      className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bn'
              ? 'কুরআনের ৪০টি রাব্বানা দোয়া'
              : '40 Rabbana Duas of the Holy Quran'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'শুধু “রাব্বানা” থেকে তেলাওয়াত ও বাংলা অর্থ অডিও · নিজের মতো ক্রম সাজান'
              : 'Recited from Rabbana with Arabic & English meaning audio · Customizable order & speed'}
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
            onClick={async () => {
              const title =
                lang === 'bn'
                  ? 'কুরআনের ৪০টি রাব্বানা দোয়া'
                  : '40 Rabbana Duas of the Holy Quran';
              const lines = filteredDuas
                .map(
                  (it, idx) =>
                    `${idx + 1}. ${lang === 'bn' ? it.refBn : it.refEn}\n${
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
                // ignore
              }
              try {
                await navigator.clipboard.writeText(txt);
                setListShared(true);
                window.setTimeout(() => setListShared(false), 2500);
              } catch {
                // ignore
              }
            }}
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

      {/* Sticky Opening Audio Player + Speed Slider + Audio Mode Switch */}
      <div className="sticky top-14 z-20 -mx-1 px-3.5 py-3 rounded-xl bg-emerald-50/95 dark:bg-[#07110E]/95 backdrop-blur-md border border-emerald-700/20 dark:border-amber-400/25 shadow-md space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlayAll}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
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
                      : rangeStartPos === 1 && rangeEndPos === totalDuas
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

          {/* Audio Mode Selection */}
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
                aria-label={lang === 'bn' ? 'শুরু দোয়া নম্বর' : 'Start dua position'}
                className="min-h-[30px] px-1.5 rounded-lg bg-white dark:bg-[#0E1D18] border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-bold text-emerald-900 dark:text-amber-200 tabular-nums cursor-pointer"
              >
                {Array.from({ length: totalDuas }, (_, idx) => idx + 1).map((pos) => (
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
                aria-label={lang === 'bn' ? 'শেষ দোয়া নম্বর' : 'End dua position'}
                className="min-h-[30px] px-1.5 rounded-lg bg-white dark:bg-[#0E1D18] border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-bold text-emerald-900 dark:text-amber-200 tabular-nums cursor-pointer"
              >
                {Array.from({ length: totalDuas }, (_, idx) => idx + 1).map((pos) => (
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
              { start: 1, end: 30, labelBn: '১–৩০', labelEn: '1–30' },
              { start: 1, end: totalDuas, labelBn: 'সব (৪০)', labelEn: 'All (40)' },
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

        {/* Speed Slider + Playing Status */}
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
            {activeDua ? (
              <span className="tabular-nums">
                {lang === 'bn'
                  ? `চলছে: ${activeDua.refBn} (${
                      audioPhase === 'meaning' ? 'বাংলা অর্থ' : 'আরবি'
                    })`
                  : `Playing: ${activeDua.refEn} (${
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

      {/* Display Toggles, Script Selector & Font Size Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Visibility Toggles */}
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
          {/* Script Toggle */}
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
                : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#07110E]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'ফন্ট সাইজ' : 'Font Size'}</span>
          </button>
        </div>
      </div>

      {/* Font Size Sliders */}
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

      {/* Reorder Helper Tip */}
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
              ? 'দোয়া খুঁজুন (যেমন: রাব্বানা আতিনা, হাবলানা, ২:২০১)...'
              : 'Search Rabbana dua by text, Surah or verse...'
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

      {/* 40 Duas List */}
      <div ref={listRef} className="space-y-3">
        {filteredDuas.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-8">
            {lang === 'bn' ? 'কোনো দোয়া পাওয়া যায়নি।' : 'No matching duas found.'}
          </p>
        ) : (
          filteredDuas.map((dua) => {
            const isCurrent = playingId === dua.id;
            const fullIdx = orderedIds.indexOf(dua.id);
            return (
              <div
                key={dua.id}
                data-rabbana-id={dua.id}
                draggable={isReorderMode && !query.trim()}
                onDragStart={() => setDraggedId(dua.id)}
                onDragOver={(e) => {
                  if (isReorderMode && draggedId !== null) e.preventDefault();
                }}
                onDrop={() => {
                  if (isReorderMode && draggedId !== null) {
                    reorderByDrop(draggedId, dua.id);
                    setDraggedId(null);
                  }
                }}
                onDragEnd={() => setDraggedId(null)}
                className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                  isCurrent
                    ? 'bg-amber-50/85 dark:bg-emerald-900/40 border-amber-500/60 dark:border-amber-400/60 ring-1 ring-amber-400/40'
                    : 'bg-slate-50/75 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10'
                }`}
              >
                {/* Top Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isReorderMode && !query.trim() && (
                      <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                    )}
                    <label className="inline-flex items-center gap-1 shrink-0">
                      <span className="sr-only">
                        {lang === 'bn' ? 'ক্রম নম্বর বদলান' : 'Change sequence position'}
                      </span>
                      <select
                        value={fullIdx + 1}
                        onChange={(e) =>
                          moveDuaToPosition(dua.id, Number(e.target.value) - 1)
                        }
                        title={
                          lang === 'bn'
                            ? 'ক্রম নম্বর নির্বাচন করে অবস্থান বদলান'
                            : 'Select position to reorder'
                        }
                        className="h-7 pl-2 pr-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold tabular-nums cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
                      >
                        {orderedIds.map((_, posIdx) => (
                          <option
                            key={posIdx}
                            value={posIdx + 1}
                            className="bg-white dark:bg-[#0E1D18] text-slate-900 dark:text-slate-100"
                          >
                            #{toLocalizedDigits(posIdx + 1, lang)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="text-xs font-semibold text-emerald-800 dark:text-amber-300 tabular-nums truncate">
                      {lang === 'bn' ? dua.refBn : dua.refEn}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!query.trim() && (
                      <div className="inline-flex items-center gap-1 mr-0.5">
                        {isReorderMode && (
                          <button
                            type="button"
                            onClick={() => moveDua(dua.id, 'top')}
                            disabled={fullIdx === 0}
                            title={lang === 'bn' ? 'সবার উপরে নিন' : 'Move to top'}
                            className="min-h-[34px] min-w-[34px] rounded-lg border border-amber-500/40 bg-white dark:bg-[#0E1D18] text-amber-800 dark:text-amber-300 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowUpToLine className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => moveDua(dua.id, 'up')}
                          disabled={fullIdx === 0}
                          aria-label={lang === 'bn' ? 'এক ধাপ উপরে' : 'Move up'}
                          title={lang === 'bn' ? 'এক ধাপ উপরে' : 'Move up'}
                          className="min-h-[34px] min-w-[34px] rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDua(dua.id, 'down')}
                          disabled={fullIdx === orderedIds.length - 1}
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
                      onClick={() => handleTapDuaAudio(dua.id)}
                      className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isCurrent && !isPaused
                          ? 'bg-amber-500 border-amber-500 text-emerald-950'
                          : 'bg-white dark:bg-[#0E1D18] border-emerald-950/15 dark:border-emerald-200/15 text-emerald-800 dark:text-amber-300 hover:border-emerald-600/50'
                      }`}
                    >
                      <Volume2
                        className={`w-3.5 h-3.5 ${
                          isCurrent && !isPaused ? 'animate-pulse' : ''
                        }`}
                      />
                      <span>
                        {isCurrent && !isPaused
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
                      onClick={() => setShareItem(dua)}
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
                      onClick={() => onOpenQuranLocation(dua.chapterId, dua.verseNumber)}
                      title={lang === 'bn' ? 'কুরআনে পুরো আয়াত দেখুন' : 'Open full Ayah in Quran'}
                      className="min-h-[34px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {lang === 'bn' ? 'আয়াত' : 'Ayah'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Arabic */}
                {showArabic && (
                  <p
                    dir="rtl"
                    style={{ fontSize: `${fontPrefs.arabicSize}px` }}
                    className={`${
                      arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
                    } text-right font-bold leading-[1.8] text-emerald-950 dark:text-slate-50`}
                  >
                    {arabicScript === 'indopak' ? dua.arabicIndopak : dua.arabicUthmani}
                  </p>
                )}

                {/* Pronunciation & Meaning */}
                {(showPronunciation || showMeaning) && (
                  <div className="space-y-2 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10">
                    {showPronunciation && (
                      <p
                        style={{ fontSize: `${fontPrefs.pronSize}px` }}
                        className="font-semibold text-emerald-900 dark:text-amber-200 leading-relaxed"
                      >
                        {lang === 'bn' ? dua.pronunciationBn : dua.pronunciationEn}
                      </p>
                    )}
                    {showMeaning && (
                      <p
                        style={{ fontSize: `${fontPrefs.meaningSize}px` }}
                        className="text-slate-700 dark:text-slate-300 leading-relaxed"
                      >
                        {lang === 'bn' ? dua.meaningBn : dua.meaningEn}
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
          sectionTitle=""
          arabicScript={arabicScript}
          onClose={() => setShareItem(null)}
        />
      )}
    </section>
  );
};
