import React, { useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { TAJWEED_LEGEND_ITEMS } from '../utils/tajweed';

export interface DisplayVisibility {
  showArabic: boolean;
  showPronunciation: boolean;
  showMeaning: boolean;
  showTajweedColors: boolean;
  useWaqfPronunciation: boolean;
  arabicScript: ArabicScriptType;
}

interface QuranDisplayTogglesProps {
  lang: LanguageCode;
  value: DisplayVisibility;
  onChange: (next: DisplayVisibility) => void;
}

export function normalizeDisplayVisibility(
  raw?: Partial<DisplayVisibility>
): DisplayVisibility {
  let showArabic = raw?.showArabic ?? true;
  const showPronunciation = raw?.showPronunciation ?? true;
  const showMeaning = raw?.showMeaning ?? true;
  const showTajweedColors = raw?.showTajweedColors ?? true;
  const useWaqfPronunciation = raw?.useWaqfPronunciation ?? true;
  const arabicScript: ArabicScriptType =
    raw?.arabicScript === 'indopak' ? 'indopak' : 'uthmani';

  if (!showArabic && showPronunciation && showMeaning) {
    showArabic = true;
  }
  if (!showArabic && !showPronunciation && !showMeaning) {
    showArabic = true;
  }
  return {
    showArabic,
    showPronunciation,
    showMeaning,
    showTajweedColors,
    useWaqfPronunciation,
    arabicScript,
  };
}

export const QuranDisplayToggles: React.FC<QuranDisplayTogglesProps> = ({
  lang,
  value,
  onChange,
}) => {
  const [guardMsg, setGuardMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!guardMsg) return;
    const t = window.setTimeout(() => setGuardMsg(null), 4500);
    return () => window.clearTimeout(t);
  }, [guardMsg]);

  type BooleanDisplayKey =
    | 'showArabic'
    | 'showPronunciation'
    | 'showMeaning'
    | 'showTajweedColors'
    | 'useWaqfPronunciation';

  const handleToggle = (key: BooleanDisplayKey) => {
    const next: DisplayVisibility = {
      ...value,
      [key]: !value[key],
    };

    if (!next.showArabic && !next.showPronunciation && !next.showMeaning) {
      setGuardMsg(
        lang === 'bn'
          ? 'কমপক্ষে একটি অংশ (যেমন আরবি) নির্বাচিত থাকতে হবে।'
          : 'At least one option (e.g. Arabic) must remain selected.'
      );
      return;
    }

    if (!next.showArabic && next.showPronunciation && next.showMeaning) {
      setGuardMsg(
        lang === 'bn'
          ? 'ভুল এড়াতে আরবি ছাড়া শুধু উচ্চারণ ও অর্থ একসাথে সিলেক্ট করা যাবে না।'
          : 'To prevent recitation mistakes, Pronunciation and Meaning cannot be selected together without Arabic.'
      );
      return;
    }

    setGuardMsg(null);
    onChange(next);
  };

  const layerOptions: Array<{
    key: 'showArabic' | 'showPronunciation' | 'showMeaning';
    labelBn: string;
    labelEn: string;
  }> = [
    { key: 'showArabic', labelBn: 'আরবি', labelEn: 'Arabic' },
    { key: 'showPronunciation', labelBn: 'উচ্চারণ', labelEn: 'Pronunciation' },
    { key: 'showMeaning', labelBn: 'অর্থ', labelEn: 'Meaning' },
  ];

  const styleOptions: Array<{
    key: 'showTajweedColors' | 'useWaqfPronunciation';
    labelBn: string;
    labelEn: string;
  }> = [
    { key: 'showTajweedColors', labelBn: 'তাজবিদ রঙ', labelEn: 'Tajweed Colors' },
    { key: 'useWaqfPronunciation', labelBn: 'ওয়াক্‌ফ উচ্চারণ', labelEn: 'Waqf Stops' },
  ];

  const scriptOptions: Array<{
    id: ArabicScriptType;
    labelBn: string;
    labelEn: string;
  }> = [
    { id: 'uthmani', labelBn: 'উসমানী', labelEn: 'Uthmani' },
    { id: 'indopak', labelBn: 'ইন্দো-পাক', labelEn: 'Indo-Pak' },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
          {lang === 'bn' ? 'পড়ার দৃশ্যমানতা:' : 'Reading View:'}
        </span>

        {layerOptions.map((opt) => {
          const active = value[opt.key];
          return (
            <button
              key={opt.key}
              type="button"
              role="checkbox"
              aria-checked={active}
              onClick={() => handleToggle(opt.key)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300 hover:border-emerald-600/40'
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border ${
                  active
                    ? 'bg-white/20 border-white/40 text-white'
                    : 'border-slate-400/60 dark:border-slate-500'
                }`}
              >
                {active && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
            </button>
          );
        })}

        <span
          className="hidden sm:inline-block h-5 w-px bg-emerald-950/15 dark:bg-emerald-100/15 mx-1"
          aria-hidden="true"
        />

        {styleOptions.map((opt) => {
          const active = value[opt.key];
          return (
            <button
              key={opt.key}
              type="button"
              role="checkbox"
              aria-checked={active}
              onClick={() => handleToggle(opt.key)}
              className={`min-h-[38px] px-3 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-700/40 dark:border-emerald-400/40 text-emerald-900 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-400 hover:border-emerald-600/40'
              }`}
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border ${
                  active
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'border-slate-400/60 dark:border-slate-500'
                }`}
              >
                {active && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
            </button>
          );
        })}

        <span
          className="hidden sm:inline-block h-5 w-px bg-emerald-950/15 dark:bg-emerald-100/15 mx-1"
          aria-hidden="true"
        />

        <div
          role="radiogroup"
          aria-label={lang === 'bn' ? 'আরবি লিপি' : 'Arabic Script'}
          className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-[#07110E] border border-emerald-950/15 dark:border-emerald-200/15 p-0.5 shrink-0"
        >
          <span className="px-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {lang === 'bn' ? 'লিপি:' : 'Script:'}
          </span>
          {scriptOptions.map((opt) => {
            const active = value.arabicScript === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setGuardMsg(null);
                  onChange({ ...value, arabicScript: opt.id });
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-emerald-800 dark:hover:text-amber-300'
                }`}
              >
                {lang === 'bn' ? opt.labelBn : opt.labelEn}
              </button>
            );
          })}
        </div>
      </div>

      {value.showTajweedColors && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-500 dark:text-slate-400">
            {lang === 'bn' ? 'তাজবিদ রঙ নির্দেশিকা:' : 'Tajweed Color Guide:'}
          </span>
          {TAJWEED_LEGEND_ITEMS.map((item) => (
            <span
              key={item.rule}
              className="inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span
                className={`w-2.5 h-2.5 rounded-sm shrink-0 ${item.dotClass}`}
                aria-hidden="true"
              />
              <span>{lang === 'bn' ? item.labelBn : item.labelEn}</span>
            </span>
          ))}
        </div>
      )}

      {guardMsg && (
        <div
          role="alert"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-500/30 text-xs font-medium text-amber-900 dark:text-amber-200"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{guardMsg}</span>
        </div>
      )}
    </div>
  );
};
