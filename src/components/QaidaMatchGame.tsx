import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Headphones,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
} from 'lucide-react';
import { QaidaLesson, QaidaTile } from '../data/qaidaData';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { playQaidaTileAudio, stopQaidaSpeechSynthesis } from '../utils/qaidaAudio';

interface QaidaMatchGameProps {
  lang: LanguageCode;
  activeLesson: QaidaLesson;
  lessons: QaidaLesson[];
  onPracticeTick?: () => void;
  onBackToLesson: () => void;
}

type MatchGameMode = 'pairs' | 'audio-pick';
type GameScope = 'lesson' | 'course';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildUniquePool(
  activeLesson: QaidaLesson,
  lessons: QaidaLesson[],
  scope: GameScope
): QaidaTile[] {
  const seenIds = new Set<string>();
  const seenArabic = new Set<string>();
  const seenPron = new Set<string>();
  const result: QaidaTile[] = [];

  const pushIfUnique = (t: QaidaTile) => {
    const aKey = t.arabic.trim();
    const pKey = t.bnPronunciation.trim();
    if (seenIds.has(t.id) || seenArabic.has(aKey) || seenPron.has(pKey)) return;
    seenIds.add(t.id);
    seenArabic.add(aKey);
    seenPron.add(pKey);
    result.push(t);
  };

  if (scope === 'lesson') {
    for (const t of shuffle(activeLesson.tiles)) {
      pushIfUnique(t);
    }
    if (result.length < 4) {
      for (const l of shuffle(lessons)) {
        for (const t of l.tiles) {
          pushIfUnique(t);
          if (result.length >= 6) break;
        }
        if (result.length >= 6) break;
      }
    }
  } else {
    const allTiles = lessons.flatMap((l) => l.tiles);
    for (const t of shuffle(allTiles)) {
      pushIfUnique(t);
    }
  }

  return result;
}

