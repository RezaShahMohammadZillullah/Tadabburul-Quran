import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Printer, Share2, SlidersHorizontal, X } from 'lucide-react';
import { ASMAUL_HUSNA, AsmaulHusnaItem } from '../data/asmaulHusna';
import { ArabicScriptType, LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { shareCardPngWithFallback } from '../utils/shareCardImage';

export interface AsmaulHusnaFontPrefs {
  arabicSize: number;
  pronSize: number;
  meaningSize: number;
}

export type PosterTheme = 'emerald' | 'ivory';
export type PosterResolution = 'ultra' | 'standard';

interface AsmaulHusnaShareModalProps {
  lang: LanguageCode;
  arabicScript: ArabicScriptType;
  fontPrefs: AsmaulHusnaFontPrefs;
  orderedNames?: AsmaulHusnaItem[];
  onChangeScript: (script: ArabicScriptType) => void;
  onChangeFontPrefs: (next: AsmaulHusnaFontPrefs) => void;
  onClose: () => void;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) {
        // Put remaining words onto last allowed line (trimmed nicely if slightly long)
        break;
      }
    } else {
      current = test;
    }
  }
  const consumedWords = lines.join(' ').split(' ').filter(Boolean).length;
  const remaining = words.slice(consumedWords).join(' ');
  if (remaining) {
    lines.push(remaining);
  }
  return lines.slice(0, maxLines);
}

function drawCornerOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.05);
  ctx.beginPath();
  ctx.moveTo(x, y + dy * size);
  ctx.lineTo(x, y);
  ctx.lineTo(x + dx * size, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + dx * (size * 0.24), y + dy * (size * 0.72));
  ctx.lineTo(x + dx * (size * 0.24), y + dy * (size * 0.24));
  ctx.lineTo(x + dx * (size * 0.72), y + dy * (size * 0.24));
  ctx.stroke();
  ctx.restore();
}

