import React, { useCallback, useEffect, useMemo, useState } from 'react';

type CredentialsRole = 'principal' | 'vartex_admin';
type CredentialRow = {
  user_id: number; display_name: string; student_id: string | null; email: string | null; phone: string | null;
  account_status: string; student_status: string; level: string | null; last_login: string | null;
  academy_name: string; academy_code: string;
};
type RequestFn = (path: string, method?: string, body?: unknown, csrf?: string) => Promise<any>;
type UploadFn = (path: string, file: File, fields: Record<string,string>, csrf: string) => Promise<any>;

const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
};

export const StudentCredentialsManager: React.FC<{role: CredentialsRole; csrf: string; request: RequestFn; upload: UploadFn; defaultAcademyCode?: string; lang?: 'bn'|'en'}> = ({ role, csrf, request, upload, defaultAcademyCode = '', lang = 'bn' }) => {
  const isBn = lang === 'bn';
  const tx = (bn:string,en:string) => isBn ? bn : en;
  const statusLabel = (value:string) => {
    if (!isBn) return value;
    const labels:Record<string,string> = {approved:'অনুমোদিত',pending:'অনুমোদনের অপেক্ষায়',active:'সক্রিয়',inactive:'নিষ্ক্রিয়',rejected:'প্রত্যাখ্যাত',suspended:'স্থগিত',released:'অব্যাহতি',primary:'প্রাথমিক',mid:'মধ্যম',pro:'উন্নত'};
    return labels[String(value || '').toLowerCase()] || value || '—';
  };
  const [rows, setRows] = useState<CredentialRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [oneTimeCredential, setOneTimeCredential] = useState<{name:string;academy:string;password:string}|null>(null);
  const [rosterRole, setRosterRole] = useState<'student'|'ustad'>('student');
  const [rosterFile, setRosterFile] = useState<File|null>(null);
  const [targetAcademyCode, setTargetAcademyCode] = useState(defaultAcademyCode);
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState<any|null>(null);
  const [singleStudent, setSingleStudent] = useState({
    student_id: '', full_name: '', date_of_birth: '', email: '', mobile: '',
    guardian_name: '', guardian_mobile: '', level: 'primary',
  });
  useEffect(() => { if (defaultAcademyCode) setTargetAcademyCode(defaultAcademyCode); }, [defaultAcademyCode]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const result = await request('/student-credentials'); setRows(result.items || []); }
    catch (e) { setError(e instanceof Error ? e.message : 'শিক্ষার্থীর তথ্য লোড হয়নি'); }
    finally { setLoading(false); }
  }, [request]);
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(row => [row.display_name,row.student_id,row.email,row.phone,row.academy_name,row.academy_code]
      .some(value => String(value ?? '').toLowerCase().includes(needle)));
  }, [rows, query]);

  const exportCsv = () => {
    const header = isBn ? ['একাডেমির নাম','একাডেমি কোড','শিক্ষার্থীর নাম','শিক্ষার্থী আইডি / রোল','লগইন ইমেইল','লগইন মোবাইল','অ্যাকাউন্টের অবস্থা','শিক্ষার্থীর অবস্থা','স্তর','সর্বশেষ লগইন'] : ['Academy Name','Academy Code','Student Name','Student ID / Roll','Login Email','Login Mobile','Account Status','Student Status','Level','Last Login'];
    const data = filtered.map(row => [row.academy_name,row.academy_code,row.display_name,row.student_id,row.email,row.phone,row.account_status,row.student_status,row.level,row.last_login]);
    const csv = '\uFEFF' + [header,...data].map(line => line.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = role === 'vartex_admin' ? 'vartex-all-academy-student-credentials.csv' : 'academy-student-credentials.csv';
    anchor.click(); URL.revokeObjectURL(url);
    setNotice('CSV ফাইল তৈরি হয়েছে। নিরাপদ স্থানে সংরক্ষণ করুন।');
  };

  const downloadTemplate = () => {
    const headers = rosterRole === 'student'
      ? ['student_id','full_name','date_of_birth','email','mobile','guardian_name','guardian_mobile','level']
      : ['full_name','email','mobile','specialty'];
    const sample = rosterRole === 'student'
      ? ['',tx('শিক্ষার্থীর নাম','Student Name'),'','parent@example.com','',tx('অভিভাবকের নাম','Guardian Name'),'','primary']
      : [tx('উস্তাদের নাম','Ustad Name'),'ustad@example.com','',tx('কুরআন / হিফজ','Quran / Hifz')];
    const csv = '\uFEFF' + [headers,sample].map(line => line.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8;'}));
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = rosterRole === 'student' ? 'academy-student-import-template.csv' : 'academy-ustad-import-template.csv';
    anchor.click(); URL.revokeObjectURL(url);
  };

  const importRoster = async () => {
    if (!rosterFile) { setError('প্রথমে CSV বা Excel ফাইল নির্বাচন করুন।'); return; }
    if (role === 'vartex_admin' && !targetAcademyCode.trim()) { setError('Import-এর জন্য Academy Code লিখুন।'); return; }
    setImportBusy(true); setError(''); setNotice(''); setImportResult(null);
    try {
      const result = await upload('/student-credentials/import', rosterFile, {
        rosterRole,
        academyCode: targetAcademyCode.trim().toUpperCase(),
      }, csrf);
      setImportResult(result);
      setRosterFile(null);
      setNotice(result.created + 'টি account তৈরি হয়েছে; ' + result.failed + 'টি row গ্রহণ করা যায়নি। সব account Principal approval-এর অপেক্ষায় আছে।');
      await load();
    } catch (e) {
      const message = e instanceof Error ? e.message : tx('তালিকা আমদানি সম্পন্ন হয়নি','Roster import failed');
      setError(message === 'XLSX_IMPORT_UNAVAILABLE'
        ? 'এই cPanel PHP-তে ZIP/XML extension চালু নেই। cPanel → Select PHP Version → Extensions থেকে zip ও xml চালু করুন, অথবা CSV Import করুন।'
        : message);
    } finally { setImportBusy(false); }
  };

  const createSingleStudent = async (event: React.FormEvent) => {
    event.preventDefault();
    if (role === 'vartex_admin' && !targetAcademyCode.trim()) {
      setError('ভর্তি সম্পন্ন করতে Target Academy Code লিখুন।');
      return;
    }
    if (!singleStudent.email.trim() && !singleStudent.mobile.trim()) {
      setError('শিক্ষার্থীর Login Email অথবা Mobile দিতে হবে।');
      return;
    }
    setImportBusy(true); setError(''); setNotice(''); setImportResult(null);
    try {
      const headers = ['student_id','full_name','date_of_birth','email','mobile','guardian_name','guardian_mobile','level'];
      const values = [
        singleStudent.student_id, singleStudent.full_name, singleStudent.date_of_birth,
        singleStudent.email, singleStudent.mobile, singleStudent.guardian_name,
        singleStudent.guardian_mobile, singleStudent.level,
      ];
      const csv = '\uFEFF' + [headers, values].map(line => line.map(csvCell).join(',')).join('\r\n');
      const file = new File([csv], 'single-student-admission.csv', { type: 'text/csv;charset=utf-8' });
      const result = await upload('/student-credentials/import', file, {
        rosterRole: 'student',
        academyCode: targetAcademyCode.trim().toUpperCase(),
      }, csrf);
      setRosterRole('student');
      setImportResult(result);
      setNotice(result.created + 'টি account তৈরি · ' + result.failed + 'টি ব্যর্থ। নতুন account Principal approval-এর পর সক্রিয় হবে।');
      if (Number(result.created) > 0) {
        setSingleStudent({ student_id: '', full_name: '', date_of_birth: '', email: '', mobile: '', guardian_name: '', guardian_mobile: '', level: 'primary' });
        await load();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : tx('শিক্ষার্থী ভর্তি সম্পন্ন হয়নি','Student admission failed'));
    } finally { setImportBusy(false); }
  };

  const downloadImportCredentials = () => {
    const credentials = importResult?.credentials || [];
    if (!credentials.length) return;
    const header = isBn ? ['ভূমিকা','নাম','শিক্ষার্থী আইডি / উস্তাদ আইডি','ইমেইল','মোবাইল','একবারের অস্থায়ী পাসওয়ার্ড'] : ['Role','Name','Student ID / Ustad ID','Email','Mobile','One-time Temporary Password'];
    const data = credentials.map((row:any) => [row.role,row.name,row.loginId,row.email,row.mobile,row.temporaryPassword]);
    const csv = '\uFEFF' + [header,...data].map(line => line.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8;'}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'academy-one-time-import-credentials.csv';
    anchor.click(); URL.revokeObjectURL(url);
  };

  const resetPassword = async (row: CredentialRow) => {
    if (!window.confirm(row.display_name + ' (' + (row.student_id || 'Student ID নেই') + ')-এর Password বদলে নতুন Temporary Password তৈরি হবে। পরবর্তী Login-এ Password পরিবর্তন বাধ্যতামূলক। এগোবেন?')) return;
    setResettingId(row.user_id); setError(''); setNotice(''); setOneTimeCredential(null);
    try {
      const result = await request('/student-credentials/' + row.user_id + '/reset-password','POST',{},csrf);
      setOneTimeCredential({name:result.studentName,academy:result.academyCode,password:result.temporaryPassword});
      setNotice('নতুন Temporary Password একবারের জন্য দেখানো হয়েছে। নিরাপদভাবে শিক্ষার্থী/অভিভাবকের কাছে পৌঁছে দিন।');
    } catch (e) { setError(e instanceof Error ? e.message : tx('পাসওয়ার্ড রিসেট হয়নি','Password reset failed')); }
    finally { setResettingId(null); }
  };

  return <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="font-bold">{tx('শিক্ষার্থীর তথ্য ও লগইন ব্যবস্থাপনা','Student Credentials Management')}</h2><p className="text-xs text-slate-500">{role === 'vartex_admin' ? tx('সব একাডেমির শিক্ষার্থী','Students across all academies') : tx('শুধু আপনার একাডেমির শিক্ষার্থী','Students in your academy')} · {filtered.length} / {rows.length} জন</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => void load()} disabled={loading}>{tx('রিফ্রেশ','Refresh')}</button><button type="button" className="rounded-lg border border-emerald-700 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200" onClick={exportCsv} disabled={loading || filtered.length === 0}>{tx('Excel / CSV এক্সপোর্ট','Excel / CSV Export')}</button></div>
    </div>
    {role === 'vartex_admin' && <label className="block text-xs">{tx('লক্ষ্য একাডেমি কোড','Target Academy Code')}<input className="mt-1 block rounded-lg border px-3 py-2 text-sm uppercase dark:bg-slate-800" value={targetAcademyCode} onChange={e=>setTargetAcademyCode(e.target.value.toUpperCase())} placeholder="MDOHS-2026"/></label>}
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 p-3 space-y-3">
      <div><h3 className="font-semibold">{tx('একজন শিক্ষার্থী ভর্তি','Single Student Admission')}</h3><p className="text-xs text-slate-500">{tx('নাম, জন্মতারিখ ও Login যোগাযোগ দিয়ে একজন শিক্ষার্থী যোগ করুন। অ্যাকাউন্ট Principal অনুমোদনের অপেক্ষায় থাকবে।','Add one student with name, date of birth and login contact. The account remains pending until Principal approval.')}</p></div>
      <form onSubmit={createSingleStudent} className="grid sm:grid-cols-2 gap-2">
        <label className="block text-xs">{tx('শিক্ষার্থীর নাম','Student Name')}<input required maxLength={120} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.full_name} onChange={e=>setSingleStudent(s=>({...s,full_name:e.target.value}))}/></label>
        <label className="block text-xs">{tx('শিক্ষার্থী আইডি / রোল (ঐচ্ছিক)','Student ID / Roll (optional)')}<input maxLength={50} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.student_id} onChange={e=>setSingleStudent(s=>({...s,student_id:e.target.value}))}/></label>
        <label className="block text-xs">{tx('জন্মতারিখ','Date of Birth')}<input required type="date" max={new Date().toISOString().slice(0,10)} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.date_of_birth} onChange={e=>setSingleStudent(s=>({...s,date_of_birth:e.target.value}))}/></label>
        <label className="block text-xs">{tx('স্তর','Level')}<select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.level} onChange={e=>setSingleStudent(s=>({...s,level:e.target.value}))}><option value="primary">{tx('প্রাথমিক','Primary')}</option><option value="mid">{tx('মধ্যম','Intermediate')}</option><option value="pro">{tx('উন্নত','Advanced')}</option></select></label>
        <label className="block text-xs">{tx('Login Email (ঐচ্ছিক)','Login Email (optional)')}<input type="email" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.email} onChange={e=>setSingleStudent(s=>({...s,email:e.target.value}))}/></label>
        <label className="block text-xs">{tx('Login Mobile (ঐচ্ছিক)','Login Mobile (optional)')}<input type="tel" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.mobile} onChange={e=>setSingleStudent(s=>({...s,mobile:e.target.value}))}/></label>
        <label className="block text-xs">{tx('অভিভাবকের নাম','Guardian Name')}<input maxLength={120} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.guardian_name} onChange={e=>setSingleStudent(s=>({...s,guardian_name:e.target.value}))}/></label>
        <label className="block text-xs">{tx('অভিভাবকের মোবাইল','Guardian Mobile')}<input type="tel" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={singleStudent.guardian_mobile} onChange={e=>setSingleStudent(s=>({...s,guardian_mobile:e.target.value}))}/></label>
        <p className="sm:col-span-2 text-xs text-slate-500">{tx('Login-এর জন্য Email অথবা Mobile—অন্তত একটি আবশ্যক।','At least one login contact—Email or Mobile—is required.')}</p>
        <button type="submit" disabled={importBusy} className="sm:col-span-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{importBusy?tx('ভর্তি হচ্ছে…','Admitting…'):tx('শিক্ষার্থী ভর্তি করুন','Admit Student')}</button>
      </form>
    </div>
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-3">
      <div><h3 className="font-semibold">{tx('একসঙ্গে শিক্ষার্থী / উস্তাদ আমদানি','Bulk Student / Ustad Import')}</h3><p className="text-xs text-slate-500">{tx('CSV অথবা Excel (.xlsx, প্রথম Sheet) থেকে সর্বোচ্চ ১০০টি সারি ও ৫ MB ফাইল আমদানি করুন। নতুন অ্যাকাউন্ট অনুমোদনের অপেক্ষায় থাকবে এবং Principal অনুমোদনের পর সক্রিয় হবে।','Import up to 100 rows from CSV or Excel (.xlsx, first sheet), with a 5 MB file limit. New accounts remain pending until approved by the Principal.')}</p></div>
      <div className="flex flex-wrap gap-2 items-end">
        <label className="block text-xs">{tx('কোন তালিকা আমদানি করবেন?','Which roster do you want to import?')}<select className="mt-1 block rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={rosterRole} onChange={e=>{setRosterRole(e.target.value as 'student'|'ustad');setImportResult(null);}}><option value="student">{tx('শিক্ষার্থী','Student')}</option><option value="ustad">{tx('উস্তাদ','Ustad')}</option></select></label>

        <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={downloadTemplate}>{tx('CSV নমুনা ডাউনলোড','Download CSV Template')}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e=>{setRosterFile(e.target.files?.[0]||null);setImportResult(null);}} className="min-w-0 flex-1 text-sm"/>
        <button type="button" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white disabled:opacity-50" disabled={!rosterFile||importBusy} onClick={()=>void importRoster()}>{importBusy?tx('আমদানি হচ্ছে…','Importing…'):tx('তালিকা আমদানি','Import Roster')}</button>
      </div>
      <p className="text-xs text-slate-500">{rosterRole==='student'?'Student columns: student_id (optional), full_name, date_of_birth (YYYY-MM-DD, optional), email, mobile, guardian_name, guardian_mobile, level (primary / mid / pro).':'Ustad columns: full_name, email, mobile, specialty. Ustad ID স্বয়ংক্রিয়ভাবে তৈরি হবে।'} Email অথবা Mobile—অন্তত একটি দিতে হবে। Student accounts একই অভিভাবকের Email/Mobile share করতে পারবে।</p>
      {importResult && <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><strong>{tx('আমদানির ফলাফল','Import Result')}: {importResult.created} {tx('তৈরি','Created')} · {importResult.failed} {tx('ব্যর্থ','Failed')}</strong><button type="button" className="rounded-lg border px-3 py-1.5 text-xs" disabled={!importResult.credentials?.length} onClick={downloadImportCredentials}>{tx('একবারের লগইন তথ্য ডাউনলোড','Download one-time credentials')}</button></div>
        {!!importResult.credentials?.length && <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr><th className="p-1 text-left">{tx('নাম','Name')}</th><th className="p-1 text-left">{tx('শিক্ষার্থী / উস্তাদ আইডি','Student / Ustad ID')}</th><th className="p-1 text-left">{tx('লগইন যোগাযোগ','Login Contact')}</th><th className="p-1 text-left">{tx('অস্থায়ী পাসওয়ার্ড','Temporary Password')}</th></tr></thead><tbody>{importResult.credentials.map((row:any,i:number)=><tr key={row.loginId+'-'+i} className="border-t"><td className="p-1">{row.name}</td><td className="p-1 font-mono">{row.loginId}</td><td className="p-1">{row.email || row.mobile || '—'}</td><td className="p-1 font-mono select-all">{row.temporaryPassword}</td></tr>)}</tbody></table></div>}
        {!!importResult.errors?.length && <div className="space-y-1 text-xs text-red-700 dark:text-red-300">{importResult.errors.map((row:any,i:number)=><p key={row.rowNumber+'-'+i}>{tx('সারি','Row')} {row.rowNumber} · {row.name || '—'}: {row.error}</p>)}</div>}
        <p className="text-xs text-amber-800 dark:text-amber-200">Temporary Password শুধু এই ফলাফলে একবার দেখানো হয়। নিরাপদে সংরক্ষণ করুন। Approval-এর আগে account-এ Login করা যাবে না; প্রথম Login-এ Password পরিবর্তন বাধ্যতামূলক।</p>
      </div>}
    </div>
    <input className="w-full rounded-xl border px-3 py-2 text-sm dark:bg-slate-800" value={query} onChange={e=>setQuery(e.target.value)} placeholder={tx('নাম, শিক্ষার্থী আইডি, মোবাইল, ইমেইল বা একাডেমি দিয়ে খুঁজুন','Search by name, student ID, mobile, email or academy')}/>
    {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    {notice && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}
    {oneTimeCredential && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 space-y-2">
      <div className="font-semibold">{tx('একবারের অস্থায়ী পাসওয়ার্ড','One-time Temporary Password')} · {oneTimeCredential.name} · {oneTimeCredential.academy}</div>
      <div className="font-mono text-lg tracking-wider select-all">{oneTimeCredential.password}</div>
      <button type="button" className="rounded-lg border border-amber-700 px-3 py-1.5" onClick={() => { void navigator.clipboard?.writeText(oneTimeCredential.password); }}>{tx('পাসওয়ার্ড কপি','Copy Password')}</button>
      <p className="text-xs">{tx('এই পাসওয়ার্ড আর দেখানো হবে না। পৃষ্ঠা বন্ধ বা রিফ্রেশ করলে এটি হারিয়ে যাবে।','This password will not be shown again. It will be lost if you close or refresh this page.')}</p>
    </div>}
    {loading ? <p className="text-sm text-slate-500">তথ্য লোড হচ্ছে…</p> : filtered.length === 0 ? <p className="text-sm text-slate-500">কোনো শিক্ষার্থী পাওয়া যায়নি।</p> :
      <div className="overflow-x-auto"><table className="w-full text-left text-xs sm:text-sm">
        <thead><tr className="border-b text-slate-500"><th className="p-2">{tx('একাডেমি','Academy')}</th><th className="p-2">{tx('শিক্ষার্থী / আইডি','Student / ID')}</th><th className="p-2">{tx('লগইন ইমেইল / মোবাইল','Login Email / Mobile')}</th><th className="p-2">{tx('অবস্থা','Status')}</th><th className="p-2">{tx('সর্বশেষ লগইন','Last Login')}</th><th className="p-2">{tx('কাজ','Action')}</th></tr></thead>
        <tbody>{filtered.map(row => <tr key={row.user_id} className="border-b last:border-0">
          <td className="p-2"><div className="font-medium">{row.academy_name}</div><div className="text-[11px] text-slate-500">{row.academy_code}</div></td>
          <td className="p-2"><div className="font-medium">{row.display_name}</div><div className="text-[11px] text-slate-500">{row.student_id || tx('শিক্ষার্থী আইডি নেই','No Student ID')}</div></td>
          <td className="p-2"><div>{row.email || tx('ইমেইল নেই','No email')}</div><div className="text-[11px] text-slate-500">{row.phone || tx('মোবাইল নেই','No mobile')}</div></td>
          <td className="p-2">{statusLabel(row.account_status)} / {statusLabel(row.student_status)}</td>
          <td className="p-2">{row.last_login ? new Date(row.last_login).toLocaleString() : tx('এখনো লগইন করেনি','Never logged in')}</td>
          <td className="p-2"><button type="button" className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-white disabled:opacity-50" disabled={resettingId === row.user_id} onClick={() => void resetPassword(row)}>{resettingId === row.user_id ? tx('অপেক্ষা…','Please wait…') : tx('পাসওয়ার্ড রিসেট','Reset Password')}</button></td>
        </tr>)}</tbody>
      </table></div>}
    <p className="text-xs text-slate-500">{tx('পুরোনো পাসওয়ার্ড বা Password Hash দেখানো/এক্সপোর্ট করা হয় না। CSV-তে Login ID, ইমেইল, মোবাইল, একাডেমি ও অবস্থা থাকবে। রিসেট করলে নতুন অস্থায়ী পাসওয়ার্ড একবার দেখানো হবে এবং পরবর্তী লগইনে পরিবর্তন বাধ্যতামূলক।','Existing passwords or hashes are never displayed or exported. CSV includes login ID, email, mobile, academy and status. A reset password is shown once and must be changed at next login.')}</p>
  </section>;
};

