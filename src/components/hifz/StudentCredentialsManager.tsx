import React, { useCallback, useEffect, useMemo, useState } from 'react';

type CredentialsRole = 'principal' | 'vartex_admin';
type CredentialRow = {
  user_id: number; display_name: string; student_id: string | null; email: string | null; phone: string | null;
  account_status: string; student_status: string; level: string | null; last_login: string | null;
  academy_name: string; academy_code: string;
};
type RequestFn = (path: string, method?: string, body?: unknown, csrf?: string) => Promise<any>;

const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
};

export const StudentCredentialsManager: React.FC<{role: CredentialsRole; csrf: string; request: RequestFn}> = ({ role, csrf, request }) => {
  const [rows, setRows] = useState<CredentialRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [oneTimeCredential, setOneTimeCredential] = useState<{name:string;academy:string;password:string}|null>(null);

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
    const header = ['Academy Name','Academy Code','Student Name','Student ID / Roll','Login Email','Login Mobile','Account Status','Student Status','Level','Last Login'];
    const data = filtered.map(row => [row.academy_name,row.academy_code,row.display_name,row.student_id,row.email,row.phone,row.account_status,row.student_status,row.level,row.last_login]);
    const csv = '\uFEFF' + [header,...data].map(line => line.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url;
    anchor.download = role === 'vartex_admin' ? 'vartex-all-academy-student-credentials.csv' : 'academy-student-credentials.csv';
    anchor.click(); URL.revokeObjectURL(url);
    setNotice('CSV ফাইল তৈরি হয়েছে। নিরাপদ স্থানে সংরক্ষণ করুন।');
  };

  const resetPassword = async (row: CredentialRow) => {
    if (!window.confirm(row.display_name + ' (' + (row.student_id || 'Student ID নেই') + ')-এর Password বদলে নতুন Temporary Password তৈরি হবে। পরবর্তী Login-এ Password পরিবর্তন বাধ্যতামূলক। এগোবেন?')) return;
    setResettingId(row.user_id); setError(''); setNotice(''); setOneTimeCredential(null);
    try {
      const result = await request('/student-credentials/' + row.user_id + '/reset-password','POST',{},csrf);
      setOneTimeCredential({name:result.studentName,academy:result.academyCode,password:result.temporaryPassword});
      setNotice('নতুন Temporary Password একবারের জন্য দেখানো হয়েছে। নিরাপদভাবে শিক্ষার্থী/অভিভাবকের কাছে পৌঁছে দিন।');
    } catch (e) { setError(e instanceof Error ? e.message : 'Password Reset হয়নি'); }
    finally { setResettingId(null); }
  };

  return <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="font-bold">Student Credentials Management</h2><p className="text-xs text-slate-500">{role === 'vartex_admin' ? 'সব Academy-এর শিক্ষার্থী' : 'শুধু আপনার Academy-এর শিক্ষার্থী'} · {filtered.length} / {rows.length} জন</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => void load()} disabled={loading}>Refresh</button><button type="button" className="rounded-lg border border-emerald-700 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-200" onClick={exportCsv} disabled={loading || filtered.length === 0}>Excel / CSV Export</button></div>
    </div>
    <input className="w-full rounded-xl border px-3 py-2 text-sm dark:bg-slate-800" value={query} onChange={e=>setQuery(e.target.value)} placeholder="নাম, Student ID, মোবাইল, Email বা Academy দিয়ে খুঁজুন"/>
    {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    {notice && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}
    {oneTimeCredential && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 space-y-2">
      <div className="font-semibold">One-time Temporary Password · {oneTimeCredential.name} · {oneTimeCredential.academy}</div>
      <div className="font-mono text-lg tracking-wider select-all">{oneTimeCredential.password}</div>
      <button type="button" className="rounded-lg border border-amber-700 px-3 py-1.5" onClick={() => { void navigator.clipboard?.writeText(oneTimeCredential.password); }}>Copy Password</button>
      <p className="text-xs">এই Password আর পুনরায় দেখানো হবে না। পৃষ্ঠা বন্ধ/রিফ্রেশ করলে এটি হারিয়ে যাবে।</p>
    </div>}
    {loading ? <p className="text-sm text-slate-500">তথ্য লোড হচ্ছে…</p> : filtered.length === 0 ? <p className="text-sm text-slate-500">কোনো শিক্ষার্থী পাওয়া যায়নি।</p> :
      <div className="overflow-x-auto"><table className="w-full text-left text-xs sm:text-sm">
        <thead><tr className="border-b text-slate-500"><th className="p-2">Academy</th><th className="p-2">Student / ID</th><th className="p-2">Login Email / Mobile</th><th className="p-2">Status</th><th className="p-2">Last Login</th><th className="p-2">Action</th></tr></thead>
        <tbody>{filtered.map(row => <tr key={row.user_id} className="border-b last:border-0">
          <td className="p-2"><div className="font-medium">{row.academy_name}</div><div className="text-[11px] text-slate-500">{row.academy_code}</div></td>
          <td className="p-2"><div className="font-medium">{row.display_name}</div><div className="text-[11px] text-slate-500">{row.student_id || 'Student ID নেই'}</div></td>
          <td className="p-2"><div>{row.email || 'Email নেই'}</div><div className="text-[11px] text-slate-500">{row.phone || 'Mobile নেই'}</div></td>
          <td className="p-2">{row.account_status} / {row.student_status}</td>
          <td className="p-2">{row.last_login ? new Date(row.last_login).toLocaleString() : 'কখনো Login করেনি'}</td>
          <td className="p-2"><button type="button" className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-white disabled:opacity-50" disabled={resettingId === row.user_id} onClick={() => void resetPassword(row)}>{resettingId === row.user_id ? 'অপেক্ষা…' : 'Reset Password'}</button></td>
        </tr>)}</tbody>
      </table></div>}
    <p className="text-xs text-slate-500">পুরোনো Password বা Password Hash দেখানো/Export করা হয় না। CSV-তে Login ID, Email, Mobile, Academy ও Status থাকবে। Reset করলে নতুন Temporary Password একবার দেখানো হবে এবং পরবর্তী Login-এ পরিবর্তন বাধ্যতামূলক।</p>
  </section>;
};

export const ForcedPasswordChange: React.FC<{csrf:string;minimumLength:number;request:RequestFn;onSuccess:()=>void|Promise<void>}> = ({csrf,minimumLength,request,onSuccess}) => {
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
    <h2 className="text-lg font-bold">নতুন Password নির্ধারণ করুন</h2>
    <p className="text-sm text-slate-600 dark:text-slate-300">Temporary Password দিয়ে প্রথম Login-এর পর নিরাপত্তার জন্য নতুন Password নির্ধারণ বাধ্যতামূলক।</p>
    {error&&<p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    <form onSubmit={submit} className="space-y-3">
      <label className="block text-sm">বর্তমান Temporary Password<input className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-slate-800" type="password" autoComplete="current-password" required value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></label>
      <label className="block text-sm">নতুন Password (কমপক্ষে {minimumLength} অক্ষর)<input className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-slate-800" type="password" autoComplete="new-password" minLength={minimumLength} required value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label>
      <label className="block text-sm">নতুন Password আবার লিখুন<input className="mt-1 w-full rounded-xl border px-3 py-2 dark:bg-slate-800" type="password" autoComplete="new-password" required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>
      <button className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-white" disabled={busy}>{busy?'সংরক্ষণ হচ্ছে…':'Password পরিবর্তন করুন'}</button>
    </form>
  </section>;
};
