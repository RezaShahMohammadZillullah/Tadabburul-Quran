import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Mic,
  Pause,
  PhoneCall,
  Play,
  Radio,
  RotateCcw,
  Send,
  Server,
  Square,
  TriangleAlert,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  buildLiveAudioRoomUrl,
  DEMO_SURAHS,
  DEMO_USTADS,
  formatDurationBn,
  formatSurahRangeBn,
  getDemoSurah,
  getSampleAyahAudioUrl,
  getVersesRangeFromMap,
  HifzHidePercent,
  HifzLessonType,
  HifzLiveRoom,
  HifzNotification,
  HifzStorageConfig,
  HifzStudent,
  HifzUstad,
  HifzSubmission,
  MicStateKind,
  QuranVerseEntry,
  resolveStudentLessonRange,
  shouldMaskDemoWord,
  toBnDigits,
} from '../../data/hifzDemoData';
import { VartexAudioRoomModal } from './VartexAudioRoomModal';

interface HifzStudentViewProps {
  lang?: 'bn' | 'en';
  ustads?: HifzUstad[];
  allowSampleAudio?: boolean;
  allowDemoFallback?: boolean;
  availableLessonTypes?: HifzLessonType[];
  students: HifzStudent[];
  submissions: HifzSubmission[];
  notifications: HifzNotification[];
  storageConfig: HifzStorageConfig;
  liveRooms: Record<string, HifzLiveRoom>;
  fullQuranMap?: Record<string, QuranVerseEntry> | null;
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onDismissNotification: (id: string) => void;
  onSubmitRecitation: (payload: {
    studentId: string;
    surahId: number;
    fromAyah: number;
    toAyah: number;
    lessonType: HifzLessonType;
    curriculumSubject?: 'qaida' | 'quran' | 'hifz';
    durationSec: number;
    fileSizeKb: number;
    peekCount: number;
    hiddenMushafUsed: boolean;
    hidePercentUsed: HifzHidePercent;
    audioUrl: string;
    audioSourceType: 'recorded' | 'sample';
    audioBlob?: Blob;
  }) => void | Promise<void>;
  onSetStudentMicState: (
    ustadId: string,
    studentId: string,
    state: MicStateKind,
    makeActiveReciter?: boolean
  ) => void;
  onRoomPresenceChange?: (ustadId: string, action: 'join' | 'heartbeat' | 'leave') => Promise<void>;
  getRoomUrl?: (ustadId: string) => Promise<string>;
}

