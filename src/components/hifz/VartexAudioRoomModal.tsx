import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Hand,
  Headphones,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  Radio,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEMO_USTADS,
  formatSurahRangeBn,
  getDemoSurah,
  getSampleAyahAudioUrl,
  getVersesRangeFromMap,
  HifzLiveRoom,
  HifzStorageConfig,
  HifzStudent,
  HifzUstad,
  MicStateKind,
  QuranVerseEntry,
  toBnDigits,
} from '../../data/hifzDemoData';

declare global { interface Window { JitsiMeetExternalAPI?: new (domain: string, options: any) => any } }

interface VartexAudioRoomModalProps {
  role: 'student' | 'ustad' | 'principal';
  ustad: HifzUstad;
  allUstads?: HifzUstad[];
  allRooms?: Record<string, HifzLiveRoom>;
  room: HifzLiveRoom;
  batchStudents: HifzStudent[];
  currentStudent?: HifzStudent;
  storageConfig?: HifzStorageConfig;
  fullQuranMap?: Record<string, QuranVerseEntry> | null;
  onClose: () => void;
  getRoomUrl?: (ustadId: string) => Promise<string>;
  onAudioConnected?: () => void;
  onAudioDisconnected?: () => void;
  onSwitchBatchForPrincipal?: (ustadId: string) => void;
  onToggleRoomLive?: (ustadId: string, isLive: boolean) => void;
  onMuteAllStudents?: (ustadId: string) => void;
  onSetStudentMicState: (
    ustadId: string,
    studentId: string,
    state: MicStateKind,
    makeActiveReciter?: boolean
  ) => void;
  onCompleteLivePass?: (payload: {
    student: HifzStudent;
    score: number;
    note: string;
    nextRange?: { surahId: number; fromAyah: number; toAyah: number };
  }) => void | Promise<void>;
  onSendNotification?: (payload: {
    targetType: 'student' | 'ustad';
    targetId: string;
    senderRole: 'ustad' | 'principal';
    senderNameBn: string;
    messageBn: string;
    cascadeScope?: 'cascade' | 'ustad-only';
  }) => void;
}

