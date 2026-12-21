import React from 'react';
import { Check } from 'lucide-react';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { TAJWEED_LEGEND_ITEMS } from '../utils/tajweed';
import {
  QuranReadingMode,
  getQuranReadingMode,
  applyQuranReadingMode,
} from '../utils/quranDisplayMode';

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
  const mode = getQuranReadingMode({
    showPronunciation: raw?.showPronunciation,
    showMeaning: raw?.showMeaning,
  });
  return {
    showArabic: true,
    showPronunciation: mode !== 'arabic-meaning',
    showMeaning: mode !== 'arabic-pronunciation',
    showTajweedColors: raw?.showTajweedColors ?? true,
    useWaqfPronunciation: raw?.useWaqfPronunciation ?? true,
    arabicScript: raw?.arabicScript === 'indopak' ? 'indopak' : 'uthmani',
  };
}

export const QuranDisplayToggles: React.FC<QuranDisplayTogglesProps> = ({
  lang,
  value,
  onChange,
}) => {
  const mode = getQuranReadingMode(value);
  const modeOptions: Array<{
    id: QuranReadingMode;
    labelBn: string;
    labelEn: string;
  }> = [
    { id: 'arabic-pronunciation-meaning', labelBn: 'আরবি + উচ্চারণ + অর্থ', labelEn: 'Arabic + Pronunciation + Meaning' },
    { id: 'arabic-meaning', labelBn: 'আরবি + অর্থ', labelEn: 'Arabic + Meaning' },
    { id: 'arabic-pronunciation', labelBn: 'আরবি + উচ্চারণ', labelEn: 'Arabic + Pronunciation' },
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
          {lang === 'bn' ? 'পড়ার ধরন:' : 'Reading View:'}
        </span>

        {modeOptions.map((opt) => {
          const active = mode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({
                ...value,
                ...applyQuranReadingMode(opt.id),
              })}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-300 hover:border-emerald-600/40'
              }`}
            >
              <span className={`w-4 h-4 rounded flex items-center justify-center border ${
                active
                  ? 'bg-white/20 border-white/40 text-white'
                  : 'border-slate-400/60 dark:border-slate-500'
              }`}>
                {active && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
            </button>
          );
        })}

        <span className="hidden sm:inline-block h-5 w-px bg-emerald-950/15 dark:bg-emerald-100/15 mx-1" aria-hidden="true" />

        {styleOptions.map((opt) => {
          const active = value[opt.key];
          return (
            <button
              key={opt.key}
              type="button"
              role="checkbox"
              aria-checked={active}
              onClick={() => onChange({ ...value, [opt.key]: !active })}
              className={`min-h-[38px] px-3 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-700/40 dark:border-emerald-400/40 text-emerald-900 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/15 dark:border-emerald-200/15 text-slate-600 dark:text-slate-400 hover:border-emerald-600/40'
              }`}
            >
              <span className={`w-4 h-4 rounded flex items-center justify-center border ${
                active
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'border-slate-400/60 dark:border-slate-500'
              }`}>
                {active && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
            </button>
          );
        })}

        <span className="hidden sm:inline-block h-5 w-px bg-emerald-950/15 dark:bg-emerald-100/15 mx-1" aria-hidden="true" />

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
                onClick={() => onChange({ ...value, arabicScript: opt.id })}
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
            <span key={item.rule} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className={`w-2.5 h-2.5 rounded-sm shrink-0 ${item.dotClass}`} aria-hidden="true" />
              <span>{lang === 'bn' ? item.labelBn : item.labelEn}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
