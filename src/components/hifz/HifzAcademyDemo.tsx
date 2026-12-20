import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Cloud,
  Eye,
  GraduationCap,
  Moon,
  RotateCcw,
  Server,
  Shield,
  Sun,
  UserCheck,
} from 'lucide-react';
import {
  createInitialLiveRooms,
  createInitialSubmissions,
  DEFAULT_STORAGE_CONFIG,
  DEMO_STUDENTS,
  DEMO_USTADS,
  formatSurahRangeBn,
  formatTimeBn,
  getDefaultAmukhtaRange,
  getJuzLabelBn,
  getSampleAyahAudioUrl,
  HifzHidePercent,
  HifzLessonType,
  HifzLiveRoom,
  HifzNotification,
  HifzStorageConfig,
  HifzStudent,
  HifzSubmission,
  loadFullQuranMap,
  MicStateKind,
  QuranVerseEntry,
  SubmissionStatus,
  toBnDigits,
  WordMarkKind,
} from '../../data/hifzDemoData';
import { HifzFounderView } from './HifzFounderView';
import { HifzPrincipalView } from './HifzPrincipalView';
import { HifzStudentView } from './HifzStudentView';
import { HifzUstadView } from './HifzUstadView';
import { MdoHsAcademyPortal } from './MdoHsAcademyPortal';

const HIFZ_DEMO_STORAGE_KEY = 'tadabbur_hifz_academy_demo_v3';

type AcademyTab = 'student' | 'ustad' | 'principal' | 'founder';

interface PersistedDemoState {
  students: HifzStudent[];
  submissions: HifzSubmission[];
  notifications: HifzNotification[];
  storageConfig: HifzStorageConfig;
  presentationMode: boolean;
}

function loadInitialDemoState(): PersistedDemoState {
  try {
    const raw = localStorage.getItem(HIFZ_DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedDemoState>;
      if (Array.isArray(parsed.submissions) && parsed.submissions.length > 0 && parsed.storageConfig) {
        return {
          students:
            Array.isArray(parsed.students) && parsed.students.length > 0
              ? parsed.students
              : DEMO_STUDENTS,
          submissions: parsed.submissions.map((sub) =>
            sub.audioUrl && sub.audioUrl.startsWith('blob:')
              ? {
                  ...sub,
                  audioUrl: getSampleAyahAudioUrl(sub.surahId, sub.fromAyah),
                  audioSourceType: 'sample' as const,
                }
              : sub
          ),
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          storageConfig: { ...DEFAULT_STORAGE_CONFIG, ...parsed.storageConfig },
          presentationMode: !!parsed.presentationMode,
        };
      }
    }
  } catch {
    // ignore corrupted local state
  }
  return {
    students: DEMO_STUDENTS,
    submissions: createInitialSubmissions(),
    notifications: [],
    storageConfig: DEFAULT_STORAGE_CONFIG,
    presentationMode: false,
  };
}

interface HifzAcademyDemoProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  showFloatingLauncher?: boolean;
}

