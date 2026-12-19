import React, { useCallback, useEffect, useMemo, useState } from 'react';

type RequestFn = (path: string, method?: string, body?: unknown, csrf?: string) => Promise<any>;
type AccountRow = { id?: number; user_id?: number; display_name?: string; name?: string; roll?: string|null; student_id?: string|null; phone?: string|null; email?: string|null; status?: string; account_status?: string; ustad_name?: string|null; specialty?: string|null };
type Props = { csrf: string; request: RequestFn; lang?: 'bn'|'en' };

export const AcademyAccountManagement: React.FC<Props> = ({ csrf, request, lang = 'bn' }) => {
  const bn = lang === 'bn';
  const tx = (b:string,e:string) => bn ? b : e;
  const [students,setStudents] = useState<AccountRow[]>([]);
  const [ustads,setUstads] = useState<AccountRow[]>([]);
  const [kind,setKind] = useState<'student'|'ustad'>('student');
  const [query,setQuery] = useState('');
  const [busy,setBusy] = useState<number|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [newRole,setNewRole] = useState<'student'|'ustad'>('student');
  const [newName,setNewName] = useState('');
  const [newEmail,setNewEmail] = useState('');
  const [newPhone,setNewPhone] = useState('');
  const [newStudentId,setNewStudentId] = useState('');
  const [newLevel,setNewLevel] = useState('primary');
  const [newGuardianName,setNewGuardianName] = useState('');
  const [newGuardianPhone,setNewGuardianPhone] = useState('');
  const [newSpecialty,setNewSpecialty] = useState('');
  const [creating,setCreating] = useState(false);
  const [createdCredential,setCreatedCredential] = useState<{name:string;loginId:string;temporaryPassword:string;role:'student'|'ustad'}|null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [s,u] = await Promise.all([request('/students'),request('/ustads')]);
      setStudents(Array.isArray(s.items)?s.items:[]);
      setUstads(Array.isArray(u.items)?u.items:[]);
    } catch(e) { setError(e instanceof Error ? e.message : tx('তালিকা লোড হয়নি','Roster could not be loaded')); }
    finally { setLoading(false); }
  },[request]);
  useEffect(()=>{void load();},[load]);
  const rows = kind === 'student' ? students : ustads;
  const filtered = useMemo(()=>{
    const q=query.trim().toLowerCase();
    return rows.filter(r=>!q || [r.display_name,r.name,r.roll,r.student_id,r.phone,r.email,r.specialty].some(v=>String(v??'').toLowerCase().includes(q)));
  },[rows,query]);
  const createAccount = async (event:React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice(''); setCreatedCredential(null);
    if (!newName.trim()) { setError(tx('নাম লিখুন।','Enter a name.')); return; }
    if (!newEmail.trim() && !newPhone.trim()) { setError(tx('ইমেইল অথবা মোবাইল—অন্তত একটি দিন।','Enter at least an email or mobile number.')); return; }
    setCreating(true);
    try {
      const result = await request('/accounts','POST',{
        role:newRole, displayName:newName.trim(), email:newEmail.trim(), phone:newPhone.trim(),
        ...(newRole==='student'?{studentId:newStudentId.trim(),level:newLevel,guardianName:newGuardianName.trim(),guardianPhone:newGuardianPhone.trim()}:{specialty:newSpecialty.trim()})
      },csrf);
      setCreatedCredential({name:result.name,loginId:result.loginId,temporaryPassword:result.temporaryPassword,role:result.role});
      setNewName('');setNewEmail('');setNewPhone('');setNewStudentId('');setNewGuardianName('');setNewGuardianPhone('');setNewSpecialty('');
      setNotice(tx('অ্যাকাউন্ট তৈরি হয়েছে এবং অনুমোদনের তালিকায় যোগ হয়েছে।','Account created and added to the approval queue.'));
      await load();
    } catch(e) { setError(e instanceof Error ? e.message : tx('অ্যাকাউন্ট তৈরি হয়নি।','Account could not be created.')); }
    finally { setCreating(false); }
  };

  const toggle = async (row:AccountRow) => {
    const id=Number(row.user_id ?? row.id);
    if(!id) return;
    const current=String(kind==='student' ? (row.account_status ?? row.status ?? 'active') : (row.status ?? row.account_status ?? 'active')).toLowerCase();
    const next=current==='inactive'||current==='suspended'?'active':'inactive';
    const name=row.display_name||row.name||'';
    if(!window.confirm(tx(name+'-কে '+(next==='inactive'?'নিষ্ক্রিয়':'আবার সক্রিয়')+' করবেন?','Do you want to '+(next==='inactive'?'deactivate ':'reactivate ')+name+'?'))) return;
    setBusy(id);setError('');setNotice('');
    try {
      await request('/'+(kind==='student'?'students':'ustads')+'/'+id,'PATCH',{status:next},csrf);
      setNotice(tx('অ্যাকাউন্টের অবস্থা পরিবর্তন হয়েছে।','Account status updated.'));
      await load();
    } catch(e) {setError(e instanceof Error?e.message:tx('অবস্থা পরিবর্তন হয়নি','Could not update account status'));}
    finally {setBusy(null);}
  };
  return <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="font-bold">{tx('শিক্ষার্থী ও উস্তাদ অ্যাকাউন্ট নিয়ন্ত্রণ','Student & Ustad Account Controls')}</h2><p className="text-xs text-slate-500">{tx('অ্যাকাউন্ট নিষ্ক্রিয় করলে Login বন্ধ হবে; শিক্ষার্থী-সংক্রান্ত রেকর্ড ও অগ্রগতি অক্ষত থাকবে।','Deactivation blocks login while preserving learning records and progress.')}</p></div>
      <button type="button" onClick={()=>void load()} disabled={loading} className="rounded-lg border px-3 py-2 text-sm">{tx('রিফ্রেশ','Refresh')}</button>
    </div>
    <form onSubmit={createAccount} className="rounded-xl border border-emerald-200 dark:border-emerald-900 p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><strong>{tx('নতুন Student / Ustad যোগ করুন','Add a Student / Ustad')}</strong><span className="text-xs text-slate-500">{tx('নতুন অ্যাকাউন্ট Principal Approval-এর পর সক্রিয় হবে।','New accounts activate after Principal approval.')}</span></div>
      <div className="grid sm:grid-cols-2 gap-2">
        <label className="text-xs">{tx('অ্যাকাউন্টের ধরন','Account type')}<select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={newRole} onChange={e=>setNewRole(e.target.value as 'student'|'ustad')}><option value="student">{tx('শিক্ষার্থী','Student')}</option><option value="ustad">{tx('উস্তাদ','Ustad')}</option></select></label>
        <label className="text-xs">{tx('পূর্ণ নাম','Full name')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" required maxLength={120} value={newName} onChange={e=>setNewName(e.target.value)}/></label>
        <label className="text-xs">{tx('ইমেইল (ঐচ্ছিক)','Email (optional)')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" type="email" value={newEmail} onChange={e=>setNewEmail(e.target.value)}/></label>
        <label className="text-xs">{tx('মোবাইল (ঐচ্ছিক)','Mobile (optional)')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" type="tel" value={newPhone} onChange={e=>setNewPhone(e.target.value)}/></label>
        {newRole==='student'?<>
          <label className="text-xs">{tx('Student ID / Roll (ফাঁকা রাখলে তৈরি হবে)','Student ID / Roll (auto-generated if blank)')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" maxLength={50} value={newStudentId} onChange={e=>setNewStudentId(e.target.value)}/></label>
          <label className="text-xs">{tx('শিক্ষার স্তর','Level')}<select className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={newLevel} onChange={e=>setNewLevel(e.target.value)}><option value="primary">{tx('প্রাথমিক','Primary')}</option><option value="mid">{tx('মধ্যম','Intermediate')}</option><option value="pro">{tx('উন্নত','Advanced')}</option></select></label>
          <label className="text-xs">{tx('অভিভাবকের নাম (ঐচ্ছিক)','Guardian name (optional)')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={newGuardianName} onChange={e=>setNewGuardianName(e.target.value)}/></label>
          <label className="text-xs">{tx('অভিভাবকের মোবাইল (ঐচ্ছিক)','Guardian mobile (optional)')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" type="tel" value={newGuardianPhone} onChange={e=>setNewGuardianPhone(e.target.value)}/></label>
        </>:<label className="text-xs sm:col-span-2">{tx('বিষয় / বিশেষ দক্ষতা (ঐচ্ছিক)','Specialty (optional)')}<input className="mt-1 w-full rounded-lg border px-3 py-2 text-sm dark:bg-slate-800" value={newSpecialty} onChange={e=>setNewSpecialty(e.target.value)}/></label>}
      </div>
      <button type="submit" disabled={creating} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{creating?tx('তৈরি হচ্ছে…','Creating…'):tx('অ্যাকাউন্ট তৈরি করুন','Create account')}</button>
    </form>
    {createdCredential&&<div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-sm space-y-1">
      <strong>{tx('একবারের Login তথ্য · নিরাপদে সংরক্ষণ করুন','One-time login details · save securely')}</strong>
      <div>{tx('নাম','Name')}: {createdCredential.name} · {createdCredential.role==='student'?'Student':'Ustad'}</div>
      <div>{tx('Login ID','Login ID')}: <span className="font-mono font-semibold select-all">{createdCredential.loginId}</span></div>
      <div>{tx('Temporary Password','Temporary Password')}: <span className="font-mono font-semibold select-all">{createdCredential.temporaryPassword}</span></div>
      <p className="text-xs">{tx('অ্যাকাউন্টটি Pending থাকবে। Approval-এর পর প্রথম Login-এ Password পরিবর্তন করতে হবে। এই Password আর দেখানো হবে না।','The account remains pending. After approval, the user must change this password at first login. It will not be shown again.')}</p>
    </div>}
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={()=>setKind('student')} className={'rounded-lg px-3 py-2 text-sm '+(kind==='student'?'bg-emerald-700 text-white':'border')}>{tx('শিক্ষার্থী','Students')} ({students.length})</button>
      <button type="button" onClick={()=>setKind('ustad')} className={'rounded-lg px-3 py-2 text-sm '+(kind==='ustad'?'bg-emerald-700 text-white':'border')}>{tx('উস্তাদ','Ustads')} ({ustads.length})</button>
    </div>
    <input value={query} onChange={e=>setQuery(e.target.value)} placeholder={tx('নাম, আইডি, মোবাইল বা ইমেইল দিয়ে খুঁজুন','Search name, ID, mobile or email')} className="w-full rounded-xl border px-3 py-2 text-sm dark:bg-slate-800"/>
    {error&&<p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    {notice&&<p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}
    {loading?<p className="text-sm text-slate-500">{tx('লোড হচ্ছে…','Loading…')}</p>:filtered.length===0?<p className="text-sm text-slate-500">{tx('কোনো রেকর্ড পাওয়া যায়নি।','No records found.')}</p>:
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-xs text-slate-500"><th className="p-2">{tx('নাম / আইডি','Name / ID')}</th><th className="p-2">{tx('যোগাযোগ','Contact')}</th><th className="p-2">{tx('অবস্থা','Status')}</th><th className="p-2">{tx('কাজ','Action')}</th></tr></thead><tbody>
      {filtered.map((r,i)=>{const id=Number(r.user_id??r.id);const status=String(kind==='student'?(r.account_status??r.status??'active'):(r.status??r.account_status??'active')).toLowerCase();const active=status==='active'||status==='approved';return <tr key={id||i} className="border-b last:border-0"><td className="p-2"><div className="font-medium">{r.display_name||r.name||'—'}</div><div className="text-xs text-slate-500">{kind==='student'?(r.roll||r.student_id||'—'):(r.specialty||tx('উস্তাদ','Ustad'))}</div></td><td className="p-2 text-xs">{r.phone||'—'}<div>{r.email||''}</div></td><td className="p-2"><span className={active?'text-emerald-700':'text-amber-700'}>{active?tx('সক্রিয়','Active'):tx('নিষ্ক্রিয়','Inactive')}</span></td><td className="p-2"><button type="button" disabled={busy===id} onClick={()=>void toggle(r)} className={'rounded-lg px-3 py-1.5 text-xs text-white disabled:opacity-50 '+(active?'bg-amber-600':'bg-emerald-700')}>{busy===id?tx('অপেক্ষা…','Please wait…'):active?tx('নিষ্ক্রিয় করুন','Deactivate'):tx('সক্রিয় করুন','Reactivate')}</button></td></tr>})}
      </tbody></table></div>}
    <p className="text-xs text-slate-500">{tx('নিষ্ক্রিয় করলে Login বন্ধ হবে; শিক্ষার্থী-সংক্রান্ত রেকর্ড ও অগ্রগতি অক্ষত থাকবে। স্থায়ীভাবে মুছে ফেলা হয় না।','Deactivation blocks login while preserving learning records and progress. Accounts are never permanently deleted here.')}</p>
  </section>;
};
