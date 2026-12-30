import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Share2, SlidersHorizontal, X } from 'lucide-react';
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

type DuaCardTheme = 'emerald' | 'white';

interface DuaCardOptions {
  showArabic: boolean;
  showTransliteration: boolean;
  showMeaning: boolean;
  theme: DuaCardTheme;
}

interface DuaShareFontPrefs {
  arabicScale: number; // 85..150
  textScale: number; // 90..165
}

const DUA_SHARE_FONT_KEY = 'noor_vartex_dua_share_fonts_v1';
const DUA_SHARE_OPTIONS_KEY = 'noor_vartex_dua_share_options_v1';
const DUA_SHARE_HEADING_KEY = 'noor_vartex_dua_share_heading_v1';

function duaShareHeadingStorageKey(itemId: number | undefined, sectionTitle: string): string | null {
  if (itemId === undefined) return null;
  return `${DUA_SHARE_HEADING_KEY}_${encodeURIComponent(sectionTitle)}_${itemId}`;
}

function loadDuaShareHeading(itemId: number | undefined, sectionTitle: string): string | null {
  const key = duaShareHeadingStorageKey(itemId, sectionTitle);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    return typeof value === 'string' ? value.slice(0, 120) : null;
  } catch {
    return null;
  }
}

function saveDuaShareHeading(itemId: number | undefined, sectionTitle: string, value: string | null): void {
  const key = duaShareHeadingStorageKey(itemId, sectionTitle);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable; current modal state still works.
  }
}
const DEFAULT_OPTIONS: DuaCardOptions = {
  showArabic: true,
  showTransliteration: false,
  showMeaning: true,
  theme: 'emerald',
};

function sanitizeOptions(input: Partial<DuaCardOptions> | null | undefined): DuaCardOptions {
  const showArabic = input?.showArabic ?? DEFAULT_OPTIONS.showArabic;
  const showTransliteration = input?.showTransliteration ?? DEFAULT_OPTIONS.showTransliteration;
  const showMeaning = input?.showMeaning ?? DEFAULT_OPTIONS.showMeaning;
  const theme: DuaCardTheme = input?.theme === 'white' ? 'white' : 'emerald';
  if (!showArabic && !showTransliteration && !showMeaning) {
    return { showArabic: false, showTransliteration: false, showMeaning: true, theme };
  }
  return { showArabic, showTransliteration, showMeaning, theme };
}

function loadOptions(): DuaCardOptions {
  try {
    const raw = localStorage.getItem(DUA_SHARE_OPTIONS_KEY);
    if (raw) return sanitizeOptions(JSON.parse(raw));
  } catch {
    // ignore
  }
  return DEFAULT_OPTIONS;
}

