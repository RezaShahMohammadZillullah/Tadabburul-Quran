import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  GripVertical,
  ListOrdered,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { ASMAUL_HUSNA, AsmaulHusnaItem } from '../data/asmaulHusna';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { speakEnglishMale, stopEnglishSpeech } from '../utils/englishSpeech';
import { ParsedVoiceCommand } from '../utils/voiceCommandParser';
import { consumePendingDuaCommand, subscribeVoiceCommand } from '../voiceAppBridge';
import {
  AsmaulHusnaFontPrefs,
  AsmaulHusnaShareModal,
} from './AsmaulHusnaShareModal';

interface AsmaulHusnaCardProps {
  lang: LanguageCode;
}

const PREFS_STORAGE_KEY = 'tadabbur_asmaul_husna_prefs_v1';

const DEFAULT_FONT_PREFS: AsmaulHusnaFontPrefs = {
  arabicSize: 28,
  pronSize: 15,
  meaningSize: 13,
};

type AsmaAudioMode = 'arabic' | 'arabic-bangla' | 'arabic-english';
type AsmaAudioPhase = 'arabic' | 'meaning';

interface StoredAsmaulPrefs {
  script: ArabicScriptType;
  fonts: AsmaulHusnaFontPrefs;
  playbackRate?: number;
  audioMode?: AsmaAudioMode;
  orderedIds?: number[];
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 1.75, 2, 0.85] as const;
const DEFAULT_PLAYBACK_RATE = 1.25;
const DEFAULT_ORDERED_IDS: number[] = ASMAUL_HUSNA.map((n) => n.id);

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

function readStoredPrefs(): Partial<StoredAsmaulPrefs> {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<StoredAsmaulPrefs>) : {};
  } catch {
    return {};
  }
}

