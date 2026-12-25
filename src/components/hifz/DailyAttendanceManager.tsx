import React, { useCallback, useEffect, useMemo, useState } from 'react';

type Role = 'principal' | 'ustad' | 'student';
type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused' | '';
type StudentRow = { id?: number; user_id?: number; display_name: string; roll?: string | null };
type AttendanceRequest = (path: string, method?: string, body?: unknown, csrf?: string) => Promise<any>;
type DayRecord = { student_user_id: number; status: Exclude<AttendanceStatus, ''>; note?: string | null };
type ReportRow = {
  student_user_id: number; display_name: string; roll?: string | null;
  total: number; present: number; absent: number; late: number; excused: number;
};
type RecentRecord = {
  student_user_id: number; display_name: string; roll?: string | null;
  attendance_date: string; attendance_slot: string; status: Exclude<AttendanceStatus, ''>; note?: string | null;
};

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const slotOptions = [
  { value: 'daily', bn: 'দৈনিক', en: 'Daily' },
  { value: 'fajr', bn: 'ফজরের পর', en: 'After Fajr' },
  { value: 'afternoon', bn: 'দুপুর', en: 'Afternoon' },
  { value: 'evening', bn: 'সন্ধ্যা', en: 'Evening' },
] as const;

export const DailyAttendanceManager: React.FC<{
  role: Role;
  csrf: string;
  request: AttendanceRequest;
  students: StudentRow[];
  lang?: 'bn' | 'en';
}> = ({ role, csrf, request, students, lang = 'bn' }) => {
  const tx = (bn: string, en: string) => lang === 'bn' ? bn : en;
  const [date, setDate] = useState(todayLocal);
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [slot, setSlot] = useState('daily');
  const [records, setRecords] = useState<Record<number, { status: AttendanceStatus; note: string }>>({});
  const [originalIds, setOriginalIds] = useState<number[]>([]);
  const [report, setReport] = useState<ReportRow[]>([]);
  const [recent, setRecent] = useState<RecentRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const roster = useMemo(() => students
    .map(s => ({ id: Number(s.user_id ?? s.id ?? 0), name: s.display_name, roll: s.roll || '' }))
    .filter(s => s.id > 0), [students]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const reportSlot = role === 'student' ? 'all' : slot;
      const reportResult = await request(`/attendance/daily/report?month=${encodeURIComponent(month)}&slot=${encodeURIComponent(reportSlot)}`);
      setReport(Array.isArray(reportResult.summary) ? reportResult.summary : []);
      setRecent(Array.isArray(reportResult.records) ? reportResult.records : []);
      if (role !== 'student') {
        const dayResult = await request(`/attendance/daily?date=${encodeURIComponent(date)}&slot=${encodeURIComponent(slot)}`);
        const next: Record<number, { status: AttendanceStatus; note: string }> = {};
        const ids: number[] = [];
        (Array.isArray(dayResult.items) ? dayResult.items : []).forEach((item: DayRecord) => {
          const id = Number(item.student_user_id);
          if (!id) return;
          next[id] = { status: item.status, note: item.note || '' };
          ids.push(id);
        });
        setRecords(next);
        setOriginalIds(ids);
      }
    } catch (e: any) {
      setError(e?.message || tx('হাজিরার তথ্য আনা যায়নি।', 'Could not load attendance.'));
    } finally {
      setLoading(false);
    }
  }, [date, month, slot, role, request]);

  useEffect(() => { void load(); }, [load]);

  const updateRecord = (id: number, patch: Partial<{ status: AttendanceStatus; note: string }>) => {
    setRecords(previous => ({ ...previous, [id]: { status: previous[id]?.status || '', note: previous[id]?.note || '', ...patch } }));
  };

  const markAllPresent = () => {
    setRecords(previous => {
      const next = { ...previous };
      roster.forEach(s => { next[s.id] = { status: 'present', note: next[s.id]?.note || '' }; });
      return next;
    });
  };

  const save = async () => {
    const items = roster.flatMap(s => {
      const current = records[s.id] || { status: '', note: '' };
      if (current.status) return [{ studentUserId: s.id, status: current.status, note: current.note }];
      if (originalIds.includes(s.id)) return [{ studentUserId: s.id, status: 'unmarked', note: '' }];
      return [];
    });
    if (!items.length) {
      setNotice(tx('সংরক্ষণের মতো কোনো পরিবর্তন নেই।', 'There are no attendance changes to save.'));
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await request('/attendance/daily/bulk', 'POST', { date, slot, items }, csrf);
      setNotice(tx(`হাজিরা সংরক্ষিত হয়েছে: ${result.saved || 0}টি, মুছে দেওয়া হয়েছে: ${result.removed || 0}টি।`, `Attendance saved: ${result.saved || 0}; cleared: ${result.removed || 0}.`));
      await load();
    } catch (e: any) {
      setError(e?.message || tx('হাজিরা সংরক্ষণ করা যায়নি।', 'Could not save attendance.'));
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = (status: string) => ({
    present: tx('উপস্থিত', 'Present'),
    absent: tx('অনুপস্থিত', 'Absent'),
    late: tx('বিলম্বে', 'Late'),
    excused: tx('ছুটি মঞ্জুর', 'Excused'),
  } as Record<string, string>)[status] || status;

  const summaryTotals = report.reduce((acc, row) => ({
    total: acc.total + Number(row.total || 0),
    present: acc.present + Number(row.present || 0),
    absent: acc.absent + Number(row.absent || 0),
    late: acc.late + Number(row.late || 0),
    excused: acc.excused + Number(row.excused || 0),
  }), { total: 0, present: 0, absent: 0, late: 0, excused: 0 });

  return (
    <section className="rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold">{tx('দৈনিক হাজিরা / উপস্থিতি', 'Daily Hajira / Attendance')}</h2>
          <p className="text-xs text-slate-500">{role === 'principal' ? tx('সব সক্রিয় শিক্ষার্থীর হাজিরা', 'Attendance for all active students') : role === 'ustad' ? tx('আপনার অধীনে থাকা শিক্ষার্থীদের হাজিরা', 'Attendance for your assigned students') : tx('আপনার মাসিক উপস্থিতির হিসাব', 'Your monthly attendance summary')}</p>
        </div>
        <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={() => void load()} disabled={loading || busy}>{tx('রিফ্রেশ', 'Refresh')}</button>
      </div>

      {role !== 'student' ? (
        <>
          <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
            <label className="text-xs">{tx('তারিখ', 'Date')}
              <input className="mt-1 w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm" type="date" value={date} onChange={e => { setDate(e.target.value); setMonth(e.target.value.slice(0,7)); }} />
            </label>
            <label className="text-xs">{tx('শিফট / সময়', 'Session / Slot')}
              <select className="mt-1 w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm" value={slot} onChange={e => setSlot(e.target.value)}>
                {slotOptions.map(option => <option key={option.value} value={option.value}>{tx(option.bn, option.en)}</option>)}
              </select>
            </label>
            <button type="button" className="rounded-xl border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200" onClick={markAllPresent} disabled={!roster.length || loading || busy}>{tx('সবাই উপস্থিত', 'Mark all present')}</button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{roster.length} {tx('জন শিক্ষার্থী', 'students')}</span>
            <span>{Object.values(records).filter(r => r.status).length} / {roster.length} {tx('জনের অবস্থা নির্ধারিত', 'marked')}</span>
          </div>

          {roster.length === 0 ? <p className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-sm text-slate-500">{tx('এই তালিকায় কোনো সক্রিয় শিক্ষার্থী নেই।', 'No active students in this roster.')}</p> : (
            <div className="space-y-2">
              {roster.map(student => {
                const record = records[student.id] || { status: '', note: '' };
                return (
                  <div key={student.id} className="grid sm:grid-cols-[minmax(0,1fr)_160px_minmax(0,1fr)] gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{student.name}</div>
                      {student.roll && <div className="text-xs text-slate-500">{tx('রোল', 'Roll')}: {student.roll}</div>}
                    </div>
                    <select className="w-full rounded-lg border border-slate-300 bg-transparent px-2 py-2 text-sm" value={record.status} onChange={e => updateRecord(student.id, { status: e.target.value as AttendanceStatus })}>
                      <option value="">{tx('অবস্থা নির্বাচন', 'Select status')}</option>
                      <option value="present">{tx('উপস্থিত', 'Present')}</option>
                      <option value="absent">{tx('অনুপস্থিত', 'Absent')}</option>
                      <option value="late">{tx('বিলম্বে', 'Late')}</option>
                      <option value="excused">{tx('ছুটি মঞ্জুর', 'Excused')}</option>
                    </select>
                    <input className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm" maxLength={500} value={record.note} onChange={e => updateRecord(student.id, { note: e.target.value })} placeholder={tx('মন্তব্য (ঐচ্ছিক)', 'Note (optional)')} />
                  </div>
                );
              })}
            </div>
          )}

          <button type="button" className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50" onClick={() => void save()} disabled={busy || loading || !roster.length}>
            {busy ? tx('সংরক্ষণ হচ্ছে…', 'Saving…') : tx('হাজিরা সংরক্ষণ করুন', 'Save attendance')}
          </button>
        </>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            [tx('মোট', 'Total'), summaryTotals.total],
            [tx('উপস্থিত', 'Present'), summaryTotals.present],
            [tx('অনুপস্থিত', 'Absent'), summaryTotals.absent],
            [tx('বিলম্বে', 'Late'), summaryTotals.late],
            [tx('ছুটি', 'Excused'), summaryTotals.excused],
          ].map(([label, value]) => <div key={String(label)} className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3"><div className="text-xs text-slate-500">{label}</div><div className="text-xl font-bold tabular-nums">{value}</div></div>)}
        </div>
      )}

      <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-sm">{tx('মাসিক হাজিরা রিপোর্ট', 'Monthly attendance report')}</h3>
          <label className="text-xs flex items-center gap-2">{tx('মাস', 'Month')}
            <input className="rounded-lg border border-slate-300 bg-transparent px-2 py-1.5 text-sm" type="month" value={month} onChange={e => { if (e.target.value) setMonth(e.target.value); }} />
          </label>
        </div>
        {loading ? <p className="text-sm text-slate-500">{tx('লোড হচ্ছে…', 'Loading…')}</p> : role === 'student' ? (
          recent.length === 0 ? <p className="text-sm text-slate-500">{tx('এই মাসে কোনো হাজিরা রেকর্ড নেই।', 'No attendance records for this month.')}</p> :
          <div className="space-y-2">
            {recent.map((item, index) => <div key={item.student_user_id + '-' + item.attendance_date + '-' + item.attendance_slot + '-' + index} className="flex flex-wrap justify-between gap-2 border-b last:border-0 py-2 text-sm">
              <span>{item.attendance_date} · {slotOptions.find(s => s.value === item.attendance_slot)?.[lang] || item.attendance_slot}</span>
              <strong>{statusLabel(item.status)}</strong>
              {item.note && <span className="w-full text-xs text-slate-500">{item.note}</span>}
            </div>)}
          </div>
        ) : report.length === 0 ? <p className="text-sm text-slate-500">{tx('কোনো সক্রিয় শিক্ষার্থী নেই।', 'No active students found.')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b"><th className="py-2 pr-2">{tx('শিক্ষার্থী', 'Student')}</th><th className="py-2 px-2">{tx('মোট', 'Total')}</th><th className="py-2 px-2">{tx('উপস্থিত', 'Present')}</th><th className="py-2 px-2">{tx('অনুপস্থিত', 'Absent')}</th><th className="py-2 px-2">{tx('বিলম্বে', 'Late')}</th><th className="py-2 pl-2">{tx('ছুটি', 'Excused')}</th></tr></thead>
              <tbody>{report.map(row => <tr key={row.student_user_id} className="border-b last:border-0"><td className="py-2 pr-2">{row.display_name}{row.roll ? <span className="ml-1 text-xs text-slate-500">· {row.roll}</span> : null}</td><td className="py-2 px-2 tabular-nums">{row.total}</td><td className="py-2 px-2 tabular-nums">{row.present}</td><td className="py-2 px-2 tabular-nums">{row.absent}</td><td className="py-2 px-2 tabular-nums">{row.late}</td><td className="py-2 pl-2 tabular-nums">{row.excused}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-200">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
    </section>
  );
};
