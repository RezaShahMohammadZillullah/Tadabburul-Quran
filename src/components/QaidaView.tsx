import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Download,
  Flame,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Mic,
  Pause,
  PenTool,
  Repeat,
  RotateCcw,
  Sparkles,
  Trophy,
  User,
  Users,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  ExamScope,
  QaidaExamResultRecord,
  QaidaExamStudio,
} from './QaidaExamStudio';
import { QaidaMatchGame } from './QaidaMatchGame';
import { QaidaMicPractice } from './QaidaMicPractice';
import { QaidaTracingPad } from './QaidaTracingPad';
import {
  ADULT_20_DAY_COURSE,
  NADIA_QAIDA_LESSONS,
  NOORANI_QAIDA_LESSONS,
  QaidaHighlightKind,
  QaidaLearnerAge,
  QaidaLesson,
  QaidaMethod,
  QaidaTile,
} from '../data/qaidaData';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import {
  getFallbackCdnAudioUrls,
  getLocalQaidaAudioUrl,
  isValidAudioContentType,
  playQaidaTileAudio,
  stopQaidaSpeechSynthesis,
} from '../utils/qaidaAudio';

interface QaidaViewProps {
  lang: LanguageCode;
  onOpenQuranLocation: (chapterId: number, verseNumber?: number | null) => void;
  initialLessonNumber?: number;
  initialMethod?: QaidaMethod;
}

type QaidaStudioMode = 'learn' | 'game' | 'mic' | 'trace' | 'exam';
type RepeatSetting = 1 | 3 | 5 | 'loop';

interface QaidaProgressState {
  method: QaidaMethod;
  learnerAge: QaidaLearnerAge;
  completedIds: string[];
  bookmarkedTileIds?: string[];
  examResults?: QaidaExamResultRecord[];
  dailyTarget?: number;
  dailyCount?: number;
  dailyDate?: string;
  streakDays?: number;
  lastActiveDate?: string;
}