export const ForcedPasswordChange: React.FC<{csrf:string;minimumLength:number;request:RequestFn;onSuccess:()=>void|Promise<void>;lang?:'bn'|'en'}> = ({csrf,minimumLength,request,onSuccess,lang='bn'}) => {
  const tx = (bn:string,en:string) => lang === 'bn' ? bn : en;
  const [currentPassword,setCurrentPassword]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const submit=async(event:React.FormEvent)=>{event.preventDefault();setError('');
    if(newPassword.length<minimumLength){setError('কমপক্ষে '+minimumLength+' অক্ষরের Password দিন।');return;}
    if(newPassword!==confirmPassword){setError('নতুন Password দুটি মিলছে না।');return;}
    setBusy(true);try{await request('/auth/change-password','POST',{currentPassword,newPassword},csrf);setCurrentPassword('');setNewPassword('');setConfirmPassword('');await onSuccess();}
    catch(e){setError(e instanceof Error?e.message:'Password পরিবর্তন হয়নি');}finally{setBusy(false);}
  };
  return <section className="mx-auto max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-5 space-y-3">
    <h2 className="text-lg font-bold">{tx('নতুন পাসওয়ার্ড নির্ধারণ করুন','Set a new password')}</h2>
    <p className="text-sm text-slate-600 dark:text-slate-300">Temporary Password দিয়ে প্রথম Login-এর পর নিরাপত্তার জন্য নতুন Password নির্ধারণ বাধ্যতামূলক।</p>
    {error&&<p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">{tx('বর্তমান অস্থায়ী পাসওয়ার্ড','Current temporary password')}<input className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-slate-800" type="password" autoComplete="current-password" required value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></label>
      <label className="block text-sm">{tx('নতুন পাসওয়ার্ড (কমপক্ষে '+minimumLength+' অক্ষর)','New password (at least '+minimumLength+' characters')}<input className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-slate-800" type="password" autoComplete="new-password" minLength={minimumLength} required value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>
      <label className="block text-sm">{tx('নতুন পাসওয়ার্ড আবার লিখুন','Confirm new password')}<input className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-slate-800" type="password" autoComplete="new-password" required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>
      <button className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-white" disabled={busy}>{busy?tx('সংরক্ষণ হচ্ছে…','Saving…'):tx('পাসওয়ার্ড পরিবর্তন করুন','Change password')}</button>
    </form>
  </section>;
};
