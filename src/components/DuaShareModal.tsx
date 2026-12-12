import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Share2, X } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { shareCardPngWithFallback } from '../utils/shareCardImage';

export interface ShareableDuaItem {
  id: number;
  verseKey?: string;
  refBn: string;
  refEn: string;
  titleBn?: string;
  titleEn?: string;
  arabicUthmani: string;
  arabicIndopak?: string;
  pronunciationBn: string;
  pronunciationEn: string;
  meaningBn: string;
  meaningEn: string;
}

interface DuaShareModalProps {
  lang: LanguageCode;
  item: ShareableDuaItem | null;
  sectionTitle: string;
  arabicScript?: ArabicScriptType;
  onClose: () => void;
}

interface DuaShareFontPrefs {
  arabicScale: number; // percentage 85..150, default 110
  textScale: number;   // percentage 90..165, default 120 (especially for Bangla/English readability)
}

const DUA_SHARE_FONT_KEY = 'noor_vartex_dua_share_fonts_v1';

function loadDuaShareFontPrefs(): DuaShareFontPrefs {
  try {
    const raw = localStorage.getItem(DUA_SHARE_FONT_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        arabicScale: Math.min(150, Math.max(85, Number(p.arabicScale) || 110)),
        textScale: Math.min(165, Math.max(90, Number(p.textScale) || 120)),
      };
    }
  } catch {
    // ignore
  }
  return { arabicScale: 110, textScale: 120 };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function generateDuaCardBlob(
  arabicText: string,
  pronText: string,
  meaningText: string,
  headingText: string,
  subLabel: string,
  arabicScript: ArabicScriptType = 'uthmani',
  fontPrefs: DuaShareFontPrefs = { arabicScale: 110, textScale: 120 }
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    await document.fonts?.ready;
  } catch {
    // proceed with available fonts
  }

  const width = 1080;
  const padX = 82;
  const contentWidth = width - padX * 2;

  // Smart auto-scaling based on text density so cards look balanced and generous
  const arLen = arabicText.trim().length;
  const bodyLen = (pronText + ' ' + meaningText).trim().length;
  const autoArabicBase = arLen < 70 ? 58 : arLen < 140 ? 52 : arLen < 240 ? 48 : 44;
  const autoTextBase = bodyLen < 120 ? 38 : bodyLen < 240 ? 35 : bodyLen < 380 ? 32 : 29;

  const arabicPx = Math.round((autoArabicBase * fontPrefs.arabicScale) / 100);
  const pronPx = Math.max(24, Math.round(((autoTextBase - 2) * fontPrefs.textScale) / 100));
  const meaningPx = Math.max(26, Math.round((autoTextBase * fontPrefs.textScale) / 100));

  const arabicFontSpec =
    arabicScript === 'indopak'
      ? `600 ${arabicPx}px "Scheherazade New", "Amiri", serif`
      : `600 ${arabicPx}px "Amiri", "Scheherazade New", serif`;
  const pronFontSpec = `600 ${pronPx}px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif`;
  const meaningFontSpec = `500 ${meaningPx}px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif`;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;

  mctx.font = arabicFontSpec;
  const arabicLines = wrapTextLines(mctx, arabicText, contentWidth);

  mctx.font = pronFontSpec;
  const pronLines = pronText ? wrapTextLines(mctx, pronText, contentWidth) : [];

  mctx.font = meaningFontSpec;
  const meaningLines = wrapTextLines(mctx, `“${meaningText}”`, contentWidth);

  const arabicLineHeight = Math.round(arabicPx * 1.72);
  const pronLineHeight = Math.round(pronPx * 1.52);
  const meaningLineHeight = Math.round(meaningPx * 1.55);

  const headerHeight = 190;
  const pronGap = pronLines.length > 0 ? 22 : 0;
  const dividerGap = 82;
  const footerHeight = 165;
  const bodyHeight =
    arabicLines.length * arabicLineHeight +
    pronGap +
    pronLines.length * pronLineHeight +
    dividerGap +
    meaningLines.length * meaningLineHeight;

  const height = Math.max(1080, headerHeight + bodyHeight + footerHeight);
  const extraSpace = Math.max(0, height - (headerHeight + bodyHeight + footerHeight));
  const verticalPadOffset = Math.round(extraSpace * 0.42);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#072A20');
  grad.addColorStop(0.55, '#041B14');
  grad.addColorStop(1, '#03110D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.25,
    40,
    width * 0.5,
    height * 0.25,
    580
  );
  glow.addColorStop(0, 'rgba(197, 160, 73, 0.14)');
  glow.addColorStop(1, 'rgba(197, 160, 73, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(197, 160, 73, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.strokeStyle = 'rgba(197, 160, 73, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#E6C674';
  ctx.font = '700 30px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(headingText, width / 2, 118);

  ctx.strokeStyle = 'rgba(197, 160, 73, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 90, 146);
  ctx.lineTo(width / 2 + 90, 146);
  ctx.stroke();

  let y = 226 + verticalPadOffset;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = arabicFontSpec;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  for (const line of arabicLines) {
    ctx.fillText(line, width / 2, y);
    y += arabicLineHeight;
  }

  ctx.direction = 'ltr';
  if (pronLines.length > 0) {
    y += 14;
    ctx.fillStyle = 'rgba(253, 230, 138, 0.92)';
    ctx.font = pronFontSpec;
    for (const line of pronLines) {
      ctx.fillText(line, width / 2, y);
      y += pronLineHeight;
    }
  }

  y += 18;
  ctx.strokeStyle = 'rgba(197, 160, 73, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 140, y);
  ctx.lineTo(width / 2 + 140, y);
  ctx.stroke();

  y += 62;
  ctx.fillStyle = '#E2ECE8';
  ctx.font = meaningFontSpec;
  ctx.textAlign = 'center';
  for (const line of meaningLines) {
    ctx.fillText(line, width / 2, y);
    y += meaningLineHeight;
  }

  const footerY = height - 92;
  ctx.fillStyle = 'rgba(197, 160, 73, 0.9)';
  ctx.font = '700 22px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('TADABBURUL QURAN  ·  VARTEX ENGINEERING', width / 2, footerY);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.font = '500 18px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${subLabel}  ·  tadabbur.vartexengg.com`, width / 2, footerY + 34);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

export const DuaShareModal: React.FC<DuaShareModalProps> = ({
  lang,
  item,
  sectionTitle,
  arabicScript = 'uthmani',
  onClose,
}) => {
  const t = TRANSLATIONS[lang].quran;
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fontPrefs, setFontPrefs] = useState<DuaShareFontPrefs>(() => loadDuaShareFontPrefs());
  const [shareNotice, setShareNotice] = useState<{ text: string; inIframe: boolean } | null>(null);
  const cachedBlobRef = useRef<{ key: string; blob: Blob } | null>(null);

  const updateFontPrefs = (next: DuaShareFontPrefs) => {
    setFontPrefs(next);
    try {
      localStorage.setItem(DUA_SHARE_FONT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const data = useMemo(() => {
    if (!item) return null;
    const arabicText =
      arabicScript === 'indopak' && item.arabicIndopak
        ? item.arabicIndopak
        : item.arabicUthmani;
    const refLabel = lang === 'bn' ? item.refBn : item.refEn;
    const titleLabel =
      (lang === 'bn' ? item.titleBn : item.titleEn) || sectionTitle || '';
    const headingText = titleLabel ? `${titleLabel}  ·  ${refLabel}` : refLabel;
    const headingDisplay = titleLabel ? `${titleLabel} · ${refLabel}` : refLabel;
    const pronText = lang === 'bn' ? item.pronunciationBn : item.pronunciationEn;
    const meaningText = lang === 'bn' ? item.meaningBn : item.meaningEn;
    const subLabel =
      lang === 'bn'
        ? 'তাদাব্বুরুল কুরআন · দুআ ও আজকার'
        : 'Tadabburul Quran · Duas & Azkar';
    const plainHeader = titleLabel ? `${titleLabel} (${refLabel})` : refLabel;
    const plainCopy = `${plainHeader}\n\n${arabicText}${
      pronText ? `\n\n${pronText}` : ''
    }\n\n“${meaningText}”\n\nTadabburul Quran · https://tadabbur.vartexengg.com`;

    return {
      arabicText,
      refLabel,
      titleLabel,
      headingText,
      headingDisplay,
      plainHeader,
      pronText,
      meaningText,
      subLabel,
      plainCopy,
    };
  }, [item, lang, arabicScript, sectionTitle]);

  if (!item || !data) return null;

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(data.plainCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const safeKey = String(item.verseKey || item.id).replace(/[^a-zA-Z0-9_-]+/g, '-');
  const cacheKey = `${safeKey}|${lang}|${arabicScript}|${fontPrefs.arabicScale}|${fontPrefs.textScale}`;

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      generateDuaCardBlob(
        data.arabicText,
        data.pronText,
        data.meaningText,
        data.headingText,
        data.subLabel,
        arabicScript,
        fontPrefs
      ).then((blob) => {
        if (active && blob) {
          cachedBlobRef.current = { key: cacheKey, blob };
        }
      }).catch(() => {});
    }, 80);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cacheKey, data, arabicScript, fontPrefs]);

  const handleDownloadPng = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const blob =
        cachedBlobRef.current?.key === cacheKey
          ? cachedBlobRef.current.blob
          : await generateDuaCardBlob(
              data.arabicText,
              data.pronText,
              data.meaningText,
              data.headingText,
              data.subLabel,
              arabicScript,
              fontPrefs
            );
      if (blob) {
        cachedBlobRef.current = { key: cacheKey, blob };
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `tadabbur-dua-${safeKey}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    if (busy) return;
    setShareNotice(null);
    const cached = cachedBlobRef.current?.key === cacheKey ? cachedBlobRef.current.blob : null;
    if (!cached) setBusy(true);
    try {
      const blob =
        cached ??
        (await generateDuaCardBlob(
          data.arabicText,
          data.pronText,
          data.meaningText,
          data.headingText,
          data.subLabel,
          arabicScript,
          fontPrefs
        ));
      if (blob) {
        cachedBlobRef.current = { key: cacheKey, blob };
      }
      const outcome = await shareCardPngWithFallback({
        blob,
        fileName: `tadabbur-dua-${safeKey}.png`,
        title: data.plainHeader,
        text: data.plainCopy,
        lang,
      });
      if (outcome.notice) {
        setShareNotice({ text: outcome.notice, inIframe: outcome.inIframe });
      }
    } finally {
      setBusy(false);
    }
  };

  const previewArabicPx = Math.round(22 * (fontPrefs.arabicScale / 100));
  const previewPronPx = Math.round(14 * (fontPrefs.textScale / 100));
  const previewMeaningPx = Math.round(15 * (fontPrefs.textScale / 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300 tabular-nums truncate">
              {data.headingDisplay}
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'দোয়া কার্ড শেয়ার ও সংরক্ষণ'
                : 'Share & Save Dua Card'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {/* Font Scale Controls */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'আরবি ফন্ট সাইজ' : 'Arabic Text Size'}
                </span>
                <span className="font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                  {fontPrefs.arabicScale}%
                </span>
              </div>
              <input
                type="range"
                min={85}
                max={150}
                step={5}
                value={fontPrefs.arabicScale}
                onChange={(e) =>
                  updateFontPrefs({ ...fontPrefs, arabicScale: Number(e.target.value) })
                }
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'বাংলা / ইংরেজি ফন্ট সাইজ' : 'Meaning & Translit Size'}
                </span>
                <span className="font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                  {fontPrefs.textScale}%
                </span>
              </div>
              <input
                type="range"
                min={90}
                max={165}
                step={5}
                value={fontPrefs.textScale}
                onChange={(e) =>
                  updateFontPrefs({ ...fontPrefs, textScale: Number(e.target.value) })
                }
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#072A20] via-[#041B14] to-[#03110D] border border-[#C5A049]/45 p-6 text-center space-y-3.5 shadow-md">
            <p className="text-xs sm:text-sm font-bold tracking-wide text-[#E6C674] tabular-nums">
              {data.headingDisplay}
            </p>
            <div className="w-16 h-px bg-[#C5A049]/45 mx-auto" />
            <p
              dir="rtl"
              style={{ fontSize: `${previewArabicPx}px`, lineHeight: 1.95 }}
              className={`${
                arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
              } text-white`}
            >
              {data.arabicText}
            </p>
            {data.pronText && (
              <p
                style={{ fontSize: `${previewPronPx}px`, lineHeight: 1.65 }}
                className="font-medium text-amber-200/90"
              >
                {data.pronText}
              </p>
            )}
            <div className="w-24 h-px bg-[#C5A049]/45 mx-auto" />
            <p
              style={{ fontSize: `${previewMeaningPx}px`, lineHeight: 1.68 }}
              className="text-emerald-50/90"
            >
              “{data.meaningText}”
            </p>
            <p className="text-[11px] font-semibold tracking-wider text-[#C5A049] pt-1">
              TADABBURUL QURAN · VARTEX ENGINEERING
            </p>
          </div>

          {shareNotice && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 space-y-2">
              <p className="font-semibold leading-relaxed">{shareNotice.text}</p>
              {shareNotice.inIframe && (
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '/'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold underline text-emerald-800 dark:text-amber-300"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? 'নতুন ট্যাবে খুলে OS শেয়ার মেনু চালু করুন'
                      : 'Open App in New Tab for OS Share Menu'}
                  </span>
                </a>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={busy}
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t.shareDownloadPng}</span>
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{t.shareNative}</span>
            </button>

            <button
              type="button"
              onClick={copyText}
              className="min-h-[44px] px-4 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? t.shareCopied : t.shareCopyText}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
