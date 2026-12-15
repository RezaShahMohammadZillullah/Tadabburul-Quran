import React, { useCallback, useEffect, useState } from 'react';

type CertificateRole = 'principal' | 'student' | 'ustad';
type RequestFn = (path: string, method?: string, body?: unknown, csrf?: string) => Promise<any>;
type StudentOption = {
  user_id?: number;
  id?: number;
  display_name: string;
  roll?: string | null;
  level?: string;
  guardian_name?: string;
  status?: string;
  account_status?: string;
};
type CertificateItem = {
  id: number;
  certificate_no: string;
  certificate_type: 'transfer' | 'studentship' | 'completion';
  issue_date: string;
  effective_date?: string | null;
  course_title?: string | null;
  reason?: string | null;
  remarks?: string | null;
  status: 'issued' | 'revoked';
  revoke_reason?: string | null;
  revoked_at?: string | null;
  student_user_id: number;
  student_name: string;
  student_id?: string | null;
  student_level?: string | null;
  guardian_name?: string | null;
  academy_name: string;
  issued_by_name?: string | null;
  revoked_by_name?: string | null;
};

const typeLabels: Record<CertificateItem['certificate_type'], string> = {
  transfer: 'Transfer Certificate / ছাড়পত্র',
  studentship: 'Certificate of Studentship / অধ্যয়ন সনদ',
  completion: 'Certificate of Completion / সমাপনী সনদ',
};

const localDate = () => { const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 10); };

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch] || ch));

