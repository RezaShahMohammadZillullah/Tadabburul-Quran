import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, Loader2, Printer, X } from 'lucide-react';
import { fetchChapters, fetchSingleVerseByKey } from '../services/quranApi';
import { TRANSLATIONS } from '../i18n/translations';
import { LanguageCode, QuranVerse, SurahSummary } from '../types/app';
import {
  AyahCardTheme,
  buildAyahCardContentData,
  generateAyahCardBlob,
  SharedAyahCardRequest,
} from '../utils/ayahCard';
import { AyahCardPrintPortal, AyahCardVisual } from './AyahCardVisual';

interface SharedAyahCardModalProps {
  request: SharedAyahCardRequest;
  uiLang: LanguageCode;
  enTranslationId: number;
  bnTranslationId: number;
  onOpenInReader: (chapterId: number, verseNumber: number) => void;
  onClose: () => void;
}

export const SharedAyahCardModal: React.FC<SharedAyahCardModalProps> = ({
  request,
  uiLang,
  enTranslationId,
  bnTranslationId,
  onOpenInReader,
  onClose,
}) => {
  const cardLang = request.lang ?? uiLang;
  const t = TRANSLATIONS[cardLang].quran;

  const [verse, setVerse] = useState<QuranVerse | null>(null);
  const [chapter, setChapter] = useState<SurahSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Recipient can preview either as sent OR white ink-saver background
  const [previewTheme, setPreviewTheme] = useState<AyahCardTheme>(request.options.theme);
  const [printTheme, setPrintTheme] = useState<AyahCardTheme | null>(null);
  const [busyPng, setBusyPng] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    const chId = Number(request.verseKey.split(':')[0]);

    Promise.all([
      fetchSingleVerseByKey(request.verseKey, enTranslationId, bnTranslationId),
      fetchChapters(),
    ])
      .then(([v, chapters]) => {
        if (!active) return;
        if (!v) {
          setError(true);
        } else {
          setVerse(v);
          setChapter(chapters.find((c) => c.id === chId) ?? null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [request.verseKey, enTranslationId, bnTranslationId]);

  const content = useMemo(() => {
    if (!verse) return null;
    return buildAyahCardContentData(
      verse,
      chapter,
      cardLang,
      request.arabicScript,
      request.useWaqfPronunciation
    );
  }, [verse, chapter, cardLang, request.arabicScript, request.useWaqfPronunciation]);

  const displayOptions = useMemo(
    () => ({
      ...request.options,
      theme: previewTheme,
    }),
    [request.options, previewTheme]
  );

  const handleFinishPrint = useCallback(() => {
    setPrintTheme(null);
  }, []);

  const handleDownloadPng = async () => {
    if (!verse || !content || busyPng) return;
    setBusyPng(true);
    try {
      const blob = await generateAyahCardBlob(content, displayOptions, request.arabicScript);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tadabbur-${verse.verseKey.replace(':', '-')}-${previewTheme}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } finally {
      setBusyPng(false);
    }
  };

  const chapterId = Number(request.verseKey.split(':')[0]);
  const verseNumber = Number(request.verseKey.split(':')[1]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      {content && (
        <AyahCardPrintPortal
          content={content}
          options={displayOptions}
          arabicScript={request.arabicScript}
          printTheme={printTheme ?? previewTheme}
          isPrintingActive={printTheme !== null}
          onFinishPrint={handleFinishPrint}
        />
      )}

      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300">
              {cardLang === 'bn' ? 'শেয়ারকৃত কুরআনের আয়াত কার্ড' : 'Shared Quran Ayah Card'}
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {content ? `${content.surahLabel} · ${content.refLabel}` : request.verseKey}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-emerald-700 dark:text-amber-300">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-sm font-medium">
                {cardLang === 'bn' ? 'আয়াত কার্ড লোড হচ্ছে...' : 'Loading shared Ayah card...'}
              </p>
            </div>
          ) : error || !content ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {cardLang === 'bn'
                  ? 'আয়াতটি লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
                  : 'Could not load this Ayah right now. Please check your connection and try again.'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
              >
                {cardLang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          ) : (
            <>
              {/* Recipient Print Mode Switcher */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {cardLang === 'bn' ? 'প্রিন্ট / দেখার মোড' : 'View / Print Background'}
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewTheme(request.options.theme)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      previewTheme === request.options.theme
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cardLang === 'bn' ? 'যেভাবে পাঠানো হয়েছে' : 'As Sent'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTheme('white')}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      previewTheme === 'white'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.shareThemeWhite}
                  </button>
                </div>
              </div>

              {/* Exact Shared Card */}
              <AyahCardVisual
                content={content}
                options={displayOptions}
                arabicScript={request.arabicScript}
              />

              {/* Recipient Print Choices: As Sent OR White Ink-Saver */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPrintTheme(request.options.theme)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-900 dark:hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>
                    {cardLang === 'bn' ? 'যেভাবে পাঠানো হয়েছে প্রিন্ট' : 'Print as Sent'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPrintTheme('white')}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0 text-emerald-700" />
                  <span>{t.sharePrintWhite}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={busyPng}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{t.shareDownloadPng}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenInReader(chapterId, verseNumber)}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>
                    {cardLang === 'bn' ? 'কুরআন রিডারে সম্পূর্ণ সূরা পড়ুন' : 'Read Full Surah in App'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
