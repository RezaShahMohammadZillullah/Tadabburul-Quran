import React, { useCallback, useEffect, useState } from 'react';
import { BookHeart, Sparkles } from 'lucide-react';
import { LanguageCode } from '../types/app';
import { peekPendingDuaSection, subscribeVoiceCommand } from '../voiceAppBridge';
import { AsmaulHusnaCard } from './AsmaulHusnaCard';
import { DailyAzkarCard } from './DailyAzkarCard';
import { RabbanaDuasCard } from './RabbanaDuasCard';

interface DuaViewProps {
  lang: LanguageCode;
  onOpenQuranLocation: (chapterId: number, verseNumber?: number | null) => void;
}

type DuaSectionTab = 'rabbana' | 'asma' | 'azkar';

const SECTION_STORAGE_KEY = 'tadabbur_dua_section_v1';

export const DuaView: React.FC<DuaViewProps> = ({
  lang,
  onOpenQuranLocation,
}) => {
  const [section, setSection] = useState<DuaSectionTab>(() => {
    const pendingSec = peekPendingDuaSection();
    if (pendingSec) return pendingSec;
    try {
      const saved = sessionStorage.getItem(SECTION_STORAGE_KEY);
      if (saved === 'asma' || saved === 'rabbana' || saved === 'azkar') return saved;
    } catch {
      // ignore
    }
    return 'rabbana';
  });

  const handleSelectSection = useCallback((next: DuaSectionTab) => {
    setSection(next);
    try {
      sessionStorage.setItem(SECTION_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return subscribeVoiceCommand((cmd) => {
      if (cmd.duaSection) {
        handleSelectSection(cmd.duaSection);
      }
    });
  }, [handleSelectSection]);

  const tabCls = (active: boolean) =>
    `min-h-[38px] px-2.5 rounded-lg border text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shadow-sm ${
      active
        ? 'bg-emerald-700 border-emerald-700 text-white'
        : 'bg-white dark:bg-[#0E1D18] border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:border-emerald-600/50 hover:text-emerald-800 dark:hover:text-amber-300'
    }`;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10 space-y-5">
      {/* Page Heading & Clean Section Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'দোয়া ও আসমাউল হুসনা' : 'Quranic Duas & Asmaul Husna'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? '৪০ রাব্বানা, দৈনন্দিন আজকার ও আসমাউল হুসনা — ক্রম সাজান ও অডিও শুনুন'
              : '40 Rabbana, Daily Azkar & 99 Names with audio · Custom order'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={lang === 'bn' ? 'দোয়া বিভাগ' : 'Dua Sections'}
          className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/15 dark:border-emerald-200/15 p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'rabbana'}
            title={lang === 'bn' ? '৪০ রাব্বানা দোয়া' : '40 Rabbana Duas'}
            onClick={() => handleSelectSection('rabbana')}
            className={tabCls(section === 'rabbana')}
          >
            <BookHeart className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? '৪০ রাব্বানা' : '40 Rabbana'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === 'asma'}
            title={lang === 'bn' ? 'আসমাউল হুসনা (৯৯ নাম)' : 'Asmaul Husna (99 Names of Allah)'}
            onClick={() => handleSelectSection('asma')}
            className={tabCls(section === 'asma')}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? '৯৯ নাম' : '99 Names'}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={section === 'azkar'}
            title={lang === 'bn' ? 'ডেইলি আজকার ও কুরআনী দোয়া' : 'Daily Azkar & Selected Duas'}
            onClick={() => handleSelectSection('azkar')}
            className={tabCls(section === 'azkar')}
          >
            <BookHeart className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'ডেইলি আজকার' : 'Daily Azkar'}</span>
          </button>
        </div>
      </div>

      {section === 'rabbana' ? (
        <RabbanaDuasCard
          lang={lang}
          onOpenQuranLocation={onOpenQuranLocation}
        />
      ) : section === 'azkar' ? (
        <DailyAzkarCard
          lang={lang}
          onOpenQuranLocation={onOpenQuranLocation}
        />
      ) : (
        <AsmaulHusnaCard lang={lang} />
      )}
    </div>
  );
};