export const CertificateManager: React.FC<{
  role: CertificateRole;
  csrf: string;
  request: RequestFn;
  students: StudentOption[];
}> = ({ role, csrf, request, students }) => {
  const [items, setItems] = useState<CertificateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [studentUserId, setStudentUserId] = useState('');
  const [certificateType, setCertificateType] = useState<CertificateItem['certificate_type']>('studentship');
  const [issueDate, setIssueDate] = useState(localDate);
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [courseTitle, setCourseTitle] = useState('');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [revokeId, setRevokeId] = useState<number | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await request('/certificates');
      setItems(Array.isArray(result.items) ? result.items : []);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Certificate তালিকা লোড করা যায়নি');
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!studentUserId && students.length) {
      const first = students.find(s => Number(s.user_id ?? s.id) > 0);
      if (first) setStudentUserId(String(first.user_id ?? first.id));
    }
  }, [students, studentUserId]);

  const issueCertificate = async () => {
    if (role !== 'principal') return;
    if (!studentUserId) { setError('একজন Student নির্বাচন করুন।'); return; }
    if (certificateType === 'transfer' && !reason.trim()) { setError('ছাড়পত্রের কারণ লিখুন।'); return; }
    if (certificateType === 'completion' && !courseTitle.trim()) { setError('সম্পন্ন কোর্স/স্তরের নাম লিখুন।'); return; }
    if (certificateType === 'completion' && !effectiveDate) { setError('সমাপনী তারিখ নির্বাচন করুন।'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await request('/certificates', 'POST', {
        studentUserId: Number(studentUserId),
        certificateType,
        issueDate,
        effectiveDate: effectiveDate || '',
        courseTitle: courseTitle.trim(),
        reason: reason.trim(),
        remarks: remarks.trim(),
      }, csrf);
      setNotice('Certificate issued: ' + (result.certificate?.certificateNo || 'সনদ তৈরি হয়েছে'));
      setCourseTitle(''); setReason(''); setRemarks('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'সনদ ইস্যু করা যায়নি');
    } finally {
      setSaving(false);
    }
  };

  const revokeCertificate = async (id: number) => {
    if (role !== 'principal') return;
    if (!revokeReason.trim()) { setError('সনদ বাতিলের কারণ লিখুন।'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      await request('/certificates/' + id + '/revoke', 'PATCH', { reason: revokeReason.trim() }, csrf);
      setNotice('Certificate revoked.');
      setRevokeId(null); setRevokeReason('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'সনদ বাতিল করা যায়নি');
    } finally {
      setSaving(false);
    }
  };

  const printCertificate = (item: CertificateItem) => {
    const popup = window.open('', '_blank');
    if (!popup) { setError('Print window খুলতে browser pop-up অনুমতি দিন।'); return; }
    popup.opener = null;
    const typeText = typeLabels[item.certificate_type];
    const bodyText = item.certificate_type === 'transfer'
      ? 'This is to certify that the student named below was enrolled in this institution. This Transfer Certificate is issued upon request.'
      : item.certificate_type === 'studentship'
        ? 'This is to certify that the student named below is a bona fide student of this institution.'
        : 'This is to certify that the student named below has successfully completed the course or level stated in this certificate.';
    const bnBody = item.certificate_type === 'transfer'
      ? 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, নিম্নে উল্লিখিত শিক্ষার্থী এই প্রতিষ্ঠানে অধ্যয়ন করেছে। আবেদনক্রমে তাকে এই ছাড়পত্র প্রদান করা হলো।'
      : item.certificate_type === 'studentship'
        ? 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, নিম্নে উল্লিখিত শিক্ষার্থী বর্তমানে এই প্রতিষ্ঠানের একজন নিয়মিত শিক্ষার্থী।'
        : 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, নিম্নে উল্লিখিত শিক্ষার্থী উল্লেখিত কোর্স/স্তর সফলভাবে সম্পন্ন করেছে।';
    const details = [
      item.course_title ? '<p><b>Course / Level:</b> ' + escapeHtml(item.course_title) + '</p>' : '',
      item.effective_date ? '<p><b>Effective / Completion Date:</b> ' + escapeHtml(item.effective_date) + '</p>' : '',
      item.reason ? '<p><b>Reason:</b> ' + escapeHtml(item.reason) + '</p>' : '',
      item.remarks ? '<p><b>Remarks:</b> ' + escapeHtml(item.remarks) + '</p>' : '',
    ].join('');
    const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHtml(item.certificate_no) + '</title><style>' +
      '@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Georgia,"Noto Serif Bengali",serif;color:#17211d;margin:0;background:#fff}.sheet{min-height:180mm;border:7px double #a78335;padding:16mm 20mm;position:relative}.inner{border:1px solid #d8c28b;min-height:145mm;padding:10mm 14mm;text-align:center}.academy{font-size:27px;font-weight:700;letter-spacing:.4px;color:#174b3a}.sub{font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;color:#7d622a;margin-top:5px}.title{font-size:26px;font-weight:700;margin:22px 0 6px;color:#7b5b19}.number{font:12px Arial,sans-serif;color:#555}.body{font-size:17px;line-height:1.9;text-align:justify;margin:20px auto;max-width:850px}.bn{font-family:"Noto Sans Bengali",sans-serif;font-size:16px;line-height:2;text-align:justify}.details{font:14px Arial,sans-serif;text-align:left;max-width:700px;margin:10px auto}.details p{margin:5px 0}.student{font-size:21px;font-weight:700;border-bottom:1px dotted #8d7a4a;display:inline-block;padding:0 12px 4px}.meta{display:flex;justify-content:space-between;gap:20px;font:13px Arial,sans-serif;margin-top:18px}.signatures{display:flex;justify-content:space-between;margin-top:35px;font:13px Arial,sans-serif}.sig{border-top:1px solid #444;width:210px;padding-top:7px}.stamp{font-size:11px;color:#666;margin-top:18px}.tools{text-align:center;margin:12px}.tools button{padding:9px 18px;border:0;border-radius:7px;background:#175b43;color:white;font-weight:600}@media print{.tools{display:none}.sheet{min-height:180mm}}</style></head><body>' +
      '<div class="tools"><button onclick="window.print()">Print / Save as PDF</button></div><main class="sheet"><div class="inner">' +
      '<div class="academy">' + escapeHtml(item.academy_name) + '</div><div class="sub">OFFICIAL ACADEMY CERTIFICATE</div>' +
      '<div class="title">' + escapeHtml(typeText) + '</div><div class="number">Certificate No: ' + escapeHtml(item.certificate_no) + '</div>' +
      '<p class="body">' + bodyText + '</p><p class="bn">' + bnBody + '</p>' +
      '<p>Student Name / শিক্ষার্থীর নাম</p><div class="student">' + escapeHtml(item.student_name) + '</div>' +
      '<div class="details"><p><b>Student ID:</b> ' + escapeHtml(item.student_id || '—') + ' &nbsp; <b>Level:</b> ' + escapeHtml(item.student_level || '—') + '</p><p><b>Guardian:</b> ' + escapeHtml(item.guardian_name || '—') + '</p>' + details + '</div>' +
      '<div class="meta"><span>Issue Date: ' + escapeHtml(item.issue_date) + '</span><span>Status: ' + escapeHtml(item.status.toUpperCase()) + '</span></div>' +
      '<div class="signatures"><div class="sig">Principal\'s Signature</div><div class="sig">Official Seal</div></div>' +
      '<div class="stamp">Issued by: ' + escapeHtml(item.issued_by_name || 'Principal') + ' · This certificate is recorded in the Academy system.</div>' +
      '</div></main></body></html>';
    popup.document.open(); popup.document.write(html); popup.document.close();
    popup.focus(); window.setTimeout(() => { try { popup.print(); } catch { /* browser may require manual print */ } }, 350);
  };

  return (
    <section className="rounded-2xl border border-emerald-700/20 dark:border-amber-300/20 bg-white dark:bg-slate-900 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-base font-bold">Certificates / সনদপত্র</h2><p className="text-xs text-slate-500">Transfer · Studentship · Completion</p></div>
        <span className="text-xs text-slate-500">{items.length} record(s)</span>
      </div>

      {role === 'principal' && (
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 space-y-3">
          <h3 className="font-semibold text-sm">Issue a Certificate / সনদ ইস্যু করুন</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <label className="text-xs">Student<select className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={studentUserId} onChange={e=>setStudentUserId(e.target.value)}><option value="">Select Student</option>{students.map(s=><option key={s.user_id ?? s.id} value={s.user_id ?? s.id}>{s.display_name} · {s.roll || 'No ID'}</option>)}</select></label>
            <label className="text-xs">Certificate Type<select className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={certificateType} onChange={e=>setCertificateType(e.target.value as CertificateItem['certificate_type'])}><option value="transfer">Transfer Certificate</option><option value="studentship">Studentship Certificate</option><option value="completion">Completion Certificate</option></select></label>
            <label className="text-xs">Issue Date<input type="date" className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={issueDate} onChange={e=>setIssueDate(e.target.value)}/></label>
            <label className="text-xs">Effective / Completion Date<input type="date" className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={effectiveDate} onChange={e=>setEffectiveDate(e.target.value)}/></label>
            {(certificateType === 'completion' || certificateType === 'studentship') && <label className="text-xs md:col-span-2">Course / Level<input className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={courseTitle} onChange={e=>setCourseTitle(e.target.value)} maxLength={150} placeholder="e.g. Hifz / Nazera / Primary Level"/></label>}
            {certificateType === 'transfer' && <label className="text-xs md:col-span-2">Transfer Reason<input className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={reason} onChange={e=>setReason(e.target.value)} maxLength={300} placeholder="Reason for transfer"/></label>}
            {certificateType !== 'transfer' && <label className="text-xs md:col-span-2">Remarks (optional)<textarea className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={remarks} onChange={e=>setRemarks(e.target.value)} maxLength={500} rows={2}/></label>}
            {certificateType === 'transfer' && <label className="text-xs md:col-span-2">Remarks (optional)<textarea className="mt-1 w-full rounded-lg border p-2 text-sm dark:bg-slate-900" value={remarks} onChange={e=>setRemarks(e.target.value)} maxLength={500} rows={2}/></label>}
          </div>
          <button type="button" disabled={saving || !studentUserId} onClick={()=>void issueCertificate()} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{saving?'Saving…':'Issue Certificate'}</button>
          <p className="text-xs text-slate-500">সনদ ইস্যু করলে Student-এর enrollment status পরিবর্তন হবে না। প্রয়োজন হলে আলাদাভাবে roster থেকে status পরিবর্তন করুন।</p>
        </div>
      )}

      {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
      {loading ? <p className="text-sm text-slate-500">Loading certificates…</p> : items.length === 0 ? <p className="text-sm text-slate-500">No certificates have been issued yet.</p> : (
        <div className="space-y-2">
          {items.map(item=>(
            <article key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><div className="font-semibold text-sm">{typeLabels[item.certificate_type]}</div><div className="font-mono text-xs text-slate-500">{item.certificate_no}</div></div>
                <span className={'rounded-full px-2 py-1 text-[11px] font-semibold '+(item.status==='issued'?'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200':'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200')}>{item.status.toUpperCase()}</span>
              </div>
              <div className="text-sm">{item.student_name} · {item.student_id || '—'}{item.student_level ? ' · '+item.student_level : ''}</div>
              <div className="text-xs text-slate-500">Issued: {item.issue_date} · {item.academy_name}{item.issued_by_name ? ' · '+item.issued_by_name : ''}</div>
              {item.revoke_reason && <p className="text-xs text-red-700 dark:text-red-300">Revocation reason: {item.revoke_reason}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={()=>printCertificate(item)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">Print / Save as PDF</button>
                {role==='principal'&&item.status==='issued'&&<button type="button" onClick={()=>{setRevokeId(revokeId===item.id?null:item.id);setRevokeReason('');}} className="rounded-lg border border-red-300 px-3 py-1.5 text-xs text-red-700">Revoke</button>}
              </div>
              {revokeId===item.id&&<div className="flex flex-wrap gap-2"><input className="min-w-0 flex-1 rounded-lg border p-2 text-xs dark:bg-slate-900" value={revokeReason} onChange={e=>setRevokeReason(e.target.value)} maxLength={500} placeholder="Reason for revocation"/><button type="button" disabled={saving||!revokeReason.trim()} onClick={()=>void revokeCertificate(item.id)} className="rounded-lg bg-red-700 px-3 py-2 text-xs text-white disabled:opacity-40">Confirm revoke</button></div>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
