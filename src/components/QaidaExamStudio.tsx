import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  Layers,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import { QaidaLesson, QaidaMethod, QaidaTile } from '../data/qaidaData';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { playQaidaTileAudio, stopQaidaSpeechSynthesis } from '../utils/qaidaAudio';

export type ExamScope = 'lesson' | 'track';
export type ExamMode = 'mcq' | 'oral';

type ExamQuestionKind = 'listen-arabic' | 'read-pronunciation' | 'rule';

interface ExamOption {
  label: string;
  isArabic?: boolean;
  isCorrect: boolean;
}

interface GeneratedExamQuestion {
  id: string;
  kind: ExamQuestionKind;
  promptBn: string;
  promptEn: string;
  arabicPrompt?: string;
  tileForAudio?: QaidaTile;
  explanationBn: string;
  options: ExamOption[];
}

export interface QaidaExamResultRecord {
  track: QaidaMethod;
  scope: ExamScope;
  mode: ExamMode;
  lessonId?: string;
  correct: number;
  total: number;
  percent: number;
  timestamp: number;
}

interface QaidaExamStudioProps {
  lang: LanguageCode;
  method: QaidaMethod;
  lessons: QaidaLesson[];
  activeLesson: QaidaLesson;
  initialScope?: ExamScope;
  bestTrackScore?: number;
  recentResults: QaidaExamResultRecord[];
  onSaveResult: (record: QaidaExamResultRecord) => void;
  onLessonPassed?: (lessonId: string) => void;
  onExitToLessons: () => void;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getTrackLabel(method: QaidaMethod, lang: LanguageCode): string {
  if (method === 'nadia') return lang === 'bn' ? 'নাদিয়া কায়দা' : 'Nadia Qaida';
  if (method === 'noorani') return lang === 'bn' ? 'নূরানী কায়দা' : 'Noorani Qaida';
  return lang === 'bn' ? '২০ দিনে নাজেরা (বয়স্ক)' : '20-Day Nazera';
}

function getGradeMeta(
  percent: number,
  lang: LanguageCode
): { title: string; subtitle: string; toneCls: string } {
  if (percent >= 90) {
    return {
      title: lang === 'bn' ? 'মুমতায (অসাধারণ!)' : 'Mumtaz (Excellent!)',
      subtitle:
        lang === 'bn'
          ? 'মাশাআল্লাহ! এই অংশটি আপনার দারুণভাবে আয়ত্ত হয়েছে।'
          : 'MashaAllah! You have mastered this section cleanly.',
      toneCls: 'text-emerald-700 dark:text-emerald-300',
    };
  }
  if (percent >= 75) {
    return {
      title: lang === 'bn' ? 'জায়্যিদ জিদ্দান (খুব ভালো)' : 'Jayyid Jiddan (Very Good)',
      subtitle:
        lang === 'bn'
          ? 'খুব ভালো হয়েছে! ভুল হওয়া কয়েকটি আইটেম একবার শুনে নিন।'
          : 'Great progress! Review the missed items once with audio.',
      toneCls: 'text-emerald-700 dark:text-amber-300',
    };
  }
  if (percent >= 50) {
    return {
      title: lang === 'bn' ? 'জায়্যিদ (মোটামুটি — চর্চা বাড়ান)' : 'Jayyid (Keep Practicing)',
      subtitle:
        lang === 'bn'
          ? 'মৌলিক ধারণা হয়েছে, তবে তখতি বোর্ডে অডিওসহ আরও কিছুক্ষণ চর্চা করলে পাকা হবে।'
          : 'Good start — spend a few minutes replaying the Takhti board audio.',
      toneCls: 'text-amber-700 dark:text-amber-300',
    };
  }
  return {
    title: lang === 'bn' ? 'আরও অনুশীলন প্রয়োজন' : 'Needs More Practice',
    subtitle:
      lang === 'bn'
        ? 'পাঠে ফিরে গিয়ে "সবগুলো শুনুন" দিয়ে অক্ষর ও শব্দগুলো আবার অনুশীলন করুন।'
        : 'Return to the lesson and use Play All to reinforce these sounds.',
    toneCls: 'text-rose-700 dark:text-rose-300',
  };
}

function buildMcqExamQuestions(
  lessons: QaidaLesson[],
  activeLesson: QaidaLesson,
  scope: ExamScope,
  lang: LanguageCode
): GeneratedExamQuestion[] {
  const allTrackTiles: QaidaTile[] = [];
  const seenTileIds = new Set<string>();
  for (const l of lessons) {
    for (const t of l.tiles) {
      if (!seenTileIds.has(t.id)) {
        seenTileIds.add(t.id);
        allTrackTiles.push(t);
      }
    }
  }

  const scopeLessons = scope === 'lesson' ? [activeLesson] : lessons;
  const targetTilesPoolRaw: QaidaTile[] = [];
  const seenScopeIds = new Set<string>();
  for (const l of scopeLessons) {
    for (const t of l.tiles) {
      if (!seenScopeIds.has(t.id)) {
        seenScopeIds.add(t.id);
        targetTilesPoolRaw.push(t);
      }
    }
  }

  const targetCount =
    scope === 'lesson' ? Math.min(10, Math.max(6, targetTilesPoolRaw.length + 2)) : 12;
  const shuffledTiles = shuffleArray(targetTilesPoolRaw);
  const questions: GeneratedExamQuestion[] = [];

  // 1. Add curated rule questions from lessons in scope
  const rulePool = shuffleArray(
    scopeLessons.flatMap((l) => l.quiz.map((q) => ({ q, lessonTitle: l.titleBn })))
  );
  const maxRules = scope === 'lesson' ? Math.min(2, rulePool.length) : Math.min(3, rulePool.length);

  for (let i = 0; i < maxRules; i++) {
    const { q } = rulePool[i];
    questions.push({
      id: `rule-${q.id}-${i}`,
      kind: 'rule',
      promptBn: q.questionBn,
      promptEn: q.questionEn,
      arabicPrompt: q.promptArabic,
      explanationBn: q.explanationBn,
      options: shuffleArray(
        q.options.map((o) => ({
          label: lang === 'bn' ? o.labelBn : o.labelEn,
          isCorrect: o.isCorrect,
        }))
      ),
    });
  }

  // 2. Alternate Listening (Audio -> Arabic) and Visual Reading (Arabic -> Pronunciation)
  let tileIdx = 0;
  let guard = 0;
  while (questions.length < targetCount && guard < 60 && shuffledTiles.length > 0) {
    guard += 1;
    const tile = shuffledTiles[tileIdx % shuffledTiles.length];
    tileIdx += 1;

    const makeListen = questions.length % 2 === 0;
    if (makeListen) {
      const samePool = shuffleArray(
        targetTilesPoolRaw.filter((c) => c.id !== tile.id && c.arabic.trim() !== tile.arabic.trim())
      );
      const trackPool = shuffleArray(
        allTrackTiles.filter((c) => c.id !== tile.id && c.arabic.trim() !== tile.arabic.trim())
      );
      const distractors: QaidaTile[] = [];
      const usedArabic = new Set([tile.arabic.trim()]);
      for (const cand of [...samePool, ...trackPool]) {
        const key = cand.arabic.trim();
        if (!usedArabic.has(key)) {
          usedArabic.add(key);
          distractors.push(cand);
          if (distractors.length === 3) break;
        }
      }
      if (distractors.length >= 2) {
        questions.push({
          id: `listen-${tile.id}-${guard}`,
          kind: 'listen-arabic',
          promptBn: 'অডিওটি মনোযোগ দিয়ে শুনুন — সঠিক আরবি হরফ/শব্দ কোনটি?',
          promptEn: 'Listen carefully to the audio — select the matching Arabic script:',
          tileForAudio: tile,
          explanationBn: `সঠিক উত্তর: "${tile.arabic}" (${tile.bnPronunciation}) · ${tile.makhrajOrRuleBn}`,
          options: shuffleArray([
            { label: tile.arabic, isArabic: true, isCorrect: true },
            ...distractors.map((d) => ({
              label: d.arabic,
              isArabic: true,
              isCorrect: false,
            })),
          ]),
        });
      }
    } else {
      const getPron = (t: QaidaTile) => (lang === 'bn' ? t.bnPronunciation : t.enPronunciation);
      const targetPron = getPron(tile).trim();
      const samePool = shuffleArray(
        targetTilesPoolRaw.filter((c) => c.id !== tile.id && getPron(c).trim() !== targetPron)
      );
      const trackPool = shuffleArray(
        allTrackTiles.filter((c) => c.id !== tile.id && getPron(c).trim() !== targetPron)
      );
      const distractors: QaidaTile[] = [];
      const usedPron = new Set([targetPron]);
      for (const cand of [...samePool, ...trackPool]) {
        const p = getPron(cand).trim();
        if (!usedPron.has(p)) {
          usedPron.add(p);
          distractors.push(cand);
          if (distractors.length === 3) break;
        }
      }
      if (distractors.length >= 2) {
        questions.push({
          id: `read-${tile.id}-${guard}`,
          kind: 'read-pronunciation',
          promptBn: 'নিচের আরবি অংশটি নিজে পড়ে সঠিক উচ্চারণ নির্বাচন করুন:',
          promptEn: 'Read the Arabic script below and choose its correct pronunciation:',
          arabicPrompt: tile.arabic,
          tileForAudio: tile,
          explanationBn: `"${tile.arabic}" এর সঠিক উচ্চারণ "${tile.bnPronunciation}" · ${tile.makhrajOrRuleBn}`,
          options: shuffleArray([
            { label: targetPron, isCorrect: true },
            ...distractors.map((d) => ({ label: getPron(d), isCorrect: false })),
          ]),
        });
      }
    }
  }

  return shuffleArray(questions).slice(0, targetCount);
}

export const QaidaExamStudio: React.FC<QaidaExamStudioProps> = ({
  lang,
  method,
  lessons,
  activeLesson,
  initialScope = 'lesson',
  bestTrackScore,
  recentResults,
  onSaveResult,
  onLessonPassed,
  onExitToLessons,
}) => {
  const [scope, setScope] = useState<ExamScope>(initialScope);
  const [mode, setMode] = useState<ExamMode>('mcq');
  const [phase, setPhase] = useState<'setup' | 'running' | 'summary'>('setup');

  // MCQ Exam state
  const [questions, setQuestions] = useState<GeneratedExamQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  // Oral Ustad Exam state
  const [oralTiles, setOralTiles] = useState<QaidaTile[]>([]);
  const [oralIdx, setOralIdx] = useState(0);
  const [oralRevealHint, setOralRevealHint] = useState(false);
  const [oralGrades, setOralGrades] = useState<Record<string, 'pass' | 'retry'>>({});

  // Audio playback
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const listenAutoPlayTimerRef = useRef<number | null>(null);
  const playSeqRef = useRef(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const stopAudio = useCallback(() => {
    playSeqRef.current += 1;
    if (listenAutoPlayTimerRef.current !== null) {
      window.clearTimeout(listenAutoPlayTimerRef.current);
      listenAutoPlayTimerRef.current = null;
    }
    stopQaidaSpeechSynthesis();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
  }, []);

  useEffect(() => {
    setScope(initialScope);
    setPhase('setup');
    stopAudio();
  }, [method, activeLesson.id, initialScope, stopAudio]);

  useEffect(() => {
    const onAppExit = () => stopAudio();
    window.addEventListener('tadabbur-app-exit', onAppExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', onAppExit);
      stopAudio();
    };
  }, [stopAudio]);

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
        onStart: () => setIsPlayingAudio(true),
        onComplete: () => setIsPlayingAudio(false),
        onFailure: () => setIsPlayingAudio(false),
      });
    },
    [stopAudio]
  );

  const startExam = () => {
    stopAudio();
    if (mode === 'mcq') {
      const qs = buildMcqExamQuestions(lessons, activeLesson, scope, lang);
      setQuestions(qs);
      setQIndex(0);
      setAnswers({});
      setPhase('running');
      if (qs[0]?.kind === 'listen-arabic' && qs[0].tileForAudio) {
        const firstAudioTile = qs[0].tileForAudio;
        listenAutoPlayTimerRef.current = window.setTimeout(() => {
          listenAutoPlayTimerRef.current = null;
          playTileAudio(firstAudioTile);
        }, 120);
      }
    } else {
      const sourceLessons = scope === 'lesson' ? [activeLesson] : lessons;
      const uniq: QaidaTile[] = [];
      const seen = new Set<string>();
      for (const l of sourceLessons) {
        for (const t of l.tiles) {
          if (!seen.has(t.id)) {
            seen.add(t.id);
            uniq.push(t);
          }
        }
      }
      const chosen = shuffleArray(uniq).slice(0, scope === 'lesson' ? uniq.length : 12);
      setOralTiles(chosen);
      setOralIdx(0);
      setOralRevealHint(false);
      setOralGrades({});
      setPhase('running');
    }
  };

  const handleSelectMcqOption = (question: GeneratedExamQuestion, optIndex: number) => {
    if (answers[question.id] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [question.id]: optIndex }));
    if (question.tileForAudio && question.kind === 'read-pronunciation') {
      playTileAudio(question.tileForAudio);
    }
  };

  const finishMcqExam = () => {
    stopAudio();
    const total = Math.max(1, questions.length);
    const correct = questions.reduce((acc, q) => {
      const picked = answers[q.id];
      return acc + (picked !== undefined && q.options[picked]?.isCorrect ? 1 : 0);
    }, 0);
    const percent = Math.round((correct / total) * 100);
    onSaveResult({
      track: method,
      scope,
      mode: 'mcq',
      lessonId: scope === 'lesson' ? activeLesson.id : undefined,
      correct,
      total,
      percent,
      timestamp: Date.now(),
    });
    if (scope === 'lesson' && percent >= 80) {
      onLessonPassed?.(activeLesson.id);
    }
    setPhase('summary');
  };

  const handleAdvanceMcq = () => {
    stopAudio();
    if (qIndex < questions.length - 1) {
      const nextIdx = qIndex + 1;
      setQIndex(nextIdx);
      const nextQ = questions[nextIdx];
      if (nextQ?.kind === 'listen-arabic' && nextQ.tileForAudio) {
        const nextAudioTile = nextQ.tileForAudio;
        listenAutoPlayTimerRef.current = window.setTimeout(() => {
          listenAutoPlayTimerRef.current = null;
          playTileAudio(nextAudioTile);
        }, 120);
      }
    } else {
      finishMcqExam();
    }
  };

  const handleGradeOral = (tile: QaidaTile, verdict: 'pass' | 'retry') => {
    stopAudio();
    const nextGrades = { ...oralGrades, [tile.id]: verdict };
    setOralGrades(nextGrades);
    if (oralIdx < oralTiles.length - 1) {
      setOralIdx((i) => i + 1);
      setOralRevealHint(false);
    } else {
      const total = Math.max(1, oralTiles.length);
      const correct = oralTiles.filter((t) => nextGrades[t.id] === 'pass').length;
      const percent = Math.round((correct / total) * 100);
      onSaveResult({
        track: method,
        scope,
        mode: 'oral',
        lessonId: scope === 'lesson' ? activeLesson.id : undefined,
        correct,
        total,
        percent,
        timestamp: Date.now(),
      });
      if (scope === 'lesson' && percent >= 80) {
        onLessonPassed?.(activeLesson.id);
      }
      setPhase('summary');
    }
  };

  const trackLabel = getTrackLabel(method, lang);
  const trackHistory = useMemo(
    () => recentResults.filter((r) => r.track === method).slice(0, 5),
    [recentResults, method]
  );

  const mcqCorrectCount = useMemo(
    () =>
      questions.reduce((acc, q) => {
        const picked = answers[q.id];
        return acc + (picked !== undefined && q.options[picked]?.isCorrect ? 1 : 0);
      }, 0),
    [questions, answers]
  );

  const oralCorrectCount = useMemo(
    () => oralTiles.filter((t) => oralGrades[t.id] === 'pass').length,
    [oralTiles, oralGrades]
  );

  const summaryTotal =
    mode === 'mcq' ? Math.max(1, questions.length) : Math.max(1, oralTiles.length);
  const summaryCorrect = mode === 'mcq' ? mcqCorrectCount : oralCorrectCount;
  const summaryPercent = Math.round((summaryCorrect / summaryTotal) * 100);
  const gradeMeta = getGradeMeta(summaryPercent, lang);

  return (
    <div className="space-y-5">
      <audio ref={audioRef} preload="none" />

      {phase === 'setup' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Setup Main Panel */}
          <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-amber-300">
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span>{trackLabel}</span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn'
                    ? `${trackLabel} — পূর্ণাঙ্গ পরীক্ষা ও মূল্যায়ন কেন্দ্র`
                    : `${trackLabel} — Full Exam & Evaluation Center`}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'যা শিখেছেন তা ভালোভাবে আয়ত্ত হয়েছে কি না—অডিও শুনে চেনা, উচ্চারণ ছাড়া পড়া এবং নিয়ম যাচাইয়ের মাধ্যমে পরীক্ষা নিন।'
                    : 'Verify mastery with audio recognition, hint-free Arabic reading tests, and Tajweed rule checks.'}
                </p>
              </div>

              {typeof bestTrackScore === 'number' && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-600/25 text-right">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'সর্বোচ্চ স্কোর' : 'Best Score'}
                  </div>
                  <div className="text-base font-bold text-emerald-800 dark:text-amber-300 tabular-nums">
                    {lang === 'bn'
                      ? `${toLocalizedDigits(bestTrackScore, 'bn')}%`
                      : `${bestTrackScore}%`}
                  </div>
                </div>
              )}
            </div>

            {/* Step 1: Choose Scope */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                {lang === 'bn' ? '১. পরীক্ষার পরিধি বেছে নিন' : '1. Choose Exam Scope'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setScope('lesson')}
                  className={`p-4 rounded-xl border text-left space-y-1 cursor-pointer transition-colors ${
                    scope === 'lesson'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-700 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-950/70 hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <BookOpen className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
                    <span>{lang === 'bn' ? 'বর্তমান পাঠের পরীক্ষা' : 'Current Lesson Exam'}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                    {lang === 'bn' ? activeLesson.titleBn : activeLesson.titleEn}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setScope('track')}
                  className={`p-4 rounded-xl border text-left space-y-1 cursor-pointer transition-colors ${
                    scope === 'track'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-700 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-950/70 hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Layers className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
                    <span>
                      {lang === 'bn' ? `সম্পূর্ণ ${trackLabel} পরীক্ষা` : `Full ${trackLabel} Exam`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {lang === 'bn'
                      ? `সব ${toLocalizedDigits(lessons.length, 'bn')}টি পাঠ থেকে এলোমেলো ১২টি প্রশ্ন`
                      : `12 randomized questions across all ${lessons.length} lessons`}
                  </p>
                </button>
              </div>
            </div>

            {/* Step 2: Choose Format */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                {lang === 'bn' ? '২. পরীক্ষার ধরন বেছে নিন' : '2. Choose Exam Format'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('mcq')}
                  className={`p-4 rounded-xl border text-left space-y-1.5 cursor-pointer transition-colors ${
                    mode === 'mcq'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-700 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-950/70 hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Headphones className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
                    <span>
                      {lang === 'bn' ? 'অডিও ও লিখিত পরীক্ষা (স্বয়ংক্রিয়)' : 'Audio & Written Quiz'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === 'bn'
                      ? 'অডিও শুনে সঠিক আরবি চেনা, বাংলা ছাড়া আরবি পড়া ও তাজবীদের নিয়ম যাচাই (স্বয়ংক্রিয় নম্বর)।'
                      : 'Audio recognition, hint-free Arabic reading, and rule verification with automatic grading.'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('oral')}
                  className={`p-4 rounded-xl border text-left space-y-1.5 cursor-pointer transition-colors ${
                    mode === 'oral'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-700 dark:border-amber-400'
                      : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-950/70 hover:border-emerald-500/50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Mic className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
                    <span>
                      {lang === 'bn' ? 'মৌখিক / ওস্তাদ পরীক্ষা (কার্ড)' : 'Oral / Teacher Card Exam'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === 'bn'
                      ? 'বাংলা উচ্চারণ লুকানো থাকবে — এলোমেলো আরবি কার্ড মুখে পড়ে ওস্তাদ/অভিভাবক বা নিজেই যাচাই করুন।'
                      : 'Bengali hints hidden — read shuffled Arabic cards aloud and verify with audio.'}
                  </p>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={onExitToLessons}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {lang === 'bn' ? 'পাঠে ফিরে যান' : 'Back to Lessons'}
              </button>

              <button
                type="button"
                onClick={startExam}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm transition-colors"
              >
                <Play className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'পরীক্ষা শুরু করুন' : 'Start Exam Now'}</span>
              </button>
            </div>
          </section>

          {/* Right Panel: Recent Scores */}
          <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Award className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
              <span>{lang === 'bn' ? 'সাম্প্রতিক পরীক্ষার ফলাফল' : 'Recent Exam Scores'}</span>
            </div>

            {trackHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? 'এই কায়দায় এখনো কোনো পূর্ণাঙ্গ পরীক্ষা দেওয়া হয়নি। বাম দিক থেকে পরিধি বেছে প্রথম পরীক্ষা দিন!'
                  : 'No exams recorded in this track yet. Start your first exam on the left!'}
              </p>
            ) : (
              <div className="space-y-2">
                {trackHistory.map((rec, idx) => (
                  <div
                    key={`${rec.timestamp}-${idx}`}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/10 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {rec.mode === 'mcq'
                          ? lang === 'bn'
                            ? 'অডিও ও লিখিত'
                            : 'Written & Audio'
                          : lang === 'bn'
                            ? 'মৌখিক কার্ড'
                            : 'Oral Cards'}
                        {' · '}
                        {rec.scope === 'track'
                          ? lang === 'bn'
                            ? 'পূর্ণাঙ্গ'
                            : 'Full'
                          : lang === 'bn'
                            ? 'পাঠভিত্তিক'
                            : 'Lesson'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {lang === 'bn'
                          ? `${toLocalizedDigits(rec.correct, 'bn')}/${toLocalizedDigits(rec.total, 'bn')} সঠিক`
                          : `${rec.correct}/${rec.total} correct`}
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        rec.percent >= 80
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {lang === 'bn' ? `${toLocalizedDigits(rec.percent, 'bn')}%` : `${rec.percent}%`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* RUNNING: MCQ + LISTENING EXAM */}
      {phase === 'running' && mode === 'mcq' && questions[qIndex] && (
        <section className="max-w-3xl mx-auto rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-5 sm:p-6 space-y-5">
          {(() => {
            const q = questions[qIndex];
            const chosenIdx = answers[q.id];
            const answered = chosenIdx !== undefined;
            const chosenOpt = answered ? q.options[chosenIdx] : null;
            const pct = Math.round(((qIndex + (answered ? 1 : 0)) / Math.max(1, questions.length)) * 100);

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-amber-300 tabular-nums">
                    <span>
                      {lang === 'bn'
                        ? `প্রশ্ন ${toLocalizedDigits(qIndex + 1, 'bn')} / ${toLocalizedDigits(questions.length, 'bn')}`
                        : `Question ${qIndex + 1} / ${questions.length}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {q.kind === 'listen-arabic'
                        ? lang === 'bn'
                          ? 'অডিও শুনে চেনা'
                          : 'Listening'
                        : q.kind === 'read-pronunciation'
                          ? lang === 'bn'
                            ? 'আরবি দেখে উচ্চারণ'
                            : 'Reading'
                          : lang === 'bn'
                            ? 'কায়দা ও তাজবীদ নিয়ম'
                            : 'Rule Check'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      stopAudio();
                      setPhase('setup');
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'পরীক্ষা বাতিল' : 'Exit Exam'}
                  </button>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#07110E] overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? q.promptBn : q.promptEn}
                </h3>

                {/* Listening Audio Box */}
                {q.kind === 'listen-arabic' && q.tileForAudio && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/15 p-5 flex flex-col items-center gap-3 text-center">
                    <button
                      type="button"
                      onClick={() => playTileAudio(q.tileForAudio)}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer shadow-sm"
                    >
                      {isPlayingAudio ? (
                        <Pause className="w-4 h-4 shrink-0" />
                      ) : (
                        <Volume2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isPlayingAudio
                          ? lang === 'bn'
                            ? 'শোনানো হচ্ছে...'
                            : 'Playing...'
                          : lang === 'bn'
                            ? 'অডিও শুনুন / আবার শুনুন'
                            : 'Listen / Replay Audio'}
                      </span>
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'সঠিক আরবি হরফ বা শব্দটি নিচের ৪টি কার্ড থেকে বেছে নিন'
                        : 'Select the matching Arabic option below'}
                    </p>
                  </div>
                )}

                {/* Visual Arabic Prompt */}
                {q.arabicPrompt && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/15 py-6 px-4 text-center">
                    <div
                      dir="rtl"
                      className="font-arabic text-4xl sm:text-5xl leading-[1.7] text-slate-900 dark:text-amber-200"
                    >
                      {q.arabicPrompt}
                    </div>
                  </div>
                )}

                {/* Options */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, oIdx) => {
                    const isChosen = chosenIdx === oIdx;
                    const revealCorrect = answered && opt.isCorrect;
                    const revealWrong = isChosen && !opt.isCorrect;

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        disabled={answered}
                        onClick={() => handleSelectMcqOption(q, oIdx)}
                        className={`min-h-[60px] px-4 py-3 rounded-xl border text-center flex items-center justify-between gap-2 transition-all cursor-pointer disabled:cursor-default ${
                          revealCorrect
                            ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                            : revealWrong
                              ? 'bg-rose-600 border-rose-600 text-white'
                              : 'bg-white dark:bg-[#081511] border-slate-200 dark:border-emerald-900/70 text-slate-900 dark:text-slate-100 hover:border-emerald-600'
                        }`}
                      >
                        <span
                          dir={opt.isArabic ? 'rtl' : 'ltr'}
                          className={`w-full ${
                            opt.isArabic
                              ? 'font-arabic text-2xl sm:text-3xl leading-[1.6] text-center'
                              : 'text-sm font-semibold text-left'
                          }`}
                        >
                          {opt.label}
                        </span>
                        {revealCorrect && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                        {revealWrong && <XCircle className="w-5 h-5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Explanation + Next */}
                {answered && chosenOpt && (
                  <div className="space-y-4 pt-1">
                    <div
                      className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex flex-wrap items-center justify-between gap-3 ${
                        chosenOpt.isCorrect
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-600/30 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        {chosenOpt.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{q.explanationBn}</span>
                      </div>
                      {q.tileForAudio && (
                        <button
                          type="button"
                          onClick={() => playTileAudio(q.tileForAudio)}
                          className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#0D1E19] border border-emerald-700/30 text-emerald-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'শুনুন' : 'Hear'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleAdvanceMcq}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          {qIndex < questions.length - 1
                            ? lang === 'bn'
                              ? 'পরের প্রশ্ন'
                              : 'Next Question'
                            : lang === 'bn'
                              ? 'ফলাফল দেখুন'
                              : 'Finish & See Score'}
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </section>
      )}

      {/* RUNNING: ORAL / USTAD FLASHCARD EXAM */}
      {phase === 'running' && mode === 'oral' && oralTiles[oralIdx] && (
        <section className="max-w-2xl mx-auto rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-5 sm:p-6 space-y-5">
          {(() => {
            const tile = oralTiles[oralIdx];
            const pct = Math.round(((oralIdx + 1) / Math.max(1, oralTiles.length)) * 100);
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-emerald-700 dark:text-amber-300 tabular-nums">
                    {lang === 'bn'
                      ? `মৌখিক কার্ড ${toLocalizedDigits(oralIdx + 1, 'bn')} / ${toLocalizedDigits(oralTiles.length, 'bn')}`
                      : `Oral Card ${oralIdx + 1} / ${oralTiles.length}`}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      stopAudio();
                      setPhase('setup');
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'পরীক্ষা বাতিল' : 'Exit Exam'}
                  </button>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#07110E] overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 text-center">
                  {lang === 'bn'
                    ? 'প্রথমে মুখে পড়ে নিন — এরপর অডিও বা উত্তর মিলিয়ে সঠিক বা ভুল চিহ্নিত করুন।'
                    : 'Read aloud first — then reveal/listen to verify and grade.'}
                </p>

                <div className="rounded-2xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/15 py-10 px-4 text-center space-y-4">
                  <div
                    dir="rtl"
                    className="font-arabic text-5xl sm:text-6xl leading-[1.7] text-slate-900 dark:text-amber-200"
                  >
                    {tile.arabic}
                  </div>

                  {oralRevealHint && (
                    <div className="space-y-1 pt-2">
                      <div className="text-base font-bold text-emerald-800 dark:text-emerald-300">
                        {tile.bnPronunciation}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {tile.makhrajOrRuleBn}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setOralRevealHint((v) => !v)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {oralRevealHint ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {oralRevealHint
                          ? lang === 'bn'
                            ? 'উচ্চারণ লুকান'
                            : 'Hide Hint'
                          : lang === 'bn'
                            ? 'সঠিক উচ্চারণ দেখুন'
                            : 'Reveal Answer'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => playTileAudio(tile)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'অডিও মিলিয়ে নিন' : 'Play Audio'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleGradeOral(tile, 'retry')}
                    className="min-h-[48px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-950 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'ভুল / আবার চর্চা' : 'Needs Practice'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleGradeOral(tile, 'pass')}
                    className="min-h-[48px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'সঠিক পড়েছে ✓' : 'Correct ✓'}</span>
                  </button>
                </div>
              </>
            );
          })()}
        </section>
      )}

      {/* SUMMARY: SCORECARD & AUDIO REVIEW */}
      {phase === 'summary' && (
        <div className="space-y-5 max-w-4xl mx-auto">
          <section className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-6 text-center space-y-4">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-amber-300 mx-auto">
              <Sparkles className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <div className={`text-lg sm:text-xl font-bold ${gradeMeta.toneCls}`}>
                {gradeMeta.title}
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                {lang === 'bn'
                  ? `${toLocalizedDigits(summaryCorrect, 'bn')} / ${toLocalizedDigits(summaryTotal, 'bn')} (${toLocalizedDigits(summaryPercent, 'bn')}%)`
                  : `${summaryCorrect} / ${summaryTotal} (${summaryPercent}%)`}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
                {gradeMeta.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={startExam}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন সেটে আবার পরীক্ষা দিন' : 'Retake New Set'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {lang === 'bn' ? 'অন্য পরীক্ষার ধরন' : 'Change Exam Mode'}
              </button>
              <button
                type="button"
                onClick={onExitToLessons}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {lang === 'bn' ? 'পাঠে ফিরে যান' : 'Back to Lessons'}
              </button>
            </div>
          </section>

          {/* Detailed Review List */}
          <section className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'প্রশ্নোত্তর ও অডিও সংশোধনী রিভিউ'
                : 'Answer Review & Audio Correction'}
            </h3>

            {mode === 'mcq' ? (
              <div className="space-y-2.5">
                {questions.map((q, idx) => {
                  const picked = answers[q.id];
                  const chosen = picked !== undefined ? q.options[picked] : undefined;
                  const correctOpt = q.options.find((o) => o.isCorrect);
                  const ok = Boolean(chosen?.isCorrect);
                  return (
                    <div
                      key={q.id}
                      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        ok
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-600/20'
                          : 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-500/30'
                      }`}
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs font-bold">
                          {ok ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                          )}
                          <span className="text-slate-900 dark:text-slate-100">
                            {lang === 'bn'
                              ? `প্রশ্ন ${toLocalizedDigits(idx + 1, 'bn')}: ${q.explanationBn}`
                              : `Q${idx + 1}: ${q.explanationBn}`}
                          </span>
                        </div>
                        {!ok && chosen && correctOpt && (
                          <div className="text-[11px] text-rose-700 dark:text-rose-300 pl-6">
                            {lang === 'bn'
                              ? `আপনার উত্তর: ${chosen.label} · সঠিক: ${correctOpt.label}`
                              : `Your answer: ${chosen.label} · Correct: ${correctOpt.label}`}
                          </div>
                        )}
                      </div>

                      {q.tileForAudio && (
                        <button
                          type="button"
                          onClick={() => playTileAudio(q.tileForAudio)}
                          className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-[#081511] border border-emerald-700/30 text-emerald-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'শুনুন' : 'Listen'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {oralTiles.map((tile) => {
                  const ok = oralGrades[tile.id] === 'pass';
                  return (
                    <div
                      key={tile.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        ok
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-600/20'
                          : 'bg-rose-50/60 dark:bg-rose-950/25 border-rose-500/30'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          dir="rtl"
                          className="font-arabic text-2xl text-slate-900 dark:text-white shrink-0"
                        >
                          {tile.arabic}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {tile.bnPronunciation}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {ok
                              ? lang === 'bn'
                                ? 'সঠিক ✓'
                                : 'Passed ✓'
                              : lang === 'bn'
                                ? 'আবার চর্চা করুন'
                                : 'Needs Practice'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => playTileAudio(tile)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#081511] border border-emerald-700/30 text-emerald-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'শুনুন' : 'Hear'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