function saveOptions(opts: DuaCardOptions) {
  try {
    localStorage.setItem(DUA_SHARE_OPTIONS_KEY, JSON.stringify(opts));
  } catch {
    // ignore
  }
}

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

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = window.setTimeout(() => resolve(fallback), ms);
    promise
      .then((v) => {
        window.clearTimeout(timer);
        resolve(v);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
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
  arabicScript: ArabicScriptType,
  fontPrefs: DuaShareFontPrefs,
  options: DuaCardOptions
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    // Never wait forever for web fonts (offline / slow network would freeze sharing)
    if (document.fonts?.ready) {
      await withTimeout(document.fonts.ready.then(() => true), 2500, true);
    }
  } catch {
    // proceed with available fonts
  }

  const isEmerald = options.theme === 'emerald';
  const pal = isEmerald
    ? {
        bg: ['#072A20', '#041B14', '#03110D'],
        glow: 'rgba(197, 160, 73, 0.14)',
        frame1: 'rgba(197, 160, 73, 0.5)',
        frame2: 'rgba(197, 160, 73, 0.2)',
        heading: '#E6C674',
        divider: 'rgba(197, 160, 73, 0.45)',
        arabic: '#FFFFFF',
        pron: 'rgba(253, 230, 138, 0.92)',
        meaning: '#E2ECE8',
        footer: 'rgba(197, 160, 73, 0.9)',
        footerSub: 'rgba(203, 213, 225, 0.72)',
      }
    : {
        bg: ['#FFFFFF', '#FFFFFF', '#FFFFFF'],
        glow: 'rgba(255,255,255,0)',
        frame1: 'rgba(6, 95, 70, 0.55)',
        frame2: 'rgba(6, 95, 70, 0.2)',
        heading: '#065F46',
        divider: 'rgba(6, 95, 70, 0.35)',
        arabic: '#053B2C',
        pron: '#0F5132',
        meaning: '#334155',
        footer: '#065F46',
        footerSub: '#64748B',
      };

  const showArabic = options.showArabic && Boolean(arabicText.trim());
  const showPron = options.showTransliteration && Boolean(pronText.trim());
  const showMeaning = options.showMeaning && Boolean(meaningText.trim());

  const width = 1080;
  const padX = 82;
  const contentWidth = width - padX * 2;

  const arLen = arabicText.trim().length;
  const bodyLen = ((showPron ? pronText : '') + ' ' + (showMeaning ? meaningText : '')).trim().length;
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
  const arabicLines = showArabic ? wrapTextLines(mctx, arabicText, contentWidth) : [];
  mctx.font = pronFontSpec;
  const pronLines = showPron ? wrapTextLines(mctx, pronText, contentWidth) : [];
  mctx.font = meaningFontSpec;
  const meaningLines = showMeaning ? wrapTextLines(mctx, `\u201C${meaningText}\u201D`, contentWidth) : [];

  const arabicLineHeight = Math.round(arabicPx * 1.72);
  const pronLineHeight = Math.round(pronPx * 1.52);
  const meaningLineHeight = Math.round(meaningPx * 1.55);

  const sectionGap = 52;
  const blocks: number[] = [];
  if (arabicLines.length) blocks.push(arabicLines.length * arabicLineHeight);
  if (pronLines.length) blocks.push(pronLines.length * pronLineHeight);
  if (meaningLines.length) blocks.push(meaningLines.length * meaningLineHeight);
  const bodyHeight = blocks.reduce((a, b) => a + b, 0) + Math.max(0, blocks.length - 1) * sectionGap;

  const headerHeight = 190;
  const footerHeight = 165;
  const height = Math.min(4200, Math.max(1080, headerHeight + bodyHeight + footerHeight));
  const extraSpace = Math.max(0, height - (headerHeight + bodyHeight + footerHeight));
  const verticalPadOffset = Math.round(extraSpace * 0.42);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, pal.bg[0]);
  grad.addColorStop(0.55, pal.bg[1]);
  grad.addColorStop(1, pal.bg[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (isEmerald) {
    const glow = ctx.createRadialGradient(width * 0.5, height * 0.25, 40, width * 0.5, height * 0.25, 580);
    glow.addColorStop(0, pal.glow);
    glow.addColorStop(1, 'rgba(197, 160, 73, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.strokeStyle = pal.frame1;
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, width - 72, height - 72);
  ctx.strokeStyle = pal.frame2;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.textAlign = 'center';
  if (headingText.trim()) {
    ctx.fillStyle = pal.heading;
    let headingPx = 30;
    ctx.font = `700 ${headingPx}px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif`;
    // Long custom headings shrink to fit one line
    while (headingPx > 18 && ctx.measureText(headingText).width > contentWidth) {
      headingPx -= 2;
      ctx.font = `700 ${headingPx}px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif`;
    }
    ctx.fillText(headingText, width / 2, 118);

    ctx.strokeStyle = pal.divider;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 90, 146);
    ctx.lineTo(width / 2 + 90, 146);
    ctx.stroke();
  }

  let y = 226 + verticalPadOffset;
  const drawDivider = () => {
    const lineY = y - Math.round(sectionGap * 0.55) - 8;
    ctx.strokeStyle = pal.divider;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 140, lineY);
    ctx.lineTo(width / 2 + 140, lineY);
    ctx.stroke();
  };
  let drawn = 0;

  if (arabicLines.length) {
    ctx.fillStyle = pal.arabic;
    ctx.font = arabicFontSpec;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    for (const line of arabicLines) {
      ctx.fillText(line, width / 2, y);
      y += arabicLineHeight;
    }
    drawn++;
  }

  ctx.direction = 'ltr';
  if (pronLines.length) {
    if (drawn) {
      y += sectionGap - 18;
      drawDivider();
      y += 18;
    }
    ctx.fillStyle = pal.pron;
    ctx.font = pronFontSpec;
    for (const line of pronLines) {
      ctx.fillText(line, width / 2, y);
      y += pronLineHeight;
    }
    drawn++;
  }

  if (meaningLines.length) {
    if (drawn) {
      y += sectionGap - 18;
      drawDivider();
      y += 18;
    }
    ctx.fillStyle = pal.meaning;
    ctx.font = meaningFontSpec;
    for (const line of meaningLines) {
      ctx.fillText(line, width / 2, y);
      y += meaningLineHeight;
    }
  }

  const footerY = height - 92;
  ctx.fillStyle = pal.footer;
  ctx.font = '700 22px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('TADABBURUL QURAN  \u00B7  VARTEX ENGINEERING', width / 2, footerY);
  ctx.fillStyle = pal.footerSub;
  ctx.font = '500 18px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${subLabel}  \u00B7  tadabbur.vartexengg.com`, width / 2, footerY + 34);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

const APP_URL = 'https://tadabbur.vartexengg.com';

export const DuaShareModal: React.FC<DuaShareModalProps> = ({
  lang,
  item,
  sectionTitle,
  arabicScript = 'uthmani',
  onClose,
}) => {
  const bn = lang === 'bn';
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showFonts, setShowFonts] = useState(false);
  const [showApps, setShowApps] = useState(false);
  // null = default heading, '' = no heading, otherwise the user's own text
  const [customHeading, setCustomHeading] = useState<string | null>(() => loadDuaShareHeading(item?.id, sectionTitle));
  useEffect(() => {
    setCustomHeading(loadDuaShareHeading(item?.id, sectionTitle));
  }, [item?.id, sectionTitle]);
  const updateCustomHeading = useCallback((value: string | null) => {
    setCustomHeading(value);
    saveDuaShareHeading(item?.id, sectionTitle, value);
  }, [item?.id, sectionTitle]);
  const [options, setOptions] = useState<DuaCardOptions>(() => loadOptions());
  const [fontPrefs, setFontPrefs] = useState<DuaShareFontPrefs>(() => loadDuaShareFontPrefs());
  const [shareNotice, setShareNotice] = useState<{ text: string; inIframe: boolean } | null>(null);
  const cachedBlobRef = useRef<{ key: string; blob: Blob } | null>(null);
  const appsRef = useRef<HTMLDivElement | null>(null);

  const updateFontPrefs = (next: DuaShareFontPrefs) => {
    setFontPrefs(next);
    try {
      localStorage.setItem(DUA_SHARE_FONT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const updateOptions = useCallback((updater: (prev: DuaCardOptions) => DuaCardOptions) => {
    setOptions((prev) => {
      const next = sanitizeOptions(updater(prev));
      saveOptions(next);
      return next;
    });
  }, []);

  const data = useMemo(() => {
    if (!item) return null;
    const arabicText =
      arabicScript === 'indopak' && item.arabicIndopak ? item.arabicIndopak : item.arabicUthmani || '';
    const refLabel = (bn ? item.refBn : item.refEn) || '';
    const titleLabel = (bn ? item.titleBn : item.titleEn) || sectionTitle || '';
    const headingText = titleLabel ? `${titleLabel}  \u00B7  ${refLabel}` : refLabel;
    const headingDisplay = titleLabel ? `${titleLabel} \u00B7 ${refLabel}` : refLabel;
    const pronText = (bn ? item.pronunciationBn : item.pronunciationEn) || '';
    const meaningText = (bn ? item.meaningBn : item.meaningEn) || '';
    const subLabel = bn
      ? 'তাদাব্বুরুল কুরআন \u00B7 দুআ ও আজকার'
      : 'Tadabburul Quran \u00B7 Duas & Azkar';
    const plainHeader = titleLabel ? `${titleLabel} (${refLabel})` : refLabel;
    return {
      arabicText,
      headingText,
      headingDisplay,
      plainHeader,
      pronText,
      meaningText,
      subLabel,
    };
  }, [item, bn, arabicScript, sectionTitle]);

  const finalHeading = customHeading === null ? data?.headingDisplay ?? '' : customHeading.trim();
  const hasTranslit = Boolean(data?.pronText?.trim());
  const effective: DuaCardOptions = hasTranslit
    ? options
    : sanitizeOptions({ ...options, showTransliteration: false });

  // Plain text follows what is selected on the card
  const plainCopy = useMemo(() => {
    if (!data) return '';
    const parts: string[] = finalHeading ? [finalHeading] : [];
    if (effective.showArabic && data.arabicText) parts.push(data.arabicText);
    if (effective.showTransliteration && data.pronText) parts.push(data.pronText);
    if (effective.showMeaning && data.meaningText) parts.push(`\u201C${data.meaningText}\u201D`);
    parts.push(`Tadabburul Quran \u00B7 ${APP_URL}`);
    return parts.join('\n\n');
  }, [data, finalHeading, effective.showArabic, effective.showTransliteration, effective.showMeaning]);

  const safeKey = String(item?.verseKey || item?.id || 'dua').replace(/[^a-zA-Z0-9_-]+/g, '-');
  const cacheKey = [
    safeKey,
    lang,
    arabicScript,
    fontPrefs.arabicScale,
    fontPrefs.textScale,
    effective.showArabic ? 1 : 0,
    effective.showTransliteration ? 1 : 0,
    effective.showMeaning ? 1 : 0,
    effective.theme,
    finalHeading,
  ].join('|');

  const render = useCallback(
    () =>
      data
        ? generateDuaCardBlob(
            data.arabicText,
            data.pronText,
            data.meaningText,
            finalHeading,
            data.subLabel,
            arabicScript,
            fontPrefs,
            {
              showArabic: effective.showArabic,
              showTransliteration: effective.showTransliteration,
              showMeaning: effective.showMeaning,
              theme: effective.theme,
            }
          )
        : Promise.resolve(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cacheKey, data]
  );

  // Generate the card as soon as the modal opens or its customization changes.
  // The Share button stays disabled until this blob is ready, preserving the tap gesture.
  useEffect(() => {
    if (!item || !data) return;
    let active = true;
    setBusy(true);
    render()
      .then((blob) => {
        if (active && blob) cachedBlobRef.current = { key: cacheKey, blob };
      })
      .catch(() => {})
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [item, data, cacheKey, render]);

  if (!item || !data) return null;

  const getBlob = async (): Promise<Blob | null> => {
    if (cachedBlobRef.current?.key === cacheKey) return cachedBlobRef.current.blob;
    const blob = await withTimeout(render(), 8000, null as Blob | null);
    if (blob) cachedBlobRef.current = { key: cacheKey, blob };
    return blob;
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(plainCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleDownloadPng = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await getBlob();
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `tadabbur-dua-${safeKey}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    } finally {
      setBusy(false);
    }
  };


  // Opens the list of apps instantly (no canvas work, nothing async) so this tap can never freeze the screen
  const handleShareTap = () => {
    setShareNotice(null);
    setShowApps(true);
    window.setTimeout(() => {
      try {
        appsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch {
        // ignore
      }
    }, 60);
  };

  // Uses only the pre-rendered PNG; no asynchronous canvas work occurs in the tap handler.
  const handleNativeShare = () => {
    if (busy) return;
    setShareNotice(null);
    const blob = cachedBlobRef.current?.key === cacheKey ? cachedBlobRef.current.blob : null;
    if (!blob) return;
    void shareCardPngWithFallback({
      blob,
      fileName: `tadabbur-dua-${safeKey}.png`,
      title: data.plainHeader,
      text: plainCopy,
      shareUrl: APP_URL,
      lang,
    }).then((outcome) => {
      if (outcome.notice) setShareNotice({ text: outcome.notice, inIframe: outcome.inIframe });
    }).catch(() => {
      setShowApps(true);
      setShareNotice({
        text: bn ? 'শেয়ার মেনু খোলা যায়নি। নিচের অ্যাপ বাটন ব্যবহার করুন।' : 'Could not open the share menu. Please use the app buttons below.',
        inIframe: false,
      });
    });
  };

  const enc = encodeURIComponent;
  const shareText = plainCopy;
  const appLinks: { key: string; label: string; href: string; color: string }[] = [
    { key: 'wa', label: 'WhatsApp', href: `https://wa.me/?text=${enc(shareText)}`, color: 'bg-[#25D366] text-white' },
    {
      key: 'ms',
      label: 'Messenger',
      href: `fb-messenger://share/?link=${enc(APP_URL)}`,
      color: 'bg-[#0A7CFF] text-white',
    },
    {
      key: 'fb',
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${enc(APP_URL)}&quote=${enc(shareText)}`,
      color: 'bg-[#1877F2] text-white',
    },
    {
      key: 'tg',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${enc(APP_URL)}&text=${enc(shareText)}`,
      color: 'bg-[#229ED9] text-white',
    },
    {
      key: 'x',
      label: 'X',
      href: `https://twitter.com/intent/tweet?text=${enc(shareText.slice(0, 240))}&url=${enc(APP_URL)}`,
      color: 'bg-slate-900 text-white',
    },
    {
      key: 'mail',
      label: bn ? 'ইমেইল' : 'Email',
      href: `mailto:?subject=${enc(data.plainHeader)}&body=${enc(shareText)}`,
      color: 'bg-slate-600 text-white',
    },
  ];

  const isPreset = (ar: boolean, tr: boolean, mn: boolean) =>
    effective.showArabic === ar && effective.showTransliteration === tr && effective.showMeaning === mn;
  const activeCount =
    (effective.showArabic ? 1 : 0) + (effective.showTransliteration ? 1 : 0) + (effective.showMeaning ? 1 : 0);

  const toggleField = (field: 'showArabic' | 'showTransliteration' | 'showMeaning') => {
    updateOptions((prev) => {
      const next = { ...prev, [field]: !prev[field] };
      if (!next.showArabic && !next.showTransliteration && !next.showMeaning) return prev;
      return next;
    });
  };
  const applyPreset = (showArabic: boolean, showTransliteration: boolean, showMeaning: boolean) =>
    updateOptions((prev) => ({ ...prev, showArabic, showTransliteration, showMeaning }));

  const presets = [
    { label: bn ? 'সব ৩টি' : 'All 3', ar: true, tr: true, mn: true, needsTr: true },
    { label: bn ? 'আরবি + অর্থ' : 'Arabic + Meaning', ar: true, tr: false, mn: true, needsTr: false },
    { label: bn ? 'উচ্চারণ + অর্থ' : 'Translit + Meaning', ar: false, tr: true, mn: true, needsTr: true },
    { label: bn ? 'শুধু আরবি' : 'Arabic only', ar: true, tr: false, mn: false, needsTr: false },
    { label: bn ? 'শুধু উচ্চারণ' : 'Translit only', ar: false, tr: true, mn: false, needsTr: true },
    { label: bn ? 'শুধু অর্থ' : 'Meaning only', ar: false, tr: false, mn: true, needsTr: false },
  ].filter((p) => !p.needsTr || hasTranslit);

  const isWhite = effective.theme === 'white';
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
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-700 dark:text-amber-300 tabular-nums truncate">
              {data.headingDisplay}
            </p>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {bn ? 'দোয়া কার্ড কাস্টমাইজ, শেয়ার ও সংরক্ষণ' : 'Customize, Share & Save Dua Card'}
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
          {/* Customization panel */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#07110E] border border-emerald-950/10 dark:border-emerald-200/10 p-3.5 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {bn ? 'কার্ডে যা থাকবে' : 'Card contents'}
                </span>
                <span className="text-[0.75rem] text-slate-500 dark:text-slate-400">
                  {bn ? 'অন্তত একটি অংশ নির্বাচন করা বাধ্যতামূলক' : 'Select at least one part'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((preset) => {
                  const active = isPreset(preset.ar, preset.tr, preset.mn);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset.ar, preset.tr, preset.mn)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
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

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-emerald-950/10 dark:border-emerald-200/10">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { key: 'showArabic', label: bn ? 'আরবি' : 'Arabic', visible: true },
                    { key: 'showTransliteration', label: bn ? 'উচ্চারণ' : 'Translit', visible: hasTranslit },
                    { key: 'showMeaning', label: bn ? 'অর্থ' : 'Meaning', visible: true },
                  ] as const
                )
                  .filter((f) => f.visible)
                  .map((field) => {
                    const checked = effective[field.key];
                    const locked = checked && activeCount === 1;
                    return (
                      <button
                        key={field.key}
                        type="button"
                        disabled={locked}
                        onClick={() => toggleField(field.key)}
                        aria-pressed={checked}
                        className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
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

              <div className="inline-flex rounded-xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/15 p-0.5">
                <button
                  type="button"
                  onClick={() => updateOptions((prev) => ({ ...prev, theme: 'emerald' }))}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    !isWhite ? 'bg-emerald-700 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {bn ? 'পান্না ও সোনালি' : 'Emerald & Gold'}
                </button>
                <button
                  type="button"
                  onClick={() => updateOptions((prev) => ({ ...prev, theme: 'white' }))}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isWhite ? 'bg-emerald-700 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {bn ? 'সাদা (কালি সাশ্রয়ী)' : 'White (ink saver)'}
                </button>
              </div>
            </div>

            {/* Heading editor */}
            <div className="pt-2 border-t border-emerald-950/10 dark:border-emerald-200/10 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="dua-card-heading"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  {bn ? 'কার্ডের হেডিং' : 'Card heading'}
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => updateCustomHeading('')}
                    className="text-[0.75rem] font-semibold text-slate-500 dark:text-slate-400 underline cursor-pointer min-h-[28px]"
                  >
                    {bn ? 'হেডিং বাদ দিন' : 'No heading'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCustomHeading(null)}
                    className="text-[0.75rem] font-semibold text-emerald-800 dark:text-amber-300 underline cursor-pointer min-h-[28px]"
                  >
                    {bn ? 'ডিফল্ট' : 'Default'}
                  </button>
                </div>
              </div>
              <input
                id="dua-card-heading"
                type="text"
                value={customHeading === null ? data.headingDisplay : customHeading}
                onChange={(e) => updateCustomHeading(e.target.value.slice(0, 120))}
                maxLength={120}
                placeholder={bn ? 'যেমন: আজকের দোয়া' : 'e.g. Dua of the day'}
                className="w-full min-h-[42px] px-3 rounded-lg border border-emerald-950/15 dark:border-emerald-200/15 bg-white dark:bg-[#0E1D18] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>

            {/* Font sizes (collapsible) */}
            <div className="pt-2 border-t border-emerald-950/10 dark:border-emerald-200/10">
              <button
                type="button"
                onClick={() => setShowFonts((v) => !v)}
                aria-expanded={showFonts}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-amber-300 cursor-pointer min-h-[32px]"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{bn ? 'ফন্ট সাইজ' : 'Font size'}</span>
              </button>
              {showFonts && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[0.75rem]">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {bn ? 'আরবি ফন্ট সাইজ' : 'Arabic Text Size'}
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
                      onChange={(e) => updateFontPrefs({ ...fontPrefs, arabicScale: Number(e.target.value) })}
                      className="w-full accent-emerald-700 cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[0.75rem]">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {bn ? 'বাংলা / ইংরেজি ফন্ট সাইজ' : 'Meaning & Translit Size'}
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
                      onChange={(e) => updateFontPrefs({ ...fontPrefs, textScale: Number(e.target.value) })}
                      className="w-full accent-emerald-700 cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Live preview */}
          <div
            className={`rounded-2xl border p-6 text-center space-y-3.5 shadow-md ${
              isWhite
                ? 'bg-white border-emerald-800/40'
                : 'bg-gradient-to-br from-[#072A20] via-[#041B14] to-[#03110D] border-[#C5A049]/45'
            }`}
          >
            {finalHeading && (
              <>
                <p
                  className={`text-xs sm:text-sm font-bold tracking-wide tabular-nums break-words ${
                    isWhite ? 'text-emerald-800' : 'text-[#E6C674]'
                  }`}
                >
                  {finalHeading}
                </p>
                <div className={`w-16 h-px mx-auto ${isWhite ? 'bg-emerald-800/35' : 'bg-[#C5A049]/45'}`} />
              </>
            )}

            {effective.showArabic && data.arabicText && (
              <p
                dir="rtl"
                style={{ fontSize: `${previewArabicPx}px`, lineHeight: 1.95 }}
                className={`${arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'} ${
                  isWhite ? 'text-[#053B2C]' : 'text-white'
                }`}
              >
                {data.arabicText}
              </p>
            )}
            {effective.showTransliteration && data.pronText && (
              <p
                style={{ fontSize: `${previewPronPx}px`, lineHeight: 1.65 }}
                className={`font-medium ${isWhite ? 'text-emerald-900' : 'text-amber-200/90'}`}
              >
                {data.pronText}
              </p>
            )}
            {effective.showMeaning && data.meaningText && (
              <>
                {(effective.showArabic || effective.showTransliteration) && (
                  <div className={`w-24 h-px mx-auto ${isWhite ? 'bg-emerald-800/30' : 'bg-[#C5A049]/45'}`} />
                )}
                <p
                  style={{ fontSize: `${previewMeaningPx}px`, lineHeight: 1.68 }}
                  className={isWhite ? 'text-slate-700' : 'text-emerald-50/90'}
                >
                  {'\u201C'}
                  {data.meaningText}
                  {'\u201D'}
                </p>
              </>
            )}
            <p
              className={`text-[0.75rem] font-semibold tracking-wider pt-1 ${
                isWhite ? 'text-emerald-800' : 'text-[#C5A049]'
              }`}
            >
              TADABBURUL QURAN {'\u00B7'} VARTEX ENGINEERING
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
                  <span>{bn ? 'নতুন ট্যাবে খুলে OS শেয়ার মেনু চালু করুন' : 'Open App in New Tab for OS Share Menu'}</span>
                </a>
              )}
            </div>
          )}

          {/* Share apps list (shown when the device has no native share sheet, or on demand) */}
          {showApps && (
            <div
              ref={appsRef}
              className="rounded-2xl border border-emerald-950/10 dark:border-emerald-200/15 bg-slate-50 dark:bg-[#07110E] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {bn ? 'শুধু লেখা ও লিঙ্ক পাঠান' : 'Send text & link only'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowApps(false)}
                  aria-label="Hide"
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-emerald-950 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {appLinks.map((app) => (
                  <a
                    key={app.key}
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center text-center ${app.color}`}
                  >
                    {app.label}
                  </a>
                ))}
              </div>
              <p className="text-[0.75rem] leading-relaxed text-slate-500 dark:text-slate-400">
                {bn
                  ? 'এই বাটনগুলো শুধু দোয়ার লেখা ও লিঙ্ক পাঠায়। ছবিসহ পাঠাতে উপরের “শেয়ার করুন” বাটন চাপুন।'
                  : 'These buttons send the dua text and link. To send the card image, download it first and attach it in the app.'}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={busy}
              className="flex-1 min-w-[140px] min-h-[46px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{bn ? 'কার্ড ডাউনলোড (.png)' : 'Download Card (.png)'}</span>
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              disabled={busy}
              className="min-h-[46px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-emerald-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{busy ? (bn ? 'ছবি তৈরি হচ্ছে…' : 'Preparing…') : bn ? 'শেয়ার করুন' : 'Share'}</span>
            </button>

            <button
              type="button"
              onClick={copyText}
              className="min-h-[46px] px-4 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-slate-700 dark:text-slate-200 hover:bg-emerald-950/5 dark:hover:bg-emerald-100/10 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? (bn ? 'কপি হয়েছে ✓' : 'Copied ✓') : bn ? 'টেক্সট কপি' : 'Copy Text'}</span>
            </button>
          </div>

          {!showApps && (
            <button
              type="button"
              onClick={handleShareTap}
              className="w-full text-center text-xs font-semibold text-slate-500 dark:text-slate-400 underline min-h-[32px] cursor-pointer"
            >
              {bn ? 'শুধু লেখা পাঠান (WhatsApp, Messenger, Facebook)' : 'Send text only (WhatsApp, Messenger, Facebook)'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