const HifzAcademyDemoDemo: React.FC<HifzAcademyDemoProps> = ({
  isOpen,
  onOpen,
  onClose,
  showFloatingLauncher = false,
}) => {
  const initial = useMemo(() => loadInitialDemoState(), []);
  const [activeTab, setActiveTab] = useState<AcademyTab>('student');
  const [students, setStudents] = useState<HifzStudent[]>(initial.students);
  const [submissions, setSubmissions] = useState<HifzSubmission[]>(initial.submissions);
  const [notifications, setNotifications] = useState<HifzNotification[]>(initial.notifications);
  const [storageConfig, setStorageConfig] = useState<HifzStorageConfig>(initial.storageConfig);
  const [liveRooms, setLiveRooms] = useState<Record<string, HifzLiveRoom>>(() =>
    createInitialLiveRooms(initial.students)
  );
  const [presentationMode, setPresentationMode] = useState<boolean>(!!initial.presentationMode);
  const [fullQuranMap, setFullQuranMap] = useState<Record<string, QuranVerseEntry> | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('stu-1');
  const [activeUstadId, setActiveUstadId] = useState<string>(DEMO_USTADS[0].id);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>(
    initial.submissions[0]?.id ?? 'sub-101'
  );
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  // Sync with host theme when modal opens and lazy-load full 114-surah index
  useEffect(() => {
    if (!isOpen) return;
    setIsDarkTheme(document.documentElement.classList.contains('dark'));
    if (!fullQuranMap) {
      loadFullQuranMap().then((map) => setFullQuranMap(map));
    }
  }, [isOpen, fullQuranMap]);

  // Persist Academy Demo state in localStorage
  useEffect(() => {
    try {
      const payload: PersistedDemoState = {
        students,
        submissions: submissions.map((sub) =>
          sub.audioUrl.startsWith('blob:')
            ? {
                ...sub,
                audioUrl: getSampleAyahAudioUrl(sub.surahId, sub.fromAyah),
              }
            : sub
        ),
        notifications,
        storageConfig,
        presentationMode,
      };
      localStorage.setItem(HIFZ_DEMO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [students, submissions, notifications, storageConfig, presentationMode]);

  const handleClose = () => {
    try {
      const url = new URL(window.location.href);
      if (
        url.searchParams.has('demo') ||
        url.searchParams.has('edition') ||
        url.hash === '#hifz-demo'
      ) {
        url.searchParams.delete('demo');
        url.searchParams.delete('edition');
        if (url.hash === '#hifz-demo') url.hash = '';
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // ignore URL manipulation issues
    }
    onClose();
  };

  const handleToggleTheme = () => {
    const next = !isDarkTheme;
    setIsDarkTheme(next);
    document.documentElement.classList.toggle('dark', next);
  };

  const handleSubmitRecitation = (payload: {
    studentId: string;
    surahId: number;
    fromAyah: number;
    toAyah: number;
    lessonType: HifzLessonType;
    durationSec: number;
    fileSizeKb: number;
    peekCount: number;
    hiddenMushafUsed: boolean;
    hidePercentUsed: HifzHidePercent;
    audioUrl: string;
    audioSourceType: 'recorded' | 'sample';
  }) => {
    const subId = `sub-${Date.now()}`;
    const newSub: HifzSubmission = {
      id: subId,
      studentId: payload.studentId,
      surahId: payload.surahId,
      fromAyah: payload.fromAyah,
      toAyah: payload.toAyah,
      lessonType: payload.lessonType,
      submittedAtLabel: `${formatTimeBn(new Date())} · মাত্র জমা`,
      createdAtMs: Date.now(),
      durationSec: payload.durationSec,
      fileSizeKb: payload.fileSizeKb,
      peekCount: payload.peekCount,
      hiddenMushafUsed: payload.hiddenMushafUsed,
      hidePercentUsed: payload.hidePercentUsed,
      audioUrl: payload.audioUrl,
      audioSourceType: payload.audioSourceType,
      status: 'pending',
      score: null,
      wordMarks: {},
      ustadNote: '',
      nextSabaqBn: 'পরবর্তী অংশ',
      autoDeleteHoursLeft: storageConfig.retentionHours,
    };
    setSubmissions((prev) => [newSub, ...prev]);
    setSelectedSubmissionId(subId);
  };

  const handleSaveReview = (
    subId: string,
    review: {
      score: number;
      status: SubmissionStatus;
      wordMarks: Record<string, WordMarkKind>;
      ustadNote: string;
      nextSabaqBn: string;
      nextRange?: { surahId: number; fromAyah: number; toAyah: number };
    }
  ) => {
    const targetSub = submissions.find((s) => s.id === subId);
    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === subId
          ? {
              ...s,
              score: review.score,
              status: review.status,
              wordMarks: review.wordMarks,
              ustadNote: review.ustadNote,
              nextSabaqBn: review.nextSabaqBn,
              autoDeleteHoursLeft: storageConfig.retentionHours,
            }
          : s
      )
    );

    if (targetSub && review.status === 'reviewed' && review.nextRange) {
      const nextR = review.nextRange;
      setStudents((prev) =>
        prev.map((stu) => {
          if (stu.id !== targetSub.studentId) return stu;
          const nextSabaki =
            targetSub.surahId === nextR.surahId && nextR.fromAyah > 1
              ? {
                  surahId: nextR.surahId,
                  fromAyah: 1,
                  toAyah: Math.max(1, nextR.fromAyah - 1),
                }
              : targetSub.lessonType === 'নতুন সবক'
                ? {
                    surahId: targetSub.surahId,
                    fromAyah: 1,
                    toAyah: targetSub.toAyah,
                  }
                : getDefaultAmukhtaRange(nextR.surahId, nextR.fromAyah, nextR.surahId);

          const shouldRotateAmukhta =
            !!stu.sabakiSurahId &&
            stu.sabakiSurahId !== nextR.surahId &&
            stu.sabakiSurahId !== nextSabaki.surahId;

          return {
            ...stu,
            paraBn: getJuzLabelBn(nextR.surahId, nextR.fromAyah),
            assignedSurahId: nextR.surahId,
            assignedFromAyah: nextR.fromAyah,
            assignedToAyah: nextR.toAyah,
            assignedLessonType: 'নতুন সবক',
            sabakiSurahId: nextSabaki.surahId,
            sabakiFromAyah: nextSabaki.fromAyah,
            sabakiToAyah: nextSabaki.toAyah,
            ...(shouldRotateAmukhta
              ? {
                  amukhtaSurahId: stu.sabakiSurahId,
                  amukhtaFromAyah: stu.sabakiFromAyah ?? 1,
                  amukhtaToAyah: stu.sabakiToAyah ?? 10,
                }
              : {}),
          };
        })
      );
    }
  };

  const handleUpdateStudent = (studentId: string, patch: Partial<HifzStudent>) => {
    setStudents((prev) => prev.map((s) => (s.id === studentId ? { ...s, ...patch } : s)));
  };

  const handleAssignQaidaStudent = (
    studentId: string,
    ustadId: string,
    lessonNumber: number,
    curriculum: 'nadia' | 'noorani' | 'adult20'
  ) => {
    setStudents((prev) => prev.map((student) =>
      student.id === studentId
        ? { ...student, ustadId, qaidaLessonNumber: lessonNumber, qaidaCurriculum: curriculum }
        : student
    ));
  };

  const handleAddStudent = (student: Omit<HifzStudent, 'id'>): string => {
    const id = `stu-${Date.now()}`;
    const newStudent: HifzStudent = { ...student, id };
    setStudents((prev) => [...prev, newStudent]);
    setSelectedStudentId(id);
    return id;
  };

  const handleSendNotification = (payload: {
    targetType: 'student' | 'ustad';
    targetId: string;
    senderRole: 'ustad' | 'principal';
    senderNameBn: string;
    messageBn: string;
    cascadeScope?: 'cascade' | 'ustad-only';
  }) => {
    const timeLabel = formatTimeBn(new Date());
    const genId = () => `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const scope = payload.cascadeScope ?? 'cascade';
    const created: HifzNotification[] = [];

    if (payload.senderRole === 'principal' && scope === 'cascade') {
      if (payload.targetType === 'student') {
        if (payload.targetId === 'all') {
          created.push({
            id: genId(),
            targetType: 'student',
            targetId: 'all',
            senderRole: 'principal',
            senderNameBn: payload.senderNameBn,
            messageBn: payload.messageBn,
            createdAtLabel: timeLabel,
          });
          created.push({
            id: genId(),
            targetType: 'ustad',
            targetId: 'all',
            senderRole: 'principal',
            senderNameBn: payload.senderNameBn,
            messageBn: `[সকল ছাত্রের জন্য] ${payload.messageBn}`,
            createdAtLabel: timeLabel,
          });
        } else {
          const targetStu = students.find((s) => s.id === payload.targetId);
          created.push({
            id: genId(),
            targetType: 'student',
            targetId: payload.targetId,
            senderRole: 'principal',
            senderNameBn: payload.senderNameBn,
            messageBn: payload.messageBn,
            createdAtLabel: timeLabel,
          });
          if (targetStu) {
            created.push({
              id: genId(),
              targetType: 'ustad',
              targetId: targetStu.ustadId,
              senderRole: 'principal',
              senderNameBn: payload.senderNameBn,
              messageBn: `[ছাত্র: রোল ${toBnDigits(String(targetStu.roll).padStart(2, '0'))} · ${targetStu.nameBn}] ${payload.messageBn}`,
              createdAtLabel: timeLabel,
            });
          }
        }
      } else {
        created.push({
          id: genId(),
          targetType: 'ustad',
          targetId: payload.targetId,
          senderRole: 'principal',
          senderNameBn: payload.senderNameBn,
          messageBn: payload.messageBn,
          createdAtLabel: timeLabel,
        });
        if (payload.targetId === 'all') {
          created.push({
            id: genId(),
            targetType: 'student',
            targetId: 'all',
            senderRole: 'principal',
            senderNameBn: payload.senderNameBn,
            messageBn: payload.messageBn,
            createdAtLabel: timeLabel,
          });
        } else {
          const batchStudents = students.filter((s) => s.ustadId === payload.targetId);
          const uName = DEMO_USTADS.find((u) => u.id === payload.targetId)?.nameBn ?? 'ব্যাচ';
          batchStudents.forEach((stu) => {
            created.push({
              id: genId(),
              targetType: 'student',
              targetId: stu.id,
              senderRole: 'principal',
              senderNameBn: payload.senderNameBn,
              messageBn: `[${uName}-এর ব্যাচ] ${payload.messageBn}`,
              createdAtLabel: timeLabel,
            });
          });
        }
      }
    } else {
      created.push({
        id: genId(),
        targetType: payload.targetType,
        targetId: payload.targetId,
        senderRole: payload.senderRole,
        senderNameBn: payload.senderNameBn,
        messageBn: payload.messageBn,
        createdAtLabel: timeLabel,
      });
    }

    setNotifications((prev) => [...created, ...prev]);
  };

  const handleDismissNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const handleToggleRoomLive = (ustadId: string, isLive: boolean) => {
    setLiveRooms((prev) => {
      const current = prev[ustadId] ?? createInitialLiveRooms(students)[ustadId];
      const mutedMap: Record<string, MicStateKind> = {};
      Object.keys(current.micStates).forEach((id) => {
        mutedMap[id] = 'muted';
      });
      return {
        ...prev,
        [ustadId]: {
          ...current,
          isLive,
          startedAtLabel: isLive ? `${formatTimeBn(new Date())} থেকে লাইভ` : 'সেশন এখন বন্ধ',
          activeReciterStudentId: isLive ? current.activeReciterStudentId : null,
          micStates: isLive ? current.micStates : mutedMap,
        },
      };
    });
  };

  const handleMuteAllStudents = (ustadId: string) => {
    setLiveRooms((prev) => {
      const current = prev[ustadId];
      if (!current) return prev;
      const mutedMap: Record<string, MicStateKind> = {};
      Object.keys(current.micStates).forEach((id) => {
        mutedMap[id] = 'muted';
      });
      return {
        ...prev,
        [ustadId]: {
          ...current,
          activeReciterStudentId: null,
          micStates: mutedMap,
        },
      };
    });
  };

  const handleSetStudentMicState = (
    ustadId: string,
    studentId: string,
    state: MicStateKind,
    makeActiveReciter = false
  ) => {
    setLiveRooms((prev) => {
      const current = prev[ustadId] ?? createInitialLiveRooms(students)[ustadId];
      const nextMicStates = { ...current.micStates };
      if (state === 'speaking' && makeActiveReciter) {
        Object.keys(nextMicStates).forEach((id) => {
          if (nextMicStates[id] === 'speaking') nextMicStates[id] = 'muted';
        });
      }
      nextMicStates[studentId] = state;
      return {
        ...prev,
        [ustadId]: {
          ...current,
          isLive: true,
          activeReciterStudentId: makeActiveReciter
            ? studentId
            : current.activeReciterStudentId === studentId && state !== 'speaking'
              ? null
              : current.activeReciterStudentId,
          micStates: nextMicStates,
        },
      };
    });
  };

  const handleCompleteLivePass = (payload: {
    student: HifzStudent;
    score: number;
    note: string;
    nextRange?: { surahId: number; fromAyah: number; toAyah: number };
  }) => {
    const { student, score, note } = payload;
    const isQaida = student.curriculumSubject === 'qaida';
    const nextRange = payload.nextRange ?? {
      surahId: student.assignedSurahId,
      fromAyah: student.assignedFromAyah,
      toAyah: student.assignedToAyah,
    };
    const nextQaidaLesson = (student.qaidaLessonNumber || 1) + 1;
    const newSub: HifzSubmission = {
      id: `sub-live-${Date.now()}`,
      studentId: student.id,
      surahId: student.assignedSurahId,
      fromAyah: student.assignedFromAyah,
      toAyah: student.assignedToAyah,
      lessonType: student.assignedLessonType,
      submittedAtLabel: `${formatTimeBn(new Date())} · লাইভ অডিও ক্লাস`,
      createdAtMs: Date.now(),
      durationSec: 95,
      fileSizeKb: 0,
      peekCount: 0,
      hiddenMushafUsed: !isQaida,
      hidePercentUsed: 100,
      audioUrl: isQaida ? '' : getSampleAyahAudioUrl(student.assignedSurahId, student.assignedFromAyah),
      audioSourceType: 'sample',
      status: 'reviewed',
      score,
      wordMarks: {},
      ustadNote: note,
      nextSabaqBn: isQaida ? `পরবর্তী কায়দা পাঠ ${toBnDigits(nextQaidaLesson)}` : formatSurahRangeBn(nextRange.surahId, nextRange.fromAyah, nextRange.toAyah),
      autoDeleteHoursLeft: storageConfig.retentionHours,
    };
    setSubmissions((prev) => [newSub, ...prev]);

    const nextSabaki =
      student.assignedSurahId === nextRange.surahId && nextRange.fromAyah > 1
        ? {
            surahId: nextRange.surahId,
            fromAyah: 1,
            toAyah: Math.max(1, nextRange.fromAyah - 1),
          }
        : {
            surahId: student.assignedSurahId,
            fromAyah: 1,
            toAyah: student.assignedToAyah,
          };

    setStudents((prev) =>
      prev.map((s) => {
        if (s.id !== student.id) return s;
        if (isQaida) return { ...s, qaidaLessonNumber: nextQaidaLesson };
        return {
          ...s,
          paraBn: getJuzLabelBn(nextRange.surahId, nextRange.fromAyah),
          assignedSurahId: nextRange.surahId,
          assignedFromAyah: nextRange.fromAyah,
          assignedToAyah: nextRange.toAyah,
          assignedLessonType: 'নতুন সবক',
          sabakiSurahId: nextSabaki.surahId,
          sabakiFromAyah: nextSabaki.fromAyah,
          sabakiToAyah: nextSabaki.toAyah,
        };
      })
    );
  };

  const handleResetDemo = () => {
    const freshSubs = createInitialSubmissions();
    setStudents(DEMO_STUDENTS);
    setSubmissions(freshSubs);
    setNotifications([]);
    setStorageConfig(DEFAULT_STORAGE_CONFIG);
    setLiveRooms(createInitialLiveRooms(DEMO_STUDENTS));
    setPresentationMode(false);
    setSelectedStudentId('stu-1');
    setActiveUstadId(DEMO_USTADS[0].id);
    setSelectedSubmissionId(freshSubs[0]?.id ?? 'sub-101');
    try {
      localStorage.removeItem(HIFZ_DEMO_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const pendingCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions]
  );
  const studentNotifCount = useMemo(
    () => notifications.filter((n) => n.targetType === 'student').length,
    [notifications]
  );
  const ustadNotifCount = useMemo(
    () => notifications.filter((n) => n.targetType === 'ustad').length,
    [notifications]
  );
  const isGdriveActive = storageConfig.storageMode === 'gdrive' && storageConfig.gdriveConnected;

  if (!isOpen) {
    if (!showFloatingLauncher) return null;
    return (
      <div className="fixed bottom-[68px] right-4 z-[9998]">
        <button
          type="button"
          onClick={onOpen}
          className="min-h-[44px] px-4 py-2.5 rounded-full bg-slate-900 dark:bg-emerald-800 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white text-sm font-medium shadow-lg flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
        >
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span>হিফজ একাডেমি ডেমো</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="তাদাব্বুর হিফজ কানেক্ট — হিফজ একাডেমি"
      className="fixed inset-0 z-[10000] bg-[#F8FAF9] dark:bg-[#07110E] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden"
      style={{ fontFamily: "'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Top Header */}
      <header className="shrink-0 border-b border-slate-200 dark:border-emerald-950/80 bg-white/95 dark:bg-[#0A1713]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span className="text-sm sm:text-lg font-bold tracking-tight whitespace-nowrap truncate">
              তাদাব্বুর হিফজ কানেক্ট
            </span>
          </div>

          <nav className="hidden xl:flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('student')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'student'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span>
                ছাত্রের প্যানেল{studentNotifCount > 0 ? ` (${toBnDigits(studentNotifCount)})` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ustad')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'ustad'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                ওস্তাদের প্যানেল ({toBnDigits(pendingCount)}
                {ustadNotifCount > 0 ? ` · ${toBnDigits(ustadNotifCount)} তাগাদা` : ''})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('principal')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'principal'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>প্রিন্সিপাল প্যানেল</span>
            </button>
            {!presentationMode && (
              <button
                type="button"
                onClick={() => setActiveTab('founder')}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === 'founder'
                    ? 'bg-slate-900 dark:bg-emerald-900 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>ভার্টেক্স অ্যাডমিন</span>
              </button>
            )}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDemo}
              title="ডেমো ডেটা রিসেট করুন"
              className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-emerald-900/70 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/60 hidden sm:inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>রিসেট</span>
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="থিম পরিবর্তন"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-emerald-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
            >
              {isDarkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-800 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>মূল অ্যাপ</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Role Strip */}
        <div className="xl:hidden border-t border-slate-100 dark:border-emerald-950/60 px-3 sm:px-6 py-2 bg-slate-50 dark:bg-[#091511]">
          <div className="max-w-6xl mx-auto flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('student')}
              className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'student'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ছাত্র{studentNotifCount > 0 ? ` (${toBnDigits(studentNotifCount)})` : 'ের প্যানেল'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ustad')}
              className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'ustad'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ওস্তাদ ({toBnDigits(pendingCount)}
              {ustadNotifCount > 0 ? ` · ${toBnDigits(ustadNotifCount)}` : ''})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('principal')}
              className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'principal'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              প্রিন্সিপাল প্যানেল
            </button>
            {!presentationMode && (
              <button
                type="button"
                onClick={() => setActiveTab('founder')}
                className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'founder'
                    ? 'bg-slate-900 dark:bg-emerald-900 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ভার্টেক্স অ্যাডমিন
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Sub-strip: Madrasa summary + active storage */}
      <div className="shrink-0 border-b border-slate-200/70 dark:border-emerald-950/60 bg-white dark:bg-[#091511]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-white">
              {storageConfig.academyNameBn}
            </span>
            <span aria-hidden="true">·</span>
            <span>{toBnDigits(students.length)} ছাত্র · ৫ ওস্তাদ · ১ প্রিন্সিপাল</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('principal')}
            className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium hover:underline cursor-pointer"
          >
            {isGdriveActive ? (
              <Cloud className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Server className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isGdriveActive
                ? `Google Drive (${storageConfig.gdriveEmail})`
                : `ভার্টেক্স সার্ভার (${toBnDigits(storageConfig.retentionHours)} ঘ. অটো-ডিলিট)`}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {activeTab === 'student' && (
            <HifzStudentView
              students={students}
              submissions={submissions}
              notifications={notifications}
              storageConfig={storageConfig}
              liveRooms={liveRooms}
              fullQuranMap={fullQuranMap}
              selectedStudentId={selectedStudentId}
              onSelectStudentId={setSelectedStudentId}
              onDismissNotification={handleDismissNotification}
              onSubmitRecitation={handleSubmitRecitation}
              onSetStudentMicState={handleSetStudentMicState}
            />
          )}

          {activeTab === 'ustad' && (
            <HifzUstadView
              students={students}
              submissions={submissions}
              notifications={notifications}
              storageConfig={storageConfig}
              liveRooms={liveRooms}
              fullQuranMap={fullQuranMap}
              activeUstadId={activeUstadId}
              onChangeActiveUstadId={setActiveUstadId}
              selectedSubmissionId={selectedSubmissionId}
              onSelectSubmissionId={setSelectedSubmissionId}
              onSaveReview={handleSaveReview}
              onUpdateStudent={handleUpdateStudent}
              onAddStudent={handleAddStudent}
              onSendNotification={handleSendNotification}
              onDismissNotification={handleDismissNotification}
              onToggleRoomLive={handleToggleRoomLive}
              onMuteAllStudents={handleMuteAllStudents}
              onSetStudentMicState={handleSetStudentMicState}
              onCompleteLivePass={handleCompleteLivePass}
            />
          )}

          {activeTab === 'principal' && (
            <HifzPrincipalView
              students={students}
              submissions={submissions}
              storageConfig={storageConfig}
              liveRooms={liveRooms}
              fullQuranMap={fullQuranMap}
              onUpdateStorageConfig={(patch) =>
                setStorageConfig((prev) => ({ ...prev, ...patch }))
              }
              onOpenSubmissionInUstad={(subId) => {
                const sub = submissions.find((s) => s.id === subId);
                const stu = sub ? students.find((s) => s.id === sub.studentId) : null;
                if (stu) setActiveUstadId(stu.ustadId);
                setSelectedSubmissionId(subId);
                setActiveTab('ustad');
              }}
              onSendNotification={handleSendNotification}
              onSetStudentMicState={handleSetStudentMicState}
              onAssignQaidaStudent={handleAssignQaidaStudent}
            />
          )}

          {activeTab === 'founder' && (
            <HifzFounderView
              submissions={submissions}
              storageConfig={storageConfig}
              onUpdateStorageConfig={(patch) =>
                setStorageConfig((prev) => ({ ...prev, ...patch }))
              }
              onHideFounderTabForDemo={() => {
                setPresentationMode(true);
                setActiveTab('principal');
              }}
            />
          )}

          <footer className="pt-4 pb-6 border-t border-slate-200/70 dark:border-emerald-950/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>তাদাব্বুরুল কুরআন · Vartex Engineering (vartexengg.com)</span>
            <div className="flex items-center gap-4">
              {presentationMode && (
                <button
                  type="button"
                  onClick={() => {
                    setPresentationMode(false);
                    setActiveTab('founder');
                  }}
                  className="hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                >
                  Vartex Admin ফিরিয়ে আনুন
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>মূল কুরআন অ্যাপে ফিরে যান</span>
              </button>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
};


/** MDOHS production-style tenant portal is selected explicitly by ?academy=MDOHS-2026. */
export const HifzAcademyDemo: React.FC<HifzAcademyDemoProps> = (props) => {
  const academyCode = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('academy') : null;
  if (academyCode === 'MDOHS-2026' && props.isOpen) {
    return <MdoHsAcademyPortal onClose={props.onClose} />;
  }
  return <HifzAcademyDemoDemo {...props} />;
};
