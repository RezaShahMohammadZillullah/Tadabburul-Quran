import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArabicScriptType } from '../types/app';
import { AyahCardContentData, AyahCardOptions, AyahCardTheme } from '../utils/ayahCard';

interface AyahCardVisualProps {
  content: AyahCardContentData;
  options: AyahCardOptions;
  arabicScript: ArabicScriptType;
  themeOverride?: AyahCardTheme;
  isPrintSheet?: boolean;
}

export const AyahCardVisual: React.FC<AyahCardVisualProps> = ({
  content,
  options,
  arabicScript,
  themeOverride,
  isPrintSheet = false,
}) => {
  const effectiveTheme = themeOverride ?? options.theme;
  const isWhite = effectiveTheme === 'white';

  const showArabic = options.showArabic && Boolean(content.arabicText);
  const showTranslit = options.showTransliteration && Boolean(content.translitText);
  const showMeaning = options.showMeaning && Boolean(content.meaningText);
  const cardHeading = options.customHeading === null || options.customHeading === undefined
    ? `${content.surahLabel} · ${content.refLabel}`
    : options.customHeading;

  return (
    <div
      style={{
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
      className={`rounded-2xl p-6 sm:p-8 text-center space-y-4 transition-colors ${
        isPrintSheet ? 'w-full max-w-[680px] mx-auto shadow-none' : 'shadow-md'
      } ${
        isWhite
          ? 'bg-white text-slate-900 border-2 border-slate-300'
          : 'bg-gradient-to-br from-[#072A20] via-[#041B14] to-[#03110D] text-white border border-[#C5A049]/50'
      }`}
    >
      {cardHeading && (
        <>
          <p
            className={`text-xs sm:text-sm font-bold tracking-wide tabular-nums break-words ${
              isWhite ? 'text-emerald-800' : 'text-[#E6C674]'
            }`}
          >
            {cardHeading}
          </p>
          <div
            className={`w-16 h-px mx-auto ${
              isWhite ? 'bg-slate-300' : 'bg-[#C5A049]/45'
            }`}
          />
        </>
      )}

      {showArabic && (
        <p
          dir="rtl"
          className={`${
            arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
          } text-xl sm:text-2xl leading-[2.1] ${
            isWhite ? 'text-slate-950' : 'text-white'
          }`}
        >
          {content.arabicText}
        </p>
      )}

      {showArabic && (showTranslit || showMeaning) && (
        <div
          className={`w-24 h-px mx-auto ${
            isWhite ? 'bg-slate-300' : 'bg-[#C5A049]/45'
          }`}
        />
      )}

      {showTranslit && (
        <p
          className={`text-sm sm:text-base italic leading-relaxed font-medium ${
            isWhite ? 'text-emerald-900' : 'text-amber-200'
          }`}
        >
          {content.translitText}
        </p>
      )}

      {showTranslit && showMeaning && (
        <div
          className={`w-20 h-px mx-auto ${
            isWhite ? 'bg-slate-200' : 'bg-[#C5A049]/35'
          }`}
        />
      )}

      {showMeaning && (
        <p
          className={`text-sm sm:text-base leading-relaxed ${
            isWhite ? 'text-slate-800' : 'text-emerald-50/95'
          }`}
        >
          “{content.meaningText}”
        </p>
      )}

      <div className="pt-2 space-y-1">
        <p
          className={`text-[11px] font-bold tracking-wider ${
            isWhite ? 'text-slate-800' : 'text-[#C5A049]'
          }`}
        >
          TADABBURUL QURAN · VARTEX ENGINEERING
        </p>
        <p
          className={`text-[10px] font-medium ${
            isWhite ? 'text-slate-600' : 'text-slate-300/75'
          }`}
        >
          {showMeaning
            ? `${content.translatorLabel} · tadabbur.vartexengg.com`
            : 'tadabbur.vartexengg.com'}
        </p>
      </div>
    </div>
  );
};

interface AyahCardPrintPortalProps {
  content: AyahCardContentData;
  options: AyahCardOptions;
  arabicScript: ArabicScriptType;
  printTheme: AyahCardTheme;
  isPrintingActive: boolean;
  onFinishPrint: () => void;
}

export const AyahCardPrintPortal: React.FC<AyahCardPrintPortalProps> = ({
  content,
  options,
  arabicScript,
  printTheme,
  isPrintingActive,
  onFinishPrint,
}) => {
  useEffect(() => {
    const handleBeforePrint = () => {
      document.body.classList.add('ayah-card-printing');
    };
    const handleAfterPrint = () => {
      document.body.classList.remove('ayah-card-printing');
      onFinishPrint();
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('ayah-card-printing');
    };
  }, [onFinishPrint]);

  useEffect(() => {
    if (!isPrintingActive) return;
    let cancelled = false;
    document.body.classList.add('ayah-card-printing');

    const runPrint = async () => {
      try {
        await document.fonts?.ready;
      } catch {
        // ignore font loading issues
      }
      if (cancelled) return;
      window.requestAnimationFrame(() => {
        if (cancelled) return;
        window.print();
      });
    };
    runPrint();

    const safetyTimer = window.setTimeout(() => {
      document.body.classList.remove('ayah-card-printing');
      onFinishPrint();
    }, 60000);

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
    };
  }, [isPrintingActive, onFinishPrint]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div id="ayah-print-portal" className="hidden" aria-hidden="true">
      <AyahCardVisual
        content={content}
        options={options}
        arabicScript={arabicScript}
        themeOverride={printTheme}
        isPrintSheet
      />
    </div>,
    document.body
  );
};