export const VartexAudioRoomModal: React.FC<VartexAudioRoomModalProps> = ({
  role,
  ustad,
  allUstads = DEMO_USTADS,
  allRooms = {},
  room,
  batchStudents,
  currentStudent,
  fullQuranMap,
  onClose,
  getRoomUrl,
  onAudioConnected,
  onAudioDisconnected,
  onSwitchBatchForPrincipal,
  onToggleRoomLive,
  onMuteAllStudents,
  onSetStudentMicState,
  onCompleteLivePass,
  onSendNotification,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micTestActive, setMicTestActive] = useState(false);
  const [micLevel, setMicLevel] = useState(18);
  const [micInfo, setMicInfo] = useState<string | null>(null);
  const [hiddenExamMode, setHiddenExamMode] = useState(true);
  const [peekTimer, setPeekTimer] = useState(0);

  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);
  const [isSamplePlaying, setIsSamplePlaying] = useState(false);

  const [liveScore, setLiveScore] = useState(9.5);
  const [livePassBanner, setLivePassBanner] = useState<string | null>(null);

  const [principalNote, setPrincipalNote] = useState('');
  const [principalNoteSent, setPrincipalNoteSent] = useState<string | null>(null);

  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioRoomHostRef = useRef<HTMLDivElement | null>(null);
  const audioRoomApiRef = useRef<any>(null);
  const audioConnectionActiveRef = useRef(false);
  const onAudioConnectedRef = useRef(onAudioConnected);
  const onAudioDisconnectedRef = useRef(onAudioDisconnected);
  onAudioConnectedRef.current = onAudioConnected;
  onAudioDisconnectedRef.current = onAudioDisconnected;
  const [secureRoomUrl, setSecureRoomUrl] = useState('');
  const [audioRoomStatus, setAudioRoomStatus] = useState('idle');
  const [audioRoomError, setAudioRoomError] = useState('');
  const [audioParticipantCount, setAudioParticipantCount] = useState(0);
  const [audioParticipants, setAudioParticipants] = useState<Array<{id:string;name:string}>>([]);
  const [roomRequestVersion, setRoomRequestVersion] = useState(0);
  const [audioMicMuted, setAudioMicMuted] = useState(role === 'principal');

  useEffect(() => {
    if (!room.isLive) return;
    const id = window.setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => window.clearInterval(id);
  }, [room.isLive]);

  useEffect(() => {
    let active = true;
    if (!room.isLive || !getRoomUrl) {
      setSecureRoomUrl('');
      setAudioRoomStatus('idle');
      return () => { active = false; };
    }
    setAudioRoomStatus('loading');
    setAudioRoomError('');
    getRoomUrl(ustad.id).then((url) => {
      if (active) setSecureRoomUrl(url);
    }).catch((error) => {
      if (active) {
        setAudioRoomError(error instanceof Error ? error.message : 'Audio room setup failed.');
        setAudioRoomStatus('failed');
      }
    });
    return () => { active = false; };
  }, [room.isLive, ustad.id, getRoomUrl, roomRequestVersion]);

  useEffect(() => {
    if (!secureRoomUrl || !audioRoomHostRef.current) return;
    let active = true;
    let api: any = null;
    let script: HTMLScriptElement | null = null;
    const onScriptError = () => { if (active) { setAudioRoomError('Jitsi audio service could not be loaded. Check the configured JITSI_DOMAIN and server availability.'); setAudioRoomStatus('failed'); } };
    const start = () => {
      if (!active || !audioRoomHostRef.current || !window.JitsiMeetExternalAPI) return;
      const parsed = new URL(secureRoomUrl);
      const roomName = decodeURIComponent(parsed.pathname.substring(1));
      api = new window.JitsiMeetExternalAPI(parsed.hostname, {
        roomName,
        parentNode: audioRoomHostRef.current,
        jwt: parsed.searchParams.get('jwt') || undefined,
        configOverwrite: {
          startAudioOnly: true,
          startWithVideoMuted: true,
          startWithAudioMuted: role === 'principal',
          prejoinPageEnabled: false,
          disableDeepLinking: true,
          toolbarButtons: role === 'principal' ? ['hangup'] : ['microphone', 'hangup'],
        },
        interfaceConfigOverwrite: {
          TOOLBAR_BUTTONS: role === 'principal' ? ['hangup'] : ['microphone', 'hangup'],
        },
      });
      audioRoomApiRef.current = api;
      api.addListener('videoConferenceJoined', async () => {
        if (!active) return;
        setAudioRoomStatus('connected');
        audioConnectionActiveRef.current = true;
        onAudioConnectedRef.current?.();
        setAudioMicMuted(role === 'principal');
        try {
          const list = await api.getParticipantsInfo();
          if (active && Array.isArray(list)) {
            setAudioParticipantCount(list.length + 1);
            setAudioParticipants(list.map((item: any) => ({ id: String(item.participantId || item.id), name: String(item.displayName || 'Participant') })).filter((item: any) => item.id));
          }
        } catch { /* participant count is optional */ }
      });
      const refreshCount = async () => {
        try {
          const list = await api.getParticipantsInfo();
          if (active && Array.isArray(list)) {
            setAudioParticipantCount(list.length + 1);
            setAudioParticipants(list.map((item: any) => ({ id: String(item.participantId || item.id), name: String(item.displayName || 'Participant') })).filter((item: any) => item.id));
          }
        } catch { /* participant list is optional */ }
      };
      api.addListener('videoConferenceLeft', () => {
        if (audioConnectionActiveRef.current) onAudioDisconnectedRef.current?.();
        audioConnectionActiveRef.current = false;
        setAudioRoomStatus('idle');
      });
      api.addListener('participantJoined', refreshCount);
      api.addListener('participantLeft', refreshCount);
      api.addListener('audioMuteStatusChanged', (event: any) => setAudioMicMuted(Boolean(event?.muted)));
      api.addListener('connectionFailed', () => {
        if (audioConnectionActiveRef.current) onAudioDisconnectedRef.current?.();
        audioConnectionActiveRef.current = false;
        if (active) setAudioRoomStatus('failed');
      });
    };
    if (window.JitsiMeetExternalAPI) start();
    else {
      script = document.querySelector<HTMLScriptElement>('script[data-jitsi-external-api]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://' + new URL(secureRoomUrl).hostname + '/external_api.js';
        script.async = true;
        script.dataset.jitsiExternalApi = 'true';
        document.head.appendChild(script);
      }
      script.addEventListener('load', start, { once: true });
      script.addEventListener('error', onScriptError, { once: true });
    }
    return () => {
      active = false;
      script?.removeEventListener('load', start);
      script?.removeEventListener('error', onScriptError);
      if (audioConnectionActiveRef.current) onAudioDisconnectedRef.current?.();
      audioConnectionActiveRef.current = false;
      try { api?.dispose(); } catch { /* ignore teardown errors */ }
      audioRoomApiRef.current = null;
      setAudioParticipantCount(0);
      setAudioParticipants([]);
    };
  }, [secureRoomUrl, role]);

  useEffect(() => {
    if (peekTimer <= 0) return;
    const id = window.setTimeout(() => setPeekTimer((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [peekTimer]);

  const stopMicMonitor = () => {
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
    setMicTestActive(false);
    setMicLevel(16);
  };

  useEffect(() => {
    return () => {
      stopMicMonitor();
      if (sampleAudioRef.current) sampleAudioRef.current.pause();
    };
  }, []);

  const handleToggleMicTest = async () => {
    setMicInfo(null);
    if (micTestActive) {
      stopMicMonitor();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicTestActive(true);
      setMicLevel(58);
      setMicInfo('এই ব্রাউজারে সরাসরি মাইক অনুমতি না থাকায় অডিও সিগন্যাল প্রিভিউ দেখানো হচ্ছে।');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicTestActive(true);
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
        setMicLevel(Math.min(100, Math.max(12, Math.round((avg / 120) * 100))));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      setMicTestActive(true);
      setMicLevel(54);
      setMicInfo('প্রিভিউ ফ্রেম মাইক ব্লক করলে নতুন ব্রাউজার ট্যাবে খুললে আসল কণ্ঠস্বর ওয়েভ দেখাবে।');
    }
  };

  const activeReciter = useMemo(() => {
    if (!room.isLive) return null;
    if (room.activeReciterStudentId) {
      const found = batchStudents.find((s) => s.id === room.activeReciterStudentId);
      if (found) return found;
    }
    return batchStudents[0] ?? null;
  }, [room.isLive, room.activeReciterStudentId, batchStudents]);

  const displayStudent = role === 'student' && currentStudent ? currentStudent : activeReciter;
  const displaySubject = displayStudent?.curriculumSubject || 'hifz';
  const displaySubjectLabel = displaySubject === 'qaida' ? 'কায়দা' : displaySubject === 'quran' ? 'কুরআন তিলাওয়াত' : 'হিফজ';
  const displayAssignmentLabel = displayStudent
    ? displaySubject === 'qaida'
      ? `${displayStudent.qaidaCurriculum === 'nadia' ? 'নাদিয়া কায়দা' : displayStudent.qaidaCurriculum === 'adult20' ? 'বয়স্কদের ২০ দিনের নাজেরা' : 'নূরানী কায়দা'} · পাঠ ${toBnDigits(displayStudent.qaidaLessonNumber || 1)}`
      : formatSurahRangeBn(displayStudent.assignedSurahId, displayStudent.assignedFromAyah, displayStudent.assignedToAyah)
    : '';

  const displayVerses = useMemo(
    () =>
      displayStudent && displaySubject !== 'qaida'
        ? getVersesRangeFromMap(
            displayStudent.assignedSurahId,
            displayStudent.assignedFromAyah,
            displayStudent.assignedToAyah,
            fullQuranMap
          )
        : [],
    [displayStudent, displaySubject, fullQuranMap]
  );

  const sampleAudioUrl = useMemo(
    () =>
      displayStudent && displaySubject !== 'qaida'
        ? getSampleAyahAudioUrl(displayStudent.assignedSurahId, displayStudent.assignedFromAyah)
        : displaySubject === 'qaida' ? '' : getSampleAyahAudioUrl(67, 1),
    [displayStudent, displaySubject]
  );

  useEffect(() => {
    if (sampleAudioRef.current) {
      sampleAudioRef.current.pause();
      setIsSamplePlaying(false);
    }
    setLivePassBanner(null);
  }, [displayStudent?.id, ustad.id, room.isLive]);

  const studentMicState: MicStateKind =
    currentStudent && room.micStates[currentStudent.id]
      ? room.micStates[currentStudent.id]
      : 'muted';

  const totalSec = 312 + elapsedSec;
  const elapsedMin = Math.floor(totalSec / 60);
  const elapsedRem = totalSec % 60;
  const formattedTimer = `${toBnDigits(String(elapsedMin).padStart(2, '0'))}:${toBnDigits(
    String(elapsedRem).padStart(2, '0')
  )}`;

  const handlePassStudent = async () => {
    if (!displayStudent || !onCompleteLivePass) return;
    const isQaida = displayStudent.curriculumSubject === 'qaida';
    let nextRange: { surahId: number; fromAyah: number; toAyah: number } | undefined;
    if (!isQaida) {
      const curSurah = getDemoSurah(displayStudent.assignedSurahId);
      let nextSurah = displayStudent.assignedSurahId;
      let nextFrom = displayStudent.assignedToAyah + 1;
      if (nextFrom > curSurah.ayahCount) {
        nextSurah = nextSurah < 114 ? nextSurah + 1 : 1;
        nextFrom = 1;
      }
      const nextInfo = getDemoSurah(nextSurah);
      nextRange = { surahId: nextSurah, fromAyah: nextFrom, toAyah: Math.min(nextInfo.ayahCount, nextFrom + 4) };
    }

    try {
      await onCompleteLivePass({
        student: displayStudent,
        score: liveScore,
        note: 'লাইভ অডিও ক্লাসে সরাসরি পড়া শোনা সম্পন্ন হয়েছে। মাশাআল্লাহ!',
        ...(nextRange ? { nextRange } : {}),
      });
      setLivePassBanner(
        isQaida
          ? `${displayStudent.nameBn}-এর ${displayAssignmentLabel} পাস হয়েছে (${toBnDigits(liveScore)}/১০) · পরবর্তী পাঠ ${toBnDigits((displayStudent.qaidaLessonNumber || 1) + 1)}`
          : `${displayStudent.nameBn}-এর লাইভ পড়া পাস হয়েছে (${toBnDigits(liveScore)}/১০) · পরবর্তী পাঠ: ${formatSurahRangeBn(nextRange!.surahId, nextRange!.fromAyah, nextRange!.toAyah)}`
      );
    } catch (error) {
      setLivePassBanner(error instanceof Error ? error.message : 'লাইভ মূল্যায়ন সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const handleSendPrincipalNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!principalNote.trim() || !onSendNotification) return;
    onSendNotification({
      targetType: 'ustad',
      targetId: ustad.id,
      senderRole: 'principal',
      senderNameBn: 'প্রিন্সিপাল',
      messageBn: `[লাইভ ক্লাস নোট · ${ustad.batchNameBn}] ${principalNote.trim()}`,
      cascadeScope: 'ustad-only',
    });
    setPrincipalNote('');
    setPrincipalNoteSent(`শুধু ${ustad.nameBn}-কে প্রাইভেট নোট পাঠানো হয়েছে (অন্য ব্যাচ দেখতে পাবে না)`);
  };

  const isBlurredForStudent = role === 'student' && hiddenExamMode && peekTimer === 0;

  return (
    <div
      className="fixed inset-0 z-[10020] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="তাদাব্বুর অডিও-অনলি লাইভ ক্লাস রুম"
    >
      <audio
        ref={sampleAudioRef}
        src={sampleAudioUrl}
        onPlay={() => setIsSamplePlaying(true)}
        onPause={() => setIsSamplePlaying(false)}
        onEnded={() => setIsSamplePlaying(false)}
      />

      <div className="w-full max-w-5xl bg-white dark:bg-[#0A1713] border border-slate-200 dark:border-emerald-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-slate-900 dark:bg-[#06100C] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/25 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  তাদাব্বুর লাইভ অডিও ক্লাস — {ustad.batchNameBn}
                </h2>
                <span className="text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                  শুধু অডিও · ক্যামেরা বন্ধ
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate tabular-nums">
                ওস্তাদ: {ustad.nameBn} · ১ ওস্তাদ : {toBnDigits(batchStudents.length)} ছাত্র ·{' '}
                {ustad.batchScheduleBn}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-emerald-300 font-medium tabular-nums hidden sm:inline">
              {room.isLive ? `ক্লাস চলছে ${formattedTimer}` : 'সেশন এখন বন্ধ'}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {role === 'principal' ? (
                <X className="w-4 h-4" />
              ) : (
                <PhoneOff className="w-3.5 h-3.5" />
              )}
              <span>{role === 'principal' ? 'নীরবে বেরিয়ে আসুন' : 'রুম থেকে বের হন'}</span>
            </button>
          </div>
        </header>

        {/* Principal Silent Observer Bar */}
        {role === 'principal' && (
          <div className="px-4 sm:px-6 py-3 bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-900 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950 dark:text-emerald-100">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>
                  {room.isLive
                    ? 'নীরব পর্যবেক্ষণ মোড · প্রিন্সিপাল মাইক বন্ধ রেখে একই লাইভ ক্লাস রুমে যোগ দেবেন; ওস্তাদ ও ছাত্ররা উপস্থিতি দেখতে পাবেন'
                    : `এই ব্যাচের সেশন এখন বন্ধ (${ustad.batchScheduleBn}) · কেবল এনলিস্টেড ছাত্র তালিকা দেখা যাচ্ছে`}
                </span>
              </div>
              <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
                {room.isLive ? 'মাইক শুরুতে মিউট থাকবে' : 'অফলাইন / প্রাক-সেশন তালিকা'}
              </span>
            </div>

            {onSwitchBatchForPrincipal && (
              <div className="flex flex-wrap items-center gap-1.5">
                {allUstads.map((u) => {
                  const r = allRooms[u.id];
                  const active = u.id === ustad.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onSwitchBatchForPrincipal(u.id)}
                      className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white dark:bg-[#0C1B16] border border-emerald-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {u.batchNameBn} {r?.isLive ? '· লাইভ' : '· বন্ধ'}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Main Room Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Aside: Ustad Host + Mic Test + Student Roster */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#08130F] border border-slate-200 dark:border-emerald-950 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                    ব্যাচের ওস্তাদ (সঞ্চালক)
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {ustad.nameBn}
                  </div>
                </div>

                {role === 'ustad' && onToggleRoomLive ? (
                  <button
                    type="button"
                    onClick={() => onToggleRoomLive(ustad.id, !room.isLive)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      room.isLive
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    }`}
                  >
                    {room.isLive ? 'ক্লাস শেষ করুন' : 'লাইভ রুম চালু করুন'}
                  </button>
                ) : (
                  <span
                    className={`text-xs font-medium inline-flex items-center gap-1 ${
                      room.isLive
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {room.isLive ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" /> নিজস্ব অডিও সার্ভার সংযুক্ত নয়
                      </>
                    ) : (
                      <>
                        <MicOff className="w-3.5 h-3.5" /> সেশন এখন বন্ধ
                      </>
                    )}
                  </span>
                )}
              </div>

              {role === 'ustad' && room.isLive && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled
                    className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border border-slate-200 dark:border-emerald-900 bg-white dark:bg-[#0C1B16] text-slate-700 dark:text-slate-200 cursor-not-allowed"
                  >
                    <MicOff className="w-3.5 h-3.5" />
                    <span>সার্ভার যুক্ত হলে মাইক চালু হবে</span>
                  </button>
                  {onMuteAllStudents && (
                    <button
                      type="button"
                      disabled
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-emerald-900 bg-white dark:bg-[#0C1B16] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <VolumeX className="w-3.5 h-3.5" />
                      <span>সার্ভার যুক্ত হলে ছাত্রদের মাইক নিয়ন্ত্রণ</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {role !== 'principal' && room.isLive && (
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-emerald-950 bg-white dark:bg-[#0C1B16] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    শুধু এই ডিভাইসের মাইক্রোফোন পরীক্ষা (অন্যদের কাছে অডিও যায় না)
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleMicTest}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      micTestActive
                        ? 'bg-emerald-700 text-white'
                        : 'border border-slate-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {micTestActive ? (
                      <Mic className="w-3 h-3" />
                    ) : (
                      <MicOff className="w-3 h-3" />
                    )}
                    <span>{micTestActive ? 'লোকাল মাইক পরীক্ষা চলছে' : 'লোকাল মাইক পরীক্ষা'}</span>
                  </button>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-emerald-950 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-150"
                    style={{ width: `${micTestActive ? micLevel : 8}%` }}
                  />
                </div>
                {micInfo && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                    {micInfo}
                  </p>
                )}
              </div>
            )}

            {role === 'student' && currentStudent && room.isLive && (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    studentMicState === 'hand_raised'
                      ? 'bg-amber-600 text-white'
                      : 'bg-white dark:bg-[#0C1B16] border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span>
                    {studentMicState === 'hand_raised'
                      ? 'হাত তোলা হয়েছে ✓'
                      : 'সার্ভার যুক্ত হলে হাত তুলুন'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    studentMicState === 'speaking'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {studentMicState === 'speaking' ? (
                    <Mic className="w-3.5 h-3.5" />
                  ) : (
                    <MicOff className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {studentMicState === 'speaking'
                      ? 'তিলাওয়াত চলছে (মিউট করুন)'
                      : 'সার্ভার যুক্ত হলে মাইক চালু হবে'}
                  </span>
                </button>
              </div>
            )}

            {/* Participants List */}
            <div className="border border-slate-200 dark:border-emerald-950 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-[#08130F] border-b border-slate-100 dark:border-emerald-950 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
                <span>
                  {room.isLive
                    ? `ব্যাচের অংশগ্রহণকারী (${toBnDigits(batchStudents.length)} জন)`
                    : `এনলিস্টেড ছাত্র (${toBnDigits(batchStudents.length)} জন)`}
                </span>
                <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  {room.isLive ? 'ভিডিও নিষ্ক্রিয়' : 'সেশন বন্ধ · প্রাক-ক্লাস তালিকা'}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-emerald-950/60 max-h-[260px] overflow-y-auto">
                {batchStudents.map((stu) => {
                  const stMic = room.isLive ? (room.micStates[stu.id] ?? 'muted') : 'muted';
                  const isActive = room.isLive && room.activeReciterStudentId === stu.id;
                  return (
                    <div
                      key={stu.id}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${
                        isActive ? 'bg-emerald-50/80 dark:bg-emerald-950/40' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {toBnDigits(String(stu.roll).padStart(2, '0'))}. {stu.nameBn}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {formatSurahRangeBn(
                            stu.assignedSurahId,
                            stu.assignedFromAyah,
                            stu.assignedToAyah
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {room.isLive ? (
                          stMic === 'speaking' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              <Volume2 className="w-3.5 h-3.5" /> পড়ছে
                            </span>
                          ) : stMic === 'hand_raised' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              <Hand className="w-3.5 h-3.5" /> হাত তুলেছে
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <MicOff className="w-3.5 h-3.5" /> মিউট
                            </span>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400">এনলিস্টেড</span>
                        )}
                        {role === 'ustad' && room.isLive && (
                          <button
                            type="button"
                            disabled
                            className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                              stMic === 'speaking'
                                ? 'bg-slate-200 dark:bg-emerald-900 text-slate-800 dark:text-white'
                                : 'bg-emerald-700 text-white'
                            }`}
                            title="এটি অ্যাপের তালিকায় পড়ার পালা চিহ্নিত করে; Jitsi-তে শিক্ষার্থীকে নিজের মাইক চালু করতে হবে।"
                          >
                            নিজস্ব অডিও সার্ভার অপেক্ষমাণ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Section: Academy lesson and controls; Jitsi remains separate */}
          <section className="lg:col-span-7 space-y-4">
            {room.isLive ? (
              <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-emerald-950 bg-slate-50/60 dark:bg-[#08130F] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-emerald-950">
                  <div>
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {role === 'student' ? 'আপনার নির্ধারিত পড়া' : 'বর্তমানে পড়া শোনাচ্ছেন'}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {displayStudent
                        ? `${displayStudent.nameBn} — ${displaySubjectLabel}: ${displayAssignmentLabel}`
                        : 'কোনো ছাত্র নির্বাচিত নেই'}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {displaySubject !== 'qaida' && <button
                      type="button"
                      onClick={() => {
                        const a = sampleAudioRef.current;
                        if (a) {
                          if (isSamplePlaying) a.pause();
                          else a.play().catch(() => {});
                        }
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isSamplePlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isSamplePlaying
                          ? 'অডিও বিরতি'
                          : role === 'principal'
                            ? 'নীরবে তিলাওয়াত শুনুন'
                            : 'লাইভ অডিও নমুনা শুনুন'}
                      </span>
                    </button>}

                    {role === 'student' && displaySubject !== 'qaida' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (hiddenExamMode) {
                            if (peekTimer === 0) setPeekTimer(4);
                          } else {
                            setHiddenExamMode(true);
                            setPeekTimer(0);
                          }
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isBlurredForStudent ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {peekTimer > 0
                            ? `দেখা যাচ্ছে (${toBnDigits(peekTimer)} সে.)`
                            : hiddenExamMode
                              ? '৪ সে. উঁকি দিন'
                              : 'মুখস্থ ঢাকুন'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative min-h-[180px]">
                  <div
                    className={`space-y-3 transition-all ${
                      isBlurredForStudent ? 'blur-[8px] select-none opacity-65 pointer-events-none' : ''
                    }`}
                  >
                    {displaySubject === 'qaida' ? (
                      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 text-sm text-emerald-900 dark:text-emerald-100">
                        <div className="font-bold">{displayAssignmentLabel}</div>
                        <p className="mt-1 text-xs leading-relaxed">এই লাইভ সেশনে নির্ধারিত কায়দা পাঠটি সরাসরি ওস্তাদকে পড়ে শোনান। কুরআনের আয়াতের নমুনা এখানে দেখানো হচ্ছে না।</p>
                      </div>
                    ) : displayVerses.map((v) => (
                      <div
                        key={v.verseNumber}
                        className="pb-3 border-b border-slate-200/70 dark:border-emerald-950/60 last:border-b-0 last:pb-0"
                      >
                        <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 mb-1 tabular-nums">
                          আয়াত {toBnDigits(displayStudent?.assignedSurahId ?? 67)}:
                          {toBnDigits(v.verseNumber)}
                        </div>
                        <p
                          dir="rtl"
                          className="text-right text-xl sm:text-2xl leading-[2.1] text-slate-900 dark:text-slate-100"
                          style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                        >
                          {v.arabic}
                        </p>
                      </div>
                    ))}
                  </div>

                  {isBlurredForStudent && displayVerses.length > 0 && (
                    <div className="absolute inset-0 flex items-center justify-center p-4 text-center">
                      <div className="bg-white/95 dark:bg-[#0A1713]/95 border border-slate-200 dark:border-emerald-900 rounded-xl p-4 shadow-sm max-w-xs">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          মুখস্থ মোডে পড়া শোনান
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                          লাইভ ক্লাসেও মুখস্থ যাচাইয়ের জন্য আয়াত অস্পষ্ট রাখা হয়েছে।
                        </p>
                        <button
                          type="button"
                          onClick={() => setHiddenExamMode(false)}
                          className="mt-2.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
                        >
                          শুধু দেখার জন্য মুখস্থ মোড খুলুন
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-xl border border-slate-200 dark:border-emerald-950 bg-slate-50/70 dark:bg-[#08130F] space-y-3 text-center">
                <div className="w-11 h-11 rounded-2xl bg-slate-200/70 dark:bg-emerald-950 flex items-center justify-center mx-auto text-slate-600 dark:text-emerald-300">
                  <MicOff className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {ustad.batchNameBn}-এর লাইভ সেশন এখন বন্ধ আছে
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    নির্ধারিত সময়: <strong>{ustad.batchScheduleBn}</strong> · মোট এনলিস্টেড ছাত্র:{' '}
                    {toBnDigits(batchStudents.length)} জন
                  </p>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  সেশন বন্ধ থাকায় এখন কোনো ছাত্র হাত তোলেনি বা লাইভ তিলাওয়াত করছে না। বাম পাশে এই ব্যাচের এনলিস্টেড ছাত্র তালিকা ও তাদের নির্ধারিত পড়া দেখতে পাচ্ছেন। সেশন শুরু হলে এখান থেকেই নীরবে তিলাওয়াত শুনতে পারবেন।
                </p>
                {role === 'ustad' && onToggleRoomLive && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onToggleRoomLive(ustad.id, true)}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Radio className="w-4 h-4" />
                      <span>এখনই লাইভ অডিও সেশন চালু করুন</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {room.isLive && role === 'ustad' && displayStudent && onCompleteLivePass && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    তাৎক্ষণিক লাইভ মূল্যায়ন ({displayStudent.nameBn})
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    নম্বর: {toBnDigits(liveScore)}/১০
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={10}
                  step={0.5}
                  value={liveScore}
                  onChange={(e) => setLiveScore(Number(e.target.value))}
                  className="w-full accent-emerald-700 cursor-pointer"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {displaySubject === 'qaida' ? 'পাস দিলে একই কায়দা কারিকুলামের পরবর্তী পাঠ সক্রিয় হবে' : 'পাস দিলে একই বিষয়ের পরবর্তী নির্ধারিত পড়া সক্রিয় হবে'}
                  </span>
                  <button
                    type="button"
                    onClick={handlePassStudent}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{displaySubject === 'qaida' ? 'পাঠ পাস ও পরের কায়দা পাঠ দিন' : 'পড়া পাস ও পরের পাঠ দিন'}</span>
                  </button>
                </div>
                {livePassBanner && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 font-medium">
                    {livePassBanner}
                  </div>
                )}
              </div>
            )}

            {role === 'principal' && onSendNotification && (
              <form
                onSubmit={handleSendPrincipalNote}
                className="p-4 rounded-xl bg-white dark:bg-[#0C1B16] border border-slate-200 dark:border-emerald-950 space-y-2.5"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>
                    {room.isLive
                      ? `শোনার পর শুধুমাত্র এই ওস্তাদকে (${ustad.nameBn}) প্রাইভেট নোট দিন`
                      : `আসন্ন সেশনের জন্য এই ওস্তাদকে (${ustad.nameBn}) প্রাইভেট নির্দেশনা দিন`}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={principalNote}
                    onChange={(e) => setPrincipalNote(e.target.value)}
                    placeholder="যেমন: তাজবীদ ও মাখরাজের দিকে আরেকটু নজর দিন..."
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900 bg-slate-50 dark:bg-[#08130F] text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>প্রাইভেট নোট পাঠান</span>
                  </button>
                </div>
                {principalNoteSent && (
                  <div className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    {principalNoteSent}
                  </div>
                )}
              </form>
            )}

            {room.isLive && (
              <section className="rounded-xl border border-emerald-300 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-emerald-950 dark:text-emerald-100">Dedicated Academy Audio Room</div>
                    <p className="text-xs text-emerald-800 dark:text-emerald-200">Live two-way audio · Camera disabled · Tenant-secured room</p>
                  </div>
                  <span className="rounded-full bg-white/80 dark:bg-slate-900 px-3 py-1 text-xs font-semibold">
                    {audioRoomStatus === 'connected' ? 'Connected' : audioRoomStatus === 'loading' ? 'Connecting…' : audioRoomStatus === 'failed' ? 'Connection failed' : 'Waiting'}
                  </span>
                </div>
                {!getRoomUrl && <p className="text-xs text-amber-800">This preview room has no authenticated Academy audio endpoint.</p>}
                {audioRoomStatus === 'failed' && <p role="alert" className="text-xs text-red-700">{audioRoomError || "Audio room could not connect. Check Academy Jitsi settings and try again."}</p>}
                {audioRoomStatus === 'loading' && <p className="text-xs">{audioRoomError || 'Secure audio room credentials are being requested…'}</p>}
                {audioRoomStatus === 'connected' && <p className="text-xs">{audioParticipantCount} participant(s) connected · Microphone {audioMicMuted ? 'muted' : 'active'}</p>}
                {(audioRoomStatus === 'failed' || audioRoomStatus === 'idle') && getRoomUrl && (
                  <button type="button" className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white" onClick={() => { setSecureRoomUrl(''); setAudioRoomError(''); setAudioRoomStatus('loading'); setRoomRequestVersion(value => value + 1); }}>Reconnect audio</button>
                )}
                {role === 'ustad' && audioParticipants.length > 0 && (
                  <div className="space-y-1 rounded-lg bg-white/70 dark:bg-slate-900/70 p-2 text-xs">
                    <div className="font-semibold">Connected participants</div>
                    {audioParticipants.map(participant => <div key={participant.id} className="flex items-center justify-between gap-2"><span>{participant.name}</span><button type="button" className="rounded bg-amber-700 px-2 py-1 text-white" onClick={() => audioRoomApiRef.current?.executeCommand('muteParticipant', participant.id)}>Mute</button></div>)}
                  </div>
                )}
                <div ref={audioRoomHostRef} className="h-[340px] w-full overflow-hidden rounded-lg bg-slate-950" />
                {role === 'ustad' && audioRoomStatus === 'connected' && (
                  <button type="button" className="rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white" onClick={() => audioRoomApiRef.current?.executeCommand('muteEveryone')}>Mute all participants</button>
                )}
              </section>
            )}
          </section>
        </div>

        {/* Footer */}
        <footer className="px-4 sm:px-6 py-2.5 bg-slate-50 dark:bg-[#08130F] border-t border-slate-200 dark:border-emerald-950 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Headphones className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            তাদাব্বুর লাইভ অডিও ক্লাস · Vartex Engineering (vartexengg.com)
          </span>
          <span>পর্দা ও কম ডেটা-সাশ্রয়ী মোড (ক্যামেরা সম্পূর্ণ নিষ্ক্রিয়)</span>
        </footer>
      </div>
    </div>
  );
};
