import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Flame,
  GraduationCap,
  Search,
  Users,
  X,
} from 'lucide-react';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';

interface AcademyStudentRecord {
  id: string;
  nameBn: string;
  nameEn: string;
  halaqahBn: string;
  halaqahEn: string;
  currentSurahBn: string;
  currentSurahEn: string;
  memorizedAyahs: number;
  memorizedJuz: number;
  streakDays: number;
  stage: 'easy' | 'medium' | 'pro';
  memorizationScore: number; // 0..8
  tajweedBonus: number; // 0..2
  ustazStatus: 'verified' | 'pending';
  lastSubmitted: string;
}

const DEMO_STUDENTS: AcademyStudentRecord[] = [
  {
    id: 'st-01',
    nameBn: 'শরিফুজ্জামান',
    nameEn: 'Sharifuzzaman',
    halaqahBn: 'হিফজ প্রো ব্যাচ · শাখা ক',
    halaqahEn: 'Hifz Pro Batch · Section A',
    currentSurahBn: 'সূরা ইয়াসীন (১–৩০)',
    currentSurahEn: 'Surah Ya-Sin (1–30)',
    memorizedAyahs: 1940,
    memorizedJuz: 11,
    streakDays: 29,
    stage: 'pro',
    memorizationScore: 8,
    tajweedBonus: 2,
    ustazStatus: 'verified',
    lastSubmitted: '2026-12-10',
  },
  {
    id: 'st-02',
    nameBn: 'আব্দুল্লাহ আল-মামুন',
    nameEn: 'Abdullah Al-Mamun',
    halaqahBn: 'মাঝারি হিফজ ব্যাচ · শাখা খ',
    halaqahEn: 'Intermediate Hifz · Section B',
    currentSurahBn: 'সূরা আল-মুলক (১–১৫)',
    currentSurahEn: 'Surah Al-Mulk (1–15)',
    memorizedAyahs: 842,
    memorizedJuz: 5,
    streakDays: 18,
    stage: 'medium',
    memorizationScore: 7,
    tajweedBonus: 2,
    ustazStatus: 'pending',
    lastSubmitted: '2026-12-10',
  },
  {
    id: 'st-03',
    nameBn: 'তানজিমুল ইসলাম',
    nameEn: 'Tanzimul Islam',
    halaqahBn: 'নবীন হিফজ ব্যাচ · আমপারা',
    halaqahEn: 'Beginner Hifz · Juz Amma',
    currentSurahBn: 'সূরা আন-নাবা (১–২০)',
    currentSurahEn: 'Surah An-Naba (1–20)',
    memorizedAyahs: 315,
    memorizedJuz: 2,
    streakDays: 12,
    stage: 'easy',
    memorizationScore: 8,
    tajweedBonus: 2,
    ustazStatus: 'verified',
    lastSubmitted: '2026-12-09',
  },
  {
    id: 'st-04',
    nameBn: 'ফাতিমা বিনতে হাসান',
    nameEn: 'Fatima Binte Hasan',
    halaqahBn: 'মহিলা হিফজ শাখা · ব্যাচ ১',
    halaqahEn: 'Sisters Hifz Circle · Batch 1',
    currentSurahBn: 'সূরা আর-রহমান (১–৪০)',
    currentSurahEn: 'Surah Ar-Rahman (1–40)',
    memorizedAyahs: 1320,
    memorizedJuz: 8,
    streakDays: 24,
    stage: 'medium',
    memorizationScore: 8,
    tajweedBonus: 1,
    ustazStatus: 'pending',
    lastSubmitted: '2026-12-10',
  },
];

interface EnterpriseAcademyModalProps {
  lang: LanguageCode;
  open: boolean;
  onClose: () => void;
}