function renderA1PosterCanvas(
  targetWidth: number,
  targetHeight: number,
  lang: LanguageCode,
  arabicScript: ArabicScriptType,
  fontPrefs: AsmaulHusnaFontPrefs,
  theme: PosterTheme,
  namesList: AsmaulHusnaItem[]
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const s = targetWidth / 7016; // Normalized against 300 DPI ISO A1 (7016 x 9933)
  const isEmerald = theme === 'emerald';

  const palette = isEmerald
    ? {
        bgStart: '#072A20',
        bgMid: '#041B14',
        bgEnd: '#02100B',
        glow: 'rgba(212, 175, 85, 0.14)',
        frameOuter: 'rgba(212, 175, 85, 0.72)',
        frameInner: 'rgba(212, 175, 85, 0.30)',
        cardFill: 'rgba(255, 255, 255, 0.045)',
        cardBorder: 'rgba(212, 175, 85, 0.28)',
        cardDivider: 'rgba(212, 175, 85, 0.24)',
        goldTitle: '#ECCB78',
        subtitleText: '#CFE7DD',
        numText: '#E6C674',
        arabicText: '#FFFFFF',
        pronText: '#FDE68A',
        meaningText: '#E2ECE8',
        footerMuted: 'rgba(215, 232, 224, 0.80)',
      }
    : {
        bgStart: '#FDFBF6',
        bgMid: '#F8F3E8',
        bgEnd: '#F3ECDC',
        glow: 'rgba(180, 137, 43, 0.08)',
        frameOuter: 'rgba(161, 118, 32, 0.78)',
        frameInner: 'rgba(6, 78, 59, 0.26)',
        cardFill: 'rgba(255, 255, 255, 0.86)',
        cardBorder: 'rgba(161, 118, 32, 0.34)',
        cardDivider: 'rgba(6, 78, 59, 0.14)',
        goldTitle: '#064E3B',
        subtitleText: '#8C6214',
        numText: '#9A6E18',
        arabicText: '#053B2C',
        pronText: '#0F5132',
        meaningText: '#334155',
        footerMuted: '#475569',
      };

  // 1. Background
  const bg = ctx.createLinearGradient(0, 0, targetWidth, targetHeight);
  bg.addColorStop(0, palette.bgStart);
  bg.addColorStop(0.5, palette.bgMid);
  bg.addColorStop(1, palette.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  const glow = ctx.createRadialGradient(
    targetWidth * 0.5,
    targetHeight * 0.08,
    120 * s,
    targetWidth * 0.5,
    targetHeight * 0.22,
    targetWidth * 0.72
  );
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  // 2. Double Archival Gold Frame
  const outerPad = Math.round(115 * s);
  const innerPad = Math.round(152 * s);
  ctx.strokeStyle = palette.frameOuter;
  ctx.lineWidth = Math.max(3, 8 * s);
  ctx.strokeRect(outerPad, outerPad, targetWidth - outerPad * 2, targetHeight - outerPad * 2);

  ctx.strokeStyle = palette.frameInner;
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.strokeRect(innerPad, innerPad, targetWidth - innerPad * 2, targetHeight - innerPad * 2);

  const ornOffset = Math.round(182 * s);
  const ornSize = Math.round(115 * s);
  drawCornerOrnament(ctx, ornOffset, ornOffset, 1, 1, ornSize, palette.frameOuter);
  drawCornerOrnament(ctx, targetWidth - ornOffset, ornOffset, -1, 1, ornSize, palette.frameOuter);
  drawCornerOrnament(ctx, ornOffset, targetHeight - ornOffset, 1, -1, ornSize, palette.frameOuter);
  drawCornerOrnament(
    ctx,
    targetWidth - ornOffset,
    targetHeight - ornOffset,
    -1,
    -1,
    ornSize,
    palette.frameOuter
  );

  // 3. Header Section
  const arabicFamily =
    arabicScript === 'indopak'
      ? '"Scheherazade New", "Amiri", serif'
      : '"Amiri", "Scheherazade New", serif';
  const uiFamily = '"Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Bismillah
  ctx.direction = 'rtl';
  ctx.fillStyle = palette.subtitleText;
  ctx.font = `600 ${Math.round(78 * s)}px ${arabicFamily}`;
  const bismillah =
    arabicScript === 'indopak'
      ? 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ'
      : 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
  ctx.fillText(bismillah, targetWidth / 2, Math.round(295 * s));

  // Main Arabic Calligraphic Title
  ctx.fillStyle = palette.goldTitle;
  ctx.font = `700 ${Math.round(188 * s)}px ${arabicFamily}`;
  const mainArabicTitle =
    arabicScript === 'indopak'
      ? 'اَسْمَاءُ اللّٰهِ الْحُسْنٰى'
      : 'أَسْمَاءُ ٱللَّهِ ٱلْحُسْنَىٰ';
  ctx.fillText(mainArabicTitle, targetWidth / 2, Math.round(500 * s));

  // Bangla / English Title & Description
  ctx.direction = 'ltr';
  ctx.fillStyle = palette.goldTitle;
  ctx.font = `700 ${Math.round(92 * s)}px ${uiFamily}`;
  ctx.fillText(
    lang === 'bn'
      ? 'আল্লাহ তাআলার ৯৯টি গুণবাচক নাম (আসমাউল হুসনা)'
      : 'THE 99 BEAUTIFUL NAMES OF ALLAH (ASMAUL HUSNA)',
    targetWidth / 2,
    Math.round(705 * s)
  );

  ctx.fillStyle = palette.subtitleText;
  ctx.font = `500 ${Math.round(54 * s)}px ${uiFamily}`;
  ctx.fillText(
    lang === 'bn'
      ? `আরবি (${arabicScript === 'indopak' ? 'ইন্দো-পাক' : 'উসমানি'} লিপি), বাংলা উচ্চারণ ও অর্থসহ`
      : `Arabic (${arabicScript === 'indopak' ? 'Indo-Pak' : 'Uthmani'} Script), Transliteration & Meaning`,
    targetWidth / 2,
    Math.round(810 * s)
  );

  // Header ornamental rule
  ctx.strokeStyle = palette.frameOuter;
  ctx.lineWidth = Math.max(2, 4 * s);
  ctx.beginPath();
  ctx.moveTo(targetWidth / 2 - Math.round(950 * s), Math.round(890 * s));
  ctx.lineTo(targetWidth / 2 + Math.round(950 * s), Math.round(890 * s));
  ctx.stroke();

  // 4. 9 x 11 Grid of All 99 Names
  const cols = 9;
  const rows = 11;
  const gridLeft = Math.round(255 * s);
  const gridTop = Math.round(950 * s);
  const gridWidth = targetWidth - gridLeft * 2;
  const gridBottom = targetHeight - Math.round(455 * s);
  const gridHeight = gridBottom - gridTop;
  const gapX = Math.round(26 * s);
  const gapY = Math.round(24 * s);
  const cellW = (gridWidth - gapX * (cols - 1)) / cols;
  const cellH = (gridHeight - gapY * (rows - 1)) / rows;
  const radius = Math.round(24 * s);

  // User-customizable generous proportional text sizing
  const baseArabicPx = Math.round(fontPrefs.arabicSize * 3.95 * s);
  const basePronPx = Math.round(fontPrefs.pronSize * 2.85 * s);
  const baseMeaningPx = Math.round(fontPrefs.meaningSize * 2.75 * s);

  namesList.forEach((item: AsmaulHusnaItem, index: number) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = gridLeft + col * (cellW + gapX);
    const y = gridTop + row * (cellH + gapY);

    // Tile card background + border
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cellW, cellH, radius);
    ctx.fillStyle = palette.cardFill;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = Math.max(1, 2.2 * s);
    ctx.stroke();
    ctx.restore();

    // Index badge top-left
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.numText;
    ctx.font = `700 ${Math.max(12, Math.round(32 * s))}px ${uiFamily}`;
    ctx.fillText(toLocalizedDigits(index + 1, lang), x + Math.round(22 * s), y + Math.round(18 * s));

    // Arabic Name (auto-shrink gently if a multi-word name like #85 exceeds cell width)
    const arabicStr =
      arabicScript === 'indopak' ? item.arabicIndopak : item.arabicUthmani;
    const maxArabicW = cellW - Math.round(46 * s);
    let arPx = baseArabicPx;
    ctx.font = `700 ${arPx}px ${arabicFamily}`;
    while (arPx > Math.round(48 * s) && ctx.measureText(arabicStr).width > maxArabicW) {
      arPx -= Math.max(2, Math.round(4 * s));
      ctx.font = `700 ${arPx}px ${arabicFamily}`;
    }

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.arabicText;
    ctx.fillText(arabicStr, x + cellW / 2, y + cellH * 0.30);

    // Subtle internal hairline divider
    const divY = y + cellH * 0.50;
    ctx.strokeStyle = palette.cardDivider;
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.moveTo(x + cellW * 0.22, divY);
    ctx.lineTo(x + cellW * 0.78, divY);
    ctx.stroke();

    // Pronunciation (Bangla or English)
    const pronStr = lang === 'bn' ? item.pronunciationBn : item.pronunciationEn;
    const maxTextW = cellW - Math.round(42 * s);
    let prPx = basePronPx;
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${prPx}px ${uiFamily}`;
    let pronLines = wrapLines(ctx, pronStr, maxTextW, 2);
    if (pronLines.length === 1 && ctx.measureText(pronLines[0]).width > maxTextW) {
      while (prPx > Math.round(20 * s) && ctx.measureText(pronLines[0]).width > maxTextW) {
        prPx -= Math.max(1, Math.round(2 * s));
        ctx.font = `700 ${prPx}px ${uiFamily}`;
      }
    }

    ctx.fillStyle = palette.pronText;
    const pronLineH = prPx * 1.24;
    let curY = divY + Math.round(34 * s) + (pronLines.length === 1 ? pronLineH * 0.35 : 0);
    for (const line of pronLines) {
      ctx.fillText(line, x + cellW / 2, curY);
      curY += pronLineH;
    }

    // Meaning (Bangla or English)
    const meaningStr = lang === 'bn' ? item.meaningBn : item.meaningEn;
    let mnPx = baseMeaningPx;
    ctx.font = `500 ${mnPx}px ${uiFamily}`;
    let meaningLines = wrapLines(ctx, meaningStr, maxTextW, 3);
    while (meaningLines.length > 2 && mnPx > Math.round(22 * s)) {
      mnPx -= Math.max(1, Math.round(2 * s));
      ctx.font = `500 ${mnPx}px ${uiFamily}`;
      meaningLines = wrapLines(ctx, meaningStr, maxTextW, 3);
    }

    ctx.fillStyle = palette.meaningText;
    const mnLineH = mnPx * 1.28;
    const blockStart = Math.max(
      curY + Math.round(14 * s),
      y + cellH - Math.round(44 * s) - (meaningLines.length - 1) * mnLineH
    );
    let my = blockStart;
    for (const line of meaningLines) {
      if (my <= y + cellH - Math.round(18 * s)) {
        ctx.fillText(line, x + cellW / 2, my);
      }
      my += mnLineH;
    }
  });

  // 5. Footer Hadith & Attribution
  ctx.direction = 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = palette.footerMuted;
  ctx.font = `500 ${Math.round(44 * s)}px ${uiFamily}`;
  ctx.fillText(
    lang === 'bn'
      ? '“নিশ্চয়ই আল্লাহ তাআলার নিরানব্বইটি নাম রয়েছে; যে ব্যক্তি এগুলো হৃদয়ে ধারণ করবে, সে জান্নাতে প্রবেশ করবে।” — সহীহ বুখারী ও মুসলিম'
      : '“Allah has ninety-nine Names; whoever memorizes and lives by them will enter Paradise.” — Sahih al-Bukhari & Muslim',
    targetWidth / 2,
    targetHeight - Math.round(320 * s)
  );

  ctx.fillStyle = palette.goldTitle;
  ctx.font = `700 ${Math.round(52 * s)}px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif`;
  ctx.fillText(
    'TADABBURUL QURAN  ·  VARTEX ENGINEERING  ·  tadabbur.vartexengg.com',
    targetWidth / 2,
    targetHeight - Math.round(225 * s)
  );

  return canvas;
}

async function generateAsmaulHusnaA1Blob(
  lang: LanguageCode,
  arabicScript: ArabicScriptType,
  fontPrefs: AsmaulHusnaFontPrefs,
  theme: PosterTheme,
  resolution: PosterResolution,
  namesList: AsmaulHusnaItem[]
): Promise<{ blob: Blob | null; actualDims: string }> {
  if (typeof document === 'undefined') {
    return { blob: null, actualDims: '' };
  }
  try {
    await document.fonts?.ready;
  } catch {
    // proceed with loaded fonts
  }

  const attempts: Array<{ w: number; h: number; label: string }> =
    resolution === 'ultra'
      ? [
          { w: 7016, h: 9933, label: '7016×9933 · 300 DPI' },
          { w: 3440, h: 4865, label: '3440×4865 · 150 DPI' },
        ]
      : [{ w: 3440, h: 4865, label: '3440×4865 · 150 DPI' }];

  for (const attempt of attempts) {
    try {
      const canvas = renderA1PosterCanvas(
        attempt.w,
        attempt.h,
        lang,
        arabicScript,
        fontPrefs,
        theme,
        namesList
      );
      if (!canvas) continue;
      const blob = await new Promise<Blob | null>((resolve) => {
        try {
          canvas.toBlob((b) => resolve(b), 'image/png');
        } catch {
          resolve(null);
        }
      });
      // Help browser release large backing bitmap memory immediately
      canvas.width = 1;
      canvas.height = 1;
      if (blob && blob.size > 0) {
        return { blob, actualDims: attempt.label };
      }
    } catch {
      // Try next lower resolution fallback cleanly
    }
  }

  return { blob: null, actualDims: '' };
}

export const AsmaulHusnaShareModal: React.FC<AsmaulHusnaShareModalProps> = ({
  lang,
  arabicScript,
  fontPrefs,
  orderedNames,
  onChangeScript,
  onChangeFontPrefs,
  onClose,
}) => {
  const namesList = orderedNames && orderedNames.length > 0 ? orderedNames : ASMAUL_HUSNA;
  const [theme, setTheme] = useState<PosterTheme>('emerald');
  const [resolution, setResolution] = useState<PosterResolution>('ultra');
  const [busyPng, setBusyPng] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [inIframeNotice, setInIframeNotice] = useState(false);
  const cachedShareBlobRef = useRef<{ key: string; blob: Blob } | null>(null);

  const plainCopy = useMemo(() => {
    const header =
      lang === 'bn'
        ? `আল্লাহ তাআলার ৯৯টি নাম (أسماء الله الحسنى · ${arabicScript === 'indopak' ? 'ইন্দো-পাক' : 'উসমানি'} লিপি)`
        : `99 Beautiful Names of Allah (Asmaul Husna · ${arabicScript === 'indopak' ? 'Indo-Pak' : 'Uthmani'})`;
    const body = namesList.map((item, idx) => {
      const ar = arabicScript === 'indopak' ? item.arabicIndopak : item.arabicUthmani;
      const pr = lang === 'bn' ? item.pronunciationBn : item.pronunciationEn;
      const mn = lang === 'bn' ? item.meaningBn : item.meaningEn;
      return `${toLocalizedDigits(idx + 1, lang)}. ${ar} — ${pr} (${mn})`;
    }).join('\n');
    return `${header}\n\n${body}\n\nTadabburul Quran · Vartex Engineering · https://tadabbur.vartexengg.com`;
  }, [lang, arabicScript, namesList]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(plainCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const shareCacheKey = `${lang}|${arabicScript}|${theme}|${fontPrefs.arabicSize}|${fontPrefs.pronSize}|${fontPrefs.meaningSize}|${namesList.map((n) => n.id).join(',')}`;

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      generateAsmaulHusnaA1Blob(
        lang,
        arabicScript,
        fontPrefs,
        theme,
        'standard',
        namesList
      ).then(({ blob }) => {
        if (active && blob) {
          cachedShareBlobRef.current = { key: shareCacheKey, blob };
        }
      }).catch(() => {});
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [shareCacheKey, lang, arabicScript, fontPrefs, theme, namesList]);

  const handleDownloadPng = async () => {
    if (busyPng) return;
    setBusyPng(true);
    setStatusNotice(null);
    setInIframeNotice(false);
    try {
      const { blob, actualDims } = await generateAsmaulHusnaA1Blob(
        lang,
        arabicScript,
        fontPrefs,
        theme,
        resolution,
        namesList
      );
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `tadabbur-99-names-${arabicScript}-${theme}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
        setStatusNotice(
          lang === 'bn'
            ? `কার্ড ইমেজ প্রস্তুত হয়েছে (${actualDims}, ${(blob.size / (1024 * 1024)).toFixed(1)} MB)`
            : `Image ready (${actualDims}, ${(blob.size / (1024 * 1024)).toFixed(1)} MB)`
        );
      }
    } finally {
      setBusyPng(false);
    }
  };

  const handleNativeShare = async () => {
    if (busyPng) return;
    setStatusNotice(null);
    setInIframeNotice(false);
    const cached =
      cachedShareBlobRef.current?.key === shareCacheKey
        ? cachedShareBlobRef.current.blob
        : null;
    if (!cached) setBusyPng(true);
    try {
      const blob =
        cached ??
        (
          await generateAsmaulHusnaA1Blob(
            lang,
            arabicScript,
            fontPrefs,
            theme,
            'standard',
            namesList
          )
        ).blob;
      if (blob) {
        cachedShareBlobRef.current = { key: shareCacheKey, blob };
      }
      const outcome = await shareCardPngWithFallback({
        blob,
        fileName: `tadabbur-99-names-${arabicScript}-${theme}.png`,
        title:
          lang === 'bn'
            ? 'আল্লাহ তাআলার ৯৯টি গুণবাচক নাম'
            : '99 Beautiful Names of Allah',
        text: plainCopy,
        lang,
      });
      if (outcome.notice) {
        setStatusNotice(outcome.notice);
        setInIframeNotice(outcome.inIframe);
      }
    } finally {
      setBusyPng(false);
    }
  };

  const isEmerald = theme === 'emerald';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-4xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300">
              {lang === 'bn'
                ? 'আসমাউল হুসনা · শেয়ার ও প্রিন্ট কার্ড'
                : 'Asmaul Husna · Share & Print Card'}
            </p>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn'
                ? 'আল্লাহ তাআলার ৯৯টি গুণবাচক নাম'
                : 'The 99 Beautiful Names of Allah'}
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

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Controls Bar: Script, Theme, Resolution & Custom Font Sliders */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {lang === 'bn' ? 'আরবি লিপি' : 'Arabic Script'}
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5">
                  {(['uthmani', 'indopak'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => onChangeScript(sc)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        arabicScript === sc
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sc === 'uthmani'
                        ? lang === 'bn'
                          ? 'উসমানি'
                          : 'Uthmani'
                        : lang === 'bn'
                        ? 'ইন্দো-পাক'
                        : 'Indo-Pak'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {lang === 'bn' ? 'পোস্টার থিম' : 'Poster Theme'}
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTheme('emerald')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      theme === 'emerald'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'পান্না ও সোনালি' : 'Emerald & Gold'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('ivory')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      theme === 'ivory'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'প্রিন্ট-সেভার সাদা' : 'Ivory Print'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {lang === 'bn' ? 'ছবির মান' : 'Image Quality'}
                </span>
                <div className="inline-flex rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5">
                  <button
                    type="button"
                    onClick={() => setResolution('ultra')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      resolution === 'ultra'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? '৩০০ DPI প্রিন্ট' : '300 DPI Ultra'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResolution('standard')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      resolution === 'standard'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? '১৫০ DPI (মোবাইল-সেফ)' : '150 DPI Safe'}
                  </button>
                </div>
              </div>
            </div>

            {/* Custom Font Size Controls inside Share Modal */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-amber-300">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="text-xs font-bold">
                  {lang === 'bn'
                    ? 'পোস্টার ও কার্ডের ফন্ট সাইজ সমন্বয়'
                    : 'Customize Poster & Card Font Sizes'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? 'আরবি' : 'Arabic'}
                    </span>
                    <span className="font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                      {fontPrefs.arabicSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={48}
                    value={fontPrefs.arabicSize}
                    onChange={(e) =>
                      onChangeFontPrefs({
                        ...fontPrefs,
                        arabicSize: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? 'বাংলা উচ্চারণ' : 'Pronunciation'}
                    </span>
                    <span className="font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                      {fontPrefs.pronSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={11}
                    max={28}
                    value={fontPrefs.pronSize}
                    onChange={(e) =>
                      onChangeFontPrefs({
                        ...fontPrefs,
                        pronSize: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300">
                      {lang === 'bn' ? 'অর্থ' : 'Meaning'}
                    </span>
                    <span className="font-bold tabular-nums text-emerald-800 dark:text-amber-300">
                      {fontPrefs.meaningSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={26}
                    value={fontPrefs.meaningSize}
                    onChange={(e) =>
                      onChangeFontPrefs({
                        ...fontPrefs,
                        meaningSize: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Live A1 Poster Visual Preview (all 99 names in 9-column poster ratio) */}
          <div
            className={`rounded-2xl border p-4 sm:p-6 shadow-md transition-colors ${
              isEmerald
                ? 'bg-gradient-to-br from-[#072A20] via-[#041B14] to-[#02100B] border-[#C5A049]/60 text-white'
                : 'bg-[#FAF5EA] border-[#A17620]/50 text-[#053B2C]'
            }`}
          >
            <div className="text-center space-y-1 pb-3 mb-3 border-b border-[#C5A049]/35">
              <p
                dir="rtl"
                className={`${
                  arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
                } text-lg sm:text-2xl font-bold ${
                  isEmerald ? 'text-[#ECCB78]' : 'text-[#064E3B]'
                }`}
              >
                {arabicScript === 'indopak'
                  ? 'اَسْمَاءُ اللّٰهِ الْحُسْنٰى'
                  : 'أَسْمَاءُ ٱللَّهِ ٱلْحُسْنَىٰ'}
              </p>
              <p
                className={`text-xs sm:text-sm font-bold ${
                  isEmerald ? 'text-[#ECCB78]' : 'text-[#064E3B]'
                }`}
              >
                {lang === 'bn'
                  ? 'আল্লাহ তাআলার ৯৯টি গুণবাচক নাম'
                  : 'The 99 Beautiful Names of Allah'}
              </p>
            </div>

            <div className="max-h-[290px] overflow-y-auto pr-1">
              <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-9 gap-1.5">
                {namesList.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-1.5 text-center flex flex-col justify-between ${
                      isEmerald
                        ? 'bg-white/[0.04] border-[#C5A049]/25'
                        : 'bg-white/85 border-[#A17620]/30'
                    }`}
                  >
                    <span
                      className={`text-[9px] font-bold tabular-nums text-left leading-none ${
                        isEmerald ? 'text-[#E6C674]' : 'text-[#9A6E18]'
                      }`}
                    >
                      {toLocalizedDigits(idx + 1, lang)}
                    </span>
                    <p
                      dir="rtl"
                      style={{
                        fontSize: `${Math.max(15, Math.round(fontPrefs.arabicSize * 0.64))}px`,
                      }}
                      className={`${
                        arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
                      } font-bold leading-snug my-0.5 ${
                        isEmerald ? 'text-white' : 'text-[#053B2C]'
                      }`}
                    >
                      {arabicScript === 'indopak'
                        ? item.arabicIndopak
                        : item.arabicUthmani}
                    </p>
                    <p
                      style={{
                        fontSize: `${Math.max(11, Math.round(fontPrefs.pronSize * 0.74))}px`,
                      }}
                      className={`font-semibold leading-tight ${
                        isEmerald ? 'text-amber-200' : 'text-emerald-900'
                      }`}
                    >
                      {lang === 'bn' ? item.pronunciationBn : item.pronunciationEn}
                    </p>
                    <p
                      style={{
                        fontSize: `${Math.max(10, Math.round(fontPrefs.meaningSize * 0.74))}px`,
                      }}
                      className={`leading-tight mt-0.5 ${
                        isEmerald ? 'text-emerald-100/80' : 'text-slate-600'
                      }`}
                    >
                      {lang === 'bn' ? item.meaningBn : item.meaningEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <p
              className={`text-[10px] font-semibold tracking-wider text-center pt-3 mt-3 border-t border-[#C5A049]/30 ${
                isEmerald ? 'text-[#E6C674]' : 'text-[#064E3B]'
              }`}
            >
              TADABBURUL QURAN · VARTEX ENGINEERING · tadabbur.vartexengg.com
            </p>
          </div>

          {statusNotice && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200 text-center space-y-2">
              <p className="font-semibold leading-relaxed">{statusNotice}</p>
              {inIframeNotice && (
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

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={busyPng}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {busyPng ? (
                <Printer className="w-4 h-4 shrink-0 animate-pulse" />
              ) : (
                <Download className="w-4 h-4 shrink-0" />
              )}
              <span>
                {busyPng
                  ? lang === 'bn'
                    ? 'হাই-রেজোলিউশন ইমেজ তৈরি হচ্ছে...'
                    : 'Generating Image...'
                  : lang === 'bn'
                  ? 'ইমেজ ডাউনলোড (.png)'
                  : 'Download Image (.png)'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              disabled={busyPng}
              className="min-h-[46px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'শেয়ার করুন' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="min-h-[46px] px-4 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>
                {copied
                  ? lang === 'bn'
                    ? 'সব ৯৯টি নাম কপি হয়েছে ✓'
                    : 'Copied ✓'
                  : lang === 'bn'
                  ? 'টেক্সট কপি'
                  : 'Copy All'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
