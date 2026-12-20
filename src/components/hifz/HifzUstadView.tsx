import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookMarked,
  CheckCircle2,
  Clock,
  Cloud,
  Copy,
  ExternalLink,
  Eye,
  Headphones,
  Pause,
  PhoneCall,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Server,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import {
  buildLiveAudioRoomUrl,
  DEMO_SURAHS,
  DEMO_USTADS,
  formatDurationBn,
  formatSurahRangeBn,
  getDefaultAmukhtaRange,
  getDefaultSabakiRange,
  getDemoSurah,
  getJuzLabelBn,
  getVersesRangeFromMap,
  HifzLessonType,
  HifzLiveRoom,
  HifzNotification,
  HifzStorageConfig,
  HifzStudent,
  HifzUstad,
  HifzSubmission,
  MicStateKind,
  QuranVerseEntry,
  SubmissionStatus,
  toBnDigits,
  WordMarkKind,
} from '../../data/hifzDemoData';
import { VartexAudioRoomModal } from './VartexAudioRoomModal';
import { makeTx } from '../../config/localize';

const PRESET_USTAD_NOTES = [
  'মাশাআল্লাহ, মুখস্থ ও তাজবীদ চমৎকার হয়েছে।',
  'সবক হয়েছে, তবে গুন্নাহ ও মদ আরও স্পষ্ট করতে হবে।',
  'কয়েকটি আয়াতে আটকে যাচ্ছেন—বিকেলে আরেকবার রিভিশন দিন।',
];

interface HifzUstadViewProps {
  lang?: 'bn' | 'en';
  ustads?: HifzUstad[];
  allowDemoFallback?: boolean;
  canAddStudent?: boolean;
  canEditStudentProfile?: boolean;
  students: HifzStudent[];
  submissions: HifzSubmission[];
  notifications: HifzNotification[];
  storageConfig: HifzStorageConfig;
  liveRooms: Record<string, HifzLiveRoom>;
  fullQuranMap?: Record<string, QuranVerseEntry> | null;
  activeUstadId: string;
  onChangeActiveUstadId: (id: string) => void;
  selectedSubmissionId: string;
  onSelectSubmissionId: (id: string) => void;
  onMarkListened?: (subId: string) => void | Promise<void>;
  onSaveReview: (
    subId: string,
    review: {
      score: number;
      status: SubmissionStatus;
      wordMarks: Record<string, WordMarkKind>;
      ustadNote: string;
      nextSabaqBn: string;
      nextRange?: { surahId: number; fromAyah: number; toAyah: number };
    }
  ) => void;
  onUpdateStudent: (studentId: string, patch: Partial<HifzStudent>) => void;
  onAddStudent: (student: Omit<HifzStudent, 'id'>) => string;
  onSendNotification: (payload: {
    targetType: 'student' | 'ustad';
    targetId: string;
    senderRole: 'ustad' | 'principal';
    senderNameBn: string;
    messageBn: string;
    cascadeScope?: 'cascade' | 'ustad-only';
  }) => void | Promise<void>;
  onDismissNotification: (id: string) => void;
  onToggleRoomLive: (ustadId: string, isLive: boolean) => void;
  onMuteAllStudents: (ustadId: string) => void;
  onSetStudentMicState: (
    ustadId: string,
    studentId: string,
    state: MicStateKind,
    makeActiveReciter?: boolean
  ) => void;
  getRoomUrl?: (ustadId: string) => Promise<string>;
  onCompleteLivePass: (payload: {
    student: HifzStudent;
    score: number;
    note: string;
    nextRange?: { surahId: number; fromAyah: number; toAyah: number };
  }) => void | Promise<void>;
}

