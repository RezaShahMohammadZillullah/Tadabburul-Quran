import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HifzPrincipalView } from './HifzPrincipalView';
import { HifzStudentView } from './HifzStudentView';
import { HifzUstadView } from './HifzUstadView';
import {
  formatSurahRangeBn,
  loadFullQuranMap,
  QuranVerseEntry,
  getJuzLabelBn,
  HifzHidePercent,
  HifzLessonType,
  HifzLiveRoom,
  HifzNotification,
  HifzStorageConfig,
  HifzStudent,
  HifzSubmission,
  HifzUstad,
  MicStateKind,
  SubmissionStatus,
  WordMarkKind,
} from '../../data/hifzDemoData';

type AcademyRole = 'principal' | 'ustad' | 'student' | 'vartex_admin';
type AcademyUser = { id: number; role: AcademyRole; display_name: string; academy_id: number; academy_name?: string; academy_code?: string };
type RosterItem = {
  id?: number; user_id?: number; display_name: string; email?: string | null; phone?: string | null;
  roll?: string | null; level?: string | null; status?: string; account_status?: string;
  ustad_user_id?: number | null; ustad_name?: string | null; guardian_phone?: string | null;
  specialty?: string | null;
};
type Lesson = {
  id: number; student_user_id: number; student_name: string; student_roll?: string | null;
  lesson_type: 'new_sabaq' | 'sabqi' | 'amukhta'; subject?: 'qaida' | 'quran' | 'hifz'; qaida_lesson_number?: number | null; surah_id: number; from_ayah: number; to_ayah: number;
  due_date?: string | null; notes?: string | null; status: string; created_at?: string;
};
type Recitation = {
  id: number; audio_id?: string | null; lesson_id: number; student_user_id: number;
  student_name: string; student_roll?: string | null; lesson_type: string; subject?: 'qaida' | 'quran' | 'hifz'; qaida_lesson_number?: number | null; surah_id: number;
  from_ayah: number; to_ayah: number; status: string; score?: number | null;
  review_note?: string | null; submitted_at: string; listened_at?: string | null;
  peek_count?: number; hidden_mushaf_used?: number; hide_percent_used?: number;
  duration_sec?: number; file_size_kb?: number; audio_source_type?: 'recorded' | 'sample';
  marks?: Array<{ category: string; ayah_number?: number; word_position?: number; note: string }>;
};
type Notice = {
  id: number; title?: string; body: string; sender_name?: string; sender_role?: string;
  read_at?: string | null; created_at: string;
};
type RequestFn = (path: string, method?: string, body?: unknown, csrf?: string) => Promise<any>;

interface Props {
  user: AcademyUser;
  lang?: 'bn' | 'en';
  students: RosterItem[];
  ustads: RosterItem[];
  lessons: Lesson[];
  recitations: Recitation[];
  notifications: Notice[];
  storageSummary?: any;
  driveStatus?: any;
  csrf: string;
  apiUrl: (path: string) => string;
  request: RequestFn;
  refresh: () => Promise<void>;
  onConnectStorage?: () => void;
}

const lessonTypeFromApi = (value: string): HifzLessonType =>
  value === 'sabqi' ? 'সবকী' : value === 'amukhta' ? 'আমুখতা' : 'নতুন সবক';
const lessonTypeToApi = (value: HifzLessonType): Lesson['lesson_type'] =>
  value === 'সবকী' ? 'sabqi' : value === 'আমুখতা' ? 'amukhta' : 'new_sabaq';
const statusFromApi = (value: string): SubmissionStatus =>
  value === 'reviewed' ? 'reviewed' : value === 'needs_revision' ? 'retry' : 'pending';
const validHidePercent = (value: unknown): HifzHidePercent =>
  value === 20 || value === 50 || value === 100 ? value : 0;
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('bn-BD');
};

