import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookMarked,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  Eye,
  Pause,
  Play,
  Radio,
  Search,
  Send,
  Server,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  DEMO_USTADS,
  formatDurationBn,
  formatSurahRangeBn,
  getVersesRangeFromMap,
  HifzLiveRoom,
  HifzStorageConfig,
  HifzStudent,
  HifzUstad,
  HifzSubmission,
  MicStateKind,
  QuranVerseEntry,
  toBnDigits,
} from '../../data/hifzDemoData';
import { VartexAudioRoomModal } from './VartexAudioRoomModal';
import { makeTx } from '../../config/localize';

interface HifzPrincipalViewProps {
  lang?: 'bn' | 'en';
  ustads?: HifzUstad[];
  allowDemoFallback?: boolean;
  showStorageControls?: boolean;
  enableObserverRooms?: boolean;
  students: HifzStudent[];
  submissions: HifzSubmission[];
  storageConfig: HifzStorageConfig;
  storageSummary?: { active_files?: number; active_mb?: number; retention_hours?: number; drive_connected?: boolean; drive_email?: string | null } | null;
  liveRooms: Record<string, HifzLiveRoom>;
  fullQuranMap?: Record<string, QuranVerseEntry> | null;
  onUpdateStorageConfig: (patch: Partial<HifzStorageConfig>) => void;
  onOpenSubmissionInUstad: (subId: string) => void | Promise<void>;
  onAssignQaidaStudent: (studentId: string, ustadId: string, lessonNumber: number, curriculum: 'nadia' | 'noorani' | 'adult20') => void | Promise<void>;
  openSubmissionActionLabel?: string;
  onSendNotification: (payload: {
    targetType: 'student' | 'ustad';
    targetId: string;
    senderRole: 'ustad' | 'principal';
    senderNameBn: string;
    messageBn: string;
    cascadeScope?: 'cascade' | 'ustad-only';
  }) => void | Promise<void>;
  getRoomUrl?: (ustadId: string) => Promise<string>;
  onSetStudentMicState: (
    ustadId: string,
    studentId: string,
    state: MicStateKind,
    makeActiveReciter?: boolean
  ) => void;
}