export const AsmaulHusnaCard: React.FC<AsmaulHusnaCardProps> = ({ lang }) => {
  const initialPrefs = useMemo(() => readStoredPrefs(), []);

  const [arabicScript, setArabicScript] = useState<ArabicScriptType>(
    initialPrefs.script === 'indopak' ? 'indopak' : 'uthmani'
  );

  const [fontPrefs, setFontPrefs] = useState<AsmaulHusnaFontPrefs>(() => ({
    arabicSize: Number(initialPrefs.fonts?.arabicSize) || DEFAULT_FONT_PREFS.arabicSize,
    pronSize: Number(initialPrefs.fonts?.pronSize) || DEFAULT_FONT_PREFS.pronSize,
    meaningSize: Number(initialPrefs.fonts?.meaningSize) || DEFAULT_FONT_PREFS.meaningSize,
  }));

  const [orderedIds, setOrderedIds] = useState<number[]>(() =>
    normalizeOrder(initialPrefs.orderedIds)
  );
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [draggedId, setDraggedId] = useState<number | null>(null);

  const [showFontControls, setShowFontControls] = useState(false);
  const [query, setQuery] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showExpandedModal, setShowExpandedModal] = useState(false);

  // Real Human Arabic + Bangla/English Meaning Audio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadedAudioRef = useRef<{ url: string; el: HTMLAudioElement } | null>(null);
  const sequentialRef = useRef(false);
  const playbackRateRef = useRef<number>(DEFAULT_PLAYBACK_RATE);
  const orderedIdsRef = useRef<number[]>(orderedIds);
  const cardListRef = useRef<HTMLDivElement | null>(null);
  const modalListRef = useRef<HTMLDivElement | null>(null);

  const [audioMode, setAudioMode] = useState<AsmaAudioMode>(
    initialPrefs.audioMode === 'arabic-english'
      ? 'arabic-english'
      : initialPrefs.audioMode === 'arabic-bangla'
      ? 'arabic-bangla'
      : 'arabic'
  );
  const audioModeRef = useRef<AsmaAudioMode>(audioMode);
  const voiceExplicitBnRef = useRef(false);
  const voiceRangeEndIdxRef = useRef<number | null>(null);

  const [playingId, setPlayingId] = useState<number | null>(null);
  const [audioPhase, setAudioPhase] = useState<AsmaAudioPhase>('arabic');
  const [isSequential, setIsSequential] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    const rate = initialPrefs.playbackRate;
    return typeof rate === 'number' && (SPEED_OPTIONS as readonly number[]).includes(rate)
      ? rate
      : DEFAULT_PLAYBACK_RATE;
  });
  const [audioError, setAudioError] = useState<string | null>(null);

  const nameMap = useMemo(() => {
    const map = new Map<number, AsmaulHusnaItem>();
    for (const item of ASMAUL_HUSNA) map.set(item.id, item);
    return map;
  }, []);

  const orderedNames = useMemo(
    () =>
      orderedIds
        .map((id) => nameMap.get(id))
        .filter((item): item is AsmaulHusnaItem => Boolean(item)),
    [orderedIds, nameMap]
  );

  const isCustomOrder = useMemo(
    () => orderedIds.some((id, idx) => id !== DEFAULT_ORDERED_IDS[idx]),
    [orderedIds]
  );

  useEffect(() => {
    audioModeRef.current = audioMode;
  }, [audioMode]);

  useEffect(() => {
    orderedIdsRef.current = orderedIds;
  }, [orderedIds]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    try {
      const payload: StoredAsmaulPrefs = {
        script: arabicScript,
        fonts: fontPrefs,
        playbackRate,
        audioMode,
        orderedIds,
      };
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [arabicScript, fontPrefs, playbackRate, audioMode, orderedIds]);

  const stopAudio = useCallback(() => {
    sequentialRef.current = false;
    voiceRangeEndIdxRef.current = null;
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

  const playClip = useCallback(
    (nameId: number, phase: AsmaAudioPhase, continueSequential: boolean) => {
      const item = nameMap.get(nameId);
      if (!item) {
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
        const maxIdx =
          voiceRangeEndIdxRef.current !== null
            ? Math.min(order.length - 1, Math.max(0, voiceRangeEndIdxRef.current))
            : order.length - 1;
        if (idx === -1 || idx >= maxIdx) return null;
        return order[idx + 1];
      };

      const speakEnMeaning =
        audioModeRef.current === 'arabic-english' ||
        (audioModeRef.current === 'arabic-bangla' &&
          lang === 'en' &&
          !voiceExplicitBnRef.current);

      if (phase === 'meaning' && speakEnMeaning) {
        sequentialRef.current = continueSequential;
        setIsSequential(continueSequential);
        setPlayingId(nameId);
        setAudioPhase('meaning');
        setIsPaused(false);

        if (continueSequential) {
          const nextId = getNextOrderedId(nameId);
          if (nextId !== null) preloadAudioUrl(`/asma-audio/${nextId}.mp3`);
        }

        const spoken = `${item.pronunciationEn}. ${item.meaningEn}`;
        speakEnglishMale(spoken, playbackRateRef.current, () => {
          const nextId = sequentialRef.current ? getNextOrderedId(nameId) : null;
          if (nextId !== null) {
            playClip(nextId, 'arabic', true);
          } else {
            stopAudio();
          }
        });
        return;
      }

      const url =
        phase === 'meaning'
          ? `/asma-bn-audio/${nameId}.mp3`
          : `/asma-audio/${nameId}.mp3`;

      let el: HTMLAudioElement;
      if (preloadedAudioRef.current?.url === url) {
        el = preloadedAudioRef.current.el;
        preloadedAudioRef.current = null;
      } else {
        el = prevEl ?? new Audio();
        el.preload = 'auto';
        el.src = url;
      }

      el.preservesPitch = true;
      el.playbackRate = playbackRateRef.current;
      audioRef.current = el;

      sequentialRef.current = continueSequential;
      setIsSequential(continueSequential);
      setPlayingId(nameId);
      setAudioPhase(phase);
      setIsPaused(false);

      el.onended = () => {
        if (
          phase === 'arabic' &&
          (audioModeRef.current === 'arabic-bangla' ||
            audioModeRef.current === 'arabic-english')
        ) {
          playClip(nameId, 'meaning', sequentialRef.current);
          return;
        }
        const nextId = sequentialRef.current ? getNextOrderedId(nameId) : null;
        if (nextId !== null) {
          playClip(nextId, 'arabic', true);
        } else {
          stopAudio();
        }
      };

      el.onerror = () => {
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
        // ignore if metadata not loaded yet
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
        audioModeRef.current === 'arabic-bangla' &&
        (lang === 'bn' || voiceExplicitBnRef.current)
      ) {
        preloadAudioUrl(`/asma-bn-audio/${nameId}.mp3`);
      } else if (continueSequential) {
        const nextId = getNextOrderedId(nameId);
        if (nextId !== null) {
          preloadAudioUrl(`/asma-audio/${nextId}.mp3`);
        }
      }
    },
    [lang, nameMap, preloadAudioUrl, stopAudio]
  );

  const applyVoiceCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      if (cmd.duaSection && cmd.duaSection !== 'asma') return;
      if (cmd.action === 'stop') {
        stopAudio();
        return;
      }
      if (cmd.audioMode) {
        voiceExplicitBnRef.current = cmd.audioMode === 'arabic-bangla';
        audioModeRef.current = cmd.audioMode;
        setAudioMode(cmd.audioMode);
      }
      let startIdx = 0;
      if (cmd.rangeStart !== undefined) {
        const startPos = Math.max(1, Math.min(ASMAUL_HUSNA.length, cmd.rangeStart));
        const endPos = Math.max(
          startPos,
          Math.min(ASMAUL_HUSNA.length, cmd.rangeEnd ?? startPos)
        );
        startIdx = startPos - 1;
        voiceRangeEndIdxRef.current = endPos - 1;
      } else if (cmd.action === 'play') {
        voiceRangeEndIdxRef.current = null;
      }
      if (cmd.action === 'play' || cmd.rangeStart !== undefined) {
        const startId = orderedIdsRef.current[startIdx] ?? orderedIdsRef.current[0] ?? 1;
        playClip(startId, 'arabic', true);
      }
    },
    [playClip, stopAudio]
  );

  useEffect(() => {
    const pending = consumePendingDuaCommand('asma');
    if (pending) applyVoiceCommand(pending);
    return subscribeVoiceCommand(applyVoiceCommand);
  }, [applyVoiceCommand]);

  // Stop audio on app exit or unmount
  useEffect(() => {
    const handleExit = () => stopAudio();
    window.addEventListener('tadabbur-app-exit', handleExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', handleExit);
      stopAudio();
    };
  }, [stopAudio]);

  // Smoothly scroll currently playing Name into view
  useEffect(() => {
    if (!playingId) return;
    const container = showExpandedModal ? modalListRef.current : cardListRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`[data-asma-id="${playingId}"]`);
    if (target) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [playingId, showExpandedModal]);

  const moveName = (id: number, direction: 'up' | 'down' | 'top') => {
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

  const moveNameToPosition = (id: number, targetIndex: number) => {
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
    const el = audioRef.current;
    if (isSequential && playingId !== null) {
      const isSpeakingEn =
        audioPhase === 'meaning' &&
        (audioModeRef.current === 'arabic-english' ||
          (audioModeRef.current === 'arabic-bangla' &&
            lang === 'en' &&
            !voiceExplicitBnRef.current));
      if (isSpeakingEn) {
        if (isPaused) {
          setIsPaused(false);
          playClip(playingId, 'meaning', true);
        } else {
          setIsPaused(true);
          stopEnglishSpeech();
        }
        return;
      }
      if (el) {
        if (isPaused) {
          setIsPaused(false);
          el.play().catch(() => {});
        } else {
          setIsPaused(true);
          el.pause();
        }
        return;
      }
    }
    voiceRangeEndIdxRef.current = null;
    const startId = playingId ?? orderedIds[0] ?? 1;
    playClip(startId, 'arabic', true);
  };

  const handleTapNameAudio = (id: number) => {
    if (playingId === id && !isSequential) {
      stopAudio();
      return;
    }
    playClip(id, 'arabic', isSequential);
  };

  const cyclePlaybackSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate as (typeof SPEED_OPTIONS)[number]);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  const filteredNames = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orderedNames;
    return orderedNames.filter(
      (item, idx) =>
        String(idx + 1) === q ||
        toLocalizedDigits(idx + 1, 'bn') === q ||
        String(item.id) === q ||
        toLocalizedDigits(item.id, 'bn') === q ||
        item.arabicUthmani.includes(q) ||
        item.arabicIndopak.includes(q) ||
        item.pronunciationBn.toLowerCase().includes(q) ||
        item.meaningBn.toLowerCase().includes(q) ||
        item.pronunciationEn.toLowerCase().includes(q) ||
        item.meaningEn.toLowerCase().includes(q)
    );
  }, [orderedNames, query]);

  const activeNameItem = useMemo(
    () => (playingId ? nameMap.get(playingId) ?? null : null),
    [playingId, nameMap]
  );

  const activePosition = useMemo(
    () => (playingId ? orderedIds.indexOf(playingId) + 1 : 0),
    [playingId, orderedIds]
  );

  const renderAudioToolbar = (stickyTop = false) => (
    <div
      className={`rounded-xl bg-emerald-50/95 dark:bg-[#07110E]/95 backdrop-blur-md border border-emerald-700/20 dark:border-amber-400/25 px-3 py-2.5 space-y-2 ${
        stickyTop ? 'sticky top-14 z-20 -mx-1 shadow-md' : 'shadow-sm'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleTogglePlayAll}
            className="min-h-[36px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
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
                    : lang === 'bn'
                    ? 'ক্রম অনুযায়ী সব শুনুন'
                    : 'Play All in Order'}
                </span>
              </>
            )}
          </button>

          {playingId !== null && (
            <button
              type="button"
              onClick={stopAudio}
              aria-label={lang === 'bn' ? 'থামান' : 'Stop'}
              className="min-h-[36px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#0E1D18] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current shrink-0" />
              <span>{lang === 'bn' ? 'থামান' : 'Stop'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={cyclePlaybackSpeed}
            title={lang === 'bn' ? 'অডিও গতি পরিবর্তন (১× – ২×)' : 'Playback speed (1× – 2×)'}
            className="min-h-[36px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white/80 dark:bg-[#0E1D18] text-slate-700 dark:text-amber-200 hover:bg-white dark:hover:bg-emerald-950/60 text-xs font-bold tabular-nums cursor-pointer whitespace-nowrap"
          >
            {lang === 'bn'
              ? `গতি: ${toLocalizedDigits(String(playbackRate), lang)}×`
              : `${playbackRate}×`}
          </button>
        </div>

        {/* Audio Mode Switch: Arabic Only vs Arabic + Meaning */}
        <div
          role="radiogroup"
          aria-label={lang === 'bn' ? 'অডিওর ধরন' : 'Audio Mode'}
          className="inline-flex items-center rounded-lg bg-white/90 dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5"
        >
          {(
            [
              { id: 'arabic', bn: 'শুধু আরবি', en: 'Arabic Only' },
              { id: 'arabic-bangla', bn: 'আরবি + বাংলা অর্থ', en: 'Arabic + English' },
            ] as const
          ).map((modeOpt) => {
            const active =
              modeOpt.id === 'arabic' ? audioMode === 'arabic' : audioMode !== 'arabic';
            return (
              <button
                key={modeOpt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  voiceExplicitBnRef.current = false;
                  setAudioMode(modeOpt.id);
                }}
                className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300'
                }`}
              >
                {lang === 'bn' ? modeOpt.bn : modeOpt.en}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] font-medium text-emerald-900 dark:text-amber-200 truncate">
        {activeNameItem ? (
          <span className="tabular-nums">
            {lang === 'bn'
              ? `চলছে: #${toLocalizedDigits(activePosition || activeNameItem.id, lang)}. ${activeNameItem.pronunciationBn} (${
                  audioPhase === 'meaning'
                    ? `অর্থ: ${activeNameItem.meaningBn}`
                    : 'আরবি'
                })`
              : `Playing: #${activePosition || activeNameItem.id}. ${activeNameItem.pronunciationEn} (${
                  audioPhase === 'meaning'
                    ? `Meaning: ${activeNameItem.meaningEn}`
                    : 'Arabic'
                })`}
          </span>
        ) : lang === 'bn' ? (
          audioMode === 'arabic-bangla'
            ? 'আরবি ও বাংলা অর্থ (পুরুষ কণ্ঠ) · যেকোনো কার্ডের ক্রম নম্বর বদলে সাজান'
            : 'শুধু আরবি কণ্ঠ (অর্থ ছাড়া) · যেকোনো কার্ডের ক্রম নম্বর বদলে সাজান'
        ) : audioMode === 'arabic-bangla' ? (
          'Arabic + English Meaning (Male Voice) · Use position selector to reorder'
        ) : (
          'Arabic human voice only · Use position selector to reorder'
        )}
      </p>
    </div>
  );

  const renderControlsBar = (stickyTop = false) => (
    <div className="space-y-3">
      {renderAudioToolbar(stickyTop)}

      {audioError && (
        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
          {audioError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Uthmani / Indo-Pak Script Toggle */}
        <div
          role="radiogroup"
          aria-label={lang === 'bn' ? 'আরবি লিপি' : 'Arabic Script'}
          className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5"
        >
          <span className="px-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {lang === 'bn' ? 'লিপি:' : 'Script:'}
          </span>
          {(['uthmani', 'indopak'] as const).map((sc) => {
            const active = arabicScript === sc;
            return (
              <button
                key={sc}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setArabicScript(sc)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

        {/* Font Size Drawer Toggle */}
        <button
          type="button"
          onClick={() => setShowFontControls((prev) => !prev)}
          aria-expanded={showFontControls}
          className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            showFontControls
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-600/40 text-emerald-800 dark:text-amber-300'
              : 'border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/40'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>{lang === 'bn' ? 'ফন্ট সাইজ' : 'Font Size'}</span>
        </button>
      </div>

      {/* Customizable Arabic / Pronunciation / Meaning Font Size Sliders */}
      {showFontControls && (
        <div className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-900 dark:text-amber-300">
              {lang === 'bn'
                ? 'আরবি, উচ্চারণ ও অর্থের ফন্ট সাইজ'
                : 'Customize Arabic, Pronunciation & Meaning Sizes'}
            </span>
            <button
              type="button"
              onClick={() => setFontPrefs(DEFAULT_FONT_PREFS)}
              className="min-h-[32px] px-2.5 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0E1D18] inline-flex items-center gap-1 cursor-pointer"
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
                  setFontPrefs((prev) => ({
                    ...prev,
                    arabicSize: Number(e.target.value),
                  }))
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
                min={11}
                max={22}
                value={fontPrefs.pronSize}
                onChange={(e) =>
                  setFontPrefs((prev) => ({
                    ...prev,
                    pronSize: Number(e.target.value),
                  }))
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
                min={10}
                max={20}
                value={fontPrefs.meaningSize}
                onChange={(e) =>
                  setFontPrefs((prev) => ({
                    ...prev,
                    meaningSize: Number(e.target.value),
                  }))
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
              ? 'ক্রম নম্বর (#১–#৯৯) বদলে, তীর বোতামে বা টেনে এনে আপনার পছন্দমতো সিরিয়াল সাজান — অডিও ও শেয়ার কার্ড এই ক্রম অনুযায়ীই চলবে।'
              : 'Select a #1–#99 position, use arrows, or drag cards to customize order — audio & share cards follow your sequence.'}
          </span>
        </div>
      )}

      {/* Search Box */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            lang === 'bn'
              ? 'নাম্বার, আরবি, উচ্চারণ বা অর্থ দিয়ে খুঁজুন...'
              : 'Search by number, Arabic, pronunciation, or meaning...'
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
    </div>
  );

  const renderNamesGrid = (columnsClass: string) => {
    if (filteredNames.length === 0) {
      return (
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
          {lang === 'bn'
            ? 'কোনো নাম পাওয়া যায়নি। অন্য শব্দ দিয়ে খুঁজে দেখুন।'
            : 'No matching names found.'}
        </p>
      );
    }

    return (
      <div className={`grid ${columnsClass} gap-2.5`}>
        {filteredNames.map((item) => {
          const isCurrent = playingId === item.id;
          const fullIdx = orderedIds.indexOf(item.id);
          const posNum = fullIdx + 1;
          return (
            <div
              key={item.id}
              data-asma-id={item.id}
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
              className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-colors ${
                isCurrent
                  ? 'bg-amber-50 dark:bg-emerald-900/45 border-amber-500/60 dark:border-amber-400/60 ring-1 ring-amber-400/40'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 hover:border-emerald-600/40'
              }`}
            >
              {/* Top Sequence & Action Row */}
              <div className="w-full flex flex-wrap items-center justify-between gap-1.5">
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  {isReorderMode && !query.trim() && (
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                  )}
                  <label className="inline-flex items-center gap-1 shrink-0">
                    <span className="sr-only">
                      {lang === 'bn' ? 'ক্রম নম্বর বদলান' : 'Change sequence position'}
                    </span>
                    <select
                      value={posNum}
                      onChange={(e) =>
                        moveNameToPosition(item.id, Number(e.target.value) - 1)
                      }
                      title={
                        lang === 'bn'
                          ? 'ক্রম নম্বর নির্বাচন করে অবস্থান বদলান'
                          : 'Select position to reorder'
                      }
                      className="h-7 pl-1.5 pr-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold tabular-nums cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400"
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
                  {posNum !== item.id && (
                    <span
                      title={
                        lang === 'bn'
                          ? `মূল ক্রম: ${toLocalizedDigits(item.id, lang)}`
                          : `Original #${item.id}`
                      }
                      className="text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500"
                    >
                      ({toLocalizedDigits(item.id, lang)})
                    </span>
                  )}
                </div>

                <div className="inline-flex items-center gap-1 shrink-0">
                  {!query.trim() && (
                    <>
                      {isReorderMode && (
                        <button
                          type="button"
                          onClick={() => moveName(item.id, 'top')}
                          disabled={fullIdx === 0}
                          title={lang === 'bn' ? 'সবার উপরে নিন' : 'Move to top'}
                          aria-label={lang === 'bn' ? 'সবার উপরে নিন' : 'Move to top'}
                          className="min-h-[30px] min-w-[30px] rounded-lg border border-amber-500/40 bg-white dark:bg-[#0E1D18] text-amber-800 dark:text-amber-300 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUpToLine className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => moveName(item.id, 'up')}
                        disabled={fullIdx === 0}
                        aria-label={lang === 'bn' ? 'এক ধাপ উপরে' : 'Move up'}
                        title={lang === 'bn' ? 'এক ধাপ উপরে' : 'Move up'}
                        className="min-h-[30px] min-w-[30px] rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveName(item.id, 'down')}
                        disabled={fullIdx === orderedIds.length - 1}
                        aria-label={lang === 'bn' ? 'এক ধাপ নিচে' : 'Move down'}
                        title={lang === 'bn' ? 'এক ধাপ নিচে' : 'Move down'}
                        className="min-h-[30px] min-w-[30px] rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleTapNameAudio(item.id)}
                    aria-label={
                      lang === 'bn'
                        ? `${item.pronunciationBn} শুনুন`
                        : `Play ${item.pronunciationEn}`
                    }
                    className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      isCurrent && !isPaused
                        ? 'bg-amber-500 border-amber-500 text-emerald-950'
                        : 'bg-white dark:bg-[#0E1D18] border-emerald-950/15 dark:border-emerald-200/15 text-emerald-800 dark:text-amber-300 hover:border-emerald-600/50'
                    }`}
                  >
                    <Volume2
                      className={`w-3 h-3 ${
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
                </div>
              </div>

              {/* Clickable Arabic + Pronunciation + Meaning Body */}
              <button
                type="button"
                onClick={() => handleTapNameAudio(item.id)}
                className="w-full text-left space-y-1.5 cursor-pointer"
              >
                <p
                  dir="rtl"
                  style={{ fontSize: `${fontPrefs.arabicSize}px` }}
                  className={`${
                    arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
                  } text-right font-bold leading-[1.45] text-emerald-950 dark:text-slate-50`}
                >
                  {arabicScript === 'indopak' ? item.arabicIndopak : item.arabicUthmani}
                </p>
                <div className="w-full pt-1 border-t border-emerald-950/10 dark:border-emerald-100/10 space-y-0.5">
                  <p
                    style={{ fontSize: `${fontPrefs.pronSize}px` }}
                    className="font-bold text-slate-900 dark:text-amber-200 leading-snug"
                  >
                    {lang === 'bn' ? item.pronunciationBn : item.pronunciationEn}
                  </p>
                  <p
                    style={{ fontSize: `${fontPrefs.meaningSize}px` }}
                    className="text-slate-600 dark:text-slate-300 leading-snug"
                  >
                    {lang === 'bn' ? item.meaningBn : item.meaningEn}
                  </p>
                </div>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <section
        aria-label={
          lang === 'bn' ? 'আল্লাহ তাআলার ৯৯টি নাম' : '99 Names of Allah'
        }
        className="rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 p-4 sm:p-5 space-y-4"
      >
        {/* Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
              <Sparkles className="w-4 h-4 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn'
                  ? 'আল্লাহ তাআলার ৯৯টি নাম (আসমাউল হুসনা)'
                  : '99 Names of Allah (Asmaul Husna)'}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'আরবি অডিও কণ্ঠ, বাংলা উচ্চারণ ও অর্থসহ · নিজের মতো ক্রম সাজান ও প্রিন্ট/শেয়ার'
                : 'Human Arabic recitation, transliteration & meaning · Custom order & printable cards'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                  : 'Reorder Names'}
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
              onClick={() => setShowExpandedModal(true)}
              aria-label={lang === 'bn' ? 'বড় পর্দায় সব নাম দেখুন' : 'Expand 99 Names'}
              title={lang === 'bn' ? 'বড় পর্দায় দেখুন' : 'Expand View'}
              className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/50 inline-flex items-center justify-center cursor-pointer transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-emerald-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'শেয়ার / প্রিন্ট' : 'Share / Print'}</span>
            </button>
          </div>
        </div>

        {renderControlsBar(true)}

        {/* Full 99 Names Grid inside Dua Tab */}
        <div ref={cardListRef}>
          {renderNamesGrid('grid-cols-1 sm:grid-cols-2 lg:grid-cols-3')}
        </div>

        <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-emerald-950/10 dark:border-emerald-100/10">
          <span className="tabular-nums">
            {lang === 'bn'
              ? `মোট ${toLocalizedDigits(filteredNames.length, lang)}টি নাম`
              : `${filteredNames.length} Names`}
          </span>
          <button
            type="button"
            onClick={() => setShowExpandedModal(true)}
            className="font-semibold text-emerald-700 dark:text-amber-300 hover:underline cursor-pointer py-1"
          >
            {lang === 'bn' ? 'সব ৯৯টি নাম বড় পর্দায় খুলুন →' : 'Open Full 99 Names View →'}
          </button>
        </div>
      </section>

      {/* Full-Screen Reading & Listening Modal for 99 Names */}
      {showExpandedModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowExpandedModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-5xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

            <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300">
                  {lang === 'bn' ? 'আসমাউল হুসনা · ৯৯টি নাম' : 'Asmaul Husna · 99 Names'}
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn'
                    ? 'আল্লাহ তাআলার গুণবাচক নামসমূহ'
                    : 'The 99 Beautiful Names of Allah'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowExpandedModal(false);
                    setShowShareModal(true);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'bn' ? 'শেয়ার / প্রিন্ট' : 'Share / Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExpandedModal(false)}
                  aria-label="Close"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 border-b border-emerald-950/10 dark:border-emerald-100/10">
              {renderControlsBar()}
            </div>

            <div ref={modalListRef} className="overflow-y-auto p-4 sm:p-5">
              {renderNamesGrid('grid-cols-1 sm:grid-cols-2 lg:grid-cols-3')}
            </div>
          </div>
        </div>
      )}

      {/* High-Resolution A1 Share & Print Modal */}
      {showShareModal && (
        <AsmaulHusnaShareModal
          lang={lang}
          arabicScript={arabicScript}
          fontPrefs={fontPrefs}
          orderedNames={orderedNames}
          onChangeScript={setArabicScript}
          onChangeFontPrefs={setFontPrefs}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </>
  );
};