export const EnterpriseAcademyModal: React.FC<EnterpriseAcademyModalProps> = ({
  lang,
  open,
  onClose,
}) => {
  const [students, setStudents] = useState<AcademyStudentRecord[]>(DEMO_STUDENTS);
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | 'easy' | 'medium' | 'pro'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((st) => {
      if (stageFilter !== 'all' && st.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        st.nameBn.toLowerCase().includes(q) ||
        st.nameEn.toLowerCase().includes(q) ||
        st.halaqahBn.toLowerCase().includes(q) ||
        st.currentSurahBn.toLowerCase().includes(q)
      );
    });
  }, [students, query, stageFilter]);

  if (!open) return null;

  const verifyStudent = (id: string) => {
    setStudents((prev) =>
      prev.map((st) => (st.id === id ? { ...st, ustazStatus: 'verified' } : st))
    );
  };

  const exportCsv = () => {
    const headers = [
      'Student',
      'Cohort',
      'Current Lesson',
      'Stage',
      'Memorization(8)',
      'TajweedBonus(2)',
      'Total(10)',
      'MemorizedAyahs',
      'Juz',
      'StreakDays',
      'Status',
    ];
    const rows = students.map((s) => [
      lang === 'bn' ? s.nameBn : s.nameEn,
      lang === 'bn' ? s.halaqahBn : s.halaqahEn,
      lang === 'bn' ? s.currentSurahBn : s.currentSurahEn,
      s.stage,
      s.memorizationScore,
      s.tajweedBonus,
      s.memorizationScore + s.tajweedBonus,
      s.memorizedAyahs,
      s.memorizedJuz,
      s.streakDays,
      s.ustazStatus,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tadabbur-academy-hifz-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const verifiedCount = students.filter((s) => s.ustazStatus === 'verified').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'মাদরাসা ও হিফজ অ্যাকাডেমি ডেমো' : 'Hifz Academy Enterprise Demo'}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-[#0D1E18] border border-emerald-950/15 dark:border-amber-400/25 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-950 via-[#07261C] to-emerald-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/35 flex items-center justify-center text-amber-300 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">
                {lang === 'bn'
                  ? 'তাদাব্বুর হিফজ অ্যাকাডেমি · এন্টারপ্রাইজ সংস্করণ (ডেমো)'
                  : 'Tadabbur Hifz Academy · Enterprise Edition (Demo)'}
              </h2>
              <p className="text-[11px] text-emerald-100/85 truncate">
                {lang === 'bn'
                  ? 'মাদরাসা ও শিক্ষক-ভিত্তিক ছাত্র মূল্যায়ন (৩-ধাপ ৮+২ পদ্ধতি)'
                  : 'Institutional Madrasah & Teacher Console · 3-Stage 8+2 Evaluation'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-amber-300" />
                <span>{lang === 'bn' ? 'মোট শিক্ষার্থী' : 'Total Students'}</span>
              </p>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {toLocalizedDigits(students.length, lang)}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                <span>{lang === 'bn' ? 'উস্তায অনুমোদিত' : 'Ustaz Verified'}</span>
              </p>
              <p className="text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-300 mt-0.5">
                {toLocalizedDigits(verifiedCount, lang)} / {toLocalizedDigits(students.length, lang)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-2xl bg-emerald-50/70 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'অফলাইন ক্লাস রিপোর্ট' : 'Classroom Export'}
                </p>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                  CSV Sheet
                </p>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'এক্সপোর্ট' : 'Export'}</span>
              </button>
            </div>
          </div>

          {/* Search & Stage Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'bn' ? 'ছাত্র বা সূরা খুঁজুন...' : 'Search student or Surah...'}
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/15 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="inline-flex flex-wrap gap-1">
              {(['all', 'easy', 'medium', 'pro'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setStageFilter(f)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                    stageFilter === f
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 dark:bg-[#07110E] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f === 'all'
                    ? lang === 'bn'
                      ? 'সব'
                      : 'All'
                    : f === 'easy'
                    ? lang === 'bn'
                      ? 'সহজ'
                      : 'Easy'
                    : f === 'medium'
                    ? lang === 'bn'
                      ? 'মাঝারি'
                      : 'Medium'
                    : lang === 'bn'
                    ? 'প্রফেশনাল'
                    : 'Pro'}
                </button>
              ))}
            </div>
          </div>

          {/* Student List */}
          <div className="space-y-2.5">
            {filtered.map((st) => {
              const totalScore = st.memorizationScore + st.tajweedBonus;
              return (
                <div
                  key={st.id}
                  className="rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {lang === 'bn' ? st.nameBn : st.nameEn}
                      </p>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-700/10 dark:bg-amber-400/15 text-emerald-900 dark:text-amber-300 text-[11px] font-bold">
                        {st.stage === 'pro'
                          ? lang === 'bn'
                            ? 'প্রো'
                            : 'Pro'
                          : st.stage === 'medium'
                          ? lang === 'bn'
                            ? 'মাঝারি'
                            : 'Medium'
                          : lang === 'bn'
                          ? 'সহজ'
                          : 'Easy'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        <Flame className="w-3 h-3" />
                        {toLocalizedDigits(st.streakDays, lang)}d
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn' ? st.halaqahBn : st.halaqahEn} ·{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {lang === 'bn' ? st.currentSurahBn : st.currentSurahEn}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {lang === 'bn'
                        ? `মোট মুখস্থ: ${toLocalizedDigits(st.memorizedAyahs, lang)} আয়াত (${toLocalizedDigits(
                            st.memorizedJuz,
                            lang
                          )} পারা) · সবশেষ মূল্যায়ন: ${toLocalizedDigits(st.memorizationScore, lang)}/৮ + ${toLocalizedDigits(
                            st.tajweedBonus,
                            lang
                          )}/২`
                        : `Memorized: ${st.memorizedAyahs} Ayahs (${st.memorizedJuz} Juz) · Score: ${st.memorizationScore}/8 + ${st.tajweedBonus}/2`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-extrabold tabular-nums">
                      {toLocalizedDigits(totalScore, lang)}/{toLocalizedDigits(10, lang)}
                    </div>
                    {st.ustazStatus === 'verified' ? (
                      <span className="min-h-[36px] px-3 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'অনুমোদিত' : 'Verified'}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => verifyStudent(st.id)}
                        className="min-h-[36px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold cursor-pointer"
                      >
                        {lang === 'bn' ? 'অনুমোদন দিন' : 'Verify Sabak'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