export const HifzPrincipalView: React.FC<HifzPrincipalViewProps> = ({
  lang = 'bn',
  ustads,
  allowDemoFallback = true,
  showStorageControls = true,
  enableObserverRooms = true,
  students,
  submissions,
  storageConfig,
  storageSummary,
  liveRooms,
  fullQuranMap,
  onUpdateStorageConfig,
  onOpenSubmissionInUstad,
  onAssignQaidaStudent,
  openSubmissionActionLabel = 'ওস্তাদের প্যানেলে খুলুন',
  onSendNotification,
  onSetStudentMicState,
  getRoomUrl,
}) => {
  const tx = makeTx(lang === 'bn' ? 'bn' : 'en');
  const ustadDirectory = ustads?.length ? ustads : allowDemoFallback ? DEMO_USTADS : [];
  const defaultUstad: HifzUstad = ustadDirectory[0] ?? (allowDemoFallback ? DEMO_USTADS[0] : { id: '', nameBn: tx('ওস্তাদ নির্ধারিত হয়নি','Ustad not assigned'), specialtyBn: '', phone: '', batchNameBn: '', batchScheduleBn: '', whatsappGroupUrl: '' });
  const [searchText, setSearchText] = useState('');
  const [ustadFilter, setUstadFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'reviewed' | 'pending' | 'retry' | 'missing'>('all');
  const [connectingGdrive, setConnectingGdrive] = useState(false);
  const [observerBatchId, setObserverBatchId] = useState<string | null>(null);
  const [inspectedSubId, setInspectedSubId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [remindedStudents, setRemindedStudents] = useState<Record<string, boolean>>({});
  const [tableNotice, setTableNotice] = useState<string | null>(null);

  const [notifMode, setNotifMode] = useState<'ustad' | 'student'>('ustad');
  const [notifUstadTarget, setNotifUstadTarget] = useState<string>('all');
  const [notifStudentTarget, setNotifStudentTarget] = useState<string>('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifStatus, setNotifStatus] = useState<string | null>(null);
  const [reviewRequestStatus, setReviewRequestStatus] = useState('');
  const [qaidaStudentId, setQaidaStudentId] = useState(students[0]?.id ?? '');
  const [qaidaUstadId, setQaidaUstadId] = useState(ustadDirectory[0]?.id ?? '');
  const [qaidaCurriculum, setQaidaCurriculum] = useState<'nadia' | 'noorani' | 'adult20'>('noorani');
  const [qaidaLessonNumber, setQaidaLessonNumber] = useState(1);
  const [qaidaAssignStatus, setQaidaAssignStatus] = useState('');
  useEffect(() => {
    if (!qaidaStudentId && students.length) setQaidaStudentId(students[0].id);
    if (!qaidaUstadId && ustadDirectory.length) setQaidaUstadId(ustadDirectory[0].id);
  }, [students, ustadDirectory, qaidaStudentId, qaidaUstadId]);

  const latestByStudent = useMemo(() => {
    const map = new Map<string, HifzSubmission>();
    for (const sub of submissions) {
      if (!map.has(sub.studentId)) {
        map.set(sub.studentId, sub);
      }
    }
    return map;
  }, [submissions]);

  const stats = useMemo(() => {
    let submittedCount = 0;
    let reviewedCount = 0;
    let pendingCount = 0;
    let retryCount = 0;
    let totalKb = 0;

    for (const stu of students) {
      const sub = latestByStudent.get(stu.id);
      if (sub) {
        submittedCount += 1;
        totalKb += sub.fileSizeKb;
        if (sub.status === 'reviewed') reviewedCount += 1;
        else if (sub.status === 'pending') pendingCount += 1;
        else if (sub.status === 'retry') retryCount += 1;
      }
    }

    const activeServerMb =
      storageSummary && Number.isFinite(Number(storageSummary.active_mb))
        ? Number(storageSummary.active_mb)
        : allowDemoFallback
          ? storageConfig.storageMode === 'gdrive' && storageConfig.gdriveConnected
            ? 0
            : Number(((totalKb * (storageConfig.retentionHours / 24)) / 1024).toFixed(1))
          : null;

    return {
      submittedCount,
      missingCount: students.length - submittedCount,
      reviewedCount,
      pendingCount,
      retryCount,
      activeServerMb,
    };
  }, [latestByStudent, students, storageConfig, storageSummary]);

  const ustadStats = useMemo(() => {
    return ustadDirectory.map((ustad) => {
      const batch = students.filter((s) => s.ustadId === ustad.id);
      let reviewed = 0;
      let pending = 0;
      let missing = 0;
      for (const stu of batch) {
        const sub = latestByStudent.get(stu.id);
        if (!sub) {
          missing += 1;
        } else if (sub.status === 'pending') {
          pending += 1;
        } else {
          reviewed += 1;
        }
      }
      return {
        ustad,
        total: batch.length,
        reviewed,
        pending,
        missing,
      };
    });
  }, [students, latestByStudent, ustadDirectory]);

  const filteredRows = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return students
      .map((stu) => {
        const sub = latestByStudent.get(stu.id) ?? null;
        return {
          stu,
          sub,
          ustad: ustadDirectory.find((u) => u.id === stu.ustadId) ?? defaultUstad,
          majorCount: sub
            ? Object.values(sub.wordMarks || {}).filter((m) => m === 'major').length
            : 0,
          tajweedCount: sub
            ? Object.values(sub.wordMarks || {}).filter((m) => m === 'tajweed').length
            : 0,
        };
      })
      .filter(({ stu, sub }) => {
        if (ustadFilter !== 'all' && stu.ustadId !== ustadFilter) return false;
        if (statusFilter === 'missing' && sub) return false;
        if (statusFilter !== 'all' && statusFilter !== 'missing' && (!sub || sub.status !== statusFilter)) {
          return false;
        }
        if (query) {
          const matchName = stu.nameBn.toLowerCase().includes(query);
          const matchRoll = String(stu.roll).includes(query) || toBnDigits(stu.roll).includes(query);
          if (!matchName && !matchRoll) return false;
        }
        return true;
      });
  }, [latestByStudent, students, searchText, ustadFilter, statusFilter, ustadDirectory]);

  const inspectedData = useMemo(() => {
    if (!inspectedSubId) return null;
    const sub = submissions.find((s) => s.id === inspectedSubId);
    if (!sub) return null;
    const stu = students.find((s) => s.id === sub.studentId) ?? null;
    return {
      sub,
      stu,
      ustad: stu ? ustadDirectory.find((u) => u.id === stu.ustadId) ?? null : null,
      verses: getVersesRangeFromMap(sub.surahId, sub.fromAyah, sub.toAyah, fullQuranMap),
    };
  }, [inspectedSubId, submissions, students, fullQuranMap, ustadDirectory]);

  const handleConnectGdrive = () => {
    if (!storageConfig.gdriveEmail.trim() || !storageConfig.gdriveFolderName.trim()) return;
    setConnectingGdrive(true);
    window.setTimeout(() => {
      setConnectingGdrive(false);
      onUpdateStorageConfig({
        storageMode: 'gdrive',
        gdriveConnected: true,
      });
    }, 500);
  };

  const handleDisconnectGdrive = () => {
    onUpdateStorageConfig({
      storageMode: 'server',
      gdriveConnected: false,
    });
  };

  const handleOpenSubmissionInUstad = async () => {
    if (!inspectedData) return;
    setReviewRequestStatus(tx('কাজটি সম্পন্ন করা হচ্ছে…','Working on it…'));
    try {
      await onOpenSubmissionInUstad(inspectedData.sub.id);
      setReviewRequestStatus(tx('সম্পন্ন হয়েছে।','Done.'));
    } catch (error) {
      setReviewRequestStatus(error instanceof Error ? error.message : tx('কাজটি সম্পন্ন করা যায়নি।','The action could not be completed.'));
    }
  };

  const handleAssignQaida = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaidaStudentId || !qaidaUstadId || !Number.isInteger(qaidaLessonNumber) || qaidaLessonNumber < 1 || qaidaLessonNumber > 1000) {
      setQaidaAssignStatus('শিক্ষার্থী, ওস্তাদ ও সঠিক পাঠ নম্বর নির্বাচন করুন।');
      return;
    }
    setQaidaAssignStatus('কায়দা পাঠ বরাদ্দ করা হচ্ছে…');
    try {
      await onAssignQaidaStudent(qaidaStudentId, qaidaUstadId, qaidaLessonNumber, qaidaCurriculum);
      const studentName = students.find(item => item.id === qaidaStudentId)?.nameBn ?? 'নির্বাচিত শিক্ষার্থী';
      const ustadName = ustadDirectory.find(item => item.id === qaidaUstadId)?.nameBn ?? 'নির্বাচিত ওস্তাদ';
      const curriculumName = qaidaCurriculum === 'nadia' ? 'নাদিয়া কায়দা' : qaidaCurriculum === 'adult20' ? 'বয়স্কদের ২০ দিনের নাজেরা' : 'নূরানী কায়দা';
      setQaidaAssignStatus(`${studentName}-কে ${ustadName}-এর কাছে ${curriculumName}, পাঠ ${toBnDigits(qaidaLessonNumber)} বরাদ্দ করা হয়েছে।`);
    } catch (error) {
      setQaidaAssignStatus(error instanceof Error ? error.message : 'কায়দা পাঠ বরাদ্দ করা যায়নি।');
    }
  };

  const handleSendDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifMessage.trim()) return;
    setNotifStatus(tx('নির্দেশনা পাঠানো হচ্ছে…','Sending instruction…'));
    try {
      if (notifMode === 'ustad') {
        await onSendNotification({
          targetType: 'ustad',
          targetId: notifUstadTarget,
          senderRole: 'principal',
          senderNameBn: tx('প্রিন্সিপাল','Principal'),
          messageBn: notifMessage.trim(),
        });
        if (notifUstadTarget === 'all') {
          setNotifStatus(tx('সকল ওস্তাদ ও সকল ছাত্রের কাছে (সম্পূর্ণ একাডেমি) নির্দেশনা পাঠানো হয়েছে','Instruction sent to all Ustads and all students (entire academy)'));
        } else {
          const name = ustadDirectory.find((u) => u.id === notifUstadTarget)?.nameBn ?? 'নির্বাচিত ওস্তাদ';
          setNotifStatus(`${name} ও তাঁর ব্যাচের সকল ছাত্রের কাছে নির্দেশনা পাঠানো হয়েছে`);
        }
      } else {
        const stu = students.find((s) => s.id === notifStudentTarget) ?? students[0];
        if (!stu) {
          setNotifStatus(tx('নির্দেশনা পাঠানোর জন্য কোনো শিক্ষার্থী নির্বাচন করা হয়নি।','No student was selected to send the instruction to.'));
          return;
        }
        await onSendNotification({
          targetType: 'student',
          targetId: stu.id,
          senderRole: 'principal',
          senderNameBn: tx('প্রিন্সিপাল','Principal'),
          messageBn: notifMessage.trim(),
        });
        const uName = ustadDirectory.find((u) => u.id === stu.ustadId)?.nameBn ?? 'দায়িত্বপ্রাপ্ত ওস্তাদ';
        setNotifStatus(`${stu.nameBn} ও তাঁর ওস্তাদ (${uName})—উভয়ের কাছেই তাগাদা পাঠানো হয়েছে`);
      }
      setNotifMessage('');
    } catch (error) {
      setNotifStatus(error instanceof Error ? `পাঠানো যায়নি: ${error.message}` : 'নির্দেশনা পাঠানো যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const handleExportCsv = () => {
    const lines = ['রোল,ছাত্রের নাম,পারা,ওস্তাদ,সবক,উঁকি,লাল ভুল,তাজবীদ,নম্বর,অবস্থা'];
    for (const { stu, sub, ustad, majorCount, tajweedCount } of filteredRows) {
      const range = sub
        ? formatSurahRangeBn(sub.surahId, sub.fromAyah, sub.toAyah)
        : formatSurahRangeBn(stu.assignedSurahId, stu.assignedFromAyah, stu.assignedToAyah);
      const statusLabel = sub
        ? sub.status === 'reviewed'
          ? 'মূল্যায়িত'
          : sub.status === 'retry'
            ? 'পুনরায়'
            : 'শোনার বাকি'
        : 'জমা দেয়নি';
      lines.push(
        [
          String(stu.roll),
          `"${stu.nameBn}"`,
          `"${stu.paraBn}"`,
          `"${ustad.nameBn}"`,
          `"${range}"`,
          sub ? String(sub.peekCount) : '0',
          String(majorCount),
          String(tajweedCount),
          sub && sub.score !== null ? String(sub.score) : '-',
          `"${statusLabel}"`,
        ].join(',')
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hifz-daily-report-${storageConfig.academyCode.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isGdriveActive = storageConfig.storageMode === 'gdrive' && storageConfig.gdriveConnected;
  const activeLiveUstadCount = ustadDirectory.filter(ustad => liveRooms[ustad.id]?.isLive).length;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-[#0C1B16] p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">শিক্ষার্থীকে ওস্তাদের সঙ্গে কায়দা পড়ার জন্য যুক্ত করুন</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">প্রিন্সিপাল শিক্ষার্থী ও দায়িত্বপ্রাপ্ত ওস্তাদ নির্বাচন করে কায়দার নির্দিষ্ট পাঠ বরাদ্দ করতে পারবেন।</p>
        </div>
        <form onSubmit={handleAssignQaida} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">শিক্ষার্থী
            <select value={qaidaStudentId} onChange={e => setQaidaStudentId(e.target.value)} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] px-3 text-sm">
              {students.map(item => <option key={item.id} value={item.id}>{item.nameBn} · রোল {toBnDigits(item.roll)}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">দায়িত্বপ্রাপ্ত ওস্তাদ
            <select value={qaidaUstadId} onChange={e => setQaidaUstadId(e.target.value)} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] px-3 text-sm">
              {ustadDirectory.map(item => <option key={item.id} value={item.id}>{item.nameBn}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">কায়দার পাঠ্যক্রম
            <select value={qaidaCurriculum} onChange={e => setQaidaCurriculum(e.target.value as 'nadia' | 'noorani' | 'adult20')} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] px-3 text-sm">
              <option value="nadia">নাদিয়া কায়দা</option><option value="noorani">নূরানী কায়দা</option><option value="adult20">বয়স্কদের ২০ দিনের নাজেরা</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300">পাঠ নম্বর
            <input type="number" min={1} max={1000} value={qaidaLessonNumber} onChange={e => setQaidaLessonNumber(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] px-3 text-sm"/>
          </label>
          <button type="submit" disabled={!students.length || !ustadDirectory.length} className="min-h-[42px] rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">ওস্তাদকে বরাদ্দ করুন</button>
        </form>
        {qaidaAssignStatus && <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300">{qaidaAssignStatus}</p>}
      </section>
      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">মোট ছাত্র ও ওস্তাদ</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {toBnDigits(students.length)} জন · {toBnDigits(ustadDirectory.length)} ওস্তাদ
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {storageConfig.academyNameBn}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">আজকের পড়া জমা</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {toBnDigits(stats.submittedCount)} / {toBnDigits(students.length)} জন
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            মূল্যায়িত {toBnDigits(stats.reviewedCount)} · জমা দেয়নি {toBnDigits(stats.missingCount)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">ভার্টেক্স সার্ভারে বর্তমান অডিও</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.activeServerMb === null ? 'তথ্য পাওয়া যায়নি' : `${toBnDigits(stats.activeServerMb)} MB`}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {storageSummary
              ? `${toBnDigits(storageSummary.active_files ?? 0)} ফাইল · ${toBnDigits(storageSummary.retention_hours ?? 48)} ঘণ্টা রোলিং`
              : isGdriveActive
                ? 'Google Drive সক্রিয়'
                : `${toBnDigits(storageConfig.retentionHours)} ঘণ্টা রোলিং`}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">অডিও সংরক্ষণ মাধ্যম</div>
          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {isGdriveActive ? 'মাদ্রাসার Google Drive' : 'ভার্টেক্স সার্ভার'}
          </div>
          <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-300 truncate">
            {isGdriveActive ? storageConfig.gdriveEmail : 'সক্রিয় ও স্বয়ংক্রিয়'}
          </div>
        </div>
      </div>

      {enableObserverRooms && <>
      {/* Silent Observer Grid for 5 Batches */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>চলমান লাইভ অডিও ক্লাস (প্রিন্সিপাল নীরব পর্যবেক্ষণ)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              প্রিন্সিপাল মাইক শুরুতে মিউট রেখে চলমান Hifz ব্যাচের একই Jitsi রুমে যোগ দিতে পারবেন; অংশগ্রহণকারীরা তাঁকে দেখতে পাবেন।
            </p>
          </div>
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap tabular-nums">
            সক্রিয় রুম: {toBnDigits(activeLiveUstadCount)} /{' '}
            {toBnDigits(ustadDirectory.length)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {ustadDirectory.map((ustad) => {
            const room = liveRooms[ustad.id];
            const isLive = !!room?.isLive;
            const batch = students.filter((s) => s.ustadId === ustad.id);
            const activeReciter =
              isLive && room?.activeReciterStudentId
                ? batch.find((s) => s.id === room.activeReciterStudentId)
                : null;

            return (
              <div
                key={ustad.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-emerald-950/80 bg-slate-50/70 dark:bg-[#08130F] flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-900 dark:text-white">{ustad.batchNameBn}</span>
                    <span
                      className={`font-semibold ${
                        isLive ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      {isLive ? 'লাইভ চলছে' : 'সেশন বন্ধ'}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                    {ustad.nameBn}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {isLive
                      ? `${toBnDigits(batch.length)} ছাত্র · ${
                          activeReciter ? `পড়ছেন: ${activeReciter.nameBn}` : room?.startedAtLabel ?? 'চলছে'
                        }`
                      : `${toBnDigits(batch.length)} এনলিস্টেড · ${ustad.batchScheduleBn}`}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setObserverBatchId(ustad.id)}
                  className={`w-full min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    isLive
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'border border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#0C1B16] hover:bg-slate-100 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>{isLive ? 'মাইক বন্ধ রেখে শুনুন' : 'এনলিস্টেড তালিকা দেখুন'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {showStorageControls && <>
      {/* Academy Info & Storage Mode Switcher */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-3 border-b border-slate-100 dark:border-emerald-950/60 items-end">
          <div className="md:col-span-8">
            <label
              htmlFor="principal-madrasa-name"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              মাদ্রাসা / একাডেমির নাম (সাথে সাথেই পুরো অ্যাপে পরিবর্তন হবে)
            </label>
            <input
              id="principal-madrasa-name"
              type="text"
              value={storageConfig.academyNameBn}
              onChange={(e) => onUpdateStorageConfig({ academyNameBn: e.target.value })}
              placeholder="যেমন: দারুল হিফজ ওয়াত-তাদাব্বুর একাডেমি"
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm font-medium text-slate-900 dark:text-white"
            />
          </div>
          <div className="md:col-span-4">
            <label
              htmlFor="principal-madrasa-code"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              মাদ্রাসার কোড (অডিও রুম ও রিপোর্টের জন্য)
            </label>
            <input
              id="principal-madrasa-code"
              type="text"
              value={storageConfig.academyCode}
              onChange={(e) => onUpdateStorageConfig({ academyCode: e.target.value })}
              placeholder="DARUL-2026"
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs sm:text-sm font-medium text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-bold text-slate-900 dark:text-white">অডিও সংরক্ষণ ব্যবস্থা</span>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
            <button
              type="button"
              onClick={() => onUpdateStorageConfig({ storageMode: 'server' })}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                storageConfig.storageMode === 'server'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <Server className="w-3.5 h-3.5 shrink-0" />
              <span>ভার্টেক্স সার্ভার</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateStorageConfig({ storageMode: 'gdrive' })}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                storageConfig.storageMode === 'gdrive'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              <Cloud className="w-3.5 h-3.5 shrink-0" />
              <span>মাদ্রাসার নিজস্ব Google Drive</span>
            </button>
          </div>
        </div>

        {storageConfig.storageMode === 'gdrive' && (
          <div className="pt-3 border-t border-slate-100 dark:border-emerald-950/60 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                মাদ্রাসার Gmail
              </label>
              <input
                type="email"
                value={storageConfig.gdriveEmail}
                onChange={(e) => onUpdateStorageConfig({ gdriveEmail: e.target.value })}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Drive ফোল্ডারের নাম
              </label>
              <input
                type="text"
                value={storageConfig.gdriveFolderName}
                onChange={(e) => onUpdateStorageConfig({ gdriveFolderName: e.target.value })}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="md:col-span-3">
              {storageConfig.gdriveConnected ? (
                <button
                  type="button"
                  onClick={handleDisconnectGdrive}
                  className="w-full min-h-[38px] px-4 py-1.5 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
                >
                  সংযোগ বিচ্ছিন্ন করুন
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectGdrive}
                  disabled={connectingGdrive}
                  className="w-full min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {connectingGdrive ? 'যুক্ত হচ্ছে...' : 'Google Drive যুক্ত করুন'}
                </button>
              )}
            </div>
          </div>
        )}
      </section>
      </>}

      {/* Ustad Supervision & Principal Notifications */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {tx('ওস্তাদদের তদারকি ও নির্দেশনা পাঠান','Ustad supervision and instructions')}
          </h3>
          {notifStatus && (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {notifStatus}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs tabular-nums">
          {ustadStats.map((item) => (
            <button
              key={item.ustad.id}
              type="button"
              onClick={() => setUstadFilter((prev) => (prev === item.ustad.id ? 'all' : item.ustad.id))}
              className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                ustadFilter === item.ustad.id
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                  : 'border-slate-200 dark:border-emerald-950/70 bg-slate-50/70 dark:bg-[#091511]'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-white truncate">{item.ustad.nameBn}</div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {tx('শিক্ষার্থী','Students')} {toBnDigits(item.total)} · {tx('মূল্যায়িত','Reviewed')} {toBnDigits(item.reviewed)} · {tx('বাকি','Pending')} {toBnDigits(item.pending)} · {tx('জমা দেয়নি','Not submitted')} {toBnDigits(item.missing)}
              </div>
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#08130F] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setNotifMode('ustad');
                  setNotifStatus(null);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  notifMode === 'ustad'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ওস্তাদকে নির্দেশনা
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotifMode('student');
                  setNotifStatus(null);
                }}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  notifMode === 'student'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tx('শিক্ষার্থীকে নির্দেশনা (প্রাইভেট)','Private instruction to student')}
              </button>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {notifMode === 'ustad'
                ? tx('নির্দিষ্ট ওস্তাদকে পাঠালে তাঁর ও তাঁর ব্যাচের সকল শিক্ষার্থীর কাছে যাবে','Sending to a Ustad reaches the Ustad and all students in the assigned batch')
                : tx('শিক্ষার্থীকে পাঠালে ঐ শিক্ষার্থী এবং তাঁর দায়িত্বপ্রাপ্ত ওস্তাদ—উভয়েই নোটিফিকেশন পাবেন','The student and assigned Ustad both receive the private instruction')}
            </span>
          </div>

          <form onSubmit={handleSendDirective} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {notifMode === 'ustad' ? (
              <select
                value={notifUstadTarget}
                onChange={(e) => setNotifUstadTarget(e.target.value)}
                className="min-h-[40px] sm:w-64 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {ustadDirectory.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nameBn}
                  </option>
                ))}
                <option value="all">সকল ওস্তাদকে (৫ জন)</option>
              </select>
            ) : (
              <select
                value={notifStudentTarget || students[0]?.id || ''}
                onChange={(e) => setNotifStudentTarget(e.target.value)}
                className="min-h-[40px] sm:w-72 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {students.map((stu) => {
                  const uName = ustadDirectory.find((u) => u.id === stu.ustadId)?.nameBn ?? '';
                  return (
                    <option key={stu.id} value={stu.id}>
                      {tx('রোল','Roll')} {toBnDigits(String(stu.roll).padStart(2, '0'))} — {stu.nameBn} ({uName})
                    </option>
                  );
                })}
              </select>
            )}
            <input
              type="text"
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
              placeholder={
                notifMode === 'ustad'
                  ? 'নির্বাচিত ওস্তাদের জন্য নির্দেশনা লিখুন...'
                  : tx('ছাত্রের জন্য প্রাইভেট নির্দেশনা লিখুন (তাঁর ওস্তাদও দেখতে পাবেন)...','Write a private instruction for the student (their Ustad can also see it)...')
              }
              className="flex-1 min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{notifMode === 'ustad' ? 'ওস্তাদকে পাঠান' : 'ছাত্রকে পাঠান'}</span>
            </button>
          </form>
        </div>
      </section>

      {/* Selected Submission Inspection Card */}
      {inspectedData && (
        <section className="bg-white dark:bg-[#0C1B16] border border-emerald-500/70 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-emerald-950/60">
            <div>
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                প্রিন্সিপাল মূল্যায়ন ও অডিও পরিদর্শন
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {inspectedData.stu?.nameBn} ({tx('রোল','Roll')} {toBnDigits(inspectedData.stu?.roll ?? 0)}) —{' '}
                {inspectedData.sub.curriculumSubject === 'qaida'
                  ? `কায়দা পাঠ ${toBnDigits(inspectedData.sub.qaidaLessonNumber || 1)}`
                  : formatSurahRangeBn(inspectedData.sub.surahId, inspectedData.sub.fromAyah, inspectedData.sub.toAyah)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                ওস্তাদ: {inspectedData.ustad?.nameBn} · {inspectedData.sub.submittedAtLabel} · উঁকি:{' '}
                {toBnDigits(inspectedData.sub.peekCount)} বার · নম্বর:{' '}
                {inspectedData.sub.score === null
                  ? 'মূল্যায়ন বাকি'
                  : `${toBnDigits(inspectedData.sub.score)}/১০`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { void handleOpenSubmissionInUstad(); }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>{openSubmissionActionLabel}</span>
              </button>
              {reviewRequestStatus && <span role="status" className="text-xs text-slate-500">{reviewRequestStatus}</span>}
              <button
                type="button"
                onClick={() => {
                  if (audioRef.current) audioRef.current.pause();
                  setIsPlayingAudio(false);
                  setInspectedSubId(null);
                }}
                aria-label={tx('বন্ধ করুন','Close')}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-emerald-900/70 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5 p-3.5 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 flex items-center justify-between gap-3">
              <audio
                ref={audioRef}
                src={inspectedData.sub.audioUrl}
                onEnded={() => setIsPlayingAudio(false)}
                onPause={() => setIsPlayingAudio(false)}
                onPlay={() => setIsPlayingAudio(true)}
              />
              <button
                type="button"
                onClick={() => {
                  const el = audioRef.current;
                  if (!el) return;
                  if (isPlayingAudio) el.pause();
                  else el.play().catch(() => {});
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlayingAudio ? tx('বিরতি','Pause') : tx('শিক্ষার্থীর অডিও শুনুন','Listen to student audio')}</span>
              </button>
              <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatDurationBn(inspectedData.sub.durationSec)} ·{' '}
                {toBnDigits(inspectedData.sub.fileSizeKb)} KB
              </span>
            </div>

            <div className="lg:col-span-7 p-3.5 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200/80 dark:border-emerald-950 text-xs space-y-1">
              <div>
                <strong>ওস্তাদের মন্তব্য:</strong>{' '}
                {inspectedData.sub.ustadNote || tx('এখনো মন্তব্য দেওয়া হয়নি।','No comment has been added yet.')}
              </div>
              <div className="text-emerald-700 dark:text-emerald-300">
                <strong>পরবর্তী সবক:</strong> {inspectedData.sub.nextSabaqBn}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                চিহ্নিত ভুলসমূহ (লাল = বড় ভুল · হলুদ = তাজবীদ সতর্কতা)
              </span>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-emerald-950 bg-slate-50/50 dark:bg-[#091511] space-y-2.5">
              {inspectedData.verses.map((verse) => {
                const words = verse.arabic.trim().split(/\s+/);
                return (
                  <div
                    key={verse.verseNumber}
                    dir="rtl"
                    className="flex flex-wrap items-center gap-x-2 gap-y-1.5 leading-[2.1]"
                    style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                  >
                    <span className="text-xs text-slate-400 font-sans ml-1 tabular-nums">
                      ({toBnDigits(verse.verseNumber)})
                    </span>
                    {words.map((word, wIdx) => {
                      const mark = inspectedData.sub.wordMarks?.[`${verse.verseNumber}-${wIdx}`];
                      return (
                        <span
                          key={wIdx}
                          className={`px-1.5 py-0.5 rounded-md text-xl sm:text-2xl ${
                            mark === 'major'
                              ? 'bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 ring-1 ring-red-400'
                              : mark === 'tajweed'
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 ring-1 ring-amber-400'
                                : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {word}
                        </span>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 35-Student Daily Report Table */}
      <section className="bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950/80 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-emerald-950/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {toBnDigits(students.length)} {tx('জন শিক্ষার্থীর দৈনিক পড়া জমা ও মূল্যায়ন রিপোর্ট','students’ daily submission and review report')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {tx('যেকোনো শিক্ষার্থীর জমা দেওয়া সারিতে ক্লিক করলে প্রিন্সিপাল অডিও, ভুলের শব্দ ও মন্তব্য দেখতে পাবেন','Select a student submission to review audio, marked mistakes and comments')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={tx("নাম বা রোল...","Name or roll...")}
                className="min-h-[40px] w-44 pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
              />
            </div>
            <select
              aria-label={tx('ওস্তাদ ফিল্টার','Ustad filter')}
              value={ustadFilter}
              onChange={(e) => setUstadFilter(e.target.value)}
              className="min-h-[40px] max-w-[190px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="all">সকল ওস্তাদ (৫)</option>
              {ustadDirectory.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nameBn}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-700 text-xs font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>CSV রিপোর্ট</span>
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-emerald-950/60 flex flex-wrap items-center gap-1.5 bg-slate-50/70 dark:bg-[#091511]">
          {[
            { id: 'all' as const, label: `সবাই (${toBnDigits(students.length)})` },
            { id: 'reviewed' as const, label: `মূল্যায়িত (${toBnDigits(stats.reviewedCount)})` },
            { id: 'pending' as const, label: `শোনার বাকি (${toBnDigits(stats.pendingCount)})` },
            { id: 'retry' as const, label: `পুনরায় (${toBnDigits(stats.retryCount)})` },
            { id: 'missing' as const, label: `জমা দেয়নি (${toBnDigits(stats.missingCount)})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-emerald-950/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {tableNotice && (
          <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 flex items-center justify-between gap-2">
            <span>{tableNotice}</span>
            <button
              type="button"
              onClick={() => setTableNotice(null)}
              className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
              aria-label={tx('বন্ধ করুন','Close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-emerald-950 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-semibold">রোল</th>
                <th className="py-3 px-4 font-semibold">ছাত্রের নাম</th>
                <th className="py-3 px-4 font-semibold">ওস্তাদ</th>
                <th className="py-3 px-4 font-semibold">সবক</th>
                <th className="py-3 px-4 font-semibold text-right">ভুল (লাল/হলুদ)</th>
                <th className="py-3 px-4 font-semibold text-right">উঁকি</th>
                <th className="py-3 px-4 font-semibold text-right">নম্বর</th>
                <th className="py-3 px-4 font-semibold">অবস্থা / পদক্ষেপ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-emerald-950/60 tabular-nums">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    এই ফিল্টারে কোনো ছাত্র পাওয়া যায়নি।
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ stu, sub, ustad, majorCount, tajweedCount }) => {
                  const rangeLabel = sub
                    ? (sub.curriculumSubject === 'qaida'
                      ? `কায়দা পাঠ ${toBnDigits(sub.qaidaLessonNumber || 1)}`
                      : formatSurahRangeBn(sub.surahId, sub.fromAyah, sub.toAyah))
                    : (stu.curriculumSubject === 'qaida'
                      ? `কায়দা পাঠ ${toBnDigits(stu.qaidaLessonNumber || 1)}`
                      : formatSurahRangeBn(stu.assignedSurahId, stu.assignedFromAyah, stu.assignedToAyah));
                  const alreadyReminded = !!remindedStudents[stu.id];

                  return (
                    <tr
                      key={stu.id}
                      onClick={() => {
                        if (!sub) return;
                        if (audioRef.current) audioRef.current.pause();
                        setIsPlayingAudio(false);
                        setInspectedSubId(sub.id);
                      }}
                      className={`h-11 transition-colors ${
                        sub
                          ? inspectedSubId === sub.id
                            ? 'bg-emerald-50/90 dark:bg-emerald-950/40 cursor-pointer'
                            : 'hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 cursor-pointer'
                          : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-slate-300">
                        {toBnDigits(String(stu.roll).padStart(2, '0'))}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {stu.nameBn}
                        <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                          · {stu.paraBn}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {ustad.nameBn}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {rangeLabel}
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs whitespace-nowrap">
                        {sub ? (
                          <span>
                            <span className="text-red-600 dark:text-red-400 font-semibold">
                              {toBnDigits(majorCount)}
                            </span>{' '}
                            /{' '}
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">
                              {toBnDigits(tajweedCount)}
                            </span>
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs text-slate-600 dark:text-slate-300">
                        {sub ? toBnDigits(sub.peekCount) : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-slate-900 dark:text-white">
                        {sub && sub.score !== null ? `${toBnDigits(sub.score)}/১০` : '-'}
                      </td>
                      <td
                        className="py-2.5 px-4 whitespace-nowrap text-xs font-medium"
                        onClick={(e) => {
                          if (!sub) e.stopPropagation();
                        }}
                      >
                        {sub ? (
                          sub.status === 'reviewed' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              শুনুন ও দেখুন
                            </span>
                          ) : sub.status === 'retry' ? (
                            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300">
                              <TriangleAlert className="w-3.5 h-3.5 shrink-0" />
                              পুনরায় · দেখুন
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              শোনার বাকি
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onSendNotification({
                                targetType: 'student',
                                targetId: stu.id,
                                senderRole: 'principal',
                                senderNameBn: tx('প্রিন্সিপাল','Principal'),
                                messageBn: `আজকের সবক (${rangeLabel}) এখনো জমা হয়নি। দ্রুত পড়া জমা দিন।`,
                              });
                              setRemindedStudents((prev) => ({ ...prev, [stu.id]: true }));
                              setTableNotice(
                                `রোল ${toBnDigits(stu.roll)} ${stu.nameBn} ও তাঁর ওস্তাদ (${ustad.nameBn})—উভয়ের কাছেই তাগাদা পাঠানো হয়েছে।`
                              );
                            }}
                            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Bell className="w-3 h-3" />
                            <span>{alreadyReminded ? 'ছাত্র ও ওস্তাদকে গেছে ✓' : 'তাগাদা পাঠান'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      </>}

      {enableObserverRooms && observerBatchId &&
        (() => {
          const u = ustadDirectory.find((item) => item.id === observerBatchId) ?? defaultUstad;
          const batch = students.filter((s) => s.ustadId === u.id);
          const room = liveRooms[u.id] ?? {
            ustadId: u.id,
            isLive: false,
            startedAtLabel: 'সেশন এখন বন্ধ',
            activeReciterStudentId: null,
            micStates: {},
          };
          return (
            <VartexAudioRoomModal
              role="principal"
              ustad={u}
              allUstads={ustadDirectory}
              allRooms={liveRooms}
              room={room}
              batchStudents={batch}
              storageConfig={storageConfig}
              fullQuranMap={fullQuranMap}
              onClose={() => setObserverBatchId(null)}
              onSwitchBatchForPrincipal={(id) => setObserverBatchId(id)}
              onSetStudentMicState={onSetStudentMicState}
              getRoomUrl={getRoomUrl}
              onSendNotification={onSendNotification}
            />
          );
        })()}
    </div>
  );
};
