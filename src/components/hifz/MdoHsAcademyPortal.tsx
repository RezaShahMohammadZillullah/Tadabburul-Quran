import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HifzAcademyLiveWorkspace } from './HifzAcademyLiveWorkspace';
import { ForcedPasswordChange, StudentCredentialsManager } from './StudentCredentialsManager';
import { AcademyAccountManagement } from './AcademyAccountManagement';
import { CertificateManager } from './CertificateManager';
import { makeTx, txDoc } from '../../config/localize';
import { IS_COACHING, getCoachingConfig } from '../../config/runtime';

// Coaching edition: hide madrasa-only sections (Quran lesson workspace, prayer-time live schedule, recitation audio storage).
const COACH = IS_COACHING;
const COACHING_CFG = IS_COACHING ? getCoachingConfig() : null;

type ApiUser = { id: number; must_change_password?: number | boolean; role: 'principal' | 'ustad' | 'student' | 'vartex_admin'; display_name: string; academy_id: number; academy_name?: string; academy_code?: string; academy_brand_color?: string; academy_logo_url?: string | null; csrfToken?: string };
type Lesson = { id: number; student_user_id: number; student_name: string; student_roll?: string | null; lesson_type: 'new_sabaq'|'sabqi'|'amukhta'; surah_id: number; from_ayah: number; to_ayah: number; due_date?: string; notes?: string; status: string };
type Recitation = { id: number; audio_id?: string|null; lesson_id: number; student_user_id: number; student_name: string; student_roll?: string | null; lesson_type: string; surah_id: number; from_ayah: number; to_ayah: number; status: string; score?: number; review_note?: string; submitted_at: string; marks?: Array<{category:string;ayah_number?:number;word_position?:number;note:string}> };
type RosterItem = { id?: number; user_id?: number; display_name: string; date_of_birth?: string | null; roll?: string | null; ustad_id?: string; role?: string; level?: string; ustad_user_id?: number; status?: string; account_status?: string };
type LiveSession = { id:number; session_date:string; session_type:'fajr'|'maghrib'|'adhoc'; title?:string|null; starts_at:string; ends_at:string; ustad_user_id?:number|null; ustad_name?:string|null; status:string; room_name:string; recording_audio_id?:string|null };
type AttendanceRow = { id:number; session_id?:number|null; student_user_id:number; student_name:string; roll?:string|null; source:'jitsi'|'whatsapp'|'hifz_live'; record_type?:'live_session'|'hifz_live'; ustad_name?:string|null; status:'pending'|'verified'|'rejected'; checkin_at:string; session_date:string; session_type:string; duration_seconds?:number|null; verification_note?:string|null };
declare global { interface Window { JitsiMeetExternalAPI?: new (domain:string, options:any)=>any } }
const LiveJitsiRoom: React.FC<{roomUrl:string; role:string; lang?:'bn'|'en'; onJoined:()=>void; onLeft:()=>void; onClose:()=>void}> = ({roomUrl,role,lang='bn',onJoined,onLeft,onClose}) => {
 const tx = makeTx(lang === 'bn' ? 'bn' : 'en');
 const host=useRef<HTMLDivElement|null>(null);const apiRef=useRef<any>(null);const [participants,setParticipants]=useState<Array<{participantId:string;displayName:string}>>([]);
 const refreshParticipants=async()=>{try{const list=await apiRef.current?.getParticipantsInfo?.();if(Array.isArray(list))setParticipants(list.map((p:any)=>({participantId:String(p.participantId||p.id),displayName:String(p.displayName||'Participant')})).filter(p=>p.participantId));}catch{/* provider may not expose participant metadata */}};const joinedRef=useRef(onJoined);const leftRef=useRef(onLeft);joinedRef.current=onJoined;leftRef.current=onLeft;
 useEffect(()=>{let api:any=null;let cancelled=false;const start=()=>{if(cancelled||!host.current||!window.JitsiMeetExternalAPI)return;const parsed=new URL(roomUrl);const roomName=decodeURIComponent(parsed.pathname.replace(/^\//,''));api=new window.JitsiMeetExternalAPI(parsed.hostname,{roomName,parentNode:host.current,jwt:parsed.searchParams.get('jwt')||undefined,configOverwrite:{startAudioOnly:true,startWithVideoMuted:true,startWithAudioMuted:role==='principal',prejoinPageEnabled:false,disableDeepLinking:true,toolbarButtons:role==='principal'?['hangup']:['microphone','hangup']},interfaceConfigOverwrite:{TOOLBAR_BUTTONS:role==='principal'?['hangup']:['microphone','hangup']}});apiRef.current=api;api.addListener('videoConferenceJoined',()=>{joinedRef.current();void refreshParticipants();});api.addListener('videoConferenceLeft',()=>leftRef.current());api.addListener('participantJoined',()=>void refreshParticipants());api.addListener('participantLeft',()=>void refreshParticipants());};if(window.JitsiMeetExternalAPI)start();else{let script=document.querySelector<HTMLScriptElement>('script[data-jitsi-external-api]');if(!script){script=document.createElement('script');script.src='https://'+new URL(roomUrl).hostname+'/external_api.js';script.async=true;script.dataset.jitsiExternalApi='true';document.head.appendChild(script);}script.addEventListener('load',start);}return()=>{cancelled=true;try{api?.dispose();apiRef.current=null;}catch{}};},[roomUrl]);
 return <div className="fixed inset-0 z-[120] bg-slate-950 flex flex-col"><div className="p-3 flex justify-between items-center text-white gap-2"><strong>{tx('লাইভ অডিও ক্লাস · Jitsi','Live Audio Class · Jitsi')}</strong><div className="flex gap-2">{role==='ustad'&&<button className="rounded-lg bg-amber-600 px-3 py-2 text-sm" onClick={()=>apiRef.current?.executeCommand('muteEveryone')}>{tx('সব শিক্ষার্থীর মাইক বন্ধ করুন','Mute all students')}</button>}<button className="rounded-lg bg-white/15 px-3 py-2" onClick={onClose}>{tx('বন্ধ করুন','Close')}</button></div></div><div className="flex-1 min-h-0 flex flex-col"><div ref={host} className="flex-1 min-h-0"/>{role==='ustad'&&<div className="max-h-36 overflow-y-auto border-t border-white/10 bg-slate-900 p-2 text-white"><div className="text-xs font-semibold mb-2">{tx('অংশগ্রহণকারী · আলাদা মাইক্রোফোন নিয়ন্ত্রণ','Participants · individual microphone control')}</div>{participants.map(p=><div key={p.participantId} className="flex items-center justify-between gap-2 py-1 text-xs"><span>{p.displayName}</span><button className="rounded-lg bg-amber-700 px-2 py-1" onClick={()=>apiRef.current?.executeCommand('muteParticipant',p.participantId)}>{tx('মাইক বন্ধ','Mute')}</button></div>)}</div>}</div></div>;
};
const todayDateInputValue = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const calculateAge = (dateOfBirth?:string|null) => { if(!dateOfBirth)return ''; const dob=new Date(dateOfBirth+'T00:00:00'); const today=new Date(); let age=today.getFullYear()-dob.getFullYear(); if(today.getMonth()<dob.getMonth()||(today.getMonth()===dob.getMonth()&&today.getDate()<dob.getDate()))age--; return age>=0?age:''; };
const SURAH_NAMES = [
  "আল-ফাতিহা",
  "আল-বাকারা",
  "আলে ইমরান",
  "আন-নিসা",
  "আল-মায়িদা",
  "আল-আনআম",
  "আল-আরাফ",
  "আল-আনফাল",
  "আত-তাওবা",
  "ইউনুস",
  "হুদ",
  "ইউসুফ",
  "আর-রাদ",
  "ইবরাহিম",
  "আল-হিজর",
  "আন-নাহল",
  "আল-ইসরা",
  "আল-কাহফ",
  "মারইয়াম",
  "ত্ব-হা",
  "আল-আম্বিয়া",
  "আল-হাজ্জ",
  "আল-মুমিনুন",
  "আন-নূর",
  "আল-ফুরকান",
  "আশ-শুআরা",
  "আন-নামল",
  "আল-কাসাস",
  "আল-আনকাবুত",
  "আর-রূম",
  "লুকমান",
  "আস-সাজদাহ",
  "আল-আহযাব",
  "সাবা",
  "ফাতির",
  "ইয়াসিন",
  "আস-সাফফাত",
  "সাদ",
  "আয-যুমার",
  "গাফির",
  "ফুসসিলাত",
  "আশ-শূরা",
  "আয-যুখরুফ",
  "আদ-দুখান",
  "আল-জাসিয়া",
  "আল-আহকাফ",
  "মুহাম্মদ",
  "আল-ফাতহ",
  "আল-হুজুরাত",
  "কাফ",
  "আয-যারিয়াত",
  "আত-তূর",
  "আন-নাজম",
  "আল-কামার",
  "আর-রহমান",
  "আল-ওয়াকিয়া",
  "আল-হাদিদ",
  "আল-মুজাদিলা",
  "আল-হাশর",
  "আল-মুমতাহিনা",
  "আস-সাফ",
  "আল-জুমুআ",
  "আল-মুনাফিকুন",
  "আত-তাগাবুন",
  "আত-তালাক",
  "আত-তাহরিম",
  "আল-মুলক",
  "আল-কলম",
  "আল-হাক্কাহ",
  "আল-মাআরিজ",
  "নূহ",
  "আল-জিন",
  "আল-মুযযাম্মিল",
  "আল-মুদ্দাসসির",
  "আল-কিয়ামাহ",
  "আল-ইনসান",
  "আল-মুরসালাত",
  "আন-নাবা",
  "আন-নাযিআত",
  "আবাসা",
  "আত-তাকভির",
  "আল-ইনফিতার",
  "আল-মুতাফফিফিন",
  "আল-ইনশিকাক",
  "আল-বুরুজ",
  "আত-তারিক",
  "আল-আলা",
  "আল-গাশিয়াহ",
  "আল-ফজর",
  "আল-বালাদ",
  "আশ-শামস",
  "আল-লাইল",
  "আদ-দুহা",
  "আশ-শারহ",
  "আত-তিন",
  "আল-আলাক",
  "আল-কদর",
  "আল-বাইয়িনাহ",
  "আয-যিলযাল",
  "আল-আদিয়াত",
  "আল-কারিআহ",
  "আত-তাকাসুর",
  "আল-আসর",
  "আল-হুমাযাহ",
  "আল-ফিল",
  "কুরাইশ",
  "আল-মাউন",
  "আল-কাউসার",
  "আল-কাফিরুন",
  "আন-নাসর",
  "আল-মাসাদ",
  "আল-ইখলাস",
  "আল-ফালাক",
  "আন-নাস"
] as const;
const ACADEMY_CODE = (new URLSearchParams(window.location.search).get('academy') || '').trim().toUpperCase();
// The login form may select an Academy Code different from the URL's initial query.
// Keep authenticated API requests aligned with the server-authenticated tenant.
let ACTIVE_ACADEMY_CODE = ACADEMY_CODE;
const API = `${import.meta.env.BASE_URL}api/router.php?route=`;
const apiUrl = (path: string) => { const [route, query] = path.split('?'); return API + route + (query ? '&' + query : '') + '&academyCode=' + encodeURIComponent(ACTIVE_ACADEMY_CODE); };

async function request(path: string, method = 'GET', body?: unknown, csrf?: string) {
  const response = await fetch(apiUrl(path), {
    method, credentials: 'same-origin',
    headers: { ...(body ? {'Content-Type':'application/json'} : {}), ...(csrf ? {'X-CSRF-Token':csrf} : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || txDoc('অনুরোধ সম্পন্ন হয়নি (','Request failed (') + response.status + ')');
  return data;
}

async function uploadRequest(path: string, file: File, fields: Record<string,string>, csrf: string) {
  const form = new FormData();
  form.append('file', file);
  Object.entries(fields).forEach(([key,value]) => form.append(key,value));
  const response = await fetch(apiUrl(path), {
    method: 'POST', credentials: 'same-origin',
    headers: csrf ? {'X-CSRF-Token':csrf} : {},
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || txDoc('ফাইল Import সম্পন্ন হয়নি (','File import failed (') + response.status + ')');
  return data;
}

export const MdoHsAcademyPortal: React.FC<{onClose?:()=>void;lang?:'bn'|'en';onChangeLang?:(lang:'bn'|'en')=>void;isVisible?:boolean}> = ({onClose,lang='bn',onChangeLang,isVisible=true}) => {
  const txm = makeTx(lang === 'bn' ? 'bn' : 'en'); // usable by handlers/initial state declared before the render-level tx

  const [csrf,setCsrf] = useState('');
  const [user,setUser] = useState<ApiUser|null>(null);
  const [email,setEmail] = useState('');
  const [loginIdentifier,setLoginIdentifier] = useState('');
  const [loginStudentId,setLoginStudentId] = useState('');
  const [loginRole,setLoginRole] = useState<'principal'|'ustad'|'student'|'vartex_admin'>('student');
  const [academyCodeInput,setAcademyCodeInput] = useState(ACADEMY_CODE);
  const [password,setPassword] = useState('');
  const [showPassword,setShowPassword] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [students,setStudents] = useState<RosterItem[]>([]);
  const [lessons,setLessons] = useState<Lesson[]>([]);
  const [recitations,setRecitations] = useState<Recitation[]>([]);
  const [liveSessions,setLiveSessions] = useState<LiveSession[]>([]);
  const [attendance,setAttendance] = useState<AttendanceRow[]>([]);
  const [notifications,setNotifications] = useState<any[]>([]);
  const [overview,setOverview] = useState<any[]>([]);
  const [adminOverview,setAdminOverview] = useState<any|null>(null);
  const [storageSummary,setStorageSummary] = useState<any|null>(null);
  const [driveStatus,setDriveStatus] = useState<any|null>(null);
  const [progress,setProgress] = useState<any|null>(null);
  const [notificationTarget,setNotificationTarget] = useState('');
  const [notificationTitle,setNotificationTitle] = useState(txm('পড়ার নির্দেশনা','Study instruction'));
  const [notificationBody,setNotificationBody] = useState('');
  const [liveSettings,setLiveSettings] = useState<any>({latitude:23.8103,longitude:90.4125,timezone:'Asia/Dhaka',prayer_method:1,whatsapp_group_url:'',attendance_open_minutes:30,minimum_attendance_minutes:15});
  const [activeRoom,setActiveRoom] = useState<{sessionId:number;roomUrl:string}|null>(null);
  const [recordingFile,setRecordingFile] = useState<File|null>(null);
  const [deviceNoticePermission,setDeviceNoticePermission] = useState(typeof Notification!=='undefined'?Notification.permission:'unsupported');
  const portalScrollRef = useRef<HTMLDivElement|null>(null);
  // One tenant-scoped scroll checkpoint is shared across panel roles. The portal stays mounted
  // while the Main App is open; this checkpoint also restores the exact dashboard position
  // after a browser reload, once authenticated content has rendered.
  const portalScrollKey = 'tadabbur_academy_portal_scroll_' + (ACADEMY_CODE || user?.academy_code || 'default');
  const scrollRestoreDoneRef = useRef(false);
  const savePortalScroll = useCallback((value?: number) => {
    const current = value ?? portalScrollRef.current?.scrollTop ?? 0;
    try { sessionStorage.setItem(portalScrollKey, String(current)); } catch { /* storage may be unavailable */ }
  }, [portalScrollKey]);
  useEffect(() => {
    if (!isVisible || scrollRestoreDoneRef.current) return;
    let cancelled = false;
    const saved = Number(sessionStorage.getItem(portalScrollKey) || 0);
    if (!Number.isFinite(saved) || saved <= 0) { scrollRestoreDoneRef.current = true; return; }
    const restore = (attempt: number) => {
      if (cancelled || scrollRestoreDoneRef.current) return;
      const node = portalScrollRef.current;
      if (node) {
        const maxScroll = Math.max(0, node.scrollHeight - node.clientHeight);
        if (maxScroll >= saved - 2 || attempt >= 8) {
          node.scrollTop = Math.min(saved, maxScroll);
          if (maxScroll >= saved - 2 || attempt >= 8) scrollRestoreDoneRef.current = true;
        }
      }
      if (!scrollRestoreDoneRef.current && attempt < 8) {
        window.setTimeout(() => requestAnimationFrame(() => restore(attempt + 1)), 120);
      }
    };
    requestAnimationFrame(() => restore(0));
    return () => { cancelled = true; };
  }, [isVisible, portalScrollKey, user?.id, students.length, lessons.length, recitations.length, attendance.length, notifications.length, progress]);
  useEffect(() => {
    const persist = () => savePortalScroll();
    window.addEventListener('pagehide', persist);
    return () => window.removeEventListener('pagehide', persist);
  }, [savePortalScroll]);
  const seenSubmissionIds=useRef<Set<number>>(new Set());
  const notificationPollStarted=useRef(false);
  const [ustads,setUstads] = useState<RosterItem[]>([]);
  const [studentId,setStudentId] = useState('');
  const [lessonType,setLessonType] = useState<'new_sabaq'|'sabqi'|'amukhta'>('new_sabaq');
  const [surah,setSurah] = useState('1');
  const [from,setFrom] = useState('1');
  const [to,setTo] = useState('7');
  const [due,setDue] = useState('');
  const [notes,setNotes] = useState('');
  const [livePassScore,setLivePassScore] = useState('85');
  const [livePassNote,setLivePassNote] = useState('');
  const [adhocClassTitle,setAdhocClassTitle] = useState('');
  const [adhocClassDuration,setAdhocClassDuration] = useState('60');
  const [adhocClassUstad,setAdhocClassUstad] = useState('');
  const [nextPassSurah,setNextPassSurah] = useState('1');
  const [nextPassFrom,setNextPassFrom] = useState('1');
  const [nextPassTo,setNextPassTo] = useState('5');
  const [selectedLesson,setSelectedLesson] = useState('');
  const [score,setScore] = useState('85');
  const [reviewNote,setReviewNote] = useState('');
  const [markCategory,setMarkCategory] = useState('tajwid');
  const [markAyah,setMarkAyah] = useState('');
  const [markWord,setMarkWord] = useState('');
  const [markNote,setMarkNote] = useState('');
  const [recitationFile,setRecitationFile] = useState<File|null>(null);
  const [approvals,setApprovals] = useState<any[]>([]);
  const [approvalUstadSelections,setApprovalUstadSelections] = useState<Record<number,string>>({});
  const [academies,setAcademies] = useState<any[]>([]);
  const [newAcademyName,setNewAcademyName] = useState('');
  const [registerMode,setRegisterMode] = useState(false);
  const [registerRole,setRegisterRole] = useState<'principal'|'ustad'|'student'>('principal');
  const [registerName,setRegisterName] = useState('');
  const [registerPhone,setRegisterPhone] = useState('');
  const [registerDateOfBirth,setRegisterDateOfBirth] = useState('');
  const [contactRequests,setContactRequests] = useState<any[]>([]);
  const [contactEmail,setContactEmail] = useState('');
  const [contactPhone,setContactPhone] = useState('');
  const [contactApplicantType,setContactApplicantType] = useState<'student'|'guardian'|'ustad'>('student');
  const [contactApplicantName,setContactApplicantName] = useState('');
  const [brandingName,setBrandingName] = useState('');
  const [brandingColor,setBrandingColor] = useState('#065F46');
  const [brandingLogoUrl,setBrandingLogoUrl] = useState('');

  const refresh = useCallback(async (role: ApiUser['role']) => {
    if (role === 'vartex_admin') {
      const [queue, academyList, stats] = await Promise.all([request('/approvals'), request('/admin/academies'), request('/admin/overview')]);
      setApprovals(queue.items || []);
      setAcademies(academyList.items || []);
      setAdminOverview(stats.overview || null);
      return;
    }
    try { const contactQueue = await request('/contact-change-requests'); setContactRequests(contactQueue.items || []); } catch { setContactRequests([]); }
    const tasks: Promise<any>[] = [
      request('/hifz/lessons'), request('/hifz/recitations'), request('/students'),
      request('/live/sessions'), request('/live/attendance'), request('/live/settings'),
      request('/notifications'), request('/ustads'),
      role === 'student' ? Promise.resolve({ items: [] }) : request('/hifz/overview'),
    ];
    if (role === 'principal') tasks.push(request('/approvals'));
    const values = await Promise.all(tasks);
    setLessons(values[0].items || []);
    setRecitations(values[1].items || []);
    const roster = values[2].items || [];
    setStudents(roster);
    setLiveSessions(values[3]?.items || []);
    setAttendance(values[4]?.items || []);
    setLiveSettings(values[5]?.settings || liveSettings);
    setNotifications(values[6]?.items || []);
    setUstads(values[7]?.items || []);
    setOverview(values[8]?.items || []);
    if (role === 'principal') {
      setApprovals(values[9]?.items || []);
      try {
        const [drive, storage] = await Promise.all([request('/drive/status'), request('/storage/summary')]);
        setDriveStatus(drive); setStorageSummary(storage.storage || null);
      } catch { /* storage widgets remain available on next refresh */ }
    }
    if (role !== 'student') {
      if (!studentId && roster[0]) setStudentId(String(roster[0].user_id ?? roster[0].id));
    } else {
      try { setProgress(await request('/hifz/progress')); } catch { setProgress(null); }
    }
  }, [studentId]);

  const loadSession = useCallback(async () => {
    const token = await request('/csrf');
    setCsrf(token.csrfToken);
    try {
      const session = await request('/auth/me');
      const current = session.user || session;
      if (current?.role && ['principal','ustad','student','vartex_admin'].includes(current.role)) {
        if (session.csrfToken) setCsrf(session.csrfToken);
        // Load the authenticated tenant roster and student data before mounting
        // the role workspace, so the first render never sees an empty roster.
        if (!current.must_change_password) await refresh(current.role);
        setUser(current);
      }
    } catch { /* not logged in */ }
  }, [refresh]);

  useEffect(() => { loadSession().catch(e=>setError(e.message)); }, [loadSession]);
  useEffect(() => {
    if (user?.role === 'principal') {
      setBrandingName(user.academy_name || '');
      setBrandingColor(user.academy_brand_color || '#065F46');
      setBrandingLogoUrl(user.academy_logo_url || '');
    }
  }, [user?.id, user?.academy_name, user?.academy_brand_color, user?.academy_logo_url, user?.role]);

  useEffect(() => {
    if(user?.role!=='ustad')return;
    let active=true;
    const poll=async()=>{
      try{
        const result=await request('/hifz/recitations');
        const items:Recitation[]=result.items||[];
        if(!notificationPollStarted.current){items.forEach(item=>seenSubmissionIds.current.add(item.id));notificationPollStarted.current=true;}
        else{
          for(const item of items){
            if(!seenSubmissionIds.current.has(item.id)){
              seenSubmissionIds.current.add(item.id);
              if(typeof Notification!=='undefined'&&Notification.permission==='granted'){
                new Notification(txm('নতুন পাঠ জমা হয়েছে','New lesson submitted'),{body:item.student_name+txm(' · সূরা ',' · Surah ')+item.surah_id+txm(' · আয়াত ',' · Ayah ')+item.from_ayah+'–'+item.to_ayah,tag:'hifz-submission-'+item.id});
              }
            }
          }
        }
        if(active)setRecitations(items);
      }catch{/* dashboard refresh remains available */}
    };
    poll();
    const timer=window.setInterval(poll,30000);
    return()=>{active=false;window.clearInterval(timer);};
  },[user?.id,user?.role]);

  useEffect(()=>{
    if(!user)return;
    let active=true;
    const poll=async()=>{try{const result=await request('/notifications');if(active)setNotifications(result.items||[]);if(user.role==='student'){const p=await request('/hifz/progress');if(active)setProgress(p);}}catch{/* keep the last successfully loaded data */}};
    const timer=window.setInterval(poll,30000);
    return()=>{active=false;window.clearInterval(timer);};
  },[user?.id,user?.role]);

  const sendAcademyNotification=async(e:React.FormEvent)=>{
    e.preventDefault();if(!notificationTarget||!notificationBody.trim())return;
    setBusy(true);setError('');setNotice('');
    try{await request('/notifications','POST',{recipientUserId:Number(notificationTarget.replace(/^[a-z]:/,'')),title:notificationTitle,body:notificationBody.trim()},csrf);setNotificationBody('');setNotice(txm('নির্দেশনা/নোটিশ শিক্ষার্থীর ইনবক্সে পাঠানো হয়েছে।','Instruction/notice sent to the student inbox.'));}
    catch(err){setError(err instanceof Error?err.message:txm('নোটিশ পাঠানো যায়নি','Could not send the notice'));}
    finally{setBusy(false);}
  };
  const markNotificationRead=async(id:number)=>{
    try{await request('/notifications/'+id,'PATCH',{action:'read'},csrf);setNotifications(prev=>prev.map(n=>n.id===id?{...n,read_at:new Date().toISOString()}:n));}
    catch(err){setError(err instanceof Error?err.message:txm('নোটিশ আপডেট হয়নি','Could not update the notice'));}
  };

  const enableDeviceNotifications=async()=>{
    if(typeof Notification==='undefined'){setDeviceNoticePermission('unsupported');return;}
    const permission=await Notification.requestPermission();setDeviceNoticePermission(permission);
    if(permission!=='granted')return;
    let pushReady=false;
    try{
      if('serviceWorker' in navigator&&'PushManager' in window){
        const config=await request('/push/public-key');
        if(config.configured&&config.publicKey){
          const registration=await navigator.serviceWorker.ready;
          const decode=(value:string)=>{const pad='='.repeat((4-value.length%4)%4);const raw=atob((value+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0));};
          const subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(config.publicKey)});
          await request('/push/subscriptions','POST',{subscription:subscription.toJSON()},csrf);
          pushReady=true;
        }
      }
    }catch(err){setError(err instanceof Error?err.message:'Push subscription could not be saved');}
    setNotice(pushReady?'এই ডিভাইসের Background Push subscription সার্ভারে সংরক্ষিত হয়েছে। Push sender configuration যাচাই প্রয়োজন।':'Browser notification চালু হয়েছে; পোর্টাল খোলা থাকলে নতুন জমার সতর্কবার্তা আসবে। Background Push-এর জন্য VAPID key এবং sender configuration প্রয়োজন।');
  };



  const register = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    const academyCode = academyCodeInput.trim().toUpperCase();
    if (!academyCode) { setError(txm('একাডেমি কোড লিখুন।','Enter the academy code.')); setBusy(false); return; }
    try {
      const result = await request('/auth/register','POST',{
        role:registerRole, academyCode, displayName:registerName,
        email:email.trim(), phone:registerPhone, password,
        ...(registerRole==='student'?{dateOfBirth:registerDateOfBirth}:{})
      },csrf);
      setNotice(txm('নিবন্ধনের আবেদন জমা হয়েছে। একাডেমি কোড: ','Registration request submitted. Academy code: ')+(result.academyCode || academyCode)+txm('। অনুমোদনের পর লগইন করতে পারবেন।','. You can log in after approval.'));
      setRegisterMode(false); setPassword(''); setRegisterDateOfBirth('');
    } catch(e) { setError(e instanceof Error ? e.message : txm('নিবন্ধন ব্যর্থ','Registration failed')); }
    finally { setBusy(false); }
  };

  const createAcademy = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newAcademyName.trim();
    if (!name) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await request('/admin/academies','POST',{name},csrf);
      setNewAcademyName('');
      setNotice(txm('নতুন একাডেমি তৈরি হয়েছে। Principal নিবন্ধনের জন্য লিংক প্রস্তুত।','New academy created. The Principal registration link is ready.'));
      await refresh('vartex_admin');
    } catch(e) { setError(e instanceof Error ? e.message : txm('একাডেমি তৈরি হয়নি','Academy was not created')); }
    finally { setBusy(false); }
  };

  const decideApproval = async (id:number, decision:'approve'|'reject', ustadUserId?:number) => {
    const approval = approvals.find(item => Number(item.id) === id);
    if (decision === 'approve' && approval?.requested_role === 'student' && (!ustadUserId || ustadUserId <= 0)) {
      setError(txm('Student সক্রিয় করার আগে একজন approved ও active Ustad নির্ধারণ করুন।','Assign an approved and active Ustad before activating the Student.'));
      return;
    }
    setBusy(true); setError('');
    try {
      await request('/approvals/'+id+'/decision','POST',{decision,note:'Academy account review',...(ustadUserId ? {ustadUserId} : {})},csrf);
      await refresh(user?.role === 'vartex_admin' ? 'vartex_admin' : 'principal');
      setNotice(txm('অনুমোদনের সিদ্ধান্ত সংরক্ষিত হয়েছে।','Approval decision saved.'));
    } catch(e) { setError(e instanceof Error ? e.message : txm('অনুমোদন ব্যর্থ','Approval failed')); }
    finally { setBusy(false); }
  };

  const submitContactChange = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await request('/contact-change-requests','POST',{
        email: contactEmail.trim(), phone: contactPhone.trim(),
        applicantType: user?.role==='ustad'?'ustad':contactApplicantType,
        applicantName: contactApplicantType==='guardian'?contactApplicantName.trim():''
      },csrf);
      setNotice(txm('যোগাযোগের তথ্য পরিবর্তনের আবেদন Principal-এর অনুমোদনের জন্য জমা হয়েছে।','Contact-details change request submitted for Principal approval.'));
      setContactEmail(''); setContactPhone(''); setContactApplicantName('');
      const queue = await request('/contact-change-requests'); setContactRequests(queue.items || []);
    } catch(e) { setError(e instanceof Error ? e.message : txm('আবেদন জমা হয়নি','Request was not submitted')); }
    finally { setBusy(false); }
  };

  const decideContactChange = async (id:number, decision:'approve'|'reject') => {
    setBusy(true); setError('');
    try {
      await request('/contact-change-requests/'+id,'POST',{decision},csrf);
      const queue = await request('/contact-change-requests'); setContactRequests(queue.items || []);
      setNotice(decision==='approve'?'যোগাযোগের তথ্য পরিবর্তন কার্যকর হয়েছে।':'আবেদন বাতিল করা হয়েছে।');
    } catch(e) { setError(e instanceof Error ? e.message : txm('সিদ্ধান্ত সংরক্ষণ হয়নি','Decision was not saved')); }
    finally { setBusy(false); }
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    const academyCode = academyCodeInput.trim().toUpperCase();
    if (loginRole !== 'vartex_admin' && !academyCode) {
      setError(txm('একাডেমি কোড লিখুন।','Enter the academy code.')); setBusy(false); return;
    }
    if (loginRole === 'student' && !loginStudentId.trim()) {
      setError(txm('Student ID / Roll No লিখুন।','Enter Student ID / Roll No.')); setBusy(false); return;
    }
    if (loginRole !== 'student' && loginStudentId.trim()) {
      setError(txm('Principal, Ustad ও Vartex Admin-এর জন্য Student ID প্রয়োজন নেই।','Student ID is not required for Principal, Ustad and Vartex Admin.')); setBusy(false); return;
    }
    try {
      const result = await request('/auth/login','POST',{
        role:loginRole, identifier:loginIdentifier.trim(),
        studentId:loginRole==='student'?loginStudentId.trim():'',
        password, academyCode
      },csrf);
      const current = result.user || result;
      if (!current?.role) throw new Error(txm('লগইন হয়েছে, কিন্তু ব্যবহারকারীর ভূমিকা পাওয়া যায়নি।','Logged in, but the user role could not be found.'));
      // Use the Academy Code returned from the authenticated account, not a possibly stale URL query.
      ACTIVE_ACADEMY_CODE = current.role === 'vartex_admin' ? '' : String(current.academy_code || academyCode).trim().toUpperCase();
      if (current.role !== 'vartex_admin' && /^[A-Z0-9-]{3,40}$/.test(ACTIVE_ACADEMY_CODE)) {
        try { sessionStorage.setItem('tadabbur_academy_return_code', ACTIVE_ACADEMY_CODE); } catch { /* storage may be unavailable */ }
        window.dispatchEvent(new CustomEvent('tadabbur-academy-authenticated', { detail: { academyCode: ACTIVE_ACADEMY_CODE } }));
      }
      if (result.csrfToken) setCsrf(result.csrfToken);
      setPassword('');
      // Do not mount the student workspace until its tenant roster has loaded.
      if (!current.must_change_password) await refresh(current.role);
      setUser(current);
    } catch(e) { setError(e instanceof Error ? e.message : txm('লগইন ব্যর্থ','Login failed')); }
    finally { setBusy(false); }
  };

  const logout = async () => {
    try { await request('/auth/logout','POST',{},csrf); } catch { /* clear local session view */ }
    setUser(null); setStudents([]); setLessons([]); setRecitations([]);
    const token = await request('/csrf').catch(()=>({csrfToken:''})); setCsrf(token.csrfToken || '');
  };

  const createLesson = async (e: React.FormEvent) => {
    e.preventDefault(); if (!studentId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await request('/hifz/lessons','POST',{studentUserId:Number(studentId),lessonType,surahId:Number(surah),fromAyah:Number(from),toAyah:Number(to),dueDate:due,notes},csrf);
      setNotice(txm('পাঠের দায়িত্ব সার্ভারে সংরক্ষিত হয়েছে।','Lesson assignment saved on the server.')); await refresh(user!.role);
    } catch(e) { setError(e instanceof Error ? e.message : txm('সংরক্ষণ হয়নি','Not saved')); }
    finally { setBusy(false); }
  };

  const completeLivePass=async(e:React.FormEvent)=>{
    e.preventDefault();if(!studentId)return;
    setBusy(true);setError('');setNotice('');
    try{await request('/hifz/live-pass','POST',{studentUserId:Number(studentId),score:Number(livePassScore),note:livePassNote,nextSurahId:Number(nextPassSurah),nextFromAyah:Number(nextPassFrom),nextToAyah:Number(nextPassTo)},csrf);setLivePassNote('');setNotice(txm('লাইভ পাস সম্পন্ন হয়েছে; মূল্যায়ন সংরক্ষণ ও পরবর্তী সবক নির্ধারণ করা হয়েছে।','Live pass completed; evaluation saved and the next lesson assigned.'));await refresh(user!.role);}
    catch(err){setError(err instanceof Error?err.message:txm('লাইভ পাস সম্পন্ন হয়নি','Live pass was not completed'));}
    finally{setBusy(false);}
  };

  const submitRecitation = async (e: React.FormEvent) => {
    e.preventDefault(); if (!selectedLesson) return;
    setBusy(true); setError(''); setNotice('');
    try {
      let audioId = '';
      if (recitationFile) {
        const form = new FormData(); form.append('audio', recitationFile);
        const uploaded = await fetch(apiUrl('/audio'), {method:'POST',credentials:'same-origin',headers:{'X-CSRF-Token':csrf},body:form});
        const uploadData = await uploaded.json().catch(()=>({}));
        if (!uploaded.ok) throw new Error(uploadData.message || uploadData.error || txm('অডিও আপলোড হয়নি','Audio was not uploaded'));
        audioId = uploadData.audioId;
      }
      await request('/hifz/recitations','POST',{lessonId:Number(selectedLesson),audioId,studentNote:notes},csrf);
      setNotice(txm('পাঠ জমা হয়েছে।','Lesson submitted.')); await refresh(user!.role);
    } catch(e) { setError(e instanceof Error ? e.message : txm('জমা হয়নি','Not submitted')); }
    finally { setBusy(false); }
  };

  const refreshLive = async () => { const [s,a,g]=await Promise.all([request('/live/sessions'),request('/live/attendance'),request('/live/settings')]);setLiveSessions(s.items||[]);setAttendance(a.items||[]);setLiveSettings(g.settings||liveSettings); };
  useEffect(() => {
    if (!user || user.role === 'vartex_admin') return;
    let active = true;
    const pollLiveData = async () => {
      try {
        const tasks: Promise<any>[] = [request('/live/attendance')];
        if (user.role === 'principal') tasks.push(request('/live/sessions'));
        const [attendanceResult, sessionResult] = await Promise.all(tasks);
        if (!active) return;
        setAttendance(attendanceResult.items || []);
        if (sessionResult) setLiveSessions(sessionResult.items || []);
      } catch {
        // Keep the last successful register/session data during temporary network interruptions.
      }
    };
    void pollLiveData();
    const timer = window.setInterval(() => { void pollLiveData(); }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user?.id, user?.role]);
  const reportJitsiLeave=async(session:LiveSession)=>{try{await request('/live/sessions/jitsi-leave?sessionId='+session.id,'POST',{},csrf);await refreshLive();}catch{/* connection loss should not block leaving the room */}};
  const reportAttendance = async (session:LiveSession,source:'whatsapp-checkin'|'jitsi-checkin') => {setBusy(true);setError('');setNotice('');try{await request('/live/sessions/'+source+'?sessionId='+session.id,'POST',{},csrf);await refreshLive();setNotice(source==='whatsapp-checkin'?'WhatsApp উপস্থিতির রিপোর্ট জমা হয়েছে; Ustad যাচাই করবেন।':'Jitsi-তে যোগদানের তথ্য Attendance Register-এ পাঠানো হয়েছে।');}catch(e){setError(e instanceof Error?e.message:'উপস্থিতি জমা হয়নি');}finally{setBusy(false);}};
  const verifyAttendance = async (id:number,decision:'verify'|'reject',recordType?:'live_session'|'hifz_live') => {setBusy(true);setError('');try{const route=recordType==='hifz_live'?'/hifz/live-attendance/':'/live/attendance/';await request(route+id,'PATCH',{decision},csrf);await refreshLive();setNotice(decision==='verify'?'উপস্থিতি নিশ্চিত হয়েছে।':'উপস্থিতির রিপোর্ট বাতিল হয়েছে।');}catch(e){setError(e instanceof Error?e.message:'যাচাই করা যায়নি');}finally{setBusy(false);}};
  const startAdhocLiveClass = async (e:React.FormEvent) => {
    e.preventDefault();setBusy(true);setError('');setNotice('');
    try{
      const result=await request('/live/sessions/start','POST',{title:adhocClassTitle.trim()||txm('অতিরিক্ত লাইভ অডিও ক্লাস','Extra live audio class'),durationMinutes:Number(adhocClassDuration),...(user?.role==='principal'&&adhocClassUstad?{ustadUserId:Number(adhocClassUstad)}:{})},csrf);
      await refreshLive();setAdhocClassTitle('');
      setNotice(txm('অতিরিক্ত Live Audio Class এখনই শুরু হয়েছে। শিক্ষার্থীরা Live Class তালিকা থেকে Join করতে পারবে।','The extra Live Audio Class has started. Students can join from the Live Class list.'));
      if(result.session?.id) await openJitsi(result.session as LiveSession);
    }catch(e){setError(e instanceof Error?e.message:txm('অতিরিক্ত Live Class শুরু করা যায়নি','Could not start the extra Live Class'));}
    finally{setBusy(false);}
  };
  const openJitsi = async (session:LiveSession) => {setBusy(true);setError('');try{const result=await request('/live/sessions/'+session.id);setActiveRoom({sessionId:session.id,roomUrl:result.roomUrl});}catch(e){setError(e instanceof Error?e.message:txm('Jitsi রুম খোলা যায়নি','Could not open the Jitsi room'));}finally{setBusy(false);}};
  const saveAcademyBranding = async (e:React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await request('/academy/branding','PATCH',{name:brandingName,brandColor:brandingColor,logoUrl:brandingLogoUrl},csrf);
      setUser(previous => previous ? {
        ...previous, academy_name:result.branding.name,
        academy_brand_color:result.branding.brandColor, academy_logo_url:result.branding.logoUrl,
        academy_code:result.branding.code,
      } : previous);
      setNotice(txm('একাডেমির নাম, লোগো ও রঙ সংরক্ষিত হয়েছে।','Academy name, logo and colour saved.'));
    } catch(err) { setError(err instanceof Error ? err.message : 'Branding settings could not be saved'); }
    finally { setBusy(false); }
  };
  const connectGoogleDrive=async()=>{
    setBusy(true);setError('');
    try{const result=await request('/drive/connect-url');if(!result.authUrl)throw new Error('Google Drive OAuth URL unavailable');window.location.assign(result.authUrl);}
    catch(err){setError(err instanceof Error?err.message:'Google Drive connection could not start');setBusy(false);}
  };
  const saveStudentRoster=async(e:React.FormEvent<HTMLFormElement>,student:RosterItem)=>{
    e.preventDefault();const form=new FormData(e.currentTarget);const roll=String(form.get('roll')||'').trim();const ustadUserId=String(form.get('ustadUserId')||'');const level=String(form.get('level')||'');const dateOfBirth=String(form.get('dateOfBirth')||'');
    setBusy(true);setError('');try{await request('/students/'+(student.user_id??student.id),'PATCH',{roll,ustadUserId:ustadUserId?Number(ustadUserId):null,level:level||null,dateOfBirth},csrf);await refresh(user!.role);setNotice(txm('শিক্ষার্থীর Roll ও Ustad assignment সংরক্ষিত হয়েছে।','Student roll and Ustad assignment saved.'));}catch(err){setError(err instanceof Error?err.message:txm('শিক্ষার্থীর তথ্য সংরক্ষণ হয়নি','Student details were not saved'));}finally{setBusy(false);}
  };
  const exportStudentRegisterCsv=()=>{
    const quote=(value:unknown)=>'\"'+String(value??'').replace(/\"/g,'\"\"')+'\"';
    const rows=[[tx('রোল','Roll'),tx('শিক্ষার্থীর নাম','Student Name'),tx('জন্মতারিখ','Date of Birth'),tx('বয়স','Age'),tx('স্তর','Level'),tx('দায়িত্বপ্রাপ্ত উস্তাদ','Assigned Ustad'),tx('অ্যাকাউন্টের অবস্থা','Account Status')],...students.map(student=>[
      student.roll||'',student.display_name,student.date_of_birth||'',student.date_of_birth?calculateAge(student.date_of_birth):'',student.level||'',
      ustads.find(ustad=>Number(ustad.user_id??ustad.id)===Number(student.ustad_user_id))?.display_name||'',
      student.account_status||student.status||''
    ])];
    const csv=String.fromCharCode(0xFEFF)+rows.map(row=>row.map(quote).join(',')).join(String.fromCharCode(13,10));
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const link=document.createElement('a');link.href=url;link.download='academy-student-register.csv';link.click();URL.revokeObjectURL(url);
  };
  const assignSessionUstad = async (session:LiveSession,ustadUserId:string) => {setBusy(true);setError('');try{await request('/live/sessions/'+session.id,'PATCH',{ustadUserId:ustadUserId?Number(ustadUserId):null},csrf);await refreshLive();setNotice(txm('ক্লাসের Ustad নির্ধারণ করা হয়েছে।','Class Ustad assigned.'));}catch(e){setError(e instanceof Error?e.message:txm('Ustad নির্ধারণ হয়নি','Ustad was not assigned'));}finally{setBusy(false);}};
  const uploadClassRecording = async (session:LiveSession) => {
    if(!recordingFile)return;
    setBusy(true);setError('');setNotice('');
    try{const form=new FormData();form.append('audio',recordingFile);form.append('purpose','class_recording');form.append('sessionId',String(session.id));const response=await fetch(apiUrl('/audio'),{method:'POST',credentials:'same-origin',headers:{'X-CSRF-Token':csrf},body:form});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'Recording upload failed');setRecordingFile(null);await refreshLive();setNotice(txm('ক্লাসের অডিও আপলোড হয়েছে; ৪৮ ঘণ্টা পর স্বয়ংক্রিয়ভাবে মুছে যাবে।','Class audio uploaded; it will be deleted automatically after 48 hours.'));}
    catch(e){setError(e instanceof Error?e.message:'Recording upload failed');}
    finally{setBusy(false);}
  };
  const saveLiveSettings = async (e:React.FormEvent) => {e.preventDefault();setBusy(true);setError('');setNotice('');try{await request('/live/settings','PATCH',{latitude:Number(liveSettings.latitude),longitude:Number(liveSettings.longitude),timezone:liveSettings.timezone,prayerMethod:Number(liveSettings.prayer_method),whatsappGroupUrl:liveSettings.whatsapp_group_url||'',attendanceOpenMinutes:Number(liveSettings.attendance_open_minutes),minimumAttendanceMinutes:Number(liveSettings.minimum_attendance_minutes)},csrf);await refreshLive();setNotice(txm('লাইভ ক্লাস ও নামাজের সময়ের সেটিংস সংরক্ষিত হয়েছে।','Live class and prayer-time settings saved.'));}catch(e){setError(e instanceof Error?e.message:txm('সেটিংস সংরক্ষণ হয়নি','Settings were not saved'));}finally{setBusy(false);}};
  const reviewRecitation = async (id:number,status:'reviewed'|'needs_revision') => {
    setBusy(true); setError(''); setNotice('');
    try {
      const marks=markNote.trim()?[{category:markCategory,ayahNumber:markAyah?Number(markAyah):undefined,wordPosition:markWord?Number(markWord):undefined,note:markNote.trim()}]:[];await request('/hifz/recitations/'+id,'PATCH',{status,score:Number(score),reviewNote,marks},csrf);
      setNotice(txm('মূল্যায়ন সংরক্ষিত হয়েছে।','Evaluation saved.')); await refresh(user!.role);
    } catch(e) { setError(e instanceof Error ? e.message : txm('মূল্যায়ন সংরক্ষণ হয়নি','Evaluation was not saved')); }
    finally { setBusy(false); }
  };

  const label = (v:string) => ({new_sabaq:txm('নতুন সবক','New lesson (Sabaq)'),sabqi:txm('সবকী','Revision (Sabqi)'),amukhta:txm('আমুখতা','Old-lesson review (Amukhta)')} as Record<string,string>)[v] || v;
  const assignableUstads = ustads.filter(u => u.status === 'active' && u.account_status === 'approved' && Number(u.user_id ?? u.id) > 0);
  const inputClass='w-full rounded-xl border border-slate-300 dark:border-emerald-900 bg-white dark:bg-slate-900 px-3 py-2 text-sm';
  const brandColor = user?.academy_brand_color || COACHING_CFG?.brandColor || '#065F46';
  const isBn = lang === 'bn';
  const tx = makeTx(isBn ? 'bn' : 'en');
  const vartexLogo = `${import.meta.env.BASE_URL}vartex-icon.png`;
  const buttonClass='rounded-xl bg-[var(--academy-brand-color)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50';
  return <div ref={portalScrollRef} onScroll={e=>savePortalScroll(e.currentTarget.scrollTop)} className="fixed inset-0 z-[100] overflow-y-auto bg-slate-50 dark:bg-[#07110e] text-slate-900 dark:text-slate-100" style={{'--academy-brand-color':brandColor} as React.CSSProperties}>
    <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-5">
      <header className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl border border-emerald-100 bg-white px-4 py-4 shadow-sm dark:border-emerald-900 dark:bg-slate-900">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-[var(--academy-brand-color)]" />
        <div className="flex items-center gap-3 min-w-0"><img src={user?.academy_logo_url || vartexLogo} alt={user?.academy_name || 'Vartex Engineering'} className="h-14 w-14 rounded-xl object-contain bg-white p-1.5 border shadow-sm" style={{borderColor:brandColor}}/><div className="min-w-0"><div className="text-xs font-extrabold tracking-[0.16em]" style={{color:brandColor}}>VARTEX ENGINEERING</div><h1 className="text-xl sm:text-2xl font-bold">{COACHING_CFG ? COACHING_CFG.name[isBn?'bn':'en'] : 'Tadabburul Quran Academy'}</h1><p className="text-sm text-slate-500">{user?.academy_name || 'Institution Portal'} · {user?.academy_code || ACADEMY_CODE}</p></div></div>
        <div className="flex gap-2">{onChangeLang && <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={()=>onChangeLang(isBn?'en':'bn')}>{isBn?'English':'বাংলা'}</button>}{user && <button className="rounded-lg border px-3 py-2 text-sm" onClick={logout}>{tx('লগআউট','Log out')}</button>}{onClose && <button className="rounded-lg border px-3 py-2 text-sm" onClick={onClose}>{tx('মূল অ্যাপ','Main App')}</button>}</div>
      </header>
      {error && <div role="alert" className="rounded-xl bg-red-50 text-red-800 p-3 text-sm">{error}</div>}
      {notice && <div role="status" className="rounded-xl bg-emerald-50 text-emerald-800 p-3 text-sm">{notice}</div>}
      {!COACH && user && user.role !== 'vartex_admin' && (
        <HifzAcademyLiveWorkspace
          user={user} lang={lang} students={students} ustads={ustads} lessons={lessons}
          recitations={recitations} notifications={notifications}
          storageSummary={storageSummary} driveStatus={driveStatus} csrf={csrf}
          apiUrl={apiUrl} request={request}
          refresh={async () => { if (user) await refresh(user.role); }}
          onConnectStorage={connectGoogleDrive}
        />
      )}
      {!user ? <div className="mx-auto max-w-md overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-lg dark:border-emerald-900 dark:bg-slate-900">
        <div className="flex flex-col items-center gap-2 bg-emerald-50 px-6 py-6 text-center dark:bg-emerald-950/40">
          <img src={vartexLogo} alt="Vartex Engineering" className="h-20 w-20 rounded-2xl border border-emerald-100 bg-white p-2 object-contain shadow-sm" />
          <div className="text-xs font-extrabold tracking-[0.2em]" style={{color:brandColor}}>VARTEX ENGINEERING</div>
          <h2 className="text-xl font-bold">{COACHING_CFG ? COACHING_CFG.name[isBn?'bn':'en'] : 'Tadabburul Quran Academy'}</h2>
          <p className="text-xs text-slate-500">Education Technology · {tx('Vartex Engineering-এর পরিচালনায়','Powered by Vartex Engineering')}</p>
        </div>
        <div className="p-6">
        {!registerMode ? <form onSubmit={login} className="space-y-4">
          <h2 className="text-lg font-bold">{tx('অ্যাকাউন্টে প্রবেশ করুন','Sign in to your account')}</h2>
          <label className="block text-sm">{tx('ব্যবহারকারীর ভূমিকা','User role')}<select className={inputClass+' mt-1'} value={loginRole} onChange={e=>{setLoginRole(e.target.value as 'principal'|'ustad'|'student'|'vartex_admin');setLoginStudentId('');setError('');}}><option value="student">{tx('শিক্ষার্থী','Student')}</option><option value="ustad">{tx('উস্তাদ','Ustad')}</option><option value="principal">{tx('প্রিন্সিপাল','Principal')}</option><option value="vartex_admin">Vartex Admin ({tx('শুধু লগইন','Login only')})</option></select></label>
          {loginRole !== 'vartex_admin' && <label className="block text-sm">{tx('একাডেমি কোড','Academy Code')}<input className={inputClass+' mt-1'} type="text" autoComplete="off" required value={academyCodeInput} onChange={e=>setAcademyCodeInput(e.target.value.toUpperCase())} placeholder="MDOHS-2026"/></label>}
          {loginRole === 'student' && <label className="block text-sm">{tx('শিক্ষার্থী আইডি / রোল নং','Student ID / Roll No')}<input className={inputClass+' mt-1'} type="text" autoComplete="username" required value={loginStudentId} onChange={e=>setLoginStudentId(e.target.value)} placeholder={tx('শিক্ষার্থীর নির্ধারিত আইডি','Assigned Student ID')}/></label>}
          <label className="block text-sm">{loginRole==='vartex_admin'?'Admin Email':tx('নিবন্ধিত ইমেইল অথবা মোবাইল নম্বর','Registered email or mobile number')}<input className={inputClass+' mt-1'} type="text" inputMode="text" autoComplete="username" required value={loginIdentifier} onChange={e=>setLoginIdentifier(e.target.value)}/></label>
          <p className="text-xs text-slate-500">{loginRole==='student'?tx('শিক্ষার্থী: Student ID + নিবন্ধিত ইমেইল অথবা মোবাইল।','Student: Student ID + registered email or mobile.'):loginRole==='vartex_admin'?tx('Vartex Admin: ইমেইল দিয়ে লগইন করুন।','Vartex Admin: Sign in with email.'):tx('Principal/Ustad: নিবন্ধিত ইমেইল অথবা মোবাইল দিয়ে লগইন করুন।','Principal/Ustad: Sign in with registered email or mobile.')}</p>
          <label className="block text-sm">{tx('পাসওয়ার্ড','Password')}<div className="mt-1 flex gap-2"><input className={inputClass+' min-w-0 flex-1'} type={showPassword?'text':'password'} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="rounded-lg border px-3 text-xs font-semibold" aria-label={showPassword?tx('পাসওয়ার্ড লুকান','Hide password'):tx('পাসওয়ার্ড দেখান','Show password')} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?tx('লুকান','Hide') : tx('দেখান','Show')}</button></div></label>
          <button className={buttonClass+' w-full'} disabled={busy}>{busy?tx('অপেক্ষা করুন…','Please wait…'):tx('লগইন','Sign in')}</button>
          <p className="text-xs text-slate-500">{tx('এখানে কোনো ডিফল্ট পাসওয়ার্ড নেই। অনুমোদিত অ্যাকাউন্ট ব্যবহার করুন।','There is no default password. Use an approved account.')}</p>
          <button type="button" className="w-full rounded-xl border border-emerald-700 px-4 py-2.5 text-sm font-semibold text-emerald-800" onClick={()=>{setRegisterMode(true);setShowPassword(false);setError('');}}>{tx('নতুন অ্যাকাউন্টের আবেদন','Request a new account')}</button>
        </form> : <form onSubmit={register} className="space-y-4">
          <h2 className="text-lg font-bold">{tx('একাডেমি অ্যাকাউন্টের আবেদন','Academy account registration')}</h2>
          <p className="text-xs text-slate-500">{tx('Principal-এর আবেদন Vartex Admin অনুমোদন করবেন। Ustad ও Student-এর আবেদন Principal অনুমোদন করবেন।','Vartex Admin approves Principal applications. The Principal approves Ustad and Student applications.')}</p>
          <label className="block text-sm">{tx('ভূমিকা','Role')}<select className={inputClass+' mt-1'} value={registerRole} onChange={e=>setRegisterRole(e.target.value as 'principal'|'ustad'|'student')}><option value="principal">{tx('প্রিন্সিপাল','Principal')}</option><option value="ustad">{tx('উস্তাদ','Ustad')}</option><option value="student">{tx('শিক্ষার্থী','Student')}</option></select></label>
          <label className="block text-sm">{tx('একাডেমি কোড','Academy Code')}<input className={inputClass+' mt-1'} type="text" autoComplete="off" required value={academyCodeInput} onChange={e=>setAcademyCodeInput(e.target.value.toUpperCase())} placeholder="MDOHS-2026"/></label>
          <p className="text-xs text-slate-500">{tx('এই অ্যাকাউন্ট নির্দিষ্ট Academy Code-এর অধীনে তৈরি হবে। অন্য একাডেমির কোড ব্যবহার করবেন না।','This account will be created under the specified Academy Code. Do not use another academy’s code.')}</p>
          <label className="block text-sm">{tx('পূর্ণ নাম','Full name')}<input className={inputClass+' mt-1'} required value={registerName} onChange={e=>setRegisterName(e.target.value)}/></label>
          <label className="block text-sm">{tx('ইমেইল (ঐচ্ছিক)','Email (optional)')}<input className={inputClass+' mt-1'} type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <label className="block text-sm">{tx('মোবাইল নম্বর (ইমেইল না দিলে আবশ্যক)','Mobile number (required if no email)')}<input className={inputClass+' mt-1'} type="tel" autoComplete="tel" value={registerPhone} onChange={e=>setRegisterPhone(e.target.value)}/></label>
          <p className="text-xs text-slate-500">{tx('ইমেইল অথবা মোবাইল নম্বর—অন্তত একটি দিতে হবে।','At least one of email or mobile number is required.')}</p>
          {registerRole==='student'&&<label className="block text-sm">{tx('জন্মতারিখ','Date of Birth')}<input className={inputClass+' mt-1'} type="date" required max={todayDateInputValue()} value={registerDateOfBirth} onChange={e=>setRegisterDateOfBirth(e.target.value)}/></label>}
          <label className="block text-sm">{tx('নিজস্ব পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)','Choose a password (at least 6 characters)')}<div className="mt-1 flex gap-2"><input className={inputClass+' min-w-0 flex-1'} type={showPassword?'text':'password'} autoComplete="new-password" minLength={6} required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="rounded-lg border px-3 text-xs font-semibold" aria-label={showPassword?'পাসওয়ার্ড লুকান':'পাসওয়ার্ড দেখান'} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword?'লুকান':'দেখান'}</button></div></label>
          <button className={buttonClass+' w-full'} disabled={busy}>{busy?tx('জমা হচ্ছে…','Submitting…'):tx('আবেদন জমা দিন','Submit application')}</button>
          <button type="button" className="w-full rounded-xl border px-4 py-2.5 text-sm" onClick={()=>{setRegisterMode(false);setShowPassword(false);setError('');}}>{tx('লগইনে ফিরে যান','Back to login')}</button>
        </form>}
        </div>
      </div> : user.must_change_password ? <ForcedPasswordChange
        csrf={csrf}
        request={request}
        minimumLength={user.role === 'vartex_admin' ? 8 : 6}
        lang={lang}
        onSuccess={async () => {
          setUser(previous => previous ? { ...previous, must_change_password: 0 } : previous);
          await refresh(user.role);
        }}
      /> : <>
        <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between gap-2"><div><div className="font-bold">{user.display_name}{user.role==='student' && students[0]?.roll ? <span className="ml-2 text-sm font-medium text-slate-500">· {tx('রোল নং','Roll No')}: {students[0].roll}</span> : null}</div><div className="text-sm text-slate-500">{user.role==='principal'?tx('প্রিন্সিপাল','Principal'):user.role==='ustad'?tx('উস্তাদ','Ustad'):user.role==='vartex_admin'?'Vartex Administrator':tx('শিক্ষার্থী','Student')} · {tx('সার্ভার-সংরক্ষিত তথ্য','Server-saved information')}</div></div><div className="text-sm text-slate-500">{students.length} {tx('শিক্ষার্থী','students')} · {lessons.length} {tx('পাঠ','lessons')} · {recitations.length} {tx('জমা','submissions')}</div></section>
        {user.role==='vartex_admin'&&adminOverview&&<section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3"><h2 className="font-bold">{tx('Vartex বৈশ্বিক সারসংক্ষেপ','Vartex Global Overview')}</h2><div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">{[['Academies',adminOverview.academies],['Approved',adminOverview.approved_academies],['Users',adminOverview.users],['Stored Audio',adminOverview.audio_mb+' MB']].map(([k,v])=><div key={String(k)} className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><div className="text-xs text-slate-500">{k}</div><div className="text-xl font-bold">{v}</div></div>)}</div><div className="text-xs text-slate-500">{tx('এখানে শুধু সামগ্রিক সংখ্যা দেখানো হয়। প্রতিটি প্রতিষ্ঠানের তথ্য আলাদা থাকে; শিক্ষার্থীদের তিলাওয়াতের তথ্য এখানে প্রকাশিত হয় না।','Global counts only. Tenant records remain isolated; no student recitation content is exposed in this summary.')}</div></section>}
        {(user.role==='principal'||user.role==='vartex_admin') && <StudentCredentialsManager role={user.role} csrf={csrf} request={request} upload={uploadRequest} defaultAcademyCode={user.academy_code || academyCodeInput} lang={lang} />}
        {user.role==='principal' && <AcademyAccountManagement csrf={csrf} request={request} lang={lang} />}
        {(user.role==='principal'||user.role==='student'||user.role==='ustad') && <CertificateManager role={user.role as 'principal'|'student'|'ustad'} csrf={csrf} request={request} students={students} />}
        {user.role==='vartex_admin' && <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-bold">{tx('নতুন মাদরাসা / একাডেমি যুক্ত করুন','Add a new madrasa / academy')}</h2>
          <form onSubmit={createAcademy} className="flex flex-wrap gap-2">
            <input className={inputClass+' min-w-0 flex-1'} required maxLength={150} placeholder={tx('মাদরাসার পূর্ণ নাম','Full name of the madrasa')} value={newAcademyName} onChange={e=>setNewAcademyName(e.target.value)}/>
            <button className={buttonClass} disabled={busy||!newAcademyName.trim()}>একাডেমি তৈরি করুন</button>
          </form>
          <p className="text-xs text-slate-500">প্রতিটি প্রতিষ্ঠানের জন্য আলাদা কোড ও লগইন লিংক তৈরি হবে। Principal নিবন্ধনের পর Vartex Admin অনুমোদন করবেন।</p>
          <div className="space-y-2">{academies.map(a=><article key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm">
            <div className="font-semibold">{a.name}</div>
            <div className="text-xs text-slate-500">{a.code} · {a.status} · {a.user_count} accounts</div>
            <a className="mt-1 inline-block text-emerald-700 underline" href={'/?academy='+encodeURIComponent(a.code)} target="_blank" rel="noreferrer">একাডেমি লিংক খুলুন</a>
          </article>)}</div>
        </section>}
        {(user.role==='student'||user.role==='ustad') && <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-bold">{tx('ইমেইল / মোবাইল পরিবর্তনের আবেদন','Request to change email / mobile')}</h2>
          <p className="text-xs text-slate-500">{tx('Principal অনুমোদন করলে তবেই নতুন তথ্য কার্যকর হবে। অভিভাবক শিক্ষার্থীর Login ব্যবহার করে নিজের পরিচয়ে আবেদন করতে পারবেন। যে তথ্য পরিবর্তন করবেন শুধু সেটি লিখুন; অন্য ঘর ফাঁকা রাখলে আগের তথ্য বহাল থাকবে।','The new information takes effect only after Principal approval. A guardian may use the student login to apply in their own name. Enter only the information you want to change; leave other fields blank to keep existing details.')}</p>
          {user.role==='student'&&<select className={inputClass} value={contactApplicantType} onChange={e=>setContactApplicantType(e.target.value as 'student'|'guardian')}><option value="student">{tx('শিক্ষার্থী নিজে আবেদন করছেন','Student is applying personally')}</option><option value="guardian">{tx('অভিভাবক শিক্ষার্থীর লগইন ব্যবহার করে আবেদন করছেন','Guardian is applying using the student login')}</option></select>}
          <form onSubmit={submitContactChange} className="grid sm:grid-cols-2 gap-2">
            {user.role==='student'&&contactApplicantType==='guardian'&&<input className={inputClass+' sm:col-span-2'} required value={contactApplicantName} onChange={e=>setContactApplicantName(e.target.value)} placeholder={tx('অভিভাবকের পূর্ণ নাম','Guardian full name')}/>}
            <input className={inputClass} type="email" value={contactEmail} onChange={e=>setContactEmail(e.target.value)} placeholder={tx('নতুন ইমেইল (ফাঁকা রাখলে আগেরটি থাকবে)','New email (leave blank to keep current)')}/>
            <input className={inputClass} type="tel" value={contactPhone} onChange={e=>setContactPhone(e.target.value)} placeholder={tx('নতুন মোবাইল (ফাঁকা রাখলে আগেরটি থাকবে)','New mobile (leave blank to keep current)')}/>
            <button className={buttonClass+' sm:col-span-2'} disabled={busy||(!contactEmail.trim()&&!contactPhone.trim())||(user.role==='student'&&contactApplicantType==='guardian'&&!contactApplicantName.trim())}>Principal-এর অনুমোদনের জন্য {tx('আবেদন জমা দিন','Submit application')}</button>
          </form>
          {contactRequests.map(r=><p key={r.id} className="text-xs text-slate-500">আবেদন #{r.id} · {r.applicant_type} · {r.status} · {r.requested_at}</p>)}
        </section>}
        {user.role==='principal' && <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-bold">{tx('ইমেইল / মোবাইল পরিবর্তনের আবেদন','Request to change email / mobile')}</h2>
          {contactRequests.length===0?<p className="text-sm text-slate-500">{tx('কোনো অপেক্ষমাণ আবেদন নেই।','No pending requests.')}</p>:contactRequests.map(r=><article key={r.id} className="rounded-xl border p-3 text-sm space-y-2">
            <div className="font-semibold">{r.display_name} · {r.account_role} · আবেদনকারী: {r.applicant_type==='guardian'?(r.applicant_name||'Guardian'):r.applicant_type}</div>
            <div className="text-xs text-slate-500">বর্তমান: {r.current_email||tx('ইমেইল নেই','No email')} · {r.current_phone||tx('মোবাইল নেই','No mobile')}</div>
            <div>প্রস্তাবিত: {r.requested_email||tx('Email অপরিবর্তিত/খালি','Email unchanged/empty')} · {r.requested_phone||tx('Mobile অপরিবর্তিত/খালি','Mobile unchanged/empty')}</div>
            <div className="flex gap-2"><button className={buttonClass} disabled={busy} onClick={()=>decideContactChange(Number(r.id),'approve')}>{tx('অনুমোদন ও সক্রিয় করুন','Approve & Activate')}</button><button className="rounded-xl bg-red-600 px-3 py-2 text-sm text-white" disabled={busy} onClick={()=>decideContactChange(Number(r.id),'reject')}>{tx('প্রত্যাখ্যান','Reject')}</button></div>
          </article>)}
        </section>}
        {(user.role==='principal'||user.role==='vartex_admin') && <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3"><div className="flex items-center justify-between gap-2"><h2 className="font-bold">{user.role==='vartex_admin'?tx('প্রিন্সিপাল অ্যাকাউন্ট অনুমোদন','Principal account approval'):tx('ওস্তাদ ও শিক্ষার্থী অ্যাকাউন্ট অনুমোদন','Ustad & Student account approval')}</h2><button type="button" className="rounded-lg border px-3 py-1.5 text-sm" onClick={()=>refresh(user.role)}>রিফ্রেশ</button></div>{approvals.length===0?<p className="text-sm text-slate-500">কোনো pending আবেদন নেই।</p>:approvals.map(a=><article key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm flex flex-wrap items-center justify-between gap-3"><div><div className="font-semibold">{a.display_name} · {a.requested_role}</div><div className="text-xs text-slate-500">{a.email} · {a.academy_name} ({a.academy_code})</div></div><div className="flex flex-wrap items-center gap-2">{user.role==='principal'&&a.requested_role==='student'&&<select className={inputClass+' min-w-[170px]'} required value={approvalUstadSelections[Number(a.id)]||String(assignableUstads[0]?.user_id??assignableUstads[0]?.id??'')} onChange={e=>setApprovalUstadSelections(previous=>({...previous,[Number(a.id)]:e.target.value}))}><option value="">Primary Ustad নির্বাচন</option>{assignableUstads.map(u=><option key={u.user_id??u.id} value={u.user_id??u.id}>{u.display_name}</option>)}</select>}<button className={buttonClass} disabled={busy||(user.role==='principal'&&a.requested_role==='student'&&assignableUstads.length===0)} onClick={()=>decideApproval(Number(a.id),'approve',user.role==='principal'&&a.requested_role==='student'?Number(approvalUstadSelections[Number(a.id)]||assignableUstads[0]?.user_id||assignableUstads[0]?.id||0):undefined)}>অনুমোদন</button><button className="rounded-xl bg-red-600 px-3 py-2 text-sm text-white" disabled={busy} onClick={()=>decideApproval(Number(a.id),'reject')}>বাতিল</button></div></article>)}</section>}
        {user.role==='principal' && <form onSubmit={saveAcademyBranding} className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-bold">{tx('একাডেমির পরিচিতি ও ব্র্যান্ডিং','Academy Branding & Identity')}</h2>
          <p className="text-xs text-slate-500">এই প্রতিষ্ঠানের নাম, নিজস্ব লোগো ও accent colour শুধু এই Academy-তেই প্রয়োগ হবে। Vartex Engineering-এর platform identity অপরিবর্তিত থাকবে।</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm">{tx('একাডেমির নাম','Academy Name')}<input className={inputClass+' mt-1'} maxLength={150} required value={brandingName} onChange={e=>setBrandingName(e.target.value)}/></label>
            <label className="text-sm">{tx('অ্যাকসেন্ট রং','Accent Colour')}<div className="mt-1 flex gap-2"><input className="h-10 w-16 rounded border" type="color" value={brandingColor} onChange={e=>setBrandingColor(e.target.value)}/><input className={inputClass} value={brandingColor} pattern="^#[0-9A-Fa-f]{6}$" onChange={e=>setBrandingColor(e.target.value)}/></div></label>
            <label className="text-sm sm:col-span-2">{tx('পাবলিক HTTPS লোগো URL','Public HTTPS Logo URL')}<input className={inputClass+' mt-1'} type="url" placeholder="https://example.com/academy-logo.png" value={brandingLogoUrl} onChange={e=>setBrandingLogoUrl(e.target.value)}/></label>
          </div>
          <div className="flex items-center gap-3"><img src={brandingLogoUrl || '/vartex-icon.png'} alt={tx('একাডেমির লোগোর প্রিভিউ','Academy logo preview')} className="h-12 w-12 rounded-xl border bg-white object-contain p-1"/><span className="text-xs text-slate-500">{tx('প্রিভিউ · Vartex Engineering-এর পরিচালনায়','Preview · Powered by Vartex Engineering')}</span><button className={buttonClass+' ml-auto'} disabled={busy||!brandingName.trim()}>Save Branding</button></div>
        </form>}
        {user.role==='principal' && <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{tx('নোটিশ ও নির্দেশনার ইনবক্স','Notification Inbox')}</h2><span className="text-xs text-slate-500">{notifications.filter(n=>!n.read_at).length} {tx('অপঠিত','unread')}</span></div>
          {notifications.length===0?<p className="text-sm text-slate-500">এখনো কোনো নোটিশ নেই।</p>:notifications.map(n=><article key={n.id} className={'rounded-xl border p-3 space-y-1 '+(n.read_at?'opacity-70':'border-amber-300 bg-amber-50/60 dark:bg-amber-950/20')}><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{n.title}</strong>{!n.read_at&&<button className="text-xs underline text-emerald-700" onClick={()=>markNotificationRead(n.id)}>পড়া হয়েছে</button>}</div><p className="text-sm whitespace-pre-wrap">{n.body}</p><div className="text-xs text-slate-500">{n.sender_name||'Academy'} · {n.created_at}</div></article>)}
          {(user.role==='principal'||user.role==='ustad')&&<form onSubmit={sendAcademyNotification} className="border-t pt-3 space-y-2"><h3 className="text-sm font-semibold">{tx('শিক্ষার্থীকে নির্দেশনা / স্মরণবার্তা পাঠান','Send instruction / reminder to student')}</h3><div className="grid sm:grid-cols-2 gap-2"><select className={inputClass} required value={notificationTarget} onChange={e=>setNotificationTarget(e.target.value)}><option value="">শিক্ষার্থী নির্বাচন করুন</option>{students.map(s=><option key={s.user_id??s.id} value={'s:'+(s.user_id??s.id)}>{s.display_name}{s.roll?' · '+tx('রোল','Roll')+' '+s.roll:''}</option>)}{user.role==='principal'&&ustads.map(u=><option key={'u'+(u.user_id??u.id)} value={'u:'+(u.user_id??u.id)}>Ustad · {u.display_name}{u.ustad_id?' · '+u.ustad_id:''}</option>)}</select><input className={inputClass} maxLength={120} value={notificationTitle} onChange={e=>setNotificationTitle(e.target.value)} placeholder="শিরোনাম"/></div><textarea className={inputClass} maxLength={1000} rows={2} required value={notificationBody} onChange={e=>setNotificationBody(e.target.value)} placeholder="পড়ার নির্দেশনা বা Reminder লিখুন"/><button className={buttonClass} disabled={busy||!notificationTarget||!notificationBody.trim()}>নোটিশ পাঠান</button><p className="text-xs text-slate-500">নোটিশ শিক্ষার্থীর Academy Inbox-এ সংরক্ষিত থাকবে।</p></form>}
        </section>}
        {!COACH&&user.role==='ustad'&&<section className="rounded-2xl bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2"><div><strong className="text-sm">{tx('ডিভাইস নোটিফিকেশন','Device Notifications')}</strong><p className="text-xs text-slate-500">নতুন পাঠ জমা হলে এই পোর্টাল খোলা থাকা অবস্থায় সতর্কবার্তা আসবে।</p></div><button className={buttonClass} onClick={enableDeviceNotifications} disabled={deviceNoticePermission==='granted'}>{deviceNoticePermission==='granted'?'Enabled':'Enable Notifications'}</button></section>}
        {!COACH&&<details className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
          <summary className="cursor-pointer list-none p-4 text-sm font-semibold">{tx('ঐচ্ছিক: দৈনিক লাইভ অডিও ক্লাসের ৭ দিনের সময়সূচি','Optional: 7-day daily live audio class schedule')}</summary>
          <section className="p-4 pt-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{tx('দৈনিক লাইভ অডিও ক্লাস','Daily live audio class')}</h2><button className="rounded-lg border px-3 py-1.5 text-sm" onClick={()=>refreshLive().catch(e=>setError(e.message))}>{tx('রিফ্রেশ','Refresh')}</button></div>
          <p className="text-xs text-slate-500">{tx('ফজর ওয়াক্ত শুরুর ৯০ মিনিট পর এবং মাগরিব ওয়াক্ত শুরুর ৪৫ মিনিট পর · প্রতিটি ক্লাস ৬০ মিনিট। সময় একাডেমির অবস্থান ও নামাজের সময় সেটিংস অনুযায়ী তৈরি হয়।','90 minutes after Fajr begins and 45 minutes after Maghrib begins · each class is 60 minutes. Times are generated from the academy location and Prayer Time settings.')}</p>
          {(user.role==='principal'||user.role==='ustad')&&<form onSubmit={startAdhocLiveClass} className="rounded-xl border border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 space-y-2">
            <div><strong className="text-sm">{tx('যেকোনো সময় নতুন লাইভ ক্লাস শুরু করুন','Start a new Live Class at any time')}</strong><p className="text-xs text-slate-500">{tx('ফজর/মাগরিবের নির্ধারিত সময়ের বাইরে অতিরিক্ত ক্লাস। শুরু করলেই শিক্ষার্থীদের তালিকায় দেখা যাবে।','An additional class outside the scheduled Fajr/Maghrib times. Students will see it in their class list as soon as it starts.')}</p></div>
            <div className="grid sm:grid-cols-2 gap-2">
              <label className="text-xs">{tx('ক্লাসের শিরোনাম','Class Title')}<input className={inputClass+' mt-1'} maxLength={100} value={adhocClassTitle} onChange={e=>setAdhocClassTitle(e.target.value)} placeholder="যেমন: বিশেষ তাজবিদ ক্লাস"/></label>
              <label className="text-xs">{tx('সময়কাল','Duration')}<select className={inputClass+' mt-1'} value={adhocClassDuration} onChange={e=>setAdhocClassDuration(e.target.value)}><option value="30">৩০ মিনিট</option><option value="45">৪৫ মিনিট</option><option value="60">৬০ মিনিট</option><option value="90">৯০ মিনিট</option><option value="120">১২০ মিনিট</option><option value="180">১৮০ মিনিট</option></select></label>
            </div>
            {user.role==='principal'&&<label className="block text-xs">{tx('ওস্তাদ নির্ধারণ (ঐচ্ছিক)','Assign Ustad (optional)')}<select className={inputClass+' mt-1'} value={adhocClassUstad} onChange={e=>setAdhocClassUstad(e.target.value)}><option value="">{tx('প্রিন্সিপাল নিজে শুরু করবেন / পরে ওস্তাদ নির্ধারণ করুন','Principal starts / assign an Ustad later')}</option>{assignableUstads.map(u=><option key={u.user_id??u.id} value={u.user_id??u.id}>{u.display_name}</option>)}</select></label>}
            <button className={buttonClass} disabled={busy}>{busy?'শুরু হচ্ছে…':tx('এখনই লাইভ ক্লাস শুরু করুন','Start Live Class Now')}</button>
          </form>}
          <div className="space-y-2">{liveSessions.length===0?<p className="text-sm text-slate-500">ক্লাসের সময় তৈরি হয়নি। {tx('নামাজের সময় সেবা অথবা একাডেমির অবস্থান সেটিংস যাচাই করুন।','Check the Prayer Time service or academy location settings.')}</p>:liveSessions.map(s=><article key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"><div className="flex flex-wrap justify-between gap-2"><strong>{s.session_type==='fajr'?'Fajr-এর পরের ক্লাস':s.session_type==='maghrib'?'Maghrib-এর পরের ক্লাস':(s.title||tx('অতিরিক্ত লাইভ অডিও ক্লাস','Extra live audio class'))}</strong><span className="text-xs text-slate-500">{s.session_date} · {new Date(s.starts_at).toLocaleTimeString([], {timeZone:liveSettings.timezone||'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})} – {new Date(s.ends_at).toLocaleTimeString([], {timeZone:liveSettings.timezone||'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}</span></div><div className="text-xs text-slate-500">Ustad: {s.ustad_name||'নির্ধারিত হয়নি'} · {s.status}</div>{user.role==='principal'&&<label className="block text-xs">Assign Ustad<select className={inputClass+' mt-1'} value={s.ustad_user_id||''} onChange={e=>assignSessionUstad(s,e.target.value)}><option value="">Ustad নির্বাচন করুন</option>{assignableUstads.map(u=><option key={u.user_id??u.id} value={u.user_id??u.id}>{u.display_name}</option>)}</select></label>}{user.role==='student'?<div className="flex flex-wrap gap-2"><button className={buttonClass} disabled={busy} onClick={()=>openJitsi(s)}>Join via Jitsi</button>{liveSettings.whatsapp_group_url&&<a className="rounded-xl bg-green-700 px-4 py-2.5 text-sm font-semibold text-white" href={liveSettings.whatsapp_group_url} target="_blank" rel="noreferrer">Open WhatsApp Group</a>}<button className="rounded-xl border px-3 py-2 text-sm" disabled={busy} onClick={()=>reportAttendance(s,'whatsapp-checkin')}>I am Present · WhatsApp</button></div>:<div className="flex flex-wrap gap-2"><button className={buttonClass} disabled={busy} onClick={()=>openJitsi(s)}>Open Jitsi Audio Room</button>{liveSettings.whatsapp_group_url&&<a className="rounded-xl bg-green-700 px-4 py-2.5 text-sm font-semibold text-white" href={liveSettings.whatsapp_group_url} target="_blank" rel="noreferrer">Open WhatsApp Group · Start Voice Call</a>}</div>}{user.role!=='student'&&<div className="border-t pt-2 space-y-2"><label className="block text-xs">Upload class audio recording (optional · retained 48 hours)<input className={inputClass+' mt-1'} type="file" accept="audio/*" onChange={e=>setRecordingFile(e.target.files?.[0]||null)}/></label><button className={buttonClass} disabled={busy||!recordingFile} onClick={()=>uploadClassRecording(s)}>Upload Recording for this class</button></div>}{s.recording_audio_id&&<audio className="w-full" controls preload="none" src={apiUrl('/audio/'+s.recording_audio_id)}/>}</article>)}</div>
          </section>
        </details>}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{tx('উপস্থিতি রেজিস্টার','Attendance Register')}</h2><button className="rounded-lg border px-3 py-1.5 text-sm" onClick={()=>refreshLive().catch(e=>setError(e.message))}>{tx('রিফ্রেশ','Refresh')}</button></div>
          <div className="space-y-2">{attendance.length===0?<p className="text-sm text-slate-500">{tx('এখনো কোনো উপস্থিতির রিপোর্ট নেই।','No attendance records yet.')}</p>:attendance.map(a=><article key={(a.record_type||"live_session")+"-"+a.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm flex flex-wrap justify-between gap-2"><div><strong>{a.student_name}{a.roll?' · '+tx('রোল নং','Roll No')+': '+a.roll:''}</strong><div className="text-xs text-slate-500">{a.session_date} · {a.source==='hifz_live'?tx('হিফজ অডিও রুম','Hifz Audio Room'):(a.session_type==='fajr'?tx('ফজর','Fajr'):a.session_type==='maghrib'?tx('মাগরিব','Maghrib'):tx('অতিরিক্ত ক্লাস','Adhoc class'))+' · '+(a.source==='jitsi'?'Jitsi':'WhatsApp')} · {new Date(a.checkin_at).toLocaleString([], {timeZone:liveSettings.timezone||'Asia/Dhaka'})}{a.ustad_name?' · '+tx('উস্তাদ: ','Ustad: ')+a.ustad_name:''}</div><div className="text-xs">{tx('অবস্থা','Status')}: {a.status==='pending'?tx('অপেক্ষমাণ','Pending'):a.status==='verified'?tx('নিশ্চিত','Verified'):tx('বাতিল','Rejected')}{a.duration_seconds!=null?' · '+tx('সময়কাল: ','Duration: ')+Math.floor(a.duration_seconds/60)+tx(' মিনিট ',' min ')+(a.duration_seconds%60)+tx(' সেকেন্ড',' sec'):''}</div></div>{user.role!=='student'&&a.status==='pending'&&<div className="flex gap-2"><button className={buttonClass} disabled={busy} onClick={()=>verifyAttendance(a.id,'verify',a.record_type)}>{tx('নিশ্চিত করুন','Verify')}</button><button className="rounded-xl bg-red-600 px-3 py-2 text-white" disabled={busy} onClick={()=>verifyAttendance(a.id,'reject',a.record_type)}>{tx('বাতিল করুন','Reject')}</button></div>}</article>)}</div>
        </section>
        {!COACH&&user.role==='principal'&&<form onSubmit={saveLiveSettings} className="border-t pt-3 space-y-2"><h3 className="font-semibold text-sm">{tx('একাডেমির লাইভ ক্লাস সেটিংস','Academy Live Class Settings')}</h3><div className="grid sm:grid-cols-2 gap-2"><label className="text-xs">Latitude<input className={inputClass+' mt-1'} type="number" step="any" value={liveSettings.latitude} onChange={e=>setLiveSettings({...liveSettings,latitude:e.target.value})}/></label><label className="text-xs">Longitude<input className={inputClass+' mt-1'} type="number" step="any" value={liveSettings.longitude} onChange={e=>setLiveSettings({...liveSettings,longitude:e.target.value})}/></label><label className="text-xs">Timezone<input className={inputClass+' mt-1'} value={liveSettings.timezone} onChange={e=>setLiveSettings({...liveSettings,timezone:e.target.value})}/></label><label className="text-xs">Prayer calculation method<input className={inputClass+' mt-1'} type="number" min="0" max="23" value={liveSettings.prayer_method} onChange={e=>setLiveSettings({...liveSettings,prayer_method:e.target.value})}/></label></div><label className="block text-xs">WhatsApp Group Invite URL<input className={inputClass+' mt-1'} type="url" placeholder="https://chat.whatsapp.com/..." value={liveSettings.whatsapp_group_url||''} onChange={e=>setLiveSettings({...liveSettings,whatsapp_group_url:e.target.value})}/></label><button className={buttonClass} disabled={busy}>Save Settings</button></form>}
        {!COACH&&user.role==='principal' && <form onSubmit={createLesson} className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="font-bold">{tx('শিক্ষার্থীর জন্য পাঠ নির্ধারণ','Assign a lesson to a student')}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="text-sm">{tx('শিক্ষার্থী','Student')}<select className={inputClass+' mt-1'} required value={studentId} onChange={e=>setStudentId(e.target.value)}><option value="">{tx('নির্বাচন করুন','Select')}</option>{students.map(s=><option key={s.user_id ?? s.id} value={s.user_id ?? s.id}>{s.display_name}{s.roll ? ' · '+tx('রোল নং','Roll No')+': '+s.roll : ''}</option>)}</select></label>
            <label className="text-sm">{tx('পাঠের ধরন','Lesson type')}<select className={inputClass+' mt-1'} value={lessonType} onChange={e=>setLessonType(e.target.value as any)}><option value="new_sabaq">{tx('নতুন সবক','New Sabaq')}</option><option value="sabqi">{tx('সবকী','Sabqi')}</option><option value="amukhta">{tx('আমুখতা','Amukhta')}</option></select></label>
            <label className="text-sm">{tx('সূরা নির্বাচন','Select Surah')}<select className={inputClass+' mt-1'} value={surah} onChange={e=>setSurah(e.target.value)} required>{SURAH_NAMES.map((name,index)=><option key={index+1} value={String(index+1)}>{index+1} — {name}</option>)}</select></label>
            <label className="text-sm">{tx('শুরু আয়াত','Starting ayah')}<input className={inputClass+' mt-1'} type="number" min="1" value={from} onChange={e=>setFrom(e.target.value)} required/></label>
            <label className="text-sm">{tx('শেষ আয়াত','Ending ayah')}<input className={inputClass+' mt-1'} type="number" min={from} value={to} onChange={e=>setTo(e.target.value)} required/></label>
            <label className="text-sm">{tx('জমার তারিখ','Submission date')}<input className={inputClass+' mt-1'} type="date" value={due} onChange={e=>setDue(e.target.value)}/></label>
          </div>
          <label className="block text-sm">{tx('নির্দেশনা','Instructions')}<textarea className={inputClass+' mt-1'} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
          <button className={buttonClass} disabled={busy||!studentId}>{tx('পাঠ সংরক্ষণ','Save lesson')}</button>
        </form>}
        {!COACH&&user.role==='principal'&&storageSummary&&<section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Storage & Backup Management</h2><span className="text-xs text-slate-500">Retention: {storageSummary.retention_hours} hours</span></div><div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm"><div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><div className="text-xs text-slate-500">Active audio files</div><strong className="text-xl">{storageSummary.active_files}</strong></div><div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><div className="text-xs text-slate-500">Storage used</div><strong className="text-xl">{storageSummary.active_mb} MB</strong></div><div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><div className="text-xs text-slate-500">Google Drive</div><strong className="text-sm">{storageSummary.drive_connected?tx('সংযুক্ত','Connected'):tx('সংযুক্ত নয়','Not connected')}</strong></div></div><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-500">{storageSummary.drive_connected?tx('ব্যাকআপ অ্যাকাউন্ট: ','Backup account: ')+storageSummary.drive_email:tx('যাচাইকৃত ব্যাকআপ চালু করতে একাডেমির নিজস্ব Google Drive সংযুক্ত করুন।','Connect the Academy-owned Google Drive to enable verified backups.')}</p>{!storageSummary.drive_connected&&<button className={buttonClass} disabled={busy} onClick={connectGoogleDrive}>Connect Google Drive</button>}</div>{driveStatus&&!driveStatus.configured&&<p className="text-xs text-amber-700">Google Drive OAuth credentials are not configured on the server yet.</p>}</section>}
        {user.role==='principal'&&<section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{tx('শিক্ষার্থী রেজিস্টার ও উস্তাদ নির্ধারণ','Student Register & Ustad Assignment')}</h2><button type="button" className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-200" onClick={exportStudentRegisterCsv}><span aria-hidden="true">↓ </span>{tx('CSV এক্সপোর্ট','CSV Export')}</button></div>{students.length===0?<p className="text-sm text-slate-500">{tx('কোনো শিক্ষার্থী নেই।','No students found.')}</p>:students.map(s=><form key={s.user_id??s.id} onSubmit={e=>saveStudentRoster(e,s)} className="grid sm:grid-cols-[1fr_110px_150px_130px_150px_auto] gap-2 items-center border-b last:border-0 pb-2"><div className="text-sm font-medium">{s.display_name}<div className="text-xs text-slate-500">{s.date_of_birth?(tx('জন্ম: ','Date of birth: ')+s.date_of_birth+' · '+tx('বয়স: ','Age: ')+calculateAge(s.date_of_birth)+' '+tx('বছর','years')):tx('জন্মতারিখ দেওয়া হয়নি','Date of birth not provided')}</div></div><input className={inputClass} name="roll" aria-label={tx('শিক্ষার্থীর রোল','Student Roll')} defaultValue={s.roll||''} placeholder={tx('রোল নং','Roll No')}/><label className="text-xs">{tx('জন্মতারিখ','Date of Birth')}<input className={inputClass+' mt-1'} name="dateOfBirth" type="date" max={new Date().toISOString().slice(0,10)} defaultValue={s.date_of_birth||''}/></label><select className={inputClass} name="level" defaultValue={s.level||''}><option value="">{tx('স্তর','Level')}</option><option value="primary">{tx('প্রাথমিক','Primary')}</option><option value="mid">{tx('মধ্যম','Intermediate')}</option><option value="pro">{tx('উন্নত','Advanced')}</option></select><select className={inputClass} name="ustadUserId" required defaultValue={s.ustad_user_id||''}><option value="">{tx('উস্তাদ নির্বাচন','Select Ustad')}</option>{assignableUstads.map(u=><option key={u.user_id??u.id} value={u.user_id??u.id}>{u.display_name}{u.ustad_id?' · '+u.ustad_id:''}</option>)}</select><button className={buttonClass} disabled={busy}>{tx('সংরক্ষণ','Save')}</button></form>)}</section>}
        {user.role==='ustad'&&<section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-2"><h2 className="font-bold">{tx('আমার শিক্ষার্থীদের বয়স','My students’ ages')}</h2>{students.length===0?<p className="text-sm text-slate-500">{tx('আপনার অধীনে কোনো শিক্ষার্থী নেই।','No students are assigned to you.')}</p>:students.map(s=><div key={s.user_id??s.id} className="flex flex-wrap justify-between gap-2 border-b last:border-0 py-2 text-sm"><span>{s.display_name}{s.roll?' · '+tx('রোল','Roll')+' '+s.roll:''}</span><span className="text-slate-500">{s.date_of_birth?(tx('জন্ম: ','Date of birth: ')+s.date_of_birth+' · '+tx('বয়স: ','Age: ')+calculateAge(s.date_of_birth)+' '+tx('বছর','years')):tx('জন্মতারিখ যোগ করা হয়নি','Date of birth not added')}</span></div>)}</section>}
        {user.role==='principal' && <section className="rounded-2xl bg-white dark:bg-slate-900 p-4"><h2 className="font-bold mb-2">{tx('একাডেমির উস্তাদ তালিকা','Academy Ustad List')}</h2>{ustads.map(u=><div key={u.user_id ?? u.id} className="py-1 text-sm">{u.display_name}{u.ustad_id&&<span className="ml-2 text-xs text-slate-500">{u.ustad_id}</span>}</div>)}</section>}
      </>}
      <footer className="border-t border-slate-200 dark:border-emerald-900 pt-3 text-center text-xs text-slate-500"><span className="font-extrabold tracking-wider" style={{color:brandColor}}>VARTEX ENGINEERING</span><span className="mx-2">·</span>{tx('Vartex Engineering-এর পরিচালনায়','Powered by Vartex Engineering')}</footer>
    </div>
    {activeRoom&&<LiveJitsiRoom roomUrl={activeRoom.roomUrl} role={user?.role||'student'} lang={lang} onClose={()=>setActiveRoom(null)} onJoined={()=>{if(user?.role==='student'){const s=liveSessions.find(x=>x.id===activeRoom.sessionId);if(s)reportAttendance(s,'jitsi-checkin');}}} onLeft={()=>{if(user?.role==='student'){const s=liveSessions.find(x=>x.id===activeRoom.sessionId);if(s)reportJitsiLeave(s);}}}/>}
  </div>;
};