const QAIDA_STORAGE_KEY = 'tadabbur_qaida_progress_v1';
const QAIDA_OFFLINE_CACHE_NAME = 'dua-asma-audio-cache-v2';

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(): string {
  const yest = new Date(Date.now() - 86400000);
  const y = yest.getFullYear();
  const m = String(yest.getMonth() + 1).padStart(2, '0');
  const d = String(yest.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const HIGHLIGHT_LABELS_BN: Record<QaidaHighlightKind, string> = {
  letter: 'মূল হরফ',
  harakat: 'হরকত (দ্রুত)',
  madd: 'মদ (টান)',
  leen: 'লীন (নরম)',
  tanween: 'তানভীন (-ন)',
  sukoon: 'সাকিন / জযম',
  qalqalah: 'কলকালাহ (ধাক্কা)',
  shaddah: 'তাশদীদ (দ্বিত্ব)',
  ghunnah: 'গুন্নাহ (নাকে সুর)',
  waqf: 'ওয়াকফ (থামা)',
};

const HIGHLIGHT_ACCENT_CLS: Record<QaidaHighlightKind, string> = {
  letter: 'text-slate-700 dark:text-slate-300',
  harakat: 'text-emerald-700 dark:text-emerald-300',
  madd: 'text-sky-700 dark:text-sky-300',
  leen: 'text-teal-700 dark:text-teal-300',
  tanween: 'text-indigo-700 dark:text-indigo-300',
  sukoon: 'text-slate-600 dark:text-slate-300',
  qalqalah: 'text-amber-700 dark:text-amber-300',
  shaddah: 'text-rose-700 dark:text-rose-300',
  ghunnah: 'text-violet-700 dark:text-violet-300',
  waqf: 'text-emerald-800 dark:text-amber-300',
};

function loadInitialProgress(): QaidaProgressState {
  const today = getTodayDateKey();
  const yesterday = getYesterdayDateKey();
  try {
    const raw = localStorage.getItem(QAIDA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<QaidaProgressState>;
      const savedDate = parsed.dailyDate;
      const isToday = savedDate === today;
      const streakAlive =
        parsed.lastActiveDate === today || parsed.lastActiveDate === yesterday;
      return {
        method:
          parsed.method === 'noorani' || parsed.method === 'adult20' ? parsed.method : 'nadia',
        learnerAge: parsed.learnerAge === 'adult' ? 'adult' : 'kids',
        completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
        bookmarkedTileIds: Array.isArray(parsed.bookmarkedTileIds)
          ? parsed.bookmarkedTileIds
          : [],
        examResults: Array.isArray(parsed.examResults) ? parsed.examResults : [],
        dailyTarget:
          typeof parsed.dailyTarget === 'number' && parsed.dailyTarget > 0
            ? parsed.dailyTarget
            : 15,
        dailyCount: isToday && typeof parsed.dailyCount === 'number' ? parsed.dailyCount : 0,
        dailyDate: today,
        streakDays:
          streakAlive && typeof parsed.streakDays === 'number' ? parsed.streakDays : 0,
        lastActiveDate: parsed.lastActiveDate,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    method: 'nadia',
    learnerAge: 'kids',
    completedIds: [],
    bookmarkedTileIds: [],
    examResults: [],
    dailyTarget: 15,
    dailyCount: 0,
    dailyDate: today,
    streakDays: 0,
  };
}

export const QaidaView: React.FC<QaidaViewProps> = ({ lang, onOpenQuranLocation, initialLessonNumber, initialMethod }) => {
  const initial = useMemo(() => loadInitialProgress(), []);
  const [method, setMethod] = useState<QaidaMethod>(initial.method);
  useEffect(() => {
    if (initialMethod) setMethod(initialMethod);
  }, [initialMethod]);
  const [learnerAge, setLearnerAge] = useState<QaidaLearnerAge>(initial.learnerAge);
  const [completedIds, setCompletedIds] = useState<string[]>(initial.completedIds);
  const [bookmarkedTileIds, setBookmarkedTileIds] = useState<string[]>(
    initial.bookmarkedTileIds ?? []
  );
  const [examResults, setExamResults] = useState<QaidaExamResultRecord[]>(
    initial.examResults ?? []
  );
  const [dailyTarget, setDailyTarget] = useState<number>(initial.dailyTarget ?? 15);
  const [dailyCount, setDailyCount] = useState<number>(initial.dailyCount ?? 0);
  const [streakDays, setStreakDays] = useState<number>(initial.streakDays ?? 0);
  const [lastActiveDate, setLastActiveDate] = useState<string | undefined>(
    initial.lastActiveDate
  );
  const lastActiveDateRef = useRef<string | undefined>(initial.lastActiveDate);

  const [viewMode, setViewMode] = useState<QaidaStudioMode>('learn');
  const [examInitialScope, setExamInitialScope] = useState<ExamScope>('lesson');
  const [repeatCount, setRepeatCount] = useState<RepeatSetting>(1);
  const [tileFilter, setTileFilter] = useState<'all' | 'bookmarked'>('all');

  // Offline Qaida Audio Download State
  const [offlineCaching, setOfflineCaching] = useState<{
    status: 'idle' | 'downloading' | 'ready';
    done: number;
    total: number;
  }>({ status: 'idle', done: 0, total: 0 });

  const allCourseTileIds = useMemo(() => {
    const all = [...NADIA_QAIDA_LESSONS, ...NOORANI_QAIDA_LESSONS, ...ADULT_20_DAY_COURSE];
    const ids = new Set<string>();
    for (const l of all) {
      for (const t of l.tiles) ids.add(t.id);
    }
    return Array.from(ids);
  }, []);

  const lessons: QaidaLesson[] = useMemo(() => {
    if (method === 'noorani') return NOORANI_QAIDA_LESSONS;
    if (method === 'adult20') return ADULT_20_DAY_COURSE;
    return NADIA_QAIDA_LESSONS;
  }, [method]);

  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    () => lessons[0]?.id ?? 'nadia-1'
  );
  const activeLesson = useMemo(
    () => lessons.find((l) => l.id === selectedLessonId) ?? lessons[0],
    [lessons, selectedLessonId]
  );
  useEffect(() => {
    if (!initialLessonNumber) return;
    const assigned = lessons.find((lesson) => lesson.number === initialLessonNumber);
    if (assigned) {
      setSelectedLessonId(assigned.id);
      setSelectedTileId(assigned.tiles[0]?.id ?? '');
    }
  }, [initialLessonNumber, lessons]);

  const activeLessonIdx = useMemo(
    () => Math.max(0, lessons.findIndex((l) => l.id === activeLesson.id)),
    [lessons, activeLesson]
  );

  const [selectedTileId, setSelectedTileId] = useState<string>(
    () => activeLesson.tiles[0]?.id ?? ''
  );
  const activeTile: QaidaTile = useMemo(
    () => activeLesson.tiles.find((t) => t.id === selectedTileId) ?? activeLesson.tiles[0],
    [activeLesson, selectedTileId]
  );
  const activeTileIdx = useMemo(
    () => Math.max(0, activeLesson.tiles.findIndex((t) => t.id === activeTile?.id)),
    [activeLesson, activeTile]
  );

  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Audio playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playSeqRef = useRef(0);
  const autoPlayQueueRef = useRef<QaidaTile[] | null>(null);
  const autoPlayTimerRef = useRef<number | null>(null);
  const singleRepeatTimerRef = useRef<number | null>(null);
  const repeatSettingRef = useRef<RepeatSetting>(repeatCount);
  const [playingTileId, setPlayingTileId] = useState<string | null>(null);
  const [isAutoPlayingAll, setIsAutoPlayingAll] = useState(false);
  const [audioHint, setAudioHint] = useState<string | null>(null);

  useEffect(() => {
    repeatSettingRef.current = repeatCount;
  }, [repeatCount]);

  // Check if all Qaida audio clips are already cached offline (and purge invalid HTML fallback entries)
  useEffect(() => {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    let cancelled = false;
    window.caches
      .open(QAIDA_OFFLINE_CACHE_NAME)
      .then(async (cache) => {
        const keys = await cache.keys();
        const qaidaReqs = keys.filter((req) => req.url.includes('/qaida-audio/'));
        let validCount = 0;
        for (const req of qaidaReqs) {
          const resp = await cache.match(req);
          if (resp && isValidAudioContentType(resp.headers.get('content-type'))) {
            validCount += 1;
          } else {
            await cache.delete(req);
          }
        }
        if (!cancelled && validCount >= allCourseTileIds.length) {
          setOfflineCaching({
            status: 'ready',
            done: allCourseTileIds.length,
            total: allCourseTileIds.length,
          });
        }
      })
      .catch(() => {
        // ignore cache error
      });
    return () => {
      cancelled = true;
    };
  }, [allCourseTileIds.length]);

  const recordPracticeActivity = useCallback(() => {
    const today = getTodayDateKey();
    const yesterday = getYesterdayDateKey();
    const prevDate = lastActiveDateRef.current;
    lastActiveDateRef.current = today;

    setDailyCount((c) => c + 1);
    setStreakDays((prev) => {
      if (prevDate === today) return Math.max(1, prev);
      if (prevDate === yesterday) return prev + 1;
      return 1;
    });
    setLastActiveDate(today);
  }, []);

  // Persist progress
  useEffect(() => {
    try {
      const payload: QaidaProgressState = {
        method,
        learnerAge,
        completedIds,
        bookmarkedTileIds,
        examResults: examResults.slice(0, 30),
        dailyTarget,
        dailyCount,
        dailyDate: getTodayDateKey(),
        streakDays,
        lastActiveDate,
      };
      localStorage.setItem(QAIDA_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [
    method,
    learnerAge,
    completedIds,
    bookmarkedTileIds,
    examResults,
    dailyTarget,
    dailyCount,
    streakDays,
    lastActiveDate,
  ]);

  const bestScoreForTrack = useMemo(() => {
    const scores = examResults.filter((r) => r.track === method).map((r) => r.percent);
    return scores.length > 0 ? Math.max(...scores) : undefined;
  }, [examResults, method]);

  const stopAllAudio = useCallback(() => {
    playSeqRef.current += 1;
    autoPlayQueueRef.current = null;
    if (autoPlayTimerRef.current !== null) {
      window.clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
    if (singleRepeatTimerRef.current !== null) {
      window.clearTimeout(singleRepeatTimerRef.current);
      singleRepeatTimerRef.current = null;
    }
    setIsAutoPlayingAll(false);
    stopQaidaSpeechSynthesis();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingTileId(null);
  }, []);

  const openExamMode = useCallback(
    (targetScope: ExamScope) => {
      stopAllAudio();
      setExamInitialScope(targetScope);
      setViewMode('exam');
    },
    [stopAllAudio]
  );

  // Reset active lesson/tile when method changes
  useEffect(() => {
    stopAllAudio();
    const first = lessons[0];
    if (first) {
      setSelectedLessonId(first.id);
      setSelectedTileId(first.tiles[0]?.id ?? '');
    }
    if (method === 'adult20') {
      setLearnerAge('adult');
    }
  }, [method, lessons, stopAllAudio]);

  // Reset active tile when lesson changes
  useEffect(() => {
    stopAllAudio();
    setSelectedTileId(activeLesson.tiles[0]?.id ?? '');
    setTileFilter('all');
    setAudioHint(null);
  }, [activeLesson, stopAllAudio]);

  useEffect(() => {
    const onAppExit = () => stopAllAudio();
    window.addEventListener('tadabbur-app-exit', onAppExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', onAppExit);
      stopAllAudio();
    };
  }, [stopAllAudio]);

  // Local-first offline MP3 playback -> Husary Ayah / WBW / CDN fallback -> Browser Arabic TTS fallback
  const playSingleAudioUrl = useCallback(
    (
      tile: QaidaTile,
      onComplete?: (succeeded: boolean) => void,
      onStarted?: () => void
    ) => {
      const el = audioRef.current;
      if (!el) return;

      const seq = playSeqRef.current;
      let failed = false;

      void playQaidaTileAudio({
        el,
        tile,
        isCurrentSeq: () => playSeqRef.current === seq,
        onStart: () => {
          setPlayingTileId(tile.id);
          onStarted?.();
        },
        onFailure: (reason) => {
          failed = true;
          setPlayingTileId(null);
          setAudioHint(
            reason === 'missing-local-asset'
              ? lang === 'bn'
                ? `এই পাঠের অডিও "/qaida-audio/${tile.id}.mp3" খুঁজে পাওয়া যায়নি এবং ব্রাউজারে আরবি ভয়েস নেই।`
                : `Audio clip "/qaida-audio/${tile.id}.mp3" could not be loaded and no Arabic browser voice was found.`
              : lang === 'bn'
                ? 'অনলাইন অডিও চালাতে অনুগ্রহ করে ইন্টারনেট সংযোগ পরীক্ষা করুন।'
                : 'Unable to stream audio. Please check your internet connection.'
          );
        },
        onComplete: () => {
          setPlayingTileId(null);
          onComplete?.(!failed);
        },
      });
    },
    [lang]
  );

  const playTileAudio = useCallback(
    (tile: QaidaTile) => {
      if (!tile) return;
      if (playingTileId === tile.id && !isAutoPlayingAll) {
        stopAllAudio();
        return;
      }
      stopAllAudio();
      setAudioHint(null);

      const seq = playSeqRef.current;
      let playedCount = 0;
      let recorded = false;

      const runCycle = () => {
        if (playSeqRef.current !== seq) return;
        playSingleAudioUrl(
          tile,
          (succeeded) => {
            if (!succeeded || playSeqRef.current !== seq) return;
            playedCount += 1;
            const currentSetting = repeatSettingRef.current;
            const shouldContinue =
              currentSetting === 'loop' ||
              (typeof currentSetting === 'number' && playedCount < currentSetting);
            if (shouldContinue) {
              singleRepeatTimerRef.current = window.setTimeout(runCycle, 360);
            }
          },
          () => {
            if (!recorded) {
              recorded = true;
              recordPracticeActivity();
            }
          }
        );
      };

      runCycle();
    },
    [playingTileId, isAutoPlayingAll, stopAllAudio, playSingleAudioUrl, recordPracticeActivity]
  );

  const displayedTiles = useMemo(() => {
    if (tileFilter === 'bookmarked') {
      const marked = activeLesson.tiles.filter((t) => bookmarkedTileIds.includes(t.id));
      return marked.length > 0 ? marked : activeLesson.tiles;
    }
    return activeLesson.tiles;
  }, [activeLesson.tiles, bookmarkedTileIds, tileFilter]);

  const lessonBookmarkedCount = useMemo(
    () => activeLesson.tiles.filter((t) => bookmarkedTileIds.includes(t.id)).length,
    [activeLesson.tiles, bookmarkedTileIds]
  );

  const handleTogglePlayAllTakhti = useCallback(() => {
    if (isAutoPlayingAll) {
      stopAllAudio();
      return;
    }
    const queue = [...displayedTiles];
    if (queue.length === 0) return;

    stopAllAudio();
    setAudioHint(null);
    autoPlayQueueRef.current = queue;
    setIsAutoPlayingAll(true);

    const seq = playSeqRef.current;
    let hadAnySuccess = false;
    let recorded = false;

    const playNextInQueue = (idx: number) => {
      if (playSeqRef.current !== seq) return;
      const activeQueue = autoPlayQueueRef.current;
      if (!activeQueue) {
        stopAllAudio();
        return;
      }
      if (idx >= activeQueue.length) {
        if (repeatSettingRef.current === 'loop' && hadAnySuccess) {
          autoPlayTimerRef.current = window.setTimeout(() => playNextInQueue(0), 450);
          return;
        }
        stopAllAudio();
        return;
      }
      const nextTile = activeQueue[idx];
      setSelectedTileId(nextTile.id);
      playSingleAudioUrl(
        nextTile,
        (succeeded) => {
          if (succeeded) hadAnySuccess = true;
          if (playSeqRef.current !== seq || !autoPlayQueueRef.current) return;
          if (!succeeded && idx === 0 && getFallbackCdnAudioUrls(nextTile).length === 0) {
            stopAllAudio();
            return;
          }
          autoPlayTimerRef.current = window.setTimeout(() => {
            playNextInQueue(idx + 1);
          }, 320);
        },
        () => {
          if (!recorded) {
            recorded = true;
            recordPracticeActivity();
          }
        }
      );
    };

    playNextInQueue(0);
  }, [isAutoPlayingAll, displayedTiles, stopAllAudio, playSingleAudioUrl, recordPracticeActivity]);

  const handleDownloadAllQaidaOffline = async () => {
    if (offlineCaching.status === 'downloading') return;
    if (typeof window === 'undefined' || !('caches' in window)) return;

    const total = allCourseTileIds.length;
    setOfflineCaching({ status: 'downloading', done: 0, total });
    setAudioHint(null);
    try {
      const cache = await window.caches.open(QAIDA_OFFLINE_CACHE_NAME);
      let done = 0;
      let cachedCount = 0;
      const batchSize = 8;
      for (let i = 0; i < total; i += batchSize) {
        const batch = allCourseTileIds.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (id) => {
            const url = getLocalQaidaAudioUrl(id);
            const hit = await cache.match(url);
            if (hit && isValidAudioContentType(hit.headers.get('content-type'))) {
              cachedCount += 1;
              return;
            }
            if (hit) {
              await cache.delete(url);
            }
            const resp = await fetch(url);
            if (resp.ok && isValidAudioContentType(resp.headers.get('content-type'))) {
              await cache.put(url, resp);
              cachedCount += 1;
            }
          })
        );
        done += batch.length;
        setOfflineCaching({ status: 'downloading', done: Math.min(done, total), total });
      }
      if (cachedCount === 0) {
        setOfflineCaching({ status: 'idle', done: 0, total: 0 });
        setAudioHint(
          lang === 'bn'
            ? 'অফলাইন MP3 ফাইল (/qaida-audio/*.mp3) এই প্রিভিউ সার্ভারে যোগ করা নেই।'
            : 'Offline MP3 clips (/qaida-audio/*.mp3) are not bundled on this preview server.'
        );
        return;
      }
      setOfflineCaching({ status: 'ready', done: cachedCount, total });
    } catch {
      setOfflineCaching({ status: 'idle', done: 0, total: 0 });
      setAudioHint(
        lang === 'bn'
          ? 'অফলাইন অডিও সেভ করতে ইন্টারনেট সংযোগ চেক করুন।'
          : 'Check internet connection to cache offline audio.'
      );
    }
  };

  const toggleBookmarkTile = (tileId: string) => {
    setBookmarkedTileIds((prev) =>
      prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId]
    );
  };

  const isCompleted = completedIds.includes(activeLesson.id);
  const completedInTrack = useMemo(
    () => lessons.filter((l) => completedIds.includes(l.id)).length,
    [lessons, completedIds]
  );
  const progressPercent = Math.round((completedInTrack / Math.max(1, lessons.length)) * 100);
  const dailyPercent = Math.min(100, Math.round((dailyCount / Math.max(1, dailyTarget)) * 100));

  const toggleLessonComplete = (lessonId: string) => {
    const adding = !completedIds.includes(lessonId);
    setCompletedIds((prev) =>
      prev.includes(lessonId) ? prev.filter((id) => id !== lessonId) : [...prev, lessonId]
    );
    if (adding) recordPracticeActivity();
  };

  const resetCurrentTrack = () => {
    const trackIds = new Set(lessons.map((l) => l.id));
    setCompletedIds((prev) => prev.filter((id) => !trackIds.has(id)));
    setQuizAnswers({});
  };

  const effectiveAge: QaidaLearnerAge = method === 'adult20' ? 'adult' : learnerAge;
  const totalClipCount = allCourseTileIds.length;
  const totalClipCountBn = toLocalizedDigits(totalClipCount, 'bn');

  const methodTabCls = (active: boolean) =>
    `min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
      active
        ? 'bg-emerald-700 text-white shadow-sm'
        : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-[#10241D]'
    }`;

  const studioModeCls = (active: boolean) =>
    `min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
      active
        ? 'bg-slate-900 dark:bg-amber-600 text-white shadow-sm'
        : 'bg-slate-100 dark:bg-[#081511] text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-[#112820]'
    }`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-12 space-y-5">
      <audio ref={audioRef} preload="none" />

      {/* Header + Daily Streak + Offline Audio + Course Tabs */}
      <section className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'কুরআন শিক্ষা ও কায়দা একাডেমি'
                : 'Quran Qaida & Fast-Track Nazera'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'bn'
                ? `নাদিয়া কায়দা ও নূরানী কায়দা আলাদা ট্যাবে · বয়স্কদের ২০ দিনে নাজেরা ও ${totalClipCountBn}টি অফলাইন মেল-ভয়েস অডিও`
                : `Nadia & Noorani Qaida tabs · 20-Day Adult Nazera & ${totalClipCount} Offline Male Voice Clips`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            {/* Streak & Daily Goal */}
            <button
              type="button"
              onClick={() => setDailyTarget((t) => (t === 15 ? 25 : t === 25 ? 40 : 15))}
              title={
                lang === 'bn'
                  ? 'দৈনিক লক্ষ্য পরিবর্তন করতে ট্যাপ করুন'
                  : 'Tap to cycle daily goal'
              }
              className="min-h-[34px] px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-500/30 text-amber-900 dark:text-amber-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {lang === 'bn'
                  ? `${toLocalizedDigits(Math.max(0, streakDays), 'bn')} দিন স্ট্রিক · আজ ${toLocalizedDigits(dailyCount, 'bn')}/${toLocalizedDigits(dailyTarget, 'bn')}`
                  : `${streakDays}d Streak · Today ${dailyCount}/${dailyTarget}`}
              </span>
            </button>

            {/* Offline Pre-cache Button */}
            <button
              type="button"
              onClick={handleDownloadAllQaidaOffline}
              className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                offlineCaching.status === 'ready'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600/35 text-emerald-800 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-[#081511] border-slate-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200 hover:border-emerald-600'
              }`}
            >
              {offlineCaching.status === 'ready' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {offlineCaching.status === 'downloading'
                  ? lang === 'bn'
                    ? `সেভ হচ্ছে ${toLocalizedDigits(offlineCaching.done, 'bn')}/${toLocalizedDigits(offlineCaching.total, 'bn')}`
                    : `Caching ${offlineCaching.done}/${offlineCaching.total}`
                  : offlineCaching.status === 'ready'
                    ? lang === 'bn'
                      ? `${totalClipCountBn} অডিও অফলাইনে সেভ ✓`
                      : `${totalClipCount} Clips Offline ✓`
                    : lang === 'bn'
                      ? `অফলাইন অডিও সেভ (${totalClipCountBn})`
                      : 'Save Offline Audio'}
              </span>
            </button>
          </div>
        </div>

        {/* Hairline Dual Progress (Course + Daily Goal) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                {lang === 'bn'
                  ? `কোর্স অগ্রগতি: ${toLocalizedDigits(completedInTrack, 'bn')}/${toLocalizedDigits(lessons.length, 'bn')} পাঠ`
                  : `Course: ${completedInTrack}/${lessons.length} lessons`}
              </span>
              <span className="flex items-center gap-2">
                <strong className="text-emerald-700 dark:text-emerald-300">
                  {lang === 'bn' ? `${toLocalizedDigits(progressPercent, 'bn')}%` : `${progressPercent}%`}
                </strong>
                {completedInTrack > 0 && (
                  <button
                    type="button"
                    onClick={resetCurrentTrack}
                    className="inline-flex items-center gap-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
                  </button>
                )}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#07110E] overflow-hidden">
              <div
                className="h-full bg-emerald-700 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                {lang === 'bn'
                  ? `আজকের অনুশীলন লক্ষ্য: ${toLocalizedDigits(dailyCount, 'bn')}/${toLocalizedDigits(dailyTarget, 'bn')}`
                  : `Today's Goal: ${dailyCount}/${dailyTarget}`}
              </span>
              <strong className="text-amber-700 dark:text-amber-300">
                {lang === 'bn' ? `${toLocalizedDigits(dailyPercent, 'bn')}%` : `${dailyPercent}%`}
              </strong>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#07110E] overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-300"
                style={{ width: `${dailyPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Course Selector + Kids/Adult Mode */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div
            role="tablist"
            aria-label={lang === 'bn' ? 'কায়দা পদ্ধতি' : 'Qaida Track'}
            className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={method === 'nadia'}
              onClick={() => setMethod('nadia')}
              className={methodTabCls(method === 'nadia')}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'নাদিয়া কায়দা' : 'Nadia Qaida'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={method === 'noorani'}
              onClick={() => setMethod('noorani')}
              className={methodTabCls(method === 'noorani')}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'নূরানী কায়দা' : 'Noorani Qaida'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={method === 'adult20'}
              onClick={() => setMethod('adult20')}
              className={methodTabCls(method === 'adult20')}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn' ? '২০ দিনে নাজেরা (বয়স্ক)' : '20-Day Nazera (Adults)'}
              </span>
            </button>
          </div>

          {method !== 'adult20' && viewMode === 'learn' && (
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 self-start md:self-auto">
              <button
                type="button"
                onClick={() => setLearnerAge('kids')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  learnerAge === 'kids'
                    ? 'bg-white dark:bg-[#132A23] text-emerald-800 dark:text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'bn' ? 'ছোট বাচ্চা (বানান)' : 'Kids (Spelling)'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLearnerAge('adult')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                  learnerAge === 'adult'
                    ? 'bg-white dark:bg-[#132A23] text-emerald-800 dark:text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'bn' ? 'বয়স্ক (সহজ ও দ্রুত)' : 'Adults (Direct)'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Studio Activity Switcher: Takhti | Match Game | Mic Practice | Tracing | Full Exam */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-950/10 dark:border-emerald-200/10">
          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              setViewMode('learn');
            }}
            className={studioModeCls(viewMode === 'learn')}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'পাঠ ও তখতি' : 'Takhti Board'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              setViewMode('game');
            }}
            className={studioModeCls(viewMode === 'game')}
          >
            <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'মেলানোর খেলা' : 'Match Game'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              setViewMode('mic');
            }}
            className={studioModeCls(viewMode === 'mic')}
          >
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'মাইক অনুশীলন' : 'Mic Check'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              setViewMode('trace');
            }}
            className={studioModeCls(viewMode === 'trace')}
          >
            <PenTool className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'হাতে লেখা' : 'Write & Trace'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAllAudio();
              openExamMode('track');
            }}
            className={studioModeCls(viewMode === 'exam')}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'পূর্ণাঙ্গ পরীক্ষা' : 'Full Exam'}</span>
          </button>
        </div>
      </section>

      {viewMode === 'exam' ? (
        <QaidaExamStudio
          lang={lang}
          method={method}
          lessons={lessons}
          activeLesson={activeLesson}
          initialScope={examInitialScope}
          bestTrackScore={bestScoreForTrack}
          recentResults={examResults}
          onSaveResult={(rec) => {
            setExamResults((prev) => [rec, ...prev].slice(0, 30));
            recordPracticeActivity();
          }}
          onLessonPassed={(lessonId) =>
            setCompletedIds((prev) => (prev.includes(lessonId) ? prev : [...prev, lessonId]))
          }
          onExitToLessons={() => setViewMode('learn')}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Navigation Sidebar: Lessons / Days */}
          <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 overflow-hidden">
            <div className="px-4 py-3 border-b border-emerald-950/10 dark:border-emerald-200/10 flex items-center justify-between text-xs font-bold text-slate-900 dark:text-slate-100">
              <span>
                {method === 'nadia'
                  ? lang === 'bn'
                    ? 'নাদিয়া কায়দা — ১৪ সবক'
                    : 'Nadia Qaida — 14 Lessons'
                  : method === 'noorani'
                    ? lang === 'bn'
                      ? 'নূরানী কায়দা — ১৪ তখতি'
                      : 'Noorani Qaida — 14 Lessons'
                    : lang === 'bn'
                      ? '২০ দিনের নাজেরা সিলেবাস'
                      : '20-Day Nazera Syllabus'}
              </span>
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                {lang === 'bn'
                  ? `${toLocalizedDigits(activeLesson.number, 'bn')}/${toLocalizedDigits(lessons.length, 'bn')}`
                  : `${activeLesson.number}/${lessons.length}`}
              </span>
            </div>

            <div className="max-h-[280px] lg:max-h-[680px] overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-950/60">
              {lessons.map((lesson, idx) => {
                const isSelected = lesson.id === activeLesson.id;
                const done = completedIds.includes(lesson.id);
                const showPhase =
                  lesson.phaseBn && (idx === 0 || lessons[idx - 1]?.phaseBn !== lesson.phaseBn);

                return (
                  <React.Fragment key={lesson.id}>
                    {showPhase && (
                      <div className="px-4 py-2 bg-slate-50 dark:bg-[#081511] text-[11px] font-bold text-emerald-800 dark:text-amber-300">
                        {lang === 'bn' ? lesson.phaseBn : lesson.phaseEn}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedLessonId(lesson.id)}
                      className={`w-full text-left px-4 py-3 flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-950 dark:text-white'
                          : 'hover:bg-slate-50 dark:hover:bg-[#0A1914] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs sm:text-[13px] font-semibold leading-snug">
                          {lang === 'bn' ? lesson.titleBn : lesson.titleEn}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lesson.durationHintBn}
                        </div>
                      </div>
                      <span
                        className={`mt-0.5 shrink-0 ${
                          done
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                        aria-label={done ? 'Completed' : 'Not completed'}
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </aside>

          {/* Right Workspace Column */}
          <section className="lg:col-span-8 space-y-5">
            {viewMode === 'game' && (
              <QaidaMatchGame
                lang={lang}
                activeLesson={activeLesson}
                lessons={lessons}
                onPracticeTick={recordPracticeActivity}
                onBackToLesson={() => setViewMode('learn')}
              />
            )}

            {viewMode === 'mic' && (
              <QaidaMicPractice
                lang={lang}
                activeLesson={activeLesson}
                initialTileId={activeTile?.id}
                onPracticeTick={recordPracticeActivity}
              />
            )}

            {viewMode === 'trace' && (
              <QaidaTracingPad
                lang={lang}
                activeLesson={activeLesson}
                initialTileId={activeTile?.id}
                onPracticeTick={recordPracticeActivity}
              />
            )}

            {viewMode === 'learn' && (
              <>
                {/* Lesson Overview & Pedagogy Card */}
                <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <div className="text-xs font-medium text-emerald-700 dark:text-amber-300">
                        {method === 'nadia'
                          ? 'নাদিয়া কায়দা'
                          : method === 'noorani'
                            ? 'নূরানী কায়দা'
                            : '২০ দিনে নাজেরা'}
                        {' · '}
                        {effectiveAge === 'kids'
                          ? lang === 'bn'
                            ? 'ছোট বাচ্চাদের পদ্ধতি'
                            : 'Kids Track'
                          : lang === 'bn'
                            ? 'বয়স্কদের সহজ পদ্ধতি'
                            : 'Adult Fast-Track'}
                        {' · '}
                        {activeLesson.durationHintBn}
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? activeLesson.titleBn : activeLesson.titleEn}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleLessonComplete(activeLesson.id)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isCompleted
                          ? 'bg-emerald-700 text-white'
                          : 'border border-emerald-700/35 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isCompleted
                          ? lang === 'bn'
                            ? 'সম্পন্ন হয়েছে ✓'
                            : 'Completed ✓'
                          : lang === 'bn'
                            ? 'পাঠ সম্পন্ন চিহ্নিত করুন'
                            : 'Mark Complete'}
                      </span>
                    </button>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-[#081511] rounded-xl p-3.5 border border-emerald-950/5 dark:border-emerald-200/10">
                    {effectiveAge === 'kids'
                      ? activeLesson.kidsGuideBn
                      : activeLesson.adultGuideBn}
                  </p>
                  {lang === 'en' && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeLesson.ruleSummaryEn}
                    </p>
                  )}
                </div>

                {/* Selected Tile Interactive Practice Spotlight */}
                {activeTile && (
                  <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-700/30 dark:border-amber-300/25 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {lang === 'bn'
                          ? `নির্বাচিত অনুশীলন (${toLocalizedDigits(activeTileIdx + 1, 'bn')}/${toLocalizedDigits(activeLesson.tiles.length, 'bn')})`
                          : `Active Practice (${activeTileIdx + 1}/${activeLesson.tiles.length})`}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Bookmark Active Tile */}
                        <button
                          type="button"
                          onClick={() => toggleBookmarkTile(activeTile.id)}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            bookmarkedTileIds.includes(activeTile.id)
                              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-emerald-900 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${
                              bookmarkedTileIds.includes(activeTile.id) ? 'fill-current' : ''
                            }`}
                          />
                          <span>
                            {bookmarkedTileIds.includes(activeTile.id)
                              ? lang === 'bn'
                                ? 'বুকমার্ক ✓'
                                : 'Saved'
                              : lang === 'bn'
                                ? 'বুকমার্ক'
                                : 'Bookmark'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={activeTileIdx <= 0}
                          onClick={() => {
                            const prev = activeLesson.tiles[activeTileIdx - 1];
                            if (prev) {
                              setSelectedTileId(prev.id);
                              playTileAudio(prev);
                            }
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-900 text-xs font-medium disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'আগের' : 'Prev'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={activeTileIdx >= activeLesson.tiles.length - 1}
                          onClick={() => {
                            const next = activeLesson.tiles[activeTileIdx + 1];
                            if (next) {
                              setSelectedTileId(next.id);
                              playTileAudio(next);
                            }
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-900 text-xs font-medium disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>{lang === 'bn' ? 'পরের' : 'Next'}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                      <div className="w-full sm:w-56 shrink-0 rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 py-6 px-4 text-center space-y-3">
                        <div
                          dir="rtl"
                          className="font-arabic text-4xl sm:text-5xl leading-[1.7] text-slate-900 dark:text-amber-200 select-none"
                        >
                          {activeTile.arabic}
                        </div>
                        <button
                          type="button"
                          onClick={() => playTileAudio(activeTile)}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          {playingTileId === activeTile.id ? (
                            <Pause className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {playingTileId === activeTile.id
                              ? lang === 'bn'
                                ? 'থামান'
                                : 'Stop'
                              : lang === 'bn'
                                ? 'উচ্চারণ শুনুন'
                                : 'Listen'}
                          </span>
                        </button>

                        {/* Repeat / Loop Control */}
                        <div className="flex items-center justify-center gap-1 pt-1">
                          <Repeat className="w-3 h-3 text-slate-400 mr-0.5" />
                          {([1, 3, 5, 'loop'] as const).map((rep) => (
                            <button
                              key={String(rep)}
                              type="button"
                              onClick={() => setRepeatCount(rep)}
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                                repeatCount === rep
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-white dark:bg-[#0D1E19] border border-slate-200 dark:border-emerald-900 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {rep === 'loop'
                                ? '∞'
                                : lang === 'bn'
                                  ? `${toLocalizedDigits(rep, 'bn')}x`
                                  : `${rep}x`}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex-1 space-y-3 w-full">
                        <div>
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {lang === 'bn' ? 'উচ্চারণ' : 'Pronunciation'}
                            {activeTile.highlight && (
                              <>
                                {' · '}
                                <span className={HIGHLIGHT_ACCENT_CLS[activeTile.highlight]}>
                                  {HIGHLIGHT_LABELS_BN[activeTile.highlight]}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                            {activeTile.bnPronunciation}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {activeTile.enPronunciation}
                          </div>
                        </div>

                        <div className="space-y-1.5 text-xs sm:text-sm">
                          <div className="text-slate-800 dark:text-slate-100 leading-relaxed">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                              {effectiveAge === 'kids'
                                ? lang === 'bn'
                                  ? 'ছোটদের বানান ও কৌশল: '
                                  : 'Kids Breakdown: '
                                : lang === 'bn'
                                  ? 'বয়স্কদের সহজ সূত্র: '
                                  : 'Adult Tip: '}
                            </span>
                            {effectiveAge === 'kids'
                              ? activeTile.kidsBreakdownBn
                              : activeTile.adultTipBn}
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-semibold">
                              {lang === 'bn' ? 'মাখরাজ / নিয়ম: ' : 'Makhraj / Rule: '}
                            </span>
                            {activeTile.makhrajOrRuleBn}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              stopAllAudio();
                              setViewMode('mic');
                            }}
                            className="min-h-[32px] px-3 rounded-lg bg-slate-100 dark:bg-[#081511] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Mic className="w-3.5 h-3.5 text-emerald-700 dark:text-amber-300" />
                            <span>{lang === 'bn' ? 'মাইকে পড়ে যাচাই' : 'Practice on Mic'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              stopAllAudio();
                              setViewMode('trace');
                            }}
                            className="min-h-[32px] px-3 rounded-lg bg-slate-100 dark:bg-[#081511] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <PenTool className="w-3.5 h-3.5 text-emerald-700 dark:text-amber-300" />
                            <span>{lang === 'bn' ? 'হাতে লিখে দেখুন' : 'Trace Letter'}</span>
                          </button>
                        </div>

                        {audioHint && (
                          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-xl px-3 py-2">
                            {audioHint}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Interactive Grid of Lesson Letters / Words (Takhti Board) */}
                <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn'
                          ? 'তখতি বোর্ড (প্রতিটি অক্ষর বা শব্দে ক্লিক করে শুনুন)'
                          : 'Takhti Board (Tap any tile to hear pronunciation)'}
                      </h3>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {lang === 'bn'
                          ? `মোট ${toLocalizedDigits(displayedTiles.length, 'bn')}টি অনুশীলন`
                          : `${displayedTiles.length} items`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {lessonBookmarkedCount > 0 && (
                        <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-[#07110E]">
                          <button
                            type="button"
                            onClick={() => setTileFilter('all')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              tileFilter === 'all'
                                ? 'bg-white dark:bg-[#132A23] text-slate-900 dark:text-white shadow-sm'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {lang === 'bn' ? 'সব' : 'All'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTileFilter('bookmarked')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 ${
                              tileFilter === 'bookmarked'
                                ? 'bg-amber-500 text-white shadow-sm'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            <Bookmark className="w-3 h-3 fill-current" />
                            <span>
                              {lang === 'bn'
                                ? toLocalizedDigits(lessonBookmarkedCount, 'bn')
                                : lessonBookmarkedCount}
                            </span>
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleTogglePlayAllTakhti}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isAutoPlayingAll
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        }`}
                      >
                        {isAutoPlayingAll ? (
                          <Pause className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {isAutoPlayingAll
                            ? lang === 'bn'
                              ? 'থামান'
                              : 'Stop All'
                            : repeatCount === 'loop'
                              ? lang === 'bn'
                                ? 'লুপে সব শুনুন ∞'
                                : 'Loop All ∞'
                              : lang === 'bn'
                                ? 'সবগুলো শুনুন'
                                : 'Play All'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div dir="rtl" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {displayedTiles.map((tile) => {
                      const selected = tile.id === activeTile?.id;
                      const isSpeaking = playingTileId === tile.id;
                      const isMarked = bookmarkedTileIds.includes(tile.id);
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          dir="ltr"
                          onClick={() => {
                            setSelectedTileId(tile.id);
                            playTileAudio(tile);
                          }}
                          className={`relative min-h-[104px] p-3 rounded-xl border text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isSpeaking
                              ? 'bg-emerald-100/90 dark:bg-emerald-900/70 border-emerald-700 dark:border-amber-300 ring-2 ring-emerald-500/30 shadow-sm'
                              : selected
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 dark:border-amber-400 shadow-sm'
                                : 'bg-slate-50/70 dark:bg-[#081511] border-slate-200/80 dark:border-emerald-950/70 hover:border-emerald-500/60'
                          }`}
                        >
                          {isMarked && (
                            <span className="absolute top-2 left-2 text-amber-500">
                              <Bookmark className="w-3.5 h-3.5 fill-current" />
                            </span>
                          )}
                          <span
                            className={`absolute top-2 right-2 ${
                              isSpeaking
                                ? 'text-emerald-700 dark:text-amber-300 animate-pulse'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </span>

                          <span
                            dir="rtl"
                            className="font-arabic text-2xl sm:text-3xl leading-[1.6] text-slate-900 dark:text-white pt-1"
                          >
                            {tile.arabic}
                          </span>
                          <span className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-1">
                            {tile.bnPronunciation}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Self-Check Quiz + Full Lesson Exam Trigger */}
                {activeLesson.quiz.length > 0 && (
                  <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                        <HelpCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>
                          {lang === 'bn'
                            ? 'দ্রুত যাচাই (নিজেকে পরীক্ষা করুন)'
                            : 'Quick Self-Check'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            stopAllAudio();
                            setViewMode('game');
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-emerald-700/30 text-emerald-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        >
                          <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{lang === 'bn' ? 'মেলানোর খেলা' : 'Play Game'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openExamMode('lesson')}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Trophy className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {lang === 'bn'
                              ? 'এই পাঠের পূর্ণাঙ্গ পরীক্ষা দিন →'
                              : 'Take Full Lesson Exam →'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {activeLesson.quiz.map((q) => {
                        const chosenIdx = quizAnswers[q.id];
                        const answered = chosenIdx !== undefined;
                        const chosenOpt = answered ? q.options[chosenIdx] : null;
                        return (
                          <div
                            key={q.id}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/10 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {lang === 'bn' ? q.questionBn : q.questionEn}
                              </p>
                              {q.promptArabic && (
                                <span
                                  dir="rtl"
                                  className="font-arabic text-2xl sm:text-3xl px-3 py-1 rounded-lg bg-white dark:bg-[#0D1E19] border border-slate-200 dark:border-emerald-900 text-emerald-900 dark:text-amber-300"
                                >
                                  {q.promptArabic}
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, oIdx) => {
                                const isThis = chosenIdx === oIdx;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    onClick={() => {
                                      setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                                      recordPracticeActivity();
                                    }}
                                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                      isThis
                                        ? opt.isCorrect
                                          ? 'bg-emerald-700 border-emerald-700 text-white'
                                          : 'bg-rose-600 border-rose-600 text-white'
                                        : 'bg-white dark:bg-[#0D1E19] border-slate-200 dark:border-emerald-900/70 text-slate-800 dark:text-slate-200 hover:border-emerald-600'
                                    }`}
                                  >
                                    <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
                                    {isThis &&
                                      (opt.isCorrect ? (
                                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                                      ) : (
                                        <XCircle className="w-4 h-4 shrink-0" />
                                      ))}
                                  </button>
                                );
                              })}
                            </div>

                            {answered && chosenOpt && (
                              <div
                                className={`text-xs leading-relaxed font-medium flex items-start gap-1.5 ${
                                  chosenOpt.isCorrect
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-rose-700 dark:text-rose-300'
                                }`}
                              >
                                {chosenOpt.isCorrect ? (
                                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                                ) : (
                                  <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                )}
                                <span>
                                  {chosenOpt.isCorrect
                                    ? lang === 'bn'
                                      ? `মাশাআল্লাহ, সঠিক! ${q.explanationBn}`
                                      : `Correct! ${q.explanationBn}`
                                    : lang === 'bn'
                                      ? `আবার দেখুন: ${q.explanationBn}`
                                      : `Note: ${q.explanationBn}`}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Footer Step Navigation + Open in Quran Reader Button */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={activeLessonIdx <= 0}
                      onClick={() => {
                        const prev = lessons[activeLessonIdx - 1];
                        if (prev) setSelectedLessonId(prev.id);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-emerald-900 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'আগের পাঠ' : 'Previous'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={activeLessonIdx >= lessons.length - 1}
                      onClick={() => {
                        if (!isCompleted) {
                          toggleLessonComplete(activeLesson.id);
                        }
                        const next = lessons[activeLessonIdx + 1];
                        if (next) setSelectedLessonId(next.id);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{lang === 'bn' ? 'সম্পন্ন ও পরের পাঠ' : 'Save & Next'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {activeLesson.openQuranTarget && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenQuranLocation(
                          activeLesson.openQuranTarget!.chapterId,
                          activeLesson.openQuranTarget!.verseNumber
                        )
                      }
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-amber-600 hover:bg-slate-800 dark:hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>
                        {lang === 'bn'
                          ? activeLesson.openQuranTarget.labelBn
                          : activeLesson.openQuranTarget.labelEn}
                      </span>
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