export const HifzUstadView: React.FC<HifzUstadViewProps> = ({
  lang = 'bn',
  ustads,
  allowDemoFallback = true,
  canAddStudent = true,
  canEditStudentProfile = true,
  students,
  submissions,
  notifications,
  storageConfig,
  liveRooms,
  fullQuranMap,
  activeUstadId,
  onChangeActiveUstadId,
  selectedSubmissionId,
  onSelectSubmissionId,
  onSaveReview,
  onMarkListened,
  onUpdateStudent,
  onAddStudent,
  onSendNotification,
  onDismissNotification,
  onToggleRoomLive,
  onMuteAllStudents,
  onSetStudentMicState,
  onCompleteLivePass,
  getRoomUrl,
}) => {
  const tx = makeTx(lang === 'bn' ? 'bn' : 'en');
  const ustadDirectory = ustads?.length ? ustads : allowDemoFallback ? DEMO_USTADS : [];
  const defaultUstad: HifzUstad = ustadDirectory[0] ?? (allowDemoFallback ? DEMO_USTADS[0] : { id: '', nameBn: tx('ওস্তাদ নির্ধারিত হয়নি','Ustad not assigned'), specialtyBn: '', phone: '', batchNameBn: '', batchScheduleBn: '', whatsappGroupUrl: '' });
  const [subTab, setSubTab] = useState<'review' | 'assign'>('assign');
  const [showLiveRoom, setShowLiveRoom] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'reviewed' | 'retry' | 'missing'>(
    'all'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id ?? 'stu-1');
  useEffect(() => {
    if (students.length && !students.some(student => student.id === selectedStudentId)) {
      setSelectedStudentId(students[0].id);
    }
  }, [students, selectedStudentId]);
  const [isAddingStudent, setIsAddingStudent] = useState(false);

  const [editName, setEditName] = useState('');
  const [editRoll, setEditRoll] = useState(1);
  const [editPara, setEditPara] = useState('পারা ২৯');
  const [editUstadId, setEditUstadId] = useState(ustadDirectory[0]?.id ?? defaultUstad.id);
  const [editSurahId, setEditSurahId] = useState(67);
  const [editFromAyah, setEditFromAyah] = useState(1);
  const [editToAyah, setEditToAyah] = useState(5);
  const [editLessonType, setEditLessonType] = useState<HifzLessonType>('নতুন সবক');
  const [editSubject, setEditSubject] = useState<'qaida' | 'quran' | 'hifz'>('hifz');
  const [editQaidaLesson, setEditQaidaLesson] = useState(1);
  const [editQaidaCurriculum, setEditQaidaCurriculum] = useState<'nadia' | 'noorani' | 'adult20'>('noorani');
  const [editPhone, setEditPhone] = useState('+88017');
  const [assignSavedMsg, setAssignSavedMsg] = useState<string | null>(null);
  const [assignErrorMsg, setAssignErrorMsg] = useState<string | null>(null);
  const [remindedStudents, setRemindedStudents] = useState<Record<string, boolean>>({});
  const [reminderErrors, setReminderErrors] = useState<Record<string, string>>({});

  const editingStudent = useMemo(() => {
    const pool =
      activeUstadId === 'all' ? students : students.filter((s) => s.ustadId === activeUstadId);
    return pool.find((s) => s.id === selectedStudentId) ?? pool[0] ?? students[0] ?? null;
  }, [students, selectedStudentId, activeUstadId]);

  useEffect(() => {
    if (!isAddingStudent && editingStudent) {
      setEditName(editingStudent.nameBn);
      setEditRoll(editingStudent.roll);
      setEditPara(editingStudent.paraBn);
      setEditUstadId(editingStudent.ustadId);
      setEditSurahId(editingStudent.assignedSurahId);
      setEditFromAyah(editingStudent.assignedFromAyah);
      setEditToAyah(editingStudent.assignedToAyah);
      setEditLessonType(editingStudent.assignedLessonType);
      setEditSubject(editingStudent.curriculumSubject || 'hifz');
      setEditQaidaLesson(editingStudent.qaidaLessonNumber || 1);
      setEditQaidaCurriculum(editingStudent.qaidaCurriculum || 'noorani');
      setEditPhone(editingStudent.guardianPhone);
    }
  }, [editingStudent, isAddingStudent]);

  const editSurahInfo = useMemo(() => getDemoSurah(editSurahId), [editSurahId]);
  const editPreviewVerses = useMemo(
    () =>
      getVersesRangeFromMap(
        editSurahId,
        editFromAyah,
        Math.min(editToAyah, editFromAyah + 2),
        fullQuranMap
      ),
    [editSurahId, editFromAyah, editToAyah, fullQuranMap]
  );

  const latestSubByStudent = useMemo(() => {
    const map = new Map<string, HifzSubmission>();
    for (const sub of submissions) {
      if (!map.has(sub.studentId)) map.set(sub.studentId, sub);
    }
    return map;
  }, [submissions]);

  const missingStudents = useMemo(
    () =>
      students.filter((s) => {
        if (activeUstadId !== 'all' && s.ustadId !== activeUstadId) return false;
        return !latestSubByStudent.has(s.id);
      }),
    [students, latestSubByStudent, activeUstadId]
  );

  const filteredSubmissions = useMemo(
    () =>
      submissions.filter((sub) => {
        const stu = students.find((s) => s.id === sub.studentId);
        if (activeUstadId !== 'all' && stu?.ustadId !== activeUstadId) return false;
        if (filterMode !== 'all' && filterMode !== 'missing' && sub.status !== filterMode)
          return false;
        return true;
      }),
    [submissions, students, activeUstadId, filterMode]
  );

  const rosterStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (activeUstadId !== 'all' && s.ustadId !== activeUstadId) return false;
      if (q) {
        const nameHit = s.nameBn.toLowerCase().includes(q);
        const rollHit = String(s.roll).includes(q) || toBnDigits(s.roll).includes(q);
        if (!nameHit && !rollHit) return false;
      }
      return true;
    });
  }, [students, activeUstadId, searchTerm]);

  const activeSub = useMemo(
    () =>
      filteredSubmissions.find((s) => s.id === selectedSubmissionId) ??
      submissions.find((s) => s.id === selectedSubmissionId) ??
      filteredSubmissions[0] ??
      submissions[0] ??
      null,
    [filteredSubmissions, submissions, selectedSubmissionId]
  );

  const activeSubCurriculumLabel = (activeSub?.curriculumSubject === 'qaida' ? 'কায়দা' : activeSub?.curriculumSubject === 'quran' ? 'কুরআন তিলাওয়াত' : 'হিফজ');

  const activeSubStudent = useMemo(
    () => (activeSub ? (students.find((s) => s.id === activeSub.studentId) ?? null) : null),
    [activeSub, students]
  );

  const activeSubUstad = useMemo(
    () =>
      activeSubStudent
        ? (ustadDirectory.find((u) => u.id === activeSubStudent.ustadId) ?? null)
        : null,
    [activeSubStudent, ustadDirectory]
  );

  const activeSubVerses = useMemo(
    () =>
      activeSub && activeSub.curriculumSubject !== 'qaida'
        ? getVersesRangeFromMap(activeSub.surahId, activeSub.fromAyah, activeSub.toAyah, fullQuranMap)
        : [],
    [activeSub, fullQuranMap]
  );

  const [reviewScore, setReviewScore] = useState(9);
  const [reviewDecision, setReviewDecision] = useState<'reviewed' | 'retry'>('reviewed');
  const [wordMarks, setWordMarks] = useState<Record<string, WordMarkKind>>({});
  const [ustadNote, setUstadNote] = useState('');
  const [nextSurahId, setNextSurahId] = useState(67);
  const [nextFromAyah, setNextFromAyah] = useState(6);
  const [nextToAyah, setNextToAyah] = useState(15);
  const [nextSabaqText, setNextSabaqText] = useState('');
  const [reviewSaved, setReviewSaved] = useState(false);
  const [showEmergencyLivePanel, setShowEmergencyLivePanel] = useState(false);
  const [copiedWaLink, setCopiedWaLink] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const listenedSubmissionIdRef = useRef('');

  useEffect(() => {
    if (!activeSub) return;
    setReviewScore(activeSub.score ?? 9);
    setReviewDecision(activeSub.status === 'retry' ? 'retry' : 'reviewed');
    setWordMarks(activeSub.wordMarks ?? {});
    setUstadNote(activeSub.ustadNote || '');

    const curSurah = getDemoSurah(activeSub.surahId);
    let nSurah = activeSub.surahId;
    let nFrom = activeSub.toAyah + 1;
    if (nFrom > curSurah.ayahCount) {
      nSurah = activeSub.surahId < 114 ? activeSub.surahId + 1 : 1;
      nFrom = 1;
    }
    const nextInfo = getDemoSurah(nSurah);
    const nTo = Math.min(nextInfo.ayahCount, nFrom + 9);
    setNextSurahId(nSurah);
    setNextFromAyah(nFrom);
    setNextToAyah(nTo);
    setNextSabaqText(formatSurahRangeBn(nSurah, nFrom, nTo));
    setReviewSaved(false);
    setShowEmergencyLivePanel(false);
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [activeSub?.id]);

  const handleToggleWordMark = (key: string) => {
    setReviewSaved(false);
    setWordMarks((prev) => {
      const cur = prev[key];
      const next = { ...prev };
      if (!cur) next[key] = 'major';
      else if (cur === 'major') next[key] = 'tajweed';
      else delete next[key];
      return next;
    });
  };

  const wordMarkCounts = useMemo(() => {
    let major = 0;
    let tajweed = 0;
    Object.values(wordMarks).forEach((m) => {
      if (m === 'major') major += 1;
      else if (m === 'tajweed') tajweed += 1;
    });
    return { major, tajweed };
  }, [wordMarks]);

  const nextSurahInfo = useMemo(() => getDemoSurah(nextSurahId), [nextSurahId]);

  const handleSaveReviewSubmit = () => {
    if (!activeSub) return;
    const f = Math.max(1, Math.min(nextSurahInfo.ayahCount, nextFromAyah));
    const t = Math.max(f, Math.min(nextSurahInfo.ayahCount, nextToAyah));
    onSaveReview(activeSub.id, {
      score: reviewScore,
      status: reviewDecision,
      wordMarks,
      ustadNote: ustadNote.trim() || PRESET_USTAD_NOTES[0],
      nextSabaqBn:
        reviewDecision === 'reviewed'
          ? nextSabaqText.trim() || formatSurahRangeBn(nextSurahId, f, t)
          : `${formatSurahRangeBn(activeSub.surahId, activeSub.fromAyah, activeSub.toAyah)} (পুনরায় পড়বেন)`,
      nextRange:
        reviewDecision === 'reviewed'
          ? { surahId: nextSurahId, fromAyah: f, toAyah: t }
          : undefined,
    });
    setReviewSaved(true);
  };

  const pendingCount = useMemo(
    () =>
      submissions.filter((sub) => {
        if (sub.status !== 'pending' || sub.listenedAt) return false;
        if (activeUstadId === 'all') return true;
        return students.find((s) => s.id === sub.studentId)?.ustadId === activeUstadId;
      }).length,
    [submissions, students, activeUstadId]
  );

  const cycleSpeed = () => {
    const speeds = [1, 1.25, 0.8];
    const next = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length];
    setPlaybackSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  const handleSaveStudentForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setAssignErrorMsg(null);
    setAssignSavedMsg(null);
    const f = Math.max(1, Math.min(editSurahInfo.ayahCount, editFromAyah));
    const t = Math.max(f, Math.min(editSurahInfo.ayahCount, editToAyah));
    const sabaki = getDefaultSabakiRange(editSurahId, f);
    const amukhta = getDefaultAmukhtaRange(editSurahId, f, sabaki.surahId);

    if (isAddingStudent) {
      const createdId = onAddStudent({
        roll: Math.max(1, editRoll),
        nameBn: editName.trim(),
        ustadId: editUstadId,
        paraBn: editPara.trim() || getJuzLabelBn(editSurahId, f),
        assignedSurahId: editSurahId,
        assignedFromAyah: f,
        assignedToAyah: t,
        assignedLessonType: editLessonType,
        curriculumSubject: editSubject,
        qaidaLessonNumber: editQaidaLesson,
        sabakiSurahId: sabaki.surahId,
        sabakiFromAyah: sabaki.fromAyah,
        sabakiToAyah: sabaki.toAyah,
        amukhtaSurahId: amukhta.surahId,
        amukhtaFromAyah: amukhta.fromAyah,
        amukhtaToAyah: amukhta.toAyah,
        guardianPhone: editPhone.trim() || '+8801700000000',
      });
      setIsAddingStudent(false);
      setSelectedStudentId(createdId);
      setAssignSavedMsg(
        `নতুন ছাত্র যুক্ত হয়েছে: ${editName.trim()} (${formatSurahRangeBn(editSurahId, f, t)})`
      );
    } else if (editingStudent) {
      try {
        await onUpdateStudent(editingStudent.id, {
          nameBn: editName.trim(),
        roll: Math.max(1, editRoll),
        paraBn: editPara.trim() || getJuzLabelBn(editSurahId, f),
        ustadId: editUstadId,
        assignedSurahId: editSurahId,
        assignedFromAyah: f,
        assignedToAyah: t,
        assignedLessonType: editLessonType,
        curriculumSubject: editSubject,
        qaidaLessonNumber: editSubject === 'qaida' ? editQaidaLesson : undefined,
        qaidaCurriculum: editSubject === 'qaida' ? editQaidaCurriculum : undefined,
        sabakiSurahId: sabaki.surahId,
        sabakiFromAyah: sabaki.fromAyah,
        sabakiToAyah: sabaki.toAyah,
        amukhtaSurahId: amukhta.surahId,
        amukhtaFromAyah: amukhta.fromAyah,
        amukhtaToAyah: amukhta.toAyah,
          guardianPhone: editPhone.trim(),
        });
      } catch (error) {
        setAssignErrorMsg(error instanceof Error ? error.message : tx('পাঠ বরাদ্দ করা যায়নি।','Could not assign the lesson.'));
        return;
      }
      setAssignSavedMsg(
        editSubject === 'qaida'
          ? `সেভ হয়েছে: ${editName.trim()} — ${editQaidaCurriculum === 'nadia' ? 'নাদিয়া কায়দা' : editQaidaCurriculum === 'adult20' ? 'বয়স্কদের ২০ দিনের নাজেরা' : 'নূরানী কায়দা'}, পাঠ ${toBnDigits(editQaidaLesson)}`
          : `সেভ হয়েছে: ${editName.trim()} — ${formatSurahRangeBn(editSurahId, f, t)} (${editLessonType})`
      );
    }
  };

  const noticeCountsByUstad = useMemo(() => {
    const counts: Record<string, number> = {};
    ustadDirectory.forEach((u) => {
      counts[u.id] = 0;
    });
    notifications.forEach((n) => {
      if (n.targetType !== 'ustad') return;
      if (n.targetId === 'all') {
        ustadDirectory.forEach((u) => {
          counts[u.id] = (counts[u.id] ?? 0) + 1;
        });
      } else if (counts[n.targetId] !== undefined) {
        counts[n.targetId] += 1;
      }
    });
    return counts;
  }, [notifications, ustadDirectory]);

  const otherUstadsWithNotices = useMemo(
    () => ustadDirectory.filter((u) => u.id !== activeUstadId && (noticeCountsByUstad[u.id] ?? 0) > 0),
    [noticeCountsByUstad, activeUstadId, ustadDirectory]
  );

  const visibleNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.targetType !== 'ustad') return false;
        return activeUstadId === 'all' || n.targetId === 'all' || n.targetId === activeUstadId;
      }),
    [notifications, activeUstadId]
  );

  const currentUstadObj =
    ustadDirectory.find((u) => u.id === (activeUstadId === 'all' ? (ustadDirectory[0]?.id ?? defaultUstad.id) : activeUstadId)) ??
    defaultUstad;
  const currentUstadName = currentUstadObj.nameBn;
  const batchStudents = useMemo(
    () => students.filter((s) => s.ustadId === currentUstadObj.id),
    [students, currentUstadObj.id]
  );

  const currentRoom: HifzLiveRoom = liveRooms[currentUstadObj.id] ?? {
    ustadId: currentUstadObj.id,
    isLive: true,
    startedAtLabel: 'সকাল ০৬:০৫ থেকে চলছে',
    activeReciterStudentId: batchStudents[0]?.id ?? null,
    micStates: {},
  };

  return (
    <div className="space-y-5">
      {/* Principal Notifications */}
      {visibleNotifications.length > 0 && (
        <div className="space-y-2">
          {visibleNotifications.map((n) => {
            const targetLabel =
              n.targetId === 'all'
                ? 'সকল ওস্তাদ'
                : (ustadDirectory.find((u) => u.id === n.targetId)?.nameBn ?? 'নির্দিষ্ট ওস্তাদ');
            return (
              <div
                key={n.id}
                className="px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-950 dark:text-emerald-100 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">প্রিন্সিপালের নির্দেশনা</span>{' '}
                    <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                      ({targetLabel})
                    </span>
                    : {n.messageBn}{' '}
                    <span className="text-[11px] opacity-75">· {n.createdAtLabel}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismissNotification(n.id)}
                  aria-label={tx('নোটিশ বন্ধ করুন','Dismiss notice')}
                  className="p-1 text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {activeUstadId !== 'all' && otherUstadsWithNotices.length > 0 && (
        <div className="px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100">
          <span className="font-medium inline-flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
            <span>অন্য ওস্তাদের জন্য প্রিন্সিপালের তাগাদা এসেছে:</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {otherUstadsWithNotices.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => onChangeActiveUstadId(u.id)}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
              >
                {u.nameBn} ({toBnDigits(noticeCountsByUstad[u.id])})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Header Control Bar */}
      <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            ওস্তাদের মূল্যায়ন, লাইভ ব্যাচ ও সবক নির্ধারণ
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {activeUstadId === 'all'
              ? 'সাধারণ তালিকা (সব ওস্তাদের পড়া) · প্রাইভেট নির্দেশনা দেখতে নির্দিষ্ট ওস্তাদ নির্বাচন করুন'
              : `দায়িত্বে: ${currentUstadName} (${currentUstadObj.batchNameBn}) · শোনার বাকি: ${toBnDigits(
                  pendingCount
                )}টি · জমা দেয়নি: ${toBnDigits(missingStudents.length)} জন`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLiveRoom(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>
              {currentRoom.isLive
                ? `লাইভ অডিও রুম (${currentUstadObj.batchNameBn})`
                : 'লাইভ অডিও রুম চালু'}
            </span>
          </button>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('review')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'review'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5 shrink-0" />
              <span>পড়া শোনা ও তাগাদা</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('assign')}
              className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'assign'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5 shrink-0" />
              <span>{tx('পাঠ বরাদ্দ ও শিক্ষার্থী','Assign lessons and students')}</span>
            </button>
          </div>

          <select
            aria-label={tx('বর্তমান ওস্তাদ নির্বাচন','Select current Ustad')}
            value={activeUstadId}
            onChange={(e) => onChangeActiveUstadId(e.target.value)}
            className="min-h-[40px] max-w-[230px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#091511] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {ustadDirectory.map((u) => {
              const cnt = noticeCountsByUstad[u.id] ?? 0;
              return (
                <option key={u.id} value={u.id}>
                  {u.nameBn}
                  {cnt > 0 ? ` (${toBnDigits(cnt)} তাগাদা)` : ''}
                </option>
              );
            })}
            <option value="all">সকল ওস্তাদের পড়া (সাধারণ ভিউ)</option>
          </select>
        </div>
      </div>

      {/* Assign Student Tab OR Review Submissions Tab */}
      {subTab === 'assign' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-5 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-emerald-950/60 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  {tx('শিক্ষার্থীর তালিকা','Student list')} ({toBnDigits(rosterStudents.length)})
                </span>
                {canAddStudent && <button
                  type="button"
                  onClick={() => {
                    setIsAddingStudent(true);
                    setAssignSavedMsg(null);
                    setEditName('');
                    setEditRoll(students.reduce((acc, s) => Math.max(acc, s.roll), 0) + 1);
                    setEditUstadId(activeUstadId === 'all' ? (ustadDirectory[0]?.id ?? DEMO_USTADS[0].id) : activeUstadId);
                    setEditSurahId(67);
                    setEditFromAyah(1);
                    setEditToAyah(5);
                    setEditPara(getJuzLabelBn(67, 1));
                    setEditLessonType('নতুন সবক');
                    setEditPhone('+88017');
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{tx('নতুন শিক্ষার্থী','New student')}</span>
                </button>}
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={tx("নাম বা রোল দিয়ে খুঁজুন...","Search by name or roll...")}
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-950/60">
              {rosterStudents.map((stu) => {
                const active = !isAddingStudent && editingStudent?.id === stu.id;
                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => {
                      setIsAddingStudent(false);
                      setSelectedStudentId(stu.id);
                      setAssignSavedMsg(null);
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-emerald-950/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {toBnDigits(String(stu.roll).padStart(2, '0'))}. {stu.nameBn}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{stu.paraBn}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                      {formatSurahRangeBn(stu.assignedSurahId, stu.assignedFromAyah, stu.assignedToAyah)}{' '}
                      · {stu.assignedLessonType}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-7 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5">
            <form onSubmit={handleSaveStudentForm} className="space-y-4">
              <div className="pb-3 border-b border-slate-100 dark:border-emerald-950/60 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isAddingStudent
                      ? tx('নতুন শিক্ষার্থী যোগ করুন','Add student')
                      : `${tx('শিক্ষার্থী সম্পাদনা: ','Edit student: ')}${editName || editingStudent?.nameBn || ''}`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ১ থেকে ১১৪ নং যেকোনো সূরা ও নির্দিষ্ট আয়াত সংখ্যা সেট করে দিন
                  </p>
                </div>
              </div>
              {!canEditStudentProfile && !isAddingStudent && (
                <p className="rounded-lg bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  {tx('নাম, রোল, অভিভাবকের যোগাযোগ ও ওস্তাদ পরিবর্তন Principal-এর মাধ্যমে করতে হবে। এখানে শিক্ষার্থীর বর্তমান পাঠ্যক্রম (কায়দা/কুরআন/হিফজ) ও পাঠ নির্ধারণ করে সেভ করুন।','Name, roll, guardian contact and Ustad assignment must be changed by the Principal. Only lesson ranges can be changed here.')}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    ছাত্রের নাম
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    disabled={!canEditStudentProfile && !isAddingStudent}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder={tx("শিক্ষার্থীর পূর্ণ নাম","Full student name")}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      রোল নম্বর
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={editRoll}
                      disabled={!canEditStudentProfile && !isAddingStudent}
                      onChange={(e) => setEditRoll(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      {tx('পারা / গ্রুপ','Juz / Group')}
                    </label>
                    <input
                      type="text"
                      value={editPara}
                      disabled={!canEditStudentProfile && !isAddingStudent}
                      onChange={(e) => setEditPara(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    দায়িত্বপ্রাপ্ত ওস্তাদ
                  </label>
                  <select
                    value={editUstadId}
                    disabled={!canEditStudentProfile && !isAddingStudent}
                    onChange={(e) => setEditUstadId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white"
                  >
                    {ustadDirectory.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nameBn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    অভিভাবকের মোবাইল (WhatsApp)
                  </label>
                  <input
                    type="text"
                    value={editPhone}
                    disabled={!canEditStudentProfile && !isAddingStudent}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-emerald-950/60 space-y-3">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">পাঠ্যক্রম ও পাঠ নির্ধারণ</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">বিষয়
                    <select value={editSubject} onChange={e => setEditSubject(e.target.value as 'qaida' | 'quran' | 'hifz')} className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-sm text-slate-900 dark:text-white">
                      <option value="qaida">কায়দা</option><option value="quran">কুরআন তিলাওয়াত</option><option value="hifz">হিফজ</option>
                    </select>
                  </label>
                  {editSubject === 'qaida' && <>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">কায়দার পাঠ্যক্রম
                      <select value={editQaidaCurriculum} onChange={e => setEditQaidaCurriculum(e.target.value as 'nadia' | 'noorani' | 'adult20')} className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-sm text-slate-900 dark:text-white">
                        <option value="nadia">নাদিয়া কায়দা</option><option value="noorani">নূরানী কায়দা</option><option value="adult20">বয়স্কদের ২০ দিনের নাজেরা</option>
                      </select>
                    </label>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">কায়দার পাঠ নম্বর
                      <input type="number" min={1} max={1000} value={editQaidaLesson} onChange={e => setEditQaidaLesson(Math.max(1, Number(e.target.value) || 1))} className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-sm text-slate-900 dark:text-white"/>
                    </label>
                  </>}
                </div>
                {editSubject !== 'qaida' && <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{editSubject === 'hifz' ? 'হিফজের' : 'কুরআন তিলাওয়াতের'} সূরা ও আয়াত নির্ধারণ (১১৪ সূরা)</div>}


                {editSubject !== 'qaida' && (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      সূরা নির্বাচন (১–১১৪)
                    </label>
                    <select
                      value={editSurahId}
                      onChange={(e) => {
                        const sId = Number(e.target.value);
                        const info = getDemoSurah(sId);
                        setEditSurahId(sId);
                        setEditFromAyah(1);
                        setEditToAyah(Math.min(5, info.ayahCount));
                        setEditPara(getJuzLabelBn(sId, 1));
                      }}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white cursor-pointer"
                    >
                      {DEMO_SURAHS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {toBnDigits(s.id)}. {s.nameBn} ({toBnDigits(s.ayahCount)} আয়াত)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      আয়াত থেকে
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={editSurahInfo.ayahCount}
                      value={editFromAyah}
                      onChange={(e) => {
                        const f = Math.max(
                          1,
                          Math.min(editSurahInfo.ayahCount, Number(e.target.value) || 1)
                        );
                        setEditFromAyah(f);
                        if (editToAyah < f) setEditToAyah(f);
                        setEditPara(getJuzLabelBn(editSurahId, f));
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      আয়াত পর্যন্ত
                    </label>
                    <input
                      type="number"
                      min={editFromAyah}
                      max={editSurahInfo.ayahCount}
                      value={editToAyah}
                      onChange={(e) =>
                        setEditToAyah(
                          Math.max(
                            editFromAyah,
                            Math.min(
                              editSurahInfo.ayahCount,
                              Number(e.target.value) || editFromAyah
                            )
                          )
                        )
                      }
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      পড়ার ধরন
                    </label>
                    <select
                      value={editLessonType}
                      onChange={(e) => setEditLessonType(e.target.value as HifzLessonType)}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-900 dark:text-white cursor-pointer"
                    >
                      <option value="নতুন সবক">নতুন সবক</option>
                      <option value="সবকী">সবকী</option>
                      <option value="আমুখতা">আমুখতা</option>
                    </select>
                  </div>
                </div>
                )}

                {editSubject !== 'qaida' && editPreviewVerses.length > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 text-xs space-y-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      প্রিভিউ ({formatSurahRangeBn(editSurahId, editFromAyah, editToAyah)}):
                    </div>
                    <p
                      dir="rtl"
                      className="text-right text-xl leading-[2] text-slate-900 dark:text-slate-100"
                      style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                    >
                      {editPreviewVerses[0].arabic}
                    </p>
                    <div className="pt-2 border-t border-slate-200/70 dark:border-emerald-950/60 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                      {(() => {
                        const sab = getDefaultSabakiRange(editSurahId, editFromAyah);
                        const amu = getDefaultAmukhtaRange(editSurahId, editFromAyah, sab.surahId);
                        return `স্বয়ংক্রিয় সবকী: ${formatSurahRangeBn(
                          sab.surahId,
                          sab.fromAyah,
                          sab.toAyah
                        )} · আমুখতা: ${formatSurahRangeBn(amu.surahId, amu.fromAyah, amu.toAyah)}`;
                      })()}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                {assignErrorMsg ? (
                  <span role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300">{assignErrorMsg}</span>
                ) : assignSavedMsg ? (
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {assignSavedMsg}
                  </span>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    সেভ করলেই ছাত্রের স্ক্রিনে এই পড়া আপডেট হয়ে যাবে
                  </span>
                )}

                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isAddingStudent ? 'নতুন ছাত্র সেভ করুন' : 'পরিবর্তন সেভ করুন'}</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Submissions Queue Sidebar */}
          <aside className="lg:col-span-4 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-emerald-950/60 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100">
                <span>
                  {filterMode === 'missing'
                    ? `জমা দেয়নি (${toBnDigits(missingStudents.length)} জন)`
                    : `জমাকৃত পড়ার তালিকা (${toBnDigits(filteredSubmissions.length)})`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
                {(
                  [
                    { id: 'all', label: 'সব' },
                    { id: 'pending', label: 'শোনার বাকি' },
                    { id: 'reviewed', label: 'মূল্যায়িত' },
                    { id: 'retry', label: 'পুনরায়' },
                    { id: 'missing', label: `জমা দেয়নি (${toBnDigits(missingStudents.length)})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      filterMode === tab.id
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filterMode === 'missing' ? (
              <div className="max-h-[620px] overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-950/60">
                {missingStudents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    মাশাআল্লাহ! এই ওস্তাদের সব ছাত্র পড়া জমা দিয়েছে।
                  </div>
                ) : (
                  missingStudents.map((stu) => {
                    const reminded = !!remindedStudents[stu.id];
                    return (
                      <div key={stu.id} className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {toBnDigits(String(stu.roll).padStart(2, '0'))}. {stu.nameBn}
                          </span>
                          <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                            জমা দেয়নি
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          নির্ধারিত:{' '}
                          {formatSurahRangeBn(
                            stu.assignedSurahId,
                            stu.assignedFromAyah,
                            stu.assignedToAyah
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onSendNotification({
                                  targetType: 'student',
                                  targetId: stu.id,
                                  senderRole: 'ustad',
                                  senderNameBn: currentUstadName,
                                  messageBn: `আজকের নির্ধারিত সবক (${formatSurahRangeBn(
                                    stu.assignedSurahId,
                                    stu.assignedFromAyah,
                                    stu.assignedToAyah
                                  )}) এখনো জমা হয়নি। দ্রুত রেকর্ড করে পাঠিয়ে দিন।`,
                                });
                                setRemindedStudents((prev) => ({ ...prev, [stu.id]: true }));
                                setReminderErrors((prev) => ({ ...prev, [stu.id]: '' }));
                              } catch (error) {
                                setReminderErrors((prev) => ({
                                  ...prev,
                                  [stu.id]: error instanceof Error ? error.message : tx('তাগাদা পাঠানো যায়নি','Could not send the reminder'),
                                }));
                              }
                            }}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {reminded ? 'তাগাদা পাঠানো হয়েছে ✓' : 'অ্যাপে তাগাদা পাঠান'}
                            </span>
                          </button>
                          {reminderErrors[stu.id] && <p className="w-full text-xs text-red-600">{reminderErrors[stu.id]}</p>}
                          <a
                            href={`https://wa.me/${stu.guardianPhone.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/70 text-xs text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                          >
                            <PhoneCall className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="max-h-[620px] overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-950/60">
                {filteredSubmissions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    এই ফিল্টারে কোনো পড়া পাওয়া যায়নি।
                  </div>
                ) : (
                  filteredSubmissions.map((sub) => {
                    const stu = students.find((s) => s.id === sub.studentId);
                    const isSelected = activeSub?.id === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onSelectSubmissionId(sub.id)}
                        className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/90 dark:bg-emerald-950/50'
                            : 'hover:bg-slate-50 dark:hover:bg-emerald-950/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {stu
                              ? `${toBnDigits(String(stu.roll).padStart(2, '0'))}. ${stu.nameBn}`
                              : sub.studentId}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0">
                            {sub.status === 'pending' && sub.listenedAt ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
                                <span className="text-sky-700 dark:text-sky-300">শোনা হয়েছে · মূল্যায়ন বাকি</span>
                              </>
                            ) : sub.status === 'pending' ? (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-600" />
                                <span className="text-amber-700 dark:text-amber-300">শোনার বাকি</span>
                              </>
                            ) : sub.status === 'retry' ? (
                              <>
                                <TriangleAlert className="w-3.5 h-3.5 text-red-600" />
                                <span className="text-red-700 dark:text-red-300">পুনরায়</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                                  {toBnDigits(sub.score ?? 0)}/১০
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 truncate">
                          {formatSurahRangeBn(sub.surahId, sub.fromAyah, sub.toAyah)}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {sub.submittedAtLabel} · {sub.lessonType} · উঁকি: {toBnDigits(sub.peekCount)}{' '}
                          · {toBnDigits(sub.fileSizeKb)} KB
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </aside>

          {/* Right Grading Area */}
          <section className="lg:col-span-8 bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-5">
            {!activeSub || !activeSubStudent ? (
              <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                মূল্যায়নের জন্য বাম পাশ থেকে একজন ছাত্রের পড়া নির্বাচন করুন।
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-emerald-950/60">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      {activeSubStudent.nameBn} (রোল {toBnDigits(activeSubStudent.roll)})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {activeSub.curriculumSubject === 'qaida' ? `কায়দা পাঠ ${toBnDigits(activeSub.qaidaLessonNumber || 1)}` : formatSurahRangeBn(activeSub.surahId, activeSub.fromAyah, activeSub.toAyah)}{' '}
                      · {activeSubCurriculumLabel} · {activeSub.lessonType} · ওস্তাদ: {activeSubUstad?.nameBn} · উঁকি:{' '}
                      {toBnDigits(activeSub.peekCount)} বার
                      {typeof activeSub.hidePercentUsed === 'number'
                        ? ` · মোড: ${toBnDigits(activeSub.hidePercentUsed)}% অফ`
                        : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEmergencyLivePanel((prev) => !prev)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-emerald-950/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <PhoneCall className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span>জরুরি লাইভ শুনানি</span>
                    </button>
                  </div>
                </div>

                {showEmergencyLivePanel && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200 dark:border-emerald-900/70 space-y-2.5">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      লাইভ অডিও শুনানি (অ্যাপ-ইনসাইড রুম, Jitsi ফ্রি অডিও, Google Meet ও WhatsApp)
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      সরাসরি তাদাব্বুর অ্যাপের নিজস্ব অডিও রুমে শুনুন, অথবা দুই ডিভাইসে কথা বলার জন্য ফ্রি Jitsi অডিও (লগইন ও টাইম লিমিট ছাড়া), Google Meet বা WhatsApp ব্যবহার করুন:
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowLiveRoom(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>অ্যাপের অডিও রুমে শুনুন</span>
                      </button>
                      <a
                        href={buildLiveAudioRoomUrl(
                          storageConfig.academyCode,
                          currentUstadObj.id,
                          storageConfig.customVpsJitsiDomain
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/50 text-xs font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>Jitsi ফ্রি অডিও</span>
                      </a>
                      <a
                        href="https://meet.google.com/new"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>Google Meet</span>
                      </a>
                      <a
                        href={`https://wa.me/${activeSubStudent.guardianPhone.replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>WhatsApp ১-টু-১ ({activeSubStudent.guardianPhone})</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedWaLink(true);
                          navigator.clipboard?.writeText(currentUstadObj.whatsappGroupUrl).catch(() => {});
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>
                          {copiedWaLink ? 'গ্রুপ কল লিংক কপি হয়েছে ✓' : 'ব্যাচ WhatsApp লিংক কপি'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Audio Player */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <audio
                    ref={audioRef}
                    src={activeSub.audioUrl}
                    onEnded={() => {
                      setIsPlaying(false);
                      const audio = audioRef.current;
                      if (!audio || !activeSub?.audioUrl || !onMarkListened || activeSub.listenedAt || listenedSubmissionIdRef.current === activeSub.id) return;
                      let playedSeconds = 0;
                      for (let index = 0; index < audio.played.length; index += 1) {
                        playedSeconds += audio.played.end(index) - audio.played.start(index);
                      }
                      // Do not count a user dragging the playhead straight to the end as listening.
                      if (audio.duration > 0 && playedSeconds / audio.duration >= 0.9) {
                        listenedSubmissionIdRef.current = activeSub.id;
                        void onMarkListened(activeSub.id);
                      }
                    }}
                    onPause={() => setIsPlaying(false)}
                    onPlay={() => setIsPlaying(true)}
                  />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const el = audioRef.current;
                        if (!el) return;
                        el.playbackRate = playbackSpeed;
                        if (isPlaying) el.pause();
                        else el.play().catch(() => {});
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{isPlaying ? 'বিরতি' : 'ছাত্রের পড়া শুনুন'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={cycleSpeed}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums cursor-pointer"
                    >
                      গতি {toBnDigits(playbackSpeed)}x
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <Headphones className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>দৈর্ঘ্য: {formatDurationBn(activeSub.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{toBnDigits(activeSub.fileSizeKb)} KB</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" />
                      উঁকি {toBnDigits(activeSub.peekCount)}
                    </span>
                  </div>
                </div>

                {activeSub?.curriculumSubject === 'qaida' ? (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/25 p-4 text-sm text-emerald-900 dark:text-emerald-100">
                    <strong>কায়দা পাঠের মূল্যায়ন</strong>
                    <p className="mt-1 text-xs">অডিও শুনে মাখরাজ, হরকত, উচ্চারণ ও সাবলীলতা যাচাই করুন। নিচে নম্বর ও সংশোধনী লিখে মূল্যায়ন সংরক্ষণ করুন।</p>
                  </div>
                 ) : (
                  <>
                    {/* Word Marking */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        শব্দে ট্যাপ করে ভুল বা তাজবীদ মার্ক করুন
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        ১ম ট্যাপ = লাল (শব্দ/হরকত ভুল) · ২য় ট্যাপ = হলুদ (গুন্নাহ/মদ সতর্কতা) · ৩য় ট্যাপ = স্বাভাবিক
                      </p>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      বড় ভুল:{' '}
                      <strong className="text-red-600 dark:text-red-400">
                        {toBnDigits(wordMarkCounts.major)}
                      </strong>{' '}
                      · তাজবীদ:{' '}
                      <strong className="text-amber-600 dark:text-amber-400">
                        {toBnDigits(wordMarkCounts.tajweed)}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-3 border border-slate-200 dark:border-emerald-950 rounded-xl p-4 bg-white dark:bg-[#091511]">
                    {activeSubVerses.map((v) => {
                      const words = v.arabic.trim().split(/\s+/);
                      return (
                        <div
                          key={v.verseNumber}
                          className="pb-3 border-b border-slate-100 dark:border-emerald-950/50 last:border-b-0 last:pb-0"
                        >
                          <div className="text-[11px] font-medium text-slate-400 mb-1.5 tabular-nums">
                            আয়াত {toBnDigits(activeSub.surahId)}:{toBnDigits(v.verseNumber)}
                          </div>
                          <div
                            dir="rtl"
                            className="flex flex-wrap items-center gap-x-2 gap-y-2 leading-[2.1]"
                            style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                          >
                            {words.map((word, wIdx) => {
                              const key = `${v.verseNumber}-${wIdx}`;
                              const mark = wordMarks[key];
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => handleToggleWordMark(key)}
                                  className={`px-2 py-0.5 rounded-lg text-2xl sm:text-[27px] transition-colors cursor-pointer ${
                                    mark === 'major'
                                      ? 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 ring-1 ring-red-400'
                                      : mark === 'tajweed'
                                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 ring-1 ring-amber-400'
                                        : 'text-slate-900 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                                  }`}
                                >
                                  {word}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                  </>
                )}
                {/* Score, Decision, Notes & Next Lesson */}
                <div className="pt-2 border-t border-slate-100 dark:border-emerald-950/60 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5 tabular-nums">
                        <span>নম্বর (০ থেকে ১০)</span>
                        <span className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                          {toBnDigits(reviewScore)} / ১০
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={10}
                        step={0.5}
                        value={reviewScore}
                        onChange={(e) => setReviewScore(Number(e.target.value))}
                        className="w-full accent-emerald-700 cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                        সবক সিদ্ধান্ত
                      </div>
                      <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
                        <button
                          type="button"
                          onClick={() => setReviewDecision('reviewed')}
                          className={`flex-1 min-h-[38px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            reviewDecision === 'reviewed'
                              ? 'bg-emerald-700 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          পাস · পরের সবক
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewDecision('retry')}
                          className={`flex-1 min-h-[38px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            reviewDecision === 'retry'
                              ? 'bg-amber-600 text-white shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          পুনরায় দিন
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        ছাত্রের জন্য ওস্তাদের মন্তব্য
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {PRESET_USTAD_NOTES.map((note, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setUstadNote(note)}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-emerald-900/70 text-[11px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                          >
                            প্রিসেট {toBnDigits(idx + 1)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={ustadNote}
                      onChange={(e) => setUstadNote(e.target.value)}
                      placeholder="যেমন: মাশাআল্লাহ ভালো হয়েছে, ৩ নম্বর আয়াতে গুন্নাহ স্পষ্ট করবেন..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>

                  {reviewDecision === 'reviewed' && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 space-y-2.5">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        আগামীকালের নতুন সবক নির্ধারণ (পাস করলে ছাত্রের সবক ও সবকী স্বয়ংক্রিয়ভাবে আপডেট হবে)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-6">
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                            সূরা (১–১১৪)
                          </label>
                          <select
                            value={nextSurahId}
                            onChange={(e) => {
                              const sId = Number(e.target.value);
                              const info = getDemoSurah(sId);
                              const to = Math.min(5, info.ayahCount);
                              setNextSurahId(sId);
                              setNextFromAyah(1);
                              setNextToAyah(to);
                              setNextSabaqText(formatSurahRangeBn(sId, 1, to));
                            }}
                            className="w-full min-h-[38px] px-3 py-1 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs text-slate-900 dark:text-white cursor-pointer"
                          >
                            {DEMO_SURAHS.map((s) => (
                              <option key={s.id} value={s.id}>
                                {toBnDigits(s.id)}. {s.nameBn}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                            আয়াত থেকে
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={nextSurahInfo.ayahCount}
                            value={nextFromAyah}
                            onChange={(e) => {
                              const f = Math.max(
                                1,
                                Math.min(nextSurahInfo.ayahCount, Number(e.target.value) || 1)
                              );
                              const t = Math.max(f, nextToAyah);
                              setNextFromAyah(f);
                              if (nextToAyah < f) setNextToAyah(f);
                              setNextSabaqText(formatSurahRangeBn(nextSurahId, f, t));
                            }}
                            className="w-full min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs text-slate-900 dark:text-white tabular-nums"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                            আয়াত পর্যন্ত
                          </label>
                          <input
                            type="number"
                            min={nextFromAyah}
                            max={nextSurahInfo.ayahCount}
                            value={nextToAyah}
                            onChange={(e) => {
                              const t = Math.max(
                                nextFromAyah,
                                Math.min(
                                  nextSurahInfo.ayahCount,
                                  Number(e.target.value) || nextFromAyah
                                )
                              );
                              setNextToAyah(t);
                              setNextSabaqText(formatSurahRangeBn(nextSurahId, nextFromAyah, t));
                            }}
                            className="w-full min-h-[38px] px-2.5 py-1 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] text-xs text-slate-900 dark:text-white tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                        আগামীকালের সবক (নোট)
                      </label>
                      <input
                        type="text"
                        value={nextSabaqText}
                        onChange={(e) => setNextSabaqText(e.target.value)}
                        className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveReviewSubmit}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>রিভিউ সেভ ও ছাত্রকে পাঠান</span>
                    </button>
                  </div>

                  {reviewSaved && (
                    <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                      {storageConfig.storageMode === 'server' || !storageConfig.gdriveConnected ? (
                        <Server className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <strong>মূল্যায়ন সংরক্ষিত হয়েছে!</strong> এটি ছাত্রের স্ক্রিনে এবং প্রিন্সিপালের রিপোর্টে (অডিও, লাল/হলুদ দাগ ও মন্তব্যসহ) সাথে সাথে আপডেট হয়েছে।
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {showLiveRoom && (
        <VartexAudioRoomModal
          role="ustad"
          ustad={currentUstadObj}
          allUstads={ustadDirectory}
          allRooms={liveRooms}
          room={currentRoom}
          batchStudents={batchStudents}
          storageConfig={storageConfig}
          fullQuranMap={fullQuranMap}
          onClose={() => setShowLiveRoom(false)}
          onToggleRoomLive={onToggleRoomLive}
          onMuteAllStudents={onMuteAllStudents}
          onSetStudentMicState={onSetStudentMicState}
          onCompleteLivePass={onCompleteLivePass}
          getRoomUrl={getRoomUrl}
        />
      )}
    </div>
  );
};