export const QaidaMatchGame: React.FC<QaidaMatchGameProps> = ({
  lang,
  activeLesson,
  lessons,
  onPracticeTick,
  onBackToLesson,
}) => {
  const [gameMode, setGameMode] = useState<MatchGameMode>('pairs');
  const [scope, setScope] = useState<GameScope>('lesson');
  const [roundSeed, setRoundSeed] = useState(0);

  // Pairs matching state
  const [selectedArabicId, setSelectedArabicId] = useState<string | null>(null);
  const [selectedPronId, setSelectedPronId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [mismatchIds, setMismatchIds] = useState<{ arabicId: string; pronId: string } | null>(null);
  const [moves, setMoves] = useState(0);
  const [mistakes, setMistakes] = useState(0);

  // Audio-pick round state
  const [audioRoundIdx, setAudioRoundIdx] = useState(0);
  const [audioPickedId, setAudioPickedId] = useState<string | null>(null);
  const [audioCorrectCount, setAudioCorrectCount] = useState(0);
  const [audioFinished, setAudioFinished] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playSeqRef = useRef(0);
  const autoPlayTimerRef = useRef<number | null>(null);
  const mismatchTimerRef = useRef<number | null>(null);
  const audioPickTimerRef = useRef<number | null>(null);

  const clearAllTimers = useCallback(() => {
    if (autoPlayTimerRef.current !== null) {
      window.clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    if (audioPickTimerRef.current !== null) {
      window.clearTimeout(audioPickTimerRef.current);
      audioPickTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    playSeqRef.current += 1;
    stopQaidaSpeechSynthesis();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, []);

  const playTileAudio = useCallback(
    (tile?: QaidaTile) => {
      if (!tile) return;
      const el = audioRef.current;
      if (!el) return;

      stopAudio();
      const seq = playSeqRef.current;
      void playQaidaTileAudio({
        el,
        tile,
        isCurrentSeq: () => playSeqRef.current === seq,
      });
    },
    [stopAudio]
  );

  const pool = useMemo(() => {
    const unique = buildUniquePool(activeLesson, lessons, scope);
    return unique.slice(0, 6);
    // roundSeed forces fresh shuffled draw when New Round is tapped
  }, [activeLesson, lessons, scope, roundSeed]);

  const shuffledArabicCol = useMemo(() => shuffle(pool), [pool]);
  const shuffledPronCol = useMemo(() => shuffle(pool), [pool]);

  const audioTargets = useMemo(() => shuffle(pool).slice(0, Math.min(6, pool.length)), [pool]);
  const currentAudioTarget = audioTargets[audioRoundIdx];

  const audioRoundOptions = useMemo(() => {
    if (!currentAudioTarget) return [];
    const distractors = shuffle(pool.filter((t) => t.id !== currentAudioTarget.id)).slice(0, 3);
    return shuffle([currentAudioTarget, ...distractors]);
  }, [pool, currentAudioTarget]);

  const resetRound = useCallback(() => {
    clearAllTimers();
    stopAudio();
    setSelectedArabicId(null);
    setSelectedPronId(null);
    setMatchedIds([]);
    setMismatchIds(null);
    setMoves(0);
    setMistakes(0);
    setAudioRoundIdx(0);
    setAudioPickedId(null);
    setAudioCorrectCount(0);
    setAudioFinished(false);
    setRoundSeed((s) => s + 1);
  }, [clearAllTimers, stopAudio]);

  useEffect(() => {
    clearAllTimers();
    stopAudio();
    setSelectedArabicId(null);
    setSelectedPronId(null);
    setMatchedIds([]);
    setMismatchIds(null);
    setMoves(0);
    setMistakes(0);
    setAudioRoundIdx(0);
    setAudioPickedId(null);
    setAudioCorrectCount(0);
    setAudioFinished(false);
  }, [activeLesson.id, gameMode, scope, clearAllTimers, stopAudio]);

  useEffect(() => {
    const onAppExit = () => {
      clearAllTimers();
      stopAudio();
    };
    window.addEventListener('tadabbur-app-exit', onAppExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', onAppExit);
      clearAllTimers();
      stopAudio();
    };
  }, [clearAllTimers, stopAudio]);

  // Auto-play audio at start of each audio-pick round
  useEffect(() => {
    if (gameMode !== 'audio-pick' || audioFinished || !currentAudioTarget) return;
    if (autoPlayTimerRef.current !== null) {
      window.clearTimeout(autoPlayTimerRef.current);
    }
    autoPlayTimerRef.current = window.setTimeout(() => {
      autoPlayTimerRef.current = null;
      playTileAudio(currentAudioTarget);
    }, 150);

    return () => {
      if (autoPlayTimerRef.current !== null) {
        window.clearTimeout(autoPlayTimerRef.current);
        autoPlayTimerRef.current = null;
      }
    };
  }, [gameMode, audioFinished, currentAudioTarget, playTileAudio]);

  const evaluatePair = useCallback(
    (arabicId: string, pronId: string) => {
      setMoves((m) => m + 1);
      if (arabicId === pronId) {
        setMatchedIds((prev) => (prev.includes(arabicId) ? prev : [...prev, arabicId]));
        setSelectedArabicId(null);
        setSelectedPronId(null);
        onPracticeTick?.();
      } else {
        setMistakes((err) => err + 1);
        setMismatchIds({ arabicId, pronId });
        if (mismatchTimerRef.current !== null) {
          window.clearTimeout(mismatchTimerRef.current);
        }
        mismatchTimerRef.current = window.setTimeout(() => {
          mismatchTimerRef.current = null;
          setMismatchIds(null);
          setSelectedArabicId(null);
          setSelectedPronId(null);
        }, 550);
      }
    },
    [onPracticeTick]
  );

  const handleTapArabic = (tile: QaidaTile) => {
    if (matchedIds.includes(tile.id)) return;
    if (mismatchIds) {
      if (mismatchTimerRef.current !== null) {
        window.clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = null;
      }
      setMismatchIds(null);
      setSelectedPronId(null);
    }

    playTileAudio(tile);
    setSelectedArabicId(tile.id);

    if (selectedPronId && !mismatchIds) {
      evaluatePair(tile.id, selectedPronId);
    }
  };

  const handleTapPron = (tile: QaidaTile) => {
    if (matchedIds.includes(tile.id)) return;
    if (mismatchIds) {
      if (mismatchTimerRef.current !== null) {
        window.clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = null;
      }
      setMismatchIds(null);
      setSelectedArabicId(null);
    }

    setSelectedPronId(tile.id);

    if (selectedArabicId && !mismatchIds) {
      evaluatePair(selectedArabicId, tile.id);
    }
  };

  const handlePickAudioOption = (tile: QaidaTile) => {
    if (!currentAudioTarget || audioPickedId !== null) return;
    setAudioPickedId(tile.id);
    const isCorrect = tile.id === currentAudioTarget.id;
    if (isCorrect) {
      setAudioCorrectCount((c) => c + 1);
      onPracticeTick?.();
    }

    if (audioPickTimerRef.current !== null) {
      window.clearTimeout(audioPickTimerRef.current);
    }
    audioPickTimerRef.current = window.setTimeout(() => {
      audioPickTimerRef.current = null;
      if (audioRoundIdx < audioTargets.length - 1) {
        setAudioRoundIdx((i) => i + 1);
        setAudioPickedId(null);
      } else {
        setAudioFinished(true);
      }
    }, 850);
  };

  const pairsCompleted = pool.length > 0 && matchedIds.length >= pool.length;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-5">
      <audio ref={audioRef} preload="none" />

      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Gamepad2 className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
            <span>
              {lang === 'bn' ? 'মেলানোর খেলা ও অডিও চ্যালেঞ্জ' : 'Qaida Match & Audio Challenge'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {gameMode === 'pairs'
              ? lang === 'bn'
                ? 'বাম থেকে আরবি কার্ড এবং ডান থেকে সঠিক উচ্চারণ মেলান'
                : 'Match each Arabic tile with its correct pronunciation'
              : lang === 'bn'
                ? 'অডিও শুনে ৪টি আরবি কার্ডের মধ্য থেকে সঠিকটি বেছে নিন'
                : 'Listen to the audio and tap the matching Arabic card'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#07110E]">
            <button
              type="button"
              onClick={() => setGameMode('pairs')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                gameMode === 'pairs'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'জোড়া মেলানো' : 'Match Pairs'}
            </button>
            <button
              type="button"
              onClick={() => setGameMode('audio-pick')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                gameMode === 'audio-pick'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'শুনে বাছাই' : 'Audio Pick'}
            </button>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#07110E]">
            <button
              type="button"
              onClick={() => setScope('lesson')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                scope === 'lesson'
                  ? 'bg-white dark:bg-[#132A23] text-emerald-800 dark:text-amber-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'এই পাঠ' : 'This Lesson'}
            </button>
            <button
              type="button"
              onClick={() => setScope('course')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                scope === 'course'
                  ? 'bg-white dark:bg-[#132A23] text-emerald-800 dark:text-amber-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'পুরো কায়দা' : 'Full Course'}
            </button>
          </div>

          <button
            type="button"
            onClick={resetRound}
            className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:border-emerald-600"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'নতুন সেট' : 'New Round'}</span>
          </button>
        </div>
      </div>

      {/* MODE 1: PAIRS MATCHING */}
      {gameMode === 'pairs' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              {lang === 'bn'
                ? `মিলেছে: ${toLocalizedDigits(matchedIds.length, 'bn')} / ${toLocalizedDigits(pool.length, 'bn')}`
                : `Matched: ${matchedIds.length} / ${pool.length}`}
            </span>
            <span>
              {lang === 'bn'
                ? `চেষ্টা: ${toLocalizedDigits(moves, 'bn')} · ভুল: ${toLocalizedDigits(mistakes, 'bn')}`
                : `Moves: ${moves} · Mistakes: ${mistakes}`}
            </span>
          </div>

          {pairsCompleted ? (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-600/25 p-6 text-center space-y-3">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-700 text-white mx-auto">
                <Trophy className="w-6 h-6" />
              </div>
              <div className="text-base font-bold text-emerald-900 dark:text-amber-300">
                {lang === 'bn' ? 'মাশাআল্লাহ! সবগুলো জোড়া মিলেছে' : 'MashaAllah! All pairs matched!'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {lang === 'bn'
                  ? `মোট ${toLocalizedDigits(moves, 'bn')} বার চেষ্টায় সম্পন্ন (ভুল: ${toLocalizedDigits(mistakes, 'bn')})`
                  : `Completed in ${moves} moves (${mistakes} mistakes)`}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetRound}
                  className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'আরেক রাউন্ড খেলুন' : 'Play Another Round'}</span>
                </button>
                <button
                  type="button"
                  onClick={onBackToLesson}
                  className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'পাঠে ফিরে যান' : 'Back to Lesson'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {/* Arabic Column */}
              <div className="space-y-2.5">
                {shuffledArabicCol.map((tile) => {
                  const isMatched = matchedIds.includes(tile.id);
                  const isSelected = selectedArabicId === tile.id;
                  const isMismatch = mismatchIds?.arabicId === tile.id;
                  return (
                    <button
                      key={`a-${tile.id}`}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handleTapArabic(tile)}
                      className={`w-full min-h-[68px] px-3 py-2.5 rounded-xl border flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-default ${
                        isMatched
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-700/60 dark:text-emerald-300/60 opacity-60'
                          : isMismatch
                            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-700 dark:text-rose-200'
                            : isSelected
                              ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                              : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-900/70 text-slate-900 dark:text-amber-200 hover:border-emerald-600'
                      }`}
                    >
                      <span dir="rtl" className="font-arabic text-2xl sm:text-3xl leading-[1.5]">
                        {tile.arabic}
                      </span>
                      {isMatched && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Pronunciation Column */}
              <div className="space-y-2.5">
                {shuffledPronCol.map((tile) => {
                  const isMatched = matchedIds.includes(tile.id);
                  const isSelected = selectedPronId === tile.id;
                  const isMismatch = mismatchIds?.pronId === tile.id;
                  return (
                    <button
                      key={`p-${tile.id}`}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handleTapPron(tile)}
                      className={`w-full min-h-[68px] px-3 py-2.5 rounded-xl border flex items-center justify-center text-center transition-all cursor-pointer disabled:cursor-default ${
                        isMatched
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-700/60 dark:text-emerald-300/60 opacity-60'
                          : isMismatch
                            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-700 dark:text-rose-200'
                            : isSelected
                              ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                              : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-900/70 text-slate-800 dark:text-slate-100 hover:border-emerald-600'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs sm:text-sm font-bold leading-snug">
                          {lang === 'bn' ? tile.bnPronunciation : tile.enPronunciation}
                        </div>
                        <div
                          className={`text-[10px] ${
                            isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {lang === 'bn' ? tile.enPronunciation : tile.bnPronunciation}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* MODE 2: AUDIO PICK */}
      {gameMode === 'audio-pick' && (
        <>
          {audioFinished ? (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-600/25 p-6 text-center space-y-3">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-700 text-white mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="text-base font-bold text-emerald-900 dark:text-amber-300">
                {lang === 'bn'
                  ? `স্কোর: ${toLocalizedDigits(audioCorrectCount, 'bn')} / ${toLocalizedDigits(audioTargets.length, 'bn')}`
                  : `Score: ${audioCorrectCount} / ${audioTargets.length}`}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetRound}
                  className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'আবার খেলুন' : 'Play Again'}</span>
                </button>
                <button
                  type="button"
                  onClick={onBackToLesson}
                  className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'পাঠে ফিরে যান' : 'Back to Lesson'}
                </button>
              </div>
            </div>
          ) : (
            currentAudioTarget && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    {lang === 'bn'
                      ? `ধাপ ${toLocalizedDigits(audioRoundIdx + 1, 'bn')} / ${toLocalizedDigits(audioTargets.length, 'bn')}`
                      : `Round ${audioRoundIdx + 1} / ${audioTargets.length}`}
                  </span>
                  <span>
                    {lang === 'bn'
                      ? `সঠিক: ${toLocalizedDigits(audioCorrectCount, 'bn')}`
                      : `Score: ${audioCorrectCount}`}
                  </span>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/15 p-5 flex flex-col items-center gap-3 text-center">
                  <button
                    type="button"
                    onClick={() => playTileAudio(currentAudioTarget)}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Headphones className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'অডিও আবার শুনুন' : 'Replay Sound'}</span>
                    <Volume2 className="w-4 h-4 shrink-0" />
                  </button>
                  {audioPickedId && (
                    <div className="text-xs font-semibold text-emerald-700 dark:text-amber-300">
                      {currentAudioTarget.bnPronunciation} · {currentAudioTarget.makhrajOrRuleBn}
                    </div>
                  )}
                </div>

                <div dir="rtl" className="grid grid-cols-2 gap-3">
                  {audioRoundOptions.map((opt) => {
                    const isPicked = audioPickedId === opt.id;
                    const isCorrect = opt.id === currentAudioTarget.id;
                    const showOutcome = audioPickedId !== null;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={showOutcome}
                        onClick={() => handlePickAudioOption(opt)}
                        className={`min-h-[86px] p-4 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer disabled:cursor-default ${
                          showOutcome && isCorrect
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : showOutcome && isPicked && !isCorrect
                              ? 'bg-rose-600 border-rose-600 text-white'
                              : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-900/70 text-slate-900 dark:text-white hover:border-emerald-600'
                        }`}
                      >
                        <span className="font-arabic text-3xl sm:text-4xl leading-[1.6]">
                          {opt.arabic}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
};