export const HifzAcademyLiveWorkspace: React.FC<Props> = ({
  user, lang = 'bn', students, ustads, lessons, recitations, notifications, storageSummary, driveStatus,
  csrf, apiUrl, request, refresh, onConnectStorage,
}) => {
  const refreshRef = useRef(refresh);
  useEffect(() => { refreshRef.current = refresh; }, [refresh]);
  const academyCode = user.academy_code || new URLSearchParams(window.location.search).get('academy') || '';
  const getAudioRoomUrl = useCallback(async (ustadId: string) => {
    const result = await request('/hifz/live-rooms/' + encodeURIComponent(ustadId) + '/room');
    if (!result.roomUrl) throw new Error('Secure audio room URL was not returned by the server.');
    return String(result.roomUrl);
  }, [request]);
  const [fullQuranMap, setFullQuranMap] = useState<Record<string, QuranVerseEntry> | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState(String(user.id));
  const [activeUstadId, setActiveUstadId] = useState(user.role === 'ustad' ? String(user.id) : 'all');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState('');
  const [localStorageConfig, setLocalStorageConfig] = useState<HifzStorageConfig>({
    academyNameBn: user.academy_name || 'তাদাব্বুরুল কুরআন একাডেমি',
    academyCode,
    storageMode: driveStatus?.connected ? 'gdrive' : 'server',
    retentionHours: 48,
    gdriveEmail: driveStatus?.connectedEmail || '',
    gdriveFolderName: 'Academy Audio Archive',
    gdriveConnected: Boolean(driveStatus?.connected),
    liveAudioEngine: 'jitsi-vps',
    customVpsJitsiDomain: '',
  });
  useEffect(() => {
    let active = true;
    loadFullQuranMap().then(map => { if (active) setFullQuranMap(map); });
    return () => { active = false; };
  }, []);

  const ustadDirectory = useMemo<HifzUstad[]>(() => ustads.map((item, index) => ({
    id: String(item.user_id ?? item.id ?? ''),
    nameBn: item.display_name,
    specialtyBn: item.specialty || 'হিফজ ও কুরআন শিক্ষা',
    phone: item.phone || '',
    batchNameBn: 'ব্যাচ ' + String(index + 1),
    batchScheduleBn: 'একাডেমি নির্ধারিত সময়',
    whatsappGroupUrl: '',
  })).filter(item => item.id), [ustads]);

  const activeLessonsByStudent = useMemo(() => {
    const map = new Map<number, Partial<Record<Lesson['lesson_type'], Lesson>>>();
    for (const lesson of lessons) {
      if (lesson.status !== 'active') continue;
      const studentId = Number(lesson.student_user_id);
      const current = map.get(studentId) || {};
      if (!current[lesson.lesson_type]) current[lesson.lesson_type] = lesson;
      map.set(studentId, current);
    }
    return map;
  }, [lessons]);

  const hifzStudents = useMemo<HifzStudent[]>(() => students.map((item, index) => {
    const id = Number(item.user_id ?? item.id);
    const assignments = activeLessonsByStudent.get(id) || {};
    // Qaida is a separate curriculum but shares the API's lesson_type values.
    // Prefer its active lesson for the Student's current learning screen; once
    // the Ustad passes it, the existing Quran/Hifz assignment becomes visible again.
    const activeQaidaLesson = lessons.find(candidate =>
      Number(candidate.student_user_id) === id &&
      candidate.status === 'active' &&
      candidate.subject === 'qaida'
    );
    const lesson = activeQaidaLesson || assignments.new_sabaq || assignments.sabqi || assignments.amukhta ||
      lessons.find(candidate => Number(candidate.student_user_id) === id);
    const surahId = assignments.new_sabaq?.surah_id ?? lesson?.surah_id ?? 1;
    const fromAyah = assignments.new_sabaq?.from_ayah ?? lesson?.from_ayah ?? 1;
    const toAyah = assignments.new_sabaq?.to_ayah ?? lesson?.to_ayah ?? 7;
    const sabqi = assignments.sabqi;
    const amukhta = assignments.amukhta;
    const rollNumber = Number.parseInt(String(item.roll ?? ''), 10);
    return {
      id: String(id),
      roll: Number.isFinite(rollNumber) && rollNumber > 0 ? rollNumber : index + 1,
      nameBn: item.display_name,
      ustadId: item.ustad_user_id ? String(item.ustad_user_id) : '',
      paraBn: getJuzLabelBn(surahId, fromAyah),
      assignedSurahId: surahId,
      assignedFromAyah: fromAyah,
      assignedToAyah: toAyah,
      assignedLessonType: lessonTypeFromApi(assignments.new_sabaq ? 'new_sabaq' : lesson?.lesson_type || 'new_sabaq'),
      sabakiSurahId: sabqi?.surah_id,
      sabakiFromAyah: sabqi?.from_ayah,
      sabakiToAyah: sabqi?.to_ayah,
      amukhtaSurahId: amukhta?.surah_id,
      amukhtaFromAyah: amukhta?.from_ayah,
      amukhtaToAyah: amukhta?.to_ayah,
      guardianPhone: item.guardian_phone || '',
      curriculumSubject: lesson?.subject || 'hifz',
      qaidaLessonNumber: lesson?.qaida_lesson_number || undefined,
      qaidaCurriculum: lesson?.notes?.startsWith('curriculum:')
        ? (lesson.notes.slice('curriculum:'.length) as 'nadia' | 'noorani' | 'adult20')
        : undefined,
    };
  }), [students, lessons, activeLessonsByStudent]);

  const hifzSubmissions = useMemo<HifzSubmission[]>(() => recitations.map(item => {
    const marks: Record<string, WordMarkKind> = {};
    for (const mark of item.marks || []) {
      if (mark.ayah_number && mark.word_position) {
        marks[`${mark.ayah_number}-${Math.max(0, mark.word_position - 1)}`] =
          mark.category === 'tajwid' ? 'tajweed' : 'major';
      }
    }
    const submitted = item.submitted_at || '';
    return {
      id: String(item.id),
      studentId: String(item.student_user_id),
      surahId: Number(item.surah_id),
      fromAyah: Number(item.from_ayah),
      toAyah: Number(item.to_ayah),
      lessonType: lessonTypeFromApi(item.lesson_type),
      curriculumSubject: item.subject || 'hifz',
      qaidaLessonNumber: item.qaida_lesson_number || undefined,
      submittedAtLabel: dateLabel(submitted),
      listenedAt: item.listened_at || null,
      createdAtMs: Date.parse(submitted) || 0,
      durationSec: Number(item.duration_sec || 0),
      fileSizeKb: Number(item.file_size_kb || 0),
      peekCount: Number(item.peek_count || 0),
      hiddenMushafUsed: Boolean(item.hidden_mushaf_used),
      hidePercentUsed: validHidePercent(item.hide_percent_used),
      audioUrl: item.audio_id ? apiUrl('/audio/' + item.audio_id) : '',
      audioSourceType: item.audio_source_type === 'sample' ? 'sample' : 'recorded',
      status: statusFromApi(item.status),
      score: item.score === null || item.score === undefined ? null : Number(item.score) / 10,
      wordMarks: marks,
      ustadNote: item.review_note || '',
      nextSabaqBn: '',
      autoDeleteHoursLeft: 48,
    };
  }), [recitations, apiUrl]);

  const hifzNotifications = useMemo<HifzNotification[]>(() => notifications.map(item => ({
    id: String(item.id),
    targetType: user.role === 'ustad' ? 'ustad' : 'student',
    targetId: String(user.id),
    senderRole: item.sender_role === 'principal' ? 'principal' : 'ustad',
    senderNameBn: item.sender_name || 'একাডেমি',
    messageBn: item.body || item.title || '',
    createdAtLabel: dateLabel(item.created_at),
  })), [notifications, user.id, user.role]);

  const [liveRooms, setLiveRooms] = useState<Record<string, HifzLiveRoom>>({});
  const [liveRoomNotice, setLiveRoomNotice] = useState('');
  useEffect(() => {
    setLiveRooms(previous => {
      const next = { ...previous };
      for (const ustad of ustadDirectory) {
        if (!next[ustad.id]) next[ustad.id] = {
          ustadId: ustad.id, isLive: false, startedAtLabel: 'সেশন এখন বন্ধ',
          activeReciterStudentId: null, micStates: {},
        };
      }
      return next;
    });
  }, [ustadDirectory]);
  useEffect(() => {
    let active = true;
    const refreshHifzRooms = async () => {
      try {
        const result = await request('/hifz/live-rooms');
        if (!active) return;
        const items = Array.isArray(result.items) ? result.items : [];
        setLiveRooms(previous => {
          const next = { ...previous };
          for (const item of items) {
            const ustadId = String(item.ustad_user_id);
            const isLive = Boolean(item.is_live);
            next[ustadId] = {
              ...(previous[ustadId] || { ustadId, activeReciterStudentId: null, micStates: {} }),
              ustadId,
              isLive,
              startedAtLabel: isLive && item.started_at ? `লাইভ শুরু · ${dateLabel(item.started_at)}` : 'সেশন এখন বন্ধ',
            };
          }
          if (user.role === 'principal') {
            for (const ustad of ustadDirectory) {
              if (!items.some((item: any) => String(item.ustad_user_id) === ustad.id)) {
                next[ustad.id] = {
                  ...(previous[ustad.id] || { ustadId: ustad.id, activeReciterStudentId: null, micStates: {} }),
                  ustadId: ustad.id, isLive: false, startedAtLabel: 'সেশন এখন বন্ধ',
                };
              }
            }
          }
          return next;
        });
      } catch {
        // Keep the last successful room status if the network is temporarily unavailable.
      }
    };
    void refreshHifzRooms();
    const timer = window.setInterval(() => { void refreshHifzRooms(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user.id, user.role]);

  useEffect(() => {
    if (user.role !== 'ustad' || !liveRooms[String(user.id)]?.isLive) return;
    const heartbeat = async () => {
      try {
        await request(`/hifz/live-rooms/${user.id}/heartbeat`, 'POST', {}, csrf);
      } catch {
        // A later heartbeat can recover a temporary network interruption.
      }
    };
    void heartbeat();
    const timer = window.setInterval(() => { void heartbeat(); }, 30000);
    return () => window.clearInterval(timer);
  }, [user.id, user.role, liveRooms[String(user.id)]?.isLive, csrf]);

  useEffect(() => {
    if (user.role === 'student') setSelectedStudentId(String(user.id));
    if (user.role === 'ustad') setActiveUstadId(String(user.id));
  }, [user.id, user.role]);

  useEffect(() => {
    if (recitations.length && !recitations.some(item => String(item.id) === selectedSubmissionId)) {
      setSelectedSubmissionId(String(recitations[0].id));
    }
  }, [recitations, selectedSubmissionId]);

  useEffect(() => {
    setLocalStorageConfig(previous => ({
      ...previous,
      academyNameBn: user.academy_name || previous.academyNameBn,
      academyCode: user.academy_code || previous.academyCode,
      storageMode: driveStatus?.connected ? 'gdrive' : 'server',
      gdriveConnected: Boolean(driveStatus?.connected),
      gdriveEmail: driveStatus?.connectedEmail || '',
      retentionHours: storageSummary?.retention_hours === 24 || storageSummary?.retention_hours === 72
        ? storageSummary.retention_hours : 48,
    }));
  }, [driveStatus, storageSummary, user.academy_name, user.academy_code]);

  const submitRecitation = async (payload: {
    studentId: string; surahId: number; fromAyah: number; toAyah: number; lessonType: HifzLessonType;
    curriculumSubject?: 'qaida' | 'quran' | 'hifz'; durationSec: number; fileSizeKb: number; peekCount: number; hiddenMushafUsed: boolean;
    hidePercentUsed: HifzHidePercent; audioUrl: string; audioSourceType: 'recorded' | 'sample'; audioBlob?: Blob;
  }) => {
    const studentId = Number(payload.studentId);
    const lesson = lessons.find(item => Number(item.student_user_id) === studentId && item.status === 'active' && item.lesson_type === lessonTypeToApi(payload.lessonType) && (item.subject || 'hifz') === (payload.curriculumSubject || 'hifz'));
    if (!lesson) throw new Error('আপনার জন্য কোনো সক্রিয় পাঠ নির্ধারিত নেই। Ustad-এর সঙ্গে যোগাযোগ করুন।');
    if (payload.audioSourceType !== 'recorded' || !payload.audioBlob) {
      throw new Error('বাস্তব তিলাওয়াতের অডিও রেকর্ড বা আপলোড করে জমা দিন।');
    }
    if (Number(lesson.surah_id) !== payload.surahId ||
        Number(lesson.from_ayah) !== payload.fromAyah ||
        Number(lesson.to_ayah) !== payload.toAyah ||
        lessonTypeFromApi(lesson.lesson_type) !== payload.lessonType) {
      throw new Error('জমা দেওয়ার আয়াতের পরিসর আপনার সক্রিয় নির্ধারিত পাঠের সঙ্গে মিলছে না। Ustad-এর সঙ্গে যোগাযোগ করুন।');
    }
    let audioId = '';
    if (payload.audioBlob && payload.audioSourceType === 'recorded') {
      const form = new FormData();
      const recordedMime = payload.audioBlob.type.toLowerCase();
      const extension = recordedMime.includes('ogg') ? 'ogg' :
        recordedMime.includes('mp4') ? 'm4a' : 'webm';
      form.append('audio', payload.audioBlob, 'hifz-recitation.' + extension);
      const response = await fetch(apiUrl('/audio'), {
        method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf }, body: form,
      });
      const uploaded = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(uploaded.message || uploaded.error || 'অডিও আপলোড হয়নি');
      audioId = uploaded.audioId || '';
    }
    await request('/hifz/recitations', 'POST', {
      lessonId: lesson.id, audioId, studentNote: '',
      peekCount: payload.peekCount, hiddenMushafUsed: payload.hiddenMushafUsed,
      hidePercentUsed: payload.hidePercentUsed, durationSec: payload.durationSec,
      fileSizeKb: payload.fileSizeKb, audioSourceType: payload.audioSourceType,
    }, csrf);
    await refresh();
  };

  const markRecitationListened = async (submissionId: string) => {
    try {
      await request(`/hifz/recitations/${submissionId}/listened`, 'POST', {}, csrf);
      await refresh();
    } catch (error) {
      console.error('Could not save completed listening status', error);
    }
  };

  const saveReview = async (submissionId: string, review: {
    score: number; status: SubmissionStatus; wordMarks: Record<string, WordMarkKind>;
    ustadNote: string; nextSabaqBn: string;
    nextRange?: { surahId: number; fromAyah: number; toAyah: number };
  }) => {
    const recitation = recitations.find(item => String(item.id) === submissionId);
    if (!recitation) throw new Error('জমাটি পাওয়া যায়নি। আবার Refresh করুন।');
    const marks = Object.entries(review.wordMarks).map(([key, kind]) => {
      const [ayahNumber, wordIndex] = key.split('-').map(Number);
      return {
        category: kind === 'tajweed' ? 'tajwid' : 'hifz',
        ayahNumber, wordPosition: wordIndex + 1,
        note: kind === 'tajweed' ? 'Tajweed correction' : 'Hifz correction',
      };
    }).filter(mark => Number.isFinite(mark.ayahNumber) && Number.isFinite(mark.wordPosition));
    await request('/hifz/recitations/' + recitation.id, 'PATCH', {
      status: review.status === 'retry' ? 'needs_revision' : 'reviewed',
      score: Math.round(review.score * 10), reviewNote: review.ustadNote, marks,
    }, csrf);
    if (review.status === 'reviewed' && recitation.subject === 'qaida') {
      await request('/hifz/lessons/' + recitation.lesson_id, 'PATCH', { status: 'completed' }, csrf);
    } else if (review.status === 'reviewed' && review.nextRange) {
      await request('/hifz/lessons/' + recitation.lesson_id, 'PATCH', { status: 'completed' }, csrf);
      const currentNewSabaq = lessons.find(item => Number(item.student_user_id) === Number(recitation.student_user_id) && item.status === 'active' && (item.subject || 'hifz') === (recitation.subject || 'hifz'));
      if (currentNewSabaq && currentNewSabaq.id !== recitation.lesson_id) {
        await request('/hifz/lessons/' + currentNewSabaq.id, 'PATCH', { status: 'cancelled' }, csrf);
      }
      await request('/hifz/lessons', 'POST', {
        studentUserId: recitation.student_user_id, subject: recitation.subject || 'hifz', lessonType: 'new_sabaq',
        surahId: review.nextRange.surahId, fromAyah: review.nextRange.fromAyah,
        toAyah: review.nextRange.toAyah, notes: review.nextSabaqBn,
      }, csrf);
    }
    await refresh();
  };

  const updateStudentLesson = async (studentId: string, patch: Partial<HifzStudent>) => {
    const studentUserId = Number(studentId);
    const currentStudent = hifzStudents.find(student => student.id === String(studentId));
    if (user.role === 'ustad' && currentStudent && (
      (patch.nameBn !== undefined && patch.nameBn !== currentStudent.nameBn) ||
      (patch.roll !== undefined && patch.roll !== currentStudent.roll) ||
      (patch.paraBn !== undefined && patch.paraBn !== currentStudent.paraBn) ||
      (patch.guardianPhone !== undefined && patch.guardianPhone !== currentStudent.guardianPhone) ||
      (patch.ustadId !== undefined && patch.ustadId !== currentStudent.ustadId)
    )) {
      throw new Error('নাম, রোল, অভিভাবকের যোগাযোগ ও Ustad assignment Principal-এর অনুমোদিত কাজ।');
    }
    if (patch.ustadId && user.role === 'ustad' && patch.ustadId !== String(user.id)) {
      throw new Error('ওস্তাদ অন্য ওস্তাদের শিক্ষার্থী পুনর্বণ্টন করতে পারবেন না।');
    }
    const subject = patch.curriculumSubject || 'hifz';
    if (subject === 'qaida' || (patch.assignedSurahId && patch.assignedFromAyah && patch.assignedToAyah)) {
      const lessonType = lessonTypeToApi(patch.assignedLessonType || 'নতুন সবক');
      const current = lessons.find(item => Number(item.student_user_id) === studentUserId && item.status === 'active' && (item.subject || 'hifz') === subject);
      if (current) await request('/hifz/lessons/' + current.id, 'PATCH', { status: 'cancelled' }, csrf);
      await request('/hifz/lessons', 'POST', {
        studentUserId, subject, lessonType,
        qaidaLessonNumber: subject === 'qaida' ? (patch.qaidaLessonNumber || 1) : undefined,
        surahId: subject === 'qaida' ? 1 : patch.assignedSurahId,
        fromAyah: subject === 'qaida' ? 1 : patch.assignedFromAyah,
        toAyah: subject === 'qaida' ? 1 : patch.assignedToAyah,
        notes: subject === 'qaida' ? 'curriculum:' + (patch.qaidaCurriculum || currentStudent?.qaidaCurriculum || 'noorani') : subject === 'quran' ? 'Quran recitation assignment' : 'Hifz lesson assignment',
      }, csrf);
      await refresh();
    }
  };

  const assignQaidaStudent = async (
    studentId: string, ustadId: string, lessonNumber: number,
    curriculum: 'nadia' | 'noorani' | 'adult20'
  ) => {
    if (user.role !== 'principal') throw new Error('শুধু Principal শিক্ষার্থীকে ওস্তাদের সঙ্গে পুনর্বণ্টন করতে পারবেন।');
    const student = students.find(item => String(item.user_id ?? item.id) === studentId);
    const ustad = ustads.find(item => String(item.user_id ?? item.id) === ustadId);
    if (!student || !ustad) throw new Error('নির্বাচিত শিক্ষার্থী বা ওস্তাদ এই একাডেমিতে পাওয়া যায়নি।');
    const created = await request('/hifz/lessons', 'POST', {
      studentUserId: Number(studentId), subject: 'qaida', lessonType: 'new_sabaq',
      qaidaLessonNumber: lessonNumber, surahId: 1, fromAyah: 1, toAyah: 1,
      notes: 'curriculum:' + curriculum,
    }, csrf);
    try {
      await request('/students/' + encodeURIComponent(studentId), 'PATCH', { ustadUserId: Number(ustadId) }, csrf);
    } catch (error) {
      if (created?.lessonId) {
        await request('/hifz/lessons/' + created.lessonId, 'PATCH', { status: 'cancelled' }, csrf).catch(() => undefined);
      }
      throw error;
    }
    const activeQaida = lessons.filter(item =>
      Number(item.student_user_id) === Number(studentId) && item.status === 'active' && item.subject === 'qaida'
    );
    for (const lesson of activeQaida) {
      await request('/hifz/lessons/' + lesson.id, 'PATCH', { status: 'cancelled' }, csrf);
    }
    await refresh();
  };

  const sendNotification = async (payload: {
    targetType: 'student' | 'ustad'; targetId: string; senderRole: 'ustad' | 'principal';
    senderNameBn: string; messageBn: string; cascadeScope?: 'cascade' | 'ustad-only';
  }) => {
    let recipients: number[] = [];
    if (payload.targetType === 'ustad') {
      recipients = payload.targetId === 'all'
        ? ustadDirectory.map(item => Number(item.id))
        : [Number(payload.targetId)];
      const shouldCascade = payload.senderRole === 'principal' && payload.cascadeScope !== 'ustad-only';
      if (shouldCascade && payload.targetId === 'all') {
        recipients.push(...students.map(item => Number(item.user_id ?? item.id)));
      } else if (shouldCascade && payload.targetId !== 'all') {
        recipients.push(...students.filter(item => Number(item.ustad_user_id) === Number(payload.targetId)).map(item => Number(item.user_id ?? item.id)));
      }
    } else {
      recipients = payload.targetId === 'all'
        ? students.map(item => Number(item.user_id ?? item.id))
        : [Number(payload.targetId)];
      if (payload.senderRole === 'principal' && payload.targetId !== 'all') {
        const targetStudent = students.find(item => Number(item.user_id ?? item.id) === Number(payload.targetId));
        if (targetStudent?.ustad_user_id) recipients.push(Number(targetStudent.ustad_user_id));
      }
    }
    const unique = [...new Set(recipients.filter(id => id > 0))];
    await Promise.all(unique.map(recipientUserId => request('/notifications', 'POST', {
      recipientUserId, title: 'পড়ার নির্দেশনা', body: payload.messageBn,
    }, csrf)));
    await refresh();
  };

  const dismissNotification = async (id: string) => {
    await request('/notifications/' + id, 'PATCH', { action: 'read' }, csrf);
    await refresh();
  };

  const updateHifzRoomPresence = useCallback(async (ustadId: string, action: 'join' | 'heartbeat' | 'leave') => {
    await request(`/hifz/live-rooms/${ustadId}/presence/${action}`, 'POST', {}, csrf);
    if (action !== 'heartbeat') await refreshRef.current();
  }, [request, csrf]);

  const toggleRoomLive = async (ustadId: string, isLive: boolean) => {
    if (user.role !== 'ustad' || Number(ustadId) !== Number(user.id)) {
      setLiveRoomNotice('শুধু দায়িত্বপ্রাপ্ত Ustad নিজের Hifz live room চালু বা বন্ধ করতে পারবেন।');
      return;
    }
    try {
      await request(`/hifz/live-rooms/${ustadId}`, 'POST', { isLive }, csrf);
      setLiveRooms(previous => ({
        ...previous,
        [ustadId]: {
          ...(previous[ustadId] || { ustadId, activeReciterStudentId: null, micStates: {} }),
          ustadId, isLive,
          startedAtLabel: isLive ? 'লাইভ ক্লাস' : 'সেশন এখন বন্ধ',
        },
      }));
      setLiveRoomNotice('');
    } catch (error) {
      setLiveRoomNotice(error instanceof Error ? error.message : 'লাইভ রুমের অবস্থা সংরক্ষণ হয়নি।');
    }
  };
  const muteAllStudents = (ustadId: string) => {
    setLiveRooms(previous => ({
      ...previous,
      [ustadId]: { ...(previous[ustadId] || { ustadId, isLive: true, startedAtLabel: 'লাইভ ক্লাস', activeReciterStudentId: null, micStates: {} }),
        micStates: Object.fromEntries(hifzStudents.filter(student => student.ustadId === ustadId).map(student => [student.id, 'muted'])) },
    }));
  };
  const setStudentMicState = (ustadId: string, studentId: string, state: MicStateKind, makeActiveReciter?: boolean) => {
    setLiveRooms(previous => ({
      ...previous,
      [ustadId]: {
        ...(previous[ustadId] || { ustadId, isLive: true, startedAtLabel: 'লাইভ ক্লাস', activeReciterStudentId: null, micStates: {} }),
        micStates: { ...(previous[ustadId]?.micStates || {}), [studentId]: state },
        activeReciterStudentId: makeActiveReciter ? studentId : previous[ustadId]?.activeReciterStudentId ?? null,
      },
    }));
  };

  const openSubmissionInUstad = async (submissionId: string) => {
    const submission = hifzSubmissions.find(item => item.id === submissionId);
    if (!submission) throw new Error('জমাটি আর পাওয়া যাচ্ছে না; তালিকা Refresh করুন।');
    const student = hifzStudents.find(item => item.id === submission.studentId);
    if (!student?.ustadId) throw new Error('এই শিক্ষার্থীর সক্রিয় Primary Ustad নির্ধারিত নেই।');
    const ustad = ustadDirectory.find(item => item.id === student.ustadId);
    if (!ustad) throw new Error('দায়িত্বপ্রাপ্ত Ustad-এর account পাওয়া যায়নি।');
    await sendNotification({
      targetType: 'ustad',
      targetId: ustad.id,
      senderRole: 'principal',
      senderNameBn: 'প্রিন্সিপাল',
      messageBn: `প্রিন্সিপাল এই জমাটি পর্যালোচনার অনুরোধ পাঠিয়েছেন: ${student.nameBn} — ${formatSurahRangeBn(submission.surahId, submission.fromAyah, submission.toAyah)}। জমার ID: ${submission.id}`,
      cascadeScope: 'ustad-only',
    });
  };

  const completeLivePass = async (payload: {
    student: HifzStudent; score: number; note: string;
    nextRange: { surahId: number; fromAyah: number; toAyah: number };
  }) => {
    await request('/hifz/live-pass', 'POST', {
      studentUserId: Number(payload.student.id), score: Math.round(payload.score * 10), note: payload.note,
      nextSurahId: payload.nextRange.surahId, nextFromAyah: payload.nextRange.fromAyah,
      nextToAyah: payload.nextRange.toAyah,
    }, csrf);
    await refresh();
  };

  if (user.role === 'vartex_admin') return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
      Vartex Admin-এর জন্য এই প্রতিষ্ঠানভিত্তিক Hifz workspace প্রযোজ্য নয়। Global Academy administration ব্যবহার করুন।
    </div>
  );

  const storageConfig = localStorageConfig;
  // Never render a student's dashboard until the authenticated student's own
  // tenant-scoped profile has loaded. This also prevents another roster row
  // from being used as a fallback during the first render after login.
  const authenticatedStudent = user.role === 'student'
    ? hifzStudents.find(item => item.id === String(user.id))
    : undefined;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{lang === 'bn' ? 'সম্পূর্ণ হিফজ শিক্ষার কর্মক্ষেত্র' : 'Full Hifz Learning Workspace'}</h2>
          <p className="text-xs text-slate-500">{lang === 'bn' ? 'সার্ভারে সংরক্ষিত একাডেমির তথ্য' : 'Server-saved academy data'} · {academyCode}</p>
        </div>

      </div>
      {liveRoomNotice && <div role="status" className="rounded-xl bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">{liveRoomNotice}</div>}
      {user.role === 'student' && (authenticatedStudent ? (
        <HifzStudentView
          lang={lang} allowSampleAudio={false} allowDemoFallback={false} availableLessonTypes={Object.keys(activeLessonsByStudent.get(user.id) || {}).map(value => lessonTypeFromApi(value))} ustads={ustadDirectory} students={[authenticatedStudent]} submissions={hifzSubmissions}
          notifications={hifzNotifications} storageConfig={storageConfig} liveRooms={liveRooms} fullQuranMap={fullQuranMap}
          selectedStudentId={authenticatedStudent.id} onSelectStudentId={() => {}}
          onDismissNotification={id => { void dismissNotification(id); }}
          onSubmitRecitation={submitRecitation} onSetStudentMicState={setStudentMicState} onRoomPresenceChange={updateHifzRoomPresence} getRoomUrl={getAudioRoomUrl}
        />
      ) : (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          আপনার Student profile লোড হচ্ছে অথবা Academy roster-এর সঙ্গে মিলছে না। অনুগ্রহ করে কিছুক্ষণ পর Refresh করুন। সমস্যা থাকলে Principal-এর সঙ্গে যোগাযোগ করুন। অন্য কোনো শিক্ষার্থীর তথ্য দেখানো হবে না।
        </div>
      ))}
      {user.role === 'ustad' && (
        <HifzUstadView
          lang={lang} ustads={ustadDirectory} students={hifzStudents} submissions={hifzSubmissions}
          notifications={hifzNotifications} storageConfig={storageConfig} liveRooms={liveRooms} fullQuranMap={fullQuranMap}
          allowDemoFallback={false} canAddStudent={false} canEditStudentProfile={false} activeUstadId={activeUstadId} onChangeActiveUstadId={setActiveUstadId}
          selectedSubmissionId={selectedSubmissionId} onSelectSubmissionId={setSelectedSubmissionId}
          onSaveReview={saveReview} onMarkListened={markRecitationListened} onUpdateStudent={updateStudentLesson}
          onAddStudent={() => ''} onSendNotification={sendNotification}
          onDismissNotification={id => { void dismissNotification(id); }}
          onToggleRoomLive={toggleRoomLive} onMuteAllStudents={muteAllStudents}
          onSetStudentMicState={setStudentMicState} onCompleteLivePass={completeLivePass} getRoomUrl={getAudioRoomUrl}
        />
      )}
      {user.role === 'principal' && (
        <HifzPrincipalView
          lang={lang} ustads={ustadDirectory} allowDemoFallback={false} showStorageControls={false} enableObserverRooms={true} students={hifzStudents} submissions={hifzSubmissions}
          storageConfig={storageConfig} liveRooms={liveRooms} fullQuranMap={fullQuranMap} storageSummary={storageSummary}
          onUpdateStorageConfig={patch => setLocalStorageConfig(previous => ({ ...previous, ...patch }))}
          onOpenSubmissionInUstad={openSubmissionInUstad} openSubmissionActionLabel="ওস্তাদকে রিভিউ অনুরোধ পাঠান"
          onSendNotification={sendNotification}
          onAssignQaidaStudent={assignQaidaStudent}
          onSetStudentMicState={setStudentMicState} getRoomUrl={getAudioRoomUrl}
        />
      )}
      {user.role === 'principal' && onConnectStorage && (
        <p className="text-xs text-slate-500">{lang === 'bn' ? 'Google Drive ব্যাকআপ সংযোগ নিচের একাডেমি স্টোরেজ নিয়ন্ত্রণ থেকে পরিচালিত হয়।' : 'Google Drive backup connection is managed by the Academy storage controls below.'}</p>
      )}
    </section>
  );
};