export const HifzStudentView: React.FC<HifzStudentViewProps> = ({
  lang = 'bn',
  ustads,
  allowSampleAudio = true,
  allowDemoFallback = true,
  availableLessonTypes,
  students,
  submissions,
  notifications,
  storageConfig,
  liveRooms,
  fullQuranMap,
  selectedStudentId,
  onSelectStudentId,
  onDismissNotification,
  onSubmitRecitation,
  onSetStudentMicState,
  onRoomPresenceChange,
  getRoomUrl,
}) => {
  const tx = (bn: string, en: string) => lang === 'bn' ? bn : en;
  const ustadDirectory = ustads?.length ? ustads : allowDemoFallback ? DEMO_USTADS : [];
  const defaultUstad: HifzUstad = ustadDirectory[0] ?? (allowDemoFallback ? DEMO_USTADS[0] : { id: '', nameBn: 'ওস্তাদ নির্ধারিত হয়নি', specialtyBn: '', phone: '', batchNameBn: '', batchScheduleBn: '', whatsappGroupUrl: '' });
  const [showLiveRoom, setShowLiveRoom] = useState(false);
  const recorderCardRef = useRef<HTMLDivElement | null>(null);

  const currentStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0],
    [students, selectedStudentId]
  );

  const currentUstad = useMemo(
    () => ustadDirectory.find((u) => u.id === currentStudent.ustadId) ?? defaultUstad,
    [currentStudent.ustadId, ustadDirectory]
  );

  const batchStudents = useMemo(
    () => students.filter((s) => s.ustadId === currentUstad.id),
    [students, currentUstad.id]
  );

  const currentRoom: HifzLiveRoom = liveRooms[currentUstad.id] ?? {
    ustadId: currentUstad.id,
    isLive: allowDemoFallback,
    startedAtLabel: allowDemoFallback ? 'সকাল ০৬:০৫ থেকে চলছে' : 'সেশন এখন বন্ধ',
    activeReciterStudentId: allowDemoFallback ? batchStudents[0]?.id ?? null : null,
    micStates: {},
  };

  const [presenceNotice, setPresenceNotice] = useState<string | null>(null);
  const [audioRoomConnected, setAudioRoomConnected] = useState(false);
  useEffect(() => {
    if (!showLiveRoom || !currentRoom.isLive || !audioRoomConnected || !onRoomPresenceChange) return;
    let active = true;
    const sendPresence = async (action: 'join' | 'heartbeat' | 'leave') => {
      try {
        await onRoomPresenceChange(currentUstad.id, action);
        if (active && action !== 'leave') setPresenceNotice(null);
      } catch (error) {
        if (active && action !== 'leave') {
          setPresenceNotice(error instanceof Error ? error.message : 'রুমে উপস্থিতি সংরক্ষণ করা যায়নি।');
        }
      }
    };
    void sendPresence('join');
    const timer = window.setInterval(() => { void sendPresence('heartbeat'); }, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
      void onRoomPresenceChange(currentUstad.id, 'leave').catch(() => {});
    };
  }, [showLiveRoom, currentRoom.isLive, audioRoomConnected, currentUstad.id, onRoomPresenceChange]);

  const [surahId, setSurahId] = useState<number>(currentStudent.assignedSurahId);
  const [fromAyah, setFromAyah] = useState<number>(currentStudent.assignedFromAyah);
  const [toAyah, setToAyah] = useState<number>(currentStudent.assignedToAyah);
  const [lessonType, setLessonType] = useState<HifzLessonType>(currentStudent.assignedLessonType);

  useEffect(() => {
    const range = resolveStudentLessonRange(currentStudent, currentStudent.assignedLessonType);
    setLessonType(currentStudent.assignedLessonType);
    setSurahId(range.surahId);
    setFromAyah(range.fromAyah);
    setToAyah(range.toAyah);
  }, [
    currentStudent.id,
    currentStudent.assignedSurahId,
    currentStudent.assignedFromAyah,
    currentStudent.assignedToAyah,
    currentStudent.assignedLessonType,
    currentStudent.curriculumSubject,
    currentStudent.qaidaLessonNumber,
    currentStudent.qaidaCurriculum,
    currentStudent.sabakiSurahId,
    currentStudent.sabakiFromAyah,
    currentStudent.sabakiToAyah,
    currentStudent.amukhtaSurahId,
    currentStudent.amukhtaFromAyah,
    currentStudent.amukhtaToAyah,
  ]);

  const activeSurahInfo = useMemo(() => getDemoSurah(surahId), [surahId]);
  const verses = useMemo(
    () => getVersesRangeFromMap(surahId, fromAyah, toAyah, fullQuranMap),
    [surahId, fromAyah, toAyah, fullQuranMap]
  );

  const [hidePercent, setHidePercent] = useState<HifzHidePercent>(100);
  const [revealedWordKeys, setRevealedWordKeys] = useState<Record<string, boolean>>({});
  const [peekCount, setPeekCount] = useState(0);
  const [peekTimer, setPeekTimer] = useState(0);

  const hiddenMode = hidePercent > 0;

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micLevel, setMicLevel] = useState(12);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [audioSourceType, setAudioSourceType] = useState<'recorded' | 'sample'>('recorded');
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [micMessage, setMicMessage] = useState<string | null>(null);
  const [iframeMicBlocked, setIframeMicBlocked] = useState(false);
  const [submittedNoticeKey, setSubmittedNoticeKey] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [playingSubId, setPlayingSubId] = useState<string | null>(null);
  const [recorderHighlighted, setRecorderHighlighted] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const subAudioRef = useRef<HTMLAudioElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const startRecordBtnRef = useRef<HTMLButtonElement | null>(null);
  const sendBtnRef = useRef<HTMLButtonElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    if (peekTimer <= 0) return;
    const id = window.setTimeout(() => {
      setPeekTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [peekTimer]);

  const cleanupRecorderResources = () => {
    if (recordIntervalRef.current !== null) {
      window.clearInterval(recordIntervalRef.current);
      recordIntervalRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
      cleanupRecorderResources();
    };
  }, []);

  const handleEmergencyPeek = () => {
    if (hiddenMode) {
      if (peekTimer <= 0) {
        setPeekCount((c) => c + 1);
        setPeekTimer(4);
      }
    } else {
      setHidePercent(100);
      setRevealedWordKeys({});
      setPeekTimer(0);
    }
  };

  const handleSelectHidePercent = (pct: HifzHidePercent) => {
    setHidePercent(pct);
    setRevealedWordKeys({});
    setPeekTimer(0);
  };

  const handleRevealSingleWord = (wordKey: string) => {
    if (!revealedWordKeys[wordKey]) {
      setRevealedWordKeys((prev) => ({ ...prev, [wordKey]: true }));
      setPeekCount((c) => c + 1);
    } else {
      setRevealedWordKeys((prev) => {
        const next = { ...prev };
        delete next[wordKey];
        return next;
      });
    }
  };

  const handleStartRecording = async () => {
    setMicMessage(null);
    setIframeMicBlocked(false);
    setSubmittedNoticeKey(null);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setIsPreviewPlaying(false);
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicMessage(
        'এই ব্রাউজারে সরাসরি মাইক সমর্থন না থাকায় নিচ থেকে অডিও আপলোড বা নমুনা অডিও ব্যবহার করুন।'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      if (hidePercent === 0) {
        setHidePercent(100);
      }
      setPeekTimer(0);

      const mimeType =
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) =>
          MediaRecorder.isTypeSupported(m)
        ) ?? '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      const startedAt = Date.now();
      recorder.onstop = () => {
        const elapsed = Math.max(2, Math.round((Date.now() - startedAt) / 1000));
        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioUrl(url);
        setRecordedAudioBlob(blob);
        setAudioSourceType('recorded');
        setRecordedDurationSec(elapsed);
        cleanupRecorderResources();
      };

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(bins);
          const avg = bins.reduce((a, b) => a + b, 0) / Math.max(1, bins.length);
          setMicLevel(Math.min(100, Math.max(10, Math.round((avg / 140) * 100))));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Ignore visualizer failure
      }

      setRecordingSec(0);
      setIsRecording(true);
      recorder.start(250);
      recordIntervalRef.current = window.setInterval(() => {
        setRecordingSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      const inIframe = window.self !== window.top;
      const errName = err instanceof DOMException ? err.name : '';
      if (inIframe && (errName === 'NotAllowedError' || errName === 'SecurityError')) {
        setIframeMicBlocked(true);
        setMicMessage(
          'এই প্রিভিউ ফ্রেমের ভেতর ব্রাউজার মাইক্রোফোন আটকে দিয়েছে। সরাসরি মাইকে রেকর্ড করতে নিচের লিংকে ক্লিক করে নতুন ট্যাবে খুলুন অথবা ফাইল আপলোড/নমুনা তিলাওয়াত দিয়ে দেখুন।'
        );
      } else {
        setMicMessage(
          'মাইক্রোফোন পাওয়া যায়নি বা অনুমতি নেই। নিচ থেকে রেকর্ড করা অডিও আপলোড অথবা নমুনা অডিও (ডেমো) ব্যবহার করতে পারেন।'
        );
      }
    }
  };

  const handleStopRecording = () => {
    setIsRecording(false);
    setMicLevel(12);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorderResources();
    }
  };

  const handleQuickRecordShortcut = () => {
    setRecorderHighlighted(true);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setRecorderHighlighted(false);
      highlightTimerRef.current = null;
    }, 3400);

    recorderCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (recordedAudioUrl) {
      window.setTimeout(() => {
        sendBtnRef.current?.focus();
      }, 220);
    } else if (!isRecording) {
      window.setTimeout(() => {
        startRecordBtnRef.current?.focus();
      }, 220);
      handleStartRecording();
    }
  };

  const handleOpenSubmissionPanel = () => {
    setRecorderHighlighted(true);
    if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setRecorderHighlighted(false);
      highlightTimerRef.current = null;
    }, 3400);
    recorderCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => startRecordBtnRef.current?.focus(), 250);
  };

  const handleUploadAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setRecordedAudioUrl(url);
    setRecordedAudioBlob(file);
    setAudioSourceType('recorded');
    setRecordedDurationSec(65);
    setIframeMicBlocked(false);
    setMicMessage(`অডিও ফাইল লোড হয়েছে: ${file.name}`);
    e.target.value = '';
  };

  const handleLoadSampleAudio = () => {
    setMicMessage(null);
    setIframeMicBlocked(false);
    setSubmittedNoticeKey(null);
    if (isRecording) handleStopRecording();
    if (hidePercent === 0) setHidePercent(100);
    setPeekTimer(0);
    setRecordedAudioUrl(getSampleAyahAudioUrl(surahId, fromAyah));
    setRecordedAudioBlob(null);
    setAudioSourceType('sample');
    setRecordedDurationSec(78);
    setMicMessage(
      'লাইভ ডেমোর জন্য নমুনা তিলাওয়াত লোড হয়েছে (আসল অ্যাপে ছাত্র নিজের কণ্ঠেই রেকর্ড করবে)।'
    );
  };

  const estimatedSizeKb = useMemo(
    () => Math.max(32, Math.round((recordedDurationSec || 60) * 2.2)),
    [recordedDurationSec]
  );

  const handleSubmitToUstad = async () => {
    if (!recordedAudioUrl) return;
    if (!hasAssignedLesson) { setMicMessage('এই পাঠের ধরনটি Ustad এখনো নির্ধারণ করেননি।'); return; }
    setMicMessage(null);
    try {
      await onSubmitRecitation({
        studentId: currentStudent.id,
        surahId,
        fromAyah,
        toAyah,
        lessonType,
        curriculumSubject: currentStudent.curriculumSubject || 'hifz',
        durationSec: recordedDurationSec || 60,
        fileSizeKb: recordedAudioBlob ? Math.max(1, Math.round(recordedAudioBlob.size / 1024)) : estimatedSizeKb,
        peekCount,
        hiddenMushafUsed: hiddenMode || peekCount > 0,
        hidePercentUsed: hidePercent,
        audioUrl: recordedAudioUrl,
        audioSourceType,
        audioBlob: recordedAudioBlob ?? undefined,
      });
      setSubmittedNoticeKey(`${currentStudent.id}-${Date.now()}`);
      setRecordedAudioUrl(null);
      setRecordedAudioBlob(null);
      setRecordedDurationSec(0);
      setRecordingSec(0);
      setPeekCount(0);
      setRevealedWordKeys({});
      setMicMessage(null);
    } catch (error) {
      setMicMessage(error instanceof Error ? error.message : 'পাঠ জমা দেওয়া যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const studentSubmissions = useMemo(
    () => submissions.filter((s) => s.studentId === currentStudent.id),
    [submissions, currentStudent.id]
  );

  const studentNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          n.targetType === 'student' && (n.targetId === currentStudent.id || n.targetId === 'all')
      ),
    [notifications, currentStudent.id]
  );

  const otherStudentsWithNotices = useMemo(() => {
    const counts = new Map<string, number>();
    notifications.forEach((n) => {
      if (n.targetType === 'student' && n.targetId !== 'all' && n.targetId !== currentStudent.id) {
        counts.set(n.targetId, (counts.get(n.targetId) ?? 0) + 1);
      }
    });
    return students
      .filter((s) => (counts.get(s.id) ?? 0) > 0)
      .map((stu) => ({ stu, count: counts.get(stu.id) ?? 0 }));
  }, [notifications, students, currentStudent.id]);

  const isFullBlurActive = hidePercent === 100 && peekTimer === 0;
  const isPartialHideActive = (hidePercent === 20 || hidePercent === 50) && peekTimer === 0;
  const isQaidaAssignment = currentStudent.curriculumSubject === 'qaida';
  const lessonTypeOptions = isQaidaAssignment
    ? []
    : availableLessonTypes ?? (['নতুন সবক', 'সবকী', 'আমুখতা'] as HifzLessonType[]);
  const hasAssignedLesson = isQaidaAssignment || availableLessonTypes === undefined || availableLessonTypes.includes(lessonType);

  const newSabakRange = resolveStudentLessonRange(currentStudent, 'নতুন সবক');
  const sabakiRange = resolveStudentLessonRange(currentStudent, 'সবকী');
  const amukhtaRange = resolveStudentLessonRange(currentStudent, 'আমুখতা');

  const newSabakText = formatSurahRangeBn(
    newSabakRange.surahId,
    newSabakRange.fromAyah,
    newSabakRange.toAyah
  );
  const sabakiText = formatSurahRangeBn(
    sabakiRange.surahId,
    sabakiRange.fromAyah,
    sabakiRange.toAyah
  );
  const amukhtaText = formatSurahRangeBn(
    amukhtaRange.surahId,
    amukhtaRange.fromAyah,
    amukhtaRange.toAyah
  );
  const activeRangeText = formatSurahRangeBn(surahId, fromAyah, toAyah);
  const activeReadingLabel = isQaidaAssignment
    ? `কায়দা পাঠ ${toBnDigits(currentStudent.qaidaLessonNumber || 1)}`
    : activeRangeText;

  return (
    <div className="space-y-6">
      {/* Notifications */}
      {studentNotifications.length > 0 && (
        <div className="space-y-2">
          {studentNotifications.map((n) => (
            <div
              key={n.id}
              className="px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm text-amber-900 dark:text-amber-100 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <Bell className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    {n.senderRole === 'principal' ? 'প্রিন্সিপালের নির্দেশনা' : 'ওস্তাদের তাগাদা'} (
                    {n.senderNameBn}):
                  </span>{' '}
                  {n.messageBn}{' '}
                  <span className="text-[11px] opacity-75">· {n.createdAtLabel}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismissNotification(n.id)}
                aria-label="নোটিশ বন্ধ করুন"
                className="p-1 text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/80 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">ওস্তাদ-নির্ধারিত বর্তমান পড়া</div>
            <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              {isQaidaAssignment
                ? `${currentStudent.qaidaCurriculum === 'nadia' ? 'নাদিয়া কায়দা' : currentStudent.qaidaCurriculum === 'adult20' ? 'বয়স্কদের ২০ দিনের নাজেরা' : 'নূরানী কায়দা'} · পাঠ ${toBnDigits(currentStudent.qaidaLessonNumber || 1)}`
                : `${currentStudent.curriculumSubject === 'quran' ? 'কুরআন তিলাওয়াত' : 'হিফজ'} · ${activeReadingLabel}`}
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">ওস্তাদ: {currentUstad.nameBn || 'নির্ধারিত হয়নি'}</p>
          </div>
          <span className="rounded-full bg-white dark:bg-[#0C1B16] border border-emerald-200 dark:border-emerald-900 px-3 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">বর্তমান অ্যাসাইনমেন্ট</span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          নির্ধারিত পড়া অনুশীলন শেষে লাইভ ক্লাসে সরাসরি ওস্তাদকে পড়ে শোনান। ক্লাসের বাইরে নিজের পড়া রেকর্ড/অডিও আপলোড করেও ওস্তাদের কাছে জমা দিতে পারবেন।
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button type="button" onClick={() => setShowLiveRoom(true)} disabled={!currentUstad.id} className="min-h-[44px] w-full sm:w-auto rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white inline-flex items-center justify-center gap-2">
            <Radio className="w-4 h-4" />
            লাইভ ক্লাসে যোগ দিন
          </button>
          <button type="button" onClick={handleOpenSubmissionPanel} className="min-h-[44px] w-full sm:w-auto rounded-xl border border-emerald-700 dark:border-emerald-600 px-5 py-2.5 text-sm font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center justify-center gap-2">
            <Send className="w-4 h-4" />
            রেকর্ড করে ওস্তাদকে পাঠান
          </button>
        </div>
      </section>

      {otherStudentsWithNotices.length > 0 && (
        <div className="px-4 py-2.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100">
          <span className="font-medium inline-flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
            <span>{tx('অন্য শিক্ষার্থীর তাগাদা এসেছে (দেখতে ক্লিক করুন):','A reminder for another student is available (click to view):')}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {otherStudentsWithNotices.map(({ stu, count }) => (
              <button
                key={stu.id}
                type="button"
                onClick={() => {
                  onSelectStudentId(stu.id);
                  setPeekCount(0);
                  setRevealedWordKeys({});
                  setSubmittedNoticeKey(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
              >
                {tx('রোল','Roll')} {toBnDigits(stu.roll)} · {stu.nameBn} ({toBnDigits(count)})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Top Student Controls Card */}
      <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {tx('শিক্ষার্থীর পড়া দেওয়ার প্যানেল','Student Lesson Panel')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {tx('রোল','Roll')} {toBnDigits(currentStudent.roll)} · {currentStudent.paraBn} · {tx('ওস্তাদ:','Ustad:')}{' '}
              {currentUstad.nameBn}
            </p>
            {isQaidaAssignment ? (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                বর্তমান পাঠ: {activeReadingLabel} · {currentStudent.qaidaCurriculum === 'nadia' ? 'নাদিয়া কায়দা' : currentStudent.qaidaCurriculum === 'adult20' ? 'বয়স্কদের ২০ দিনের নাজেরা' : 'নূরানী কায়দা'}
              </p>
            ) : (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                নতুন সবক: {newSabakText} · সবকী: {sabakiText} · আমুখতা: {amukhtaText}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={tx('শিক্ষার্থী নির্বাচন করুন','Select student')}
              value={selectedStudentId}
              onChange={(e) => {
                onSelectStudentId(e.target.value);
                setPeekCount(0);
                setRevealedWordKeys({});
                setSubmittedNoticeKey(null);
              }}
              className="min-h-[40px] max-w-[240px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#091511] text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {students.map((stu) => (
                <option key={stu.id} value={stu.id}>
                  {tx('রোল','Roll')} {toBnDigits(String(stu.roll).padStart(2, '0'))} — {stu.nameBn}
                </option>
              ))}
            </select>

            {!isQaidaAssignment && <>
            <select
              aria-label="সূরা নির্বাচন (১–১১৪)"
              value={surahId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                const info = getDemoSurah(nextId);
                setSurahId(nextId);
                setFromAyah(1);
                setToAyah(Math.min(5, info.ayahCount));
                setRevealedWordKeys({});
              }}
              className="min-h-[40px] max-w-[210px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#091511] text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {DEMO_SURAHS.map((s) => (
                <option key={s.id} value={s.id}>
                  {toBnDigits(s.id)}. {s.nameBn}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span>{tx('আয়াত','Ayah')}</span>
              <input
                type="number"
                min={1}
                max={activeSurahInfo.ayahCount}
                value={fromAyah}
                onChange={(e) => {
                  const v = Math.max(
                    1,
                    Math.min(activeSurahInfo.ayahCount, Number(e.target.value) || 1)
                  );
                  setFromAyah(v);
                  if (toAyah < v) setToAyah(v);
                }}
                className="w-14 min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#091511] text-center font-medium"
              />
              <span>–</span>
              <input
                type="number"
                min={fromAyah}
                max={activeSurahInfo.ayahCount}
                value={toAyah}
                onChange={(e) =>
                  setToAyah(
                    Math.max(
                      fromAyah,
                      Math.min(activeSurahInfo.ayahCount, Number(e.target.value) || fromAyah)
                    )
                  )
                }
                className="w-14 min-h-[38px] px-2 rounded-lg border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#091511] text-center font-medium"
              />
            </div>
            </>}
          </div>
        </div>

        {!isQaidaAssignment && <div className="mt-4 pt-3 border-t border-slate-100 dark:border-emerald-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
            {lessonTypeOptions.length === 0 ? <span className="px-3 py-2 text-xs text-amber-700 dark:text-amber-300">ওস্তাদ এখনো কোনো সক্রিয় পাঠ নির্ধারণ করেননি।</span> : lessonTypeOptions.map((lt) => (
              <button
                key={lt}
                type="button"
                onClick={() => {
                  const r = resolveStudentLessonRange(currentStudent, lt);
                  setLessonType(lt);
                  setSurahId(r.surahId);
                  setFromAyah(r.fromAyah);
                  setToAyah(r.toAyah);
                  setPeekCount(0);
                  setRevealedWordKeys({});
                }}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lessonType === lt
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lt}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>উঁকি সংখ্যা: {toBnDigits(peekCount)} বার</span>
            <span aria-hidden="true">·</span>
            <span>অডিও কোয়ালিটি: ১৬ kbps Opus</span>
          </div>
        </div>}
      </div>

      {/* Live Audio Class Banner */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
            <span>{currentUstad.batchNameBn} — {isQaidaAssignment ? 'কায়দা' : currentStudent.curriculumSubject === 'quran' ? 'কুরআন তিলাওয়াত' : 'হিফজ'} লাইভ অডিও ক্লাস</span>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              {currentRoom.isLive ? '· লাইভ ক্লাস চলছে' : '· ক্লাসের সময় অপেক্ষমাণ'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            সময়: {currentUstad.batchScheduleBn} · সম্পূর্ণ অডিও-অনলি (পর্দা ও কম ইন্টারনেট বান্ধব)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLiveRoom(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span>লাইভ অডিও রুমে যোগ দিন</span>
          </button>

          <button
            type="button"
            onClick={handleQuickRecordShortcut}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
              recorderHighlighted || isRecording || recordedAudioUrl
                ? 'ring-2 ring-emerald-500 border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-500 dark:text-emerald-100 shadow-sm'
                : 'border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
            }`}
          >
            <Mic
              className={`w-3.5 h-3.5 shrink-0 ${
                isRecording
                  ? 'text-red-600 animate-pulse'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            />
            <span>{isRecording ? 'রেকর্ড চলছে...' : 'রেকর্ড করে পাঠান'}</span>
          </button>

          <a
            href={buildLiveAudioRoomUrl(
              storageConfig.academyCode,
              currentUstad.id,
              storageConfig.customVpsJitsiDomain
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>Jitsi ফ্রি অডিও</span>
          </a>

          <a
            href={currentUstad.whatsappGroupUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>WhatsApp গ্রুপ কল</span>
          </a>
        </div>
      </section>

      {/* Main Two-Column Reading + Recording Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Hidden Mushaf / 20%-50%-100% Off Reading Stage */}
        {/* Qaida assignments use the shared recorder but do not render a Quran ayah range. */}
        {currentStudent.curriculumSubject === 'qaida' ? (
          <section className="lg:col-span-7 bg-white dark:bg-[#0C1B16] border border-emerald-200 dark:border-emerald-900/80 rounded-2xl p-5 space-y-3">
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">ওস্তাদের নির্ধারিত কায়দা পাঠ</div>
            <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">{currentStudent.qaidaCurriculum === 'nadia' ? 'নাদিয়া কায়দা' : currentStudent.qaidaCurriculum === 'adult20' ? 'বয়স্কদের ২০ দিনের নাজেরা' : 'নূরানী কায়দা'}</div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">পাঠ {toBnDigits(currentStudent.qaidaLessonNumber || 1)}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">প্রথমে মূল অ্যাপের “কায়দা” ট্যাব থেকে নির্ধারিত পাঠটি ভালোভাবে অনুশীলন করুন। এরপর ডান পাশের রেকর্ডার ব্যবহার করে আপনার পড়া রেকর্ড করে ওস্তাদের কাছে জমা দিন।</p>
            <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('tadabbur-open-qaida-lesson', { detail: { lessonNumber: currentStudent.qaidaLessonNumber || 1, curriculum: currentStudent.qaidaCurriculum || 'noorani' } }))} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white">নির্ধারিত কায়দা পাঠ খুলুন</button>
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-900 dark:text-emerald-100">জমা দেওয়া অডিও এই কায়দা পাঠের সঙ্গেই সংরক্ষিত হবে। ওস্তাদ শুনে নম্বর ও সংশোধনী দিতে পারবেন।</div>
          </section>
        ) : (
        <section className="lg:col-span-7 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-emerald-950/60">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {activeRangeText}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lessonType} ·{' '}
                {hidePercent === 0
                  ? 'দেখে অনুশীলন মোড চালু (সব শব্দ দৃশ্যমান)'
                  : hidePercent === 100
                    ? 'মুখস্থ পরীক্ষার জন্য আয়াত লুকানো থাকে'
                    : `আংশিক মুখস্থ পরীক্ষা: ${toBnDigits(hidePercent)}% শব্দ লুকানো (ট্যাপ করলে দেখা যাবে)`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hiddenMode && (
                <button
                  type="button"
                  onClick={handleEmergencyPeek}
                  disabled={peekTimer > 0}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-amber-100 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>
                    {peekTimer > 0
                      ? `দেখা যাচ্ছে (${toBnDigits(peekTimer)} সে.)`
                      : '৪ সেকেন্ড উঁকি দিন'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSelectHidePercent(hidePercent === 0 ? 100 : 0)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/50 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {hidePercent > 0 ? (
                  <Eye className="w-4 h-4 shrink-0" />
                ) : (
                  <EyeOff className="w-4 h-4 shrink-0" />
                )}
                <span>{hidePercent > 0 ? 'দেখে অনুশীলন' : 'মুখস্থ মোড চালু'}</span>
              </button>
            </div>
          </div>

          {/* 20% / 50% / 100% Off Sabak Selector Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-emerald-950/50">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              পড়া দেওয়ার মোড (শব্দ লুকানো):
            </span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
              {(
                [
                  { pct: 20 as HifzHidePercent, label: '২০% অফ' },
                  { pct: 50 as HifzHidePercent, label: '৫০% অফ' },
                  { pct: 100 as HifzHidePercent, label: '১০০% অফ (সম্পূর্ণ)' },
                  { pct: 0 as HifzHidePercent, label: '০% (দেখে)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.pct}
                  type="button"
                  onClick={() => handleSelectHidePercent(opt.pct)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    hidePercent === opt.pct
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ayahs Display */}
          <div className="relative mt-4 min-h-[220px]">
            {verses.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                সূরার আয়াত লোড হচ্ছে...
              </div>
            ) : (
              <div
                className={`space-y-4 transition-all duration-200 ${
                  isFullBlurActive
                    ? 'blur-[9px] select-none opacity-65 pointer-events-none'
                    : ''
                }`}
              >
                {verses.map((v) => {
                  const words = v.arabic.trim().split(/\s+/);
                  return (
                    <div
                      key={v.verseNumber}
                      className="pb-4 border-b border-slate-100 dark:border-emerald-950/50 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                          আয়াত {toBnDigits(surahId)}:{toBnDigits(v.verseNumber)}
                        </span>
                      </div>

                      {isPartialHideActive ? (
                        <div
                          dir="rtl"
                          className="flex flex-wrap items-center gap-x-2 gap-y-2 text-right text-2xl sm:text-[27px] leading-[2.2]"
                          style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                        >
                          {words.map((word, wIdx) => {
                            const wordKey = `${v.verseNumber}-${wIdx}`;
                            const masked =
                              shouldMaskDemoWord(v.verseNumber, wIdx, hidePercent) &&
                              !revealedWordKeys[wordKey];
                            return masked ? (
                              <button
                                key={wordKey}
                                type="button"
                                onClick={() => handleRevealSingleWord(wordKey)}
                                title="শব্দটি দেখতে ট্যাপ করুন"
                                className="px-2.5 py-0.5 rounded-lg border border-dashed border-amber-400 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/40 text-transparent select-none hover:border-amber-600 transition-colors cursor-pointer relative"
                              >
                                <span aria-hidden="true">{word}</span>
                                <span className="absolute inset-0 flex items-center justify-center text-xs font-sans font-bold text-amber-700 dark:text-amber-300">
                                  ···
                                </span>
                              </button>
                            ) : (
                              <span
                                key={wordKey}
                                className={`px-0.5 rounded ${
                                  revealedWordKeys[wordKey]
                                    ? 'bg-amber-100/70 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {word}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <p
                          dir="rtl"
                          className="text-right text-2xl sm:text-[27px] leading-[2.2] text-slate-900 dark:text-slate-100"
                          style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                        >
                          {v.arabic}
                        </p>
                      )}

                      {v.bnMeaning && hidePercent !== 100 && (
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {v.bnMeaning}
                        </p>
                      )}
                      {v.bnMeaning && hidePercent === 100 && (
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {v.bnMeaning}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {isFullBlurActive && verses.length > 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center">
                <div className="max-w-sm bg-white/95 dark:bg-[#0A1713]/95 border border-slate-200 dark:border-emerald-900 rounded-2xl p-5 shadow-sm">
                  <EyeOff className="w-6 h-6 text-emerald-700 dark:text-emerald-400 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    মুখস্থ পরীক্ষা মোড চালু আছে (১০০% অফ)
                  </h4>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    না দেখে ডানপাশের রেকর্ডার দিয়ে পড়া রেকর্ড করুন। চাইলে ওপর থেকে ২০% বা ৫০% অফ মোডও বেছে নিতে পারেন, অথবা আটকে গেলে উঁকি দিতে পারবেন—তবে ওস্তাদ দেখতে পাবেন কতবার উঁকি দেওয়া হয়েছে।
                  </p>
                  <button
                    type="button"
                    onClick={handleEmergencyPeek}
                    className="mt-3 min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>জরুরি ৪ সেকেন্ড উঁকি দিন</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
        )}

        {/* Right Aside: Recorder & Recent Submissions */}
        <aside className="lg:col-span-5 space-y-5">
          <div
            ref={recorderCardRef}
            className={`rounded-2xl p-5 border transition-all duration-300 ${
              recorderHighlighted || isRecording || recordedAudioUrl
                ? 'bg-emerald-50/40 dark:bg-emerald-950/30 border-emerald-500 ring-2 ring-emerald-500/80 shadow-lg shadow-emerald-700/15'
                : 'bg-white dark:bg-[#0C1B16] border-slate-200 dark:border-emerald-950/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                তিলাওয়াত রেকর্ড ও ওস্তাদকে পাঠান
              </h3>
              {(recorderHighlighted || isRecording) && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-600 text-white">
                  {isRecording ? 'রেকর্ড চলছে' : 'রেকর্ডার সক্রিয়'}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {storageConfig.storageMode === 'server' || !storageConfig.gdriveConnected
                ? `অডিও সংরক্ষণ: ভার্টেক্স সার্ভার (${toBnDigits(storageConfig.retentionHours)} ঘণ্টা পর অটো-ডিলিট)`
                : `অডিও সংরক্ষণ: মাদ্রাসার Google Drive (${storageConfig.gdriveEmail})`}
            </p>

            <input
              ref={uploadInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={handleUploadAudioFile}
            />

            {recordedAudioUrl ? (
              <div className="mt-4 p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">
                    {audioSourceType === 'recorded'
                      ? 'রেকর্ড করা অডিও প্রস্তুত!'
                      : 'নমুনা তিলাওয়াত প্রস্তুত (ডেমো)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (previewAudioRef.current) previewAudioRef.current.pause();
                      setIsPreviewPlaying(false);
                      setRecordedAudioUrl(null);
                      setRecordedDurationSec(0);
                    }}
                    className="text-slate-600 dark:text-slate-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>পুনরায় রেকর্ড</span>
                  </button>
                </div>

                <audio
                  ref={previewAudioRef}
                  src={recordedAudioUrl}
                  onEnded={() => setIsPreviewPlaying(false)}
                  onPause={() => setIsPreviewPlaying(false)}
                  onPlay={() => setIsPreviewPlaying(true)}
                />

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const a = previewAudioRef.current;
                      if (a) {
                        if (isPreviewPlaying) a.pause();
                        else a.play().catch(() => {});
                      }
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-white dark:bg-[#0C1B16] border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-emerald-900 dark:text-emerald-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isPreviewPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    <span>{isPreviewPlaying ? 'বিরতি' : 'নিজের পড়া শুনুন'}</span>
                  </button>
                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatDurationBn(recordedDurationSec)} · {toBnDigits(estimatedSizeKb)} KB ·
                    উঁকি: {toBnDigits(peekCount)}
                  </div>
                </div>

                <button
                  ref={sendBtnRef}
                  type="button"
                  onClick={handleSubmitToUstad}
                  disabled={!hasAssignedLesson}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>এই পড়াটি ওস্তাদের কাছে পাঠান</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 py-5 px-4 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 text-center">
                <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                  {isRecording ? formatDurationBn(recordingSec) : '০০:০০'}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {isRecording ? 'মাইক্রোফোনে স্পষ্টভাবে তিলাওয়াত চলছে...' : `পড়া: ${activeReadingLabel}`}
                </div>

                <div className="mt-4 h-2 w-full bg-slate-200 dark:bg-emerald-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-150"
                    style={{ width: `${isRecording ? micLevel : 8}%` }}
                  />
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {isRecording ? (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Square className="w-4 h-4 shrink-0" />
                      <span>রেকর্ড থামান</span>
                    </button>
                  ) : (
                    <button
                      ref={startRecordBtnRef}
                      type="button"
                      onClick={handleStartRecording}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>পড়া রেকর্ড শুরু</span>
                    </button>
                  )}

                  {!isRecording && (
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-emerald-950/60 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>অডিও আপলোড</span>
                    </button>
                  )}
                </div>

                {allowSampleAudio && !isRecording && (
                  <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-emerald-950/60">
                    <button
                      type="button"
                      onClick={handleLoadSampleAudio}
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>নমুনা তিলাওয়াত লোড করুন (শুধু লাইভ ডেমোর জন্য)</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {micMessage && (
              <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 text-xs text-amber-800 dark:text-amber-200 leading-relaxed space-y-2">
                <p>{micMessage}</p>
                {iframeMicBlocked && (
                  <a
                    href={`${window.location.origin}/?demo=hifz`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline"
                  >
                    <span>নতুন ব্রাউজার ট্যাবে খুলে সরাসরি মাইক টেস্ট করুন</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {submittedNoticeKey && (
              <div className="mt-4 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">পড়া জমা হয়েছে!</span> নিচের{' '}
                  <strong>&quot;আমার সাম্প্রতিক জমা ও ওস্তাদের মতামত&quot;</strong> তালিকার একদম ওপরে
                  এইমাত্র পাঠানো পড়াটি যুক্ত হয়েছে।
                </div>
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-emerald-950/60 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {storageConfig.storageMode === 'server' || !storageConfig.gdriveConnected ? (
                <Server className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              ) : (
                <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              )}
              <span>
                {storageConfig.storageMode === 'server' || !storageConfig.gdriveConnected
                  ? `ভার্টেক্স সার্ভার: ওস্তাদের রিভিউ শেষে ${toBnDigits(storageConfig.retentionHours)} ঘণ্টায় অডিও মুছে রিপোর্ট স্থায়ী থাকবে`
                  : 'মাদ্রাসার নিজস্ব Google Drive: অডিও স্থায়ীভাবে ড্রাইভে সংরক্ষিত হবে'}
              </span>
            </div>
          </div>

          {/* Student Recent Submissions */}
          <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5">
            <audio
              ref={subAudioRef}
              onEnded={() => setPlayingSubId(null)}
              onPause={() => setPlayingSubId(null)}
            />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                আমার সাম্প্রতিক জমা ও ওস্তাদের মতামত ({toBnDigits(studentSubmissions.length)})
              </h3>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              নতুন পাঠানো পড়া সবার ওপরে দেখায়; ওস্তাদ রিভিউ দিলে এখানে নম্বর ও নোট চলে আসে
            </p>

            {studentSubmissions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                এই ছাত্রের এখনো কোনো জমা নেই। ওপর থেকে একটি পড়া পাঠিয়ে পরীক্ষা করুন।
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 dark:divide-emerald-950/60">
                {studentSubmissions.map((sub, idx) => {
                  const majorCount = Object.values(sub.wordMarks || {}).filter(
                    (m) => m === 'major'
                  ).length;
                  const tajweedCount = Object.values(sub.wordMarks || {}).filter(
                    (m) => m === 'tajweed'
                  ).length;
                  const isPlaying = playingSubId === sub.id;
                  return (
                    <div
                      key={sub.id}
                      className={`py-3 first:pt-0 last:pb-0 space-y-1.5 ${
                        idx === 0 && submittedNoticeKey
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/25 -mx-2 px-2 rounded-xl'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatSurahRangeBn(sub.surahId, sub.fromAyah, sub.toAyah)}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium tabular-nums shrink-0">
                          {sub.status === 'reviewed' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700 dark:text-emerald-300">
                                মূল্যায়িত ({toBnDigits(sub.score ?? 0)}/১০)
                              </span>
                            </>
                          ) : sub.status === 'retry' ? (
                            <>
                              <TriangleAlert className="w-3.5 h-3.5 text-amber-600" />
                              <span className="text-amber-700 dark:text-amber-300">
                                পুনরায় দরকার ({toBnDigits(sub.score ?? 0)}/১০)
                              </span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700 dark:text-emerald-300">
                                জমা হয়েছে · শোনার বাকি
                              </span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          {sub.submittedAtLabel} · {sub.lessonType}
                          {typeof sub.hidePercentUsed === 'number'
                            ? ` · ${toBnDigits(sub.hidePercentUsed)}% অফ`
                            : ''}{' '}
                          · {toBnDigits(sub.fileSizeKb)} KB · উঁকি {toBnDigits(sub.peekCount)}
                          {sub.status !== 'pending' && (
                            <>
                              {' '}
                              · লাল ভুল: {toBnDigits(majorCount)} · তাজবীদ:{' '}
                              {toBnDigits(tajweedCount)}
                            </>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const audioEl = subAudioRef.current;
                            if (!audioEl) return;
                            if (isPlaying) {
                              audioEl.pause();
                              setPlayingSubId(null);
                            } else {
                              audioEl.src = sub.audioUrl;
                              audioEl.play().catch(() => {});
                              setPlayingSubId(sub.id);
                            }
                          }}
                          className="text-emerald-700 dark:text-emerald-300 font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          <span>{isPlaying ? 'থামান' : 'অডিও শুনুন'}</span>
                        </button>
                      </div>

                      {sub.ustadNote && (
                        <p className="text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-[#08130F] px-3 py-2 rounded-lg">
                          <strong>ওস্তাদের মতামত:</strong> {sub.ustadNote}
                        </p>
                      )}

                      {sub.nextSabaqBn && sub.status !== 'pending' && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          আগামীকালের কাজ: {sub.nextSabaqBn}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {presenceNotice && <div role="status" className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{presenceNotice}</div>}
      {showLiveRoom && (
        <VartexAudioRoomModal
          role="student"
          ustad={currentUstad}
          allUstads={ustadDirectory}
          allRooms={liveRooms}
          room={currentRoom}
          batchStudents={batchStudents}
          currentStudent={currentStudent}
          storageConfig={storageConfig}
          fullQuranMap={fullQuranMap}
          onClose={() => { setAudioRoomConnected(false); setShowLiveRoom(false); }}
          onSetStudentMicState={onSetStudentMicState}
          getRoomUrl={getRoomUrl}
          onAudioConnected={() => setAudioRoomConnected(true)}
          onAudioDisconnected={() => setAudioRoomConnected(false)}
        />
      )}
    </div>
  );
};
