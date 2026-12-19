import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Link2, Printer, Share2, X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { ArabicScriptType, LanguageCode, QuranVerse, SurahSummary } from '../types/app';
import {
  AyahCardOptions,
  AyahCardTheme,
  buildAyahCardContentData,
  buildPlainShareText,
  buildSharedCardUrl,
  generateAyahCardBlob,
  loadAyahCardPrefs,
  sanitizeAyahCardOptions,
  saveAyahCardPrefs,
} from '../utils/ayahCard';
import { shareCardPngWithFallback } from '../utils/shareCardImage';
import { AyahCardPrintPortal, AyahCardVisual } from './AyahCardVisual';

interface AyahShareModalProps {
  lang: LanguageCode;
  verse: QuranVerse | null;
  chapter: SurahSummary | null;
  arabicScript?: ArabicScriptType;
  useWaqfPronunciation?: boolean;
  onClose: () => void;
}

const AyahShareModalContent: React.FC<AyahShareModalProps> = ({
  lang,
  verse,
  chapter,
  arabicScript = 'uthmani',
  useWaqfPronunciation = true,
  onClose,
}) => {
  const t = TRANSLATIONS[lang].quran;
  const [options, setOptions] = useState<AyahCardOptions>(() => loadAyahCardPrefs());
  const [copiedText, setCopiedText] = useState(false);
  const [heading, setHeading] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyPng, setBusyPng] = useState(false);
  const [printTheme, setPrintTheme] = useState<AyahCardTheme | null>(null);
  const [shareNotice, setShareNotice] = useState<{ text: string; inIframe: boolean } | null>(null);
  const cachedBlobRef = useRef<{ key: string; blob: Blob } | null>(null);

  const updateOptions = useCallback((updater: (prev: AyahCardOptions) => AyahCardOptions) => {
    setOptions((prev) => {
      const next = sanitizeAyahCardOptions(updater(prev));
      saveAyahCardPrefs(next);
      return next;
    });
  }, []);

  const toggleField = (field: 'showArabic' | 'showTransliteration' | 'showMeaning') => {
    updateOptions((prev) => {
      const next = { ...prev, [field]: !prev[field] };
      if (!next.showArabic && !next.showTransliteration && !next.showMeaning) {
        return prev; // Keep at least one field active
      }
      return next;
    });
  };

  const applyPreset = (showArabic: boolean, showTransliteration: boolean, showMeaning: boolean) => {
    updateOptions((prev) => ({
      ...prev,
      showArabic,
      showTransliteration,
      showMeaning,
    }));
  };

  const content = useMemo(() => {
    if (!verse) return null;
    return buildAyahCardContentData(
      verse,
      chapter,
      lang,
      arabicScript,
      useWaqfPronunciation
    );
  }, [verse, chapter, lang, arabicScript, useWaqfPronunciation]);

  useEffect(() => {
    setHeading(content?.surahLabel ?? '');
  }, [verse?.verseKey]);

  const displayContent = useMemo(() => {
    if (!content) return null;
    return { ...content, surahLabel: heading };
  }, [content, heading]);

  const shareUrl = useMemo(() => {
    if (!verse) return 'https://tadabbur.vartexengg.com/';
    return buildSharedCardUrl(
      verse.verseKey,
      options,
      arabicScript,
      lang,
      useWaqfPronunciation
    );
  }, [verse, options, arabicScript, lang, useWaqfPronunciation]);

  const plainCopy = useMemo(() => {
    if (!content) return '';
    return buildPlainShareText(displayContent ?? content, options, shareUrl);
  }, [content, displayContent, options, shareUrl]);

  const handleFinishPrint = useCallback(() => {
    setPrintTheme(null);
  }, []);

  const hasTranslit = Boolean(content?.translitText);
  const effectiveOptions: AyahCardOptions = hasTranslit
    ? options
    : sanitizeAyahCardOptions({ ...options, showTransliteration: false });

  const cacheKey = `${verse?.verseKey ?? ''}|${heading}|${arabicScript}|${lang}|${useWaqfPronunciation ? 1 : 0}|${effectiveOptions.showArabic ? 1 : 0}|${effectiveOptions.showTransliteration ? 1 : 0}|${effectiveOptions.showMeaning ? 1 : 0}|${effectiveOptions.theme}`;

  useEffect(() => {
    if (!verse || !displayContent) return;
    let active = true;
    const timer = window.setTimeout(() => {
      generateAyahCardBlob(displayContent, effectiveOptions, arabicScript).then((blob) => {
        if (active && blob) {
          cachedBlobRef.current = { key: cacheKey, blob };
        }
      }).catch(() => {});
    }, 80);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [verse, displayContent, cacheKey, effectiveOptions, arabicScript]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(plainCopy);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2500);
    } catch {
      // ignore clipboard errors cleanly
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard errors cleanly
    }
  };

  const handleDownloadPng = async () => {
    if (!verse || !displayContent || busyPng) return;
    setBusyPng(true);
    try {
      const blob =
        cachedBlobRef.current?.key === cacheKey
          ? cachedBlobRef.current.blob
          : await generateAyahCardBlob(displayContent, effectiveOptions, arabicScript);
      if (blob) {
        cachedBlobRef.current = { key: cacheKey, blob };
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tadabbur-${verse.verseKey.replace(':', '-')}-${effectiveOptions.theme}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } finally {
      setBusyPng(false);
    }
  };

  const handleNativeShare = async () => {
    if (!verse || !displayContent || busyPng) return;
    setShareNotice(null);
    const cached = cachedBlobRef.current?.key === cacheKey ? cachedBlobRef.current.blob : null;
    if (!cached) setBusyPng(true);
    try {
      const blob =
        cached ?? (await generateAyahCardBlob(displayContent, effectiveOptions, arabicScript));
      if (blob) {
        cachedBlobRef.current = { key: cacheKey, blob };
      }
      const outcome = await shareCardPngWithFallback({
        blob,
        fileName: `tadabbur-${verse.verseKey.replace(':', '-')}-${effectiveOptions.theme}.png`,
        title: `${heading} (${displayContent.refLabel})`,
        text: plainCopy,
        shareUrl,
        lang,
      });
      if (outcome.notice) {
        setShareNotice({ text: outcome.notice, inIframe: outcome.inIframe });
      }
    } finally {
      setBusyPng(false);
    }
  };

  const isPreset = (ar: boolean, tr: boolean, mn: boolean) =>
    effectiveOptions.showArabic === ar &&
    effectiveOptions.showTransliteration === tr &&
    effectiveOptions.showMeaning === mn;

  const activeCount =
    (effectiveOptions.showArabic ? 1 : 0) +
    (effectiveOptions.showTransliteration ? 1 : 0) +
    (effectiveOptions.showMeaning ? 1 : 0);

  if (!verse || !content || !displayContent) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <AyahCardPrintPortal
        content={displayContent}
        options={effectiveOptions}
        arabicScript={arabicScript}
        printTheme={printTheme ?? effectiveOptions.theme}
        isPrintingActive={printTheme !== null}
        onFinishPrint={handleFinishPrint}
      />

      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300 tabular-nums">
              {content.surahLabel} · {content.refLabel}
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {t.shareModalTitle}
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
          {/* Card Customization Panel */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5 space-y-3">
            {/* Quick combination presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t.shareIncludeLabel}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t.shareMinOneHint}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: t.sharePresetAll, ar: true, tr: true, mn: true, needsTr: true },
                  { label: t.sharePresetArabicMeaning, ar: true, tr: false, mn: true, needsTr: false },
                  { label: t.sharePresetTranslitMeaning, ar: false, tr: true, mn: true, needsTr: true },
                  { label: t.sharePresetTranslitOnly, ar: false, tr: true, mn: false, needsTr: true },
                  { label: t.sharePresetMeaningOnly, ar: false, tr: false, mn: true, needsTr: false },
                ]
                  .filter((p) => !p.needsTr || hasTranslit)
                  .map((preset) => {
                    const active = isPreset(preset.ar, preset.tr, preset.mn);
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyPreset(preset.ar, preset.tr, preset.mn)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-[#0E1D18] text-slate-700 dark:text-slate-200 border-emerald-950/15 dark:border-emerald-200/15 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Individual field toggles + Card Theme */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-emerald-950/10 dark:border-emerald-200/10">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'showArabic', label: t.shareArabicOpt, visible: true },
                    { key: 'showTransliteration', label: t.shareTranslitOpt, visible: hasTranslit },
                    { key: 'showMeaning', label: t.shareMeaningOpt, visible: true },
                  ] as const
                )
                  .filter((f) => f.visible)
                  .map((field) => {
                    const checked = effectiveOptions[field.key];
                    const locked = checked && activeCount === 1;
                    return (
                      <button
                        key={field.key}
                        type="button"
                        disabled={locked}
                        onClick={() => toggleField(field.key)}
                        aria-pressed={checked}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                          locked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
                        } ${
                          checked
                            ? 'bg-emerald-700/12 dark:bg-amber-400/15 text-emerald-900 dark:text-amber-200 border-emerald-700/40 dark:border-amber-400/40'
                            : 'bg-white dark:bg-[#0E1D18] text-slate-500 dark:text-slate-400 border-slate-200 dark:border-emerald-200/10'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                            checked
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span>{field.label}</span>
                      </button>
                    );
                  })}
              </div>

              {/* Card Style Switch (Emerald vs White Ink-Saver) */}
              <div className="inline-flex rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5">
                <button
                  type="button"
                  onClick={() => updateOptions((prev) => ({ ...prev, theme: 'emerald' }))}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveOptions.theme === 'emerald'
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.shareThemeEmerald}
                </button>
                <button
                  type="button"
                  onClick={() => updateOptions((prev) => ({ ...prev, theme: 'white' }))}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveOptions.theme === 'white'
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.shareThemeWhite}
                </button>
              </div>
            </div>
          </div>

          {/* Editable card heading */}
          <div className="space-y-1.5">
            <label htmlFor="ayah-share-heading" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              {lang === 'bn' ? 'কার্ডের শিরোনাম (ইচ্ছামতো সম্পাদনা বা মুছে দিন)' : 'Card heading (edit or clear)'}
            </label>
            <input
              id="ayah-share-heading"
              type="text"
              value={heading}
              onChange={(event) => setHeading(event.target.value)}
              placeholder={lang === 'bn' ? 'শিরোনাম ফাঁকা রাখতে পারেন' : 'Leave blank for no heading'}
              className="w-full min-h-[44px] rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] px-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {/* Live Customizable Card Preview */}
          <AyahCardVisual
            content={displayContent}
            options={effectiveOptions}
            arabicScript={arabicScript}
          />

          {shareNotice && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 space-y-2">
              <p className="font-semibold leading-relaxed">{shareNotice.text}</p>
              {shareNotice.inIframe && (
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold underline text-emerald-800 dark:text-amber-300"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? 'নতুন ট্যাবে খুলে OS শেয়ার মেনু চালু করুন'
                      : 'Open Card in New Tab for OS Share Menu'}
                  </span>
                </a>
              )}
            </div>
          )}

          {/* Primary Share / Download / Copy Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={busyPng}
              className="min-h-[44px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.shareDownloadPng}</span>
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              disabled={busyPng}
              className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{t.shareNative}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="min-h-[44px] px-3 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedText ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copiedText ? t.shareCopied : t.shareCopyText}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[44px] px-3 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Link2 className="w-4 h-4" />}
              <span>{copiedLink ? t.shareLinkCopied : t.shareCopyLink}</span>
            </button>
          </div>

          {/* Direct Print Options: As Shown vs White Background Ink-Saver */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-emerald-950/10 dark:border-emerald-100/10">
            <button
              type="button"
              onClick={() => setPrintTheme(effectiveOptions.theme)}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-900 dark:hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{t.sharePrintAsIs}</span>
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
        </div>
      </div>
    </div>
  );
};


/**
 * Keep an unexpected share-preview rendering error from unmounting the whole
 * Tadabbur app. The boundary resets when a new ayah is selected or the modal
 * is closed, so a later share attempt can recover normally.
 */
class AyahShareErrorBoundary extends React.Component<
  { children: React.ReactNode; onClose: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Ayah Share preview failed to render:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1D18] p-5 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Ayah Share সাময়িকভাবে খুলতে পারেনি
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              অ্যাপটি সচল আছে। Share বন্ধ করে আবার চেষ্টা করুন।
            </p>
            <button type="button" onClick={this.props.onClose} className="mt-4 min-h-[44px] rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white">
              বন্ধ করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const AyahShareModal: React.FC<AyahShareModalProps> = (props) => (
  <AyahShareErrorBoundary key={props.verse?.verseKey ?? 'closed'} onClose={props.onClose}>
    <AyahShareModalContent {...props} />
  </AyahShareErrorBoundary>
);