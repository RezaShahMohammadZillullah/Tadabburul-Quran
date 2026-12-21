import { formatSurahDisplayName } from '../data/surahNamesBn';
import { ArabicScriptType, LanguageCode, QuranVerse, QuranWord, SurahSummary } from '../types/app';
import { toLocalizedDigits } from './astronomy';
import { sanitizeIndoPakText } from './tajweed';

export type AyahCardTheme = 'emerald' | 'white';

export interface AyahCardOptions {
  showArabic: boolean;
  showTransliteration: boolean;
  showMeaning: boolean;
  theme: AyahCardTheme;
  /** null = default reference heading; empty string = hide; otherwise custom text. */
  customHeading?: string | null;
}

export interface SharedAyahCardRequest {
  verseKey: string;
  options: AyahCardOptions;
  arabicScript: ArabicScriptType;
  lang: LanguageCode;
  useWaqfPronunciation: boolean;
}

const PREFS_STORAGE_KEY = 'tadabbur_ayah_share_prefs_v1';

export const DEFAULT_AYAH_CARD_OPTIONS: AyahCardOptions = {
  showArabic: true,
  showTransliteration: false,
  showMeaning: true,
  theme: 'emerald',
  customHeading: null,
};

export function sanitizeAyahCardOptions(
  input: Partial<AyahCardOptions> | null | undefined
): AyahCardOptions {
  const showArabic = input?.showArabic ?? DEFAULT_AYAH_CARD_OPTIONS.showArabic;
  const showTransliteration =
    input?.showTransliteration ?? DEFAULT_AYAH_CARD_OPTIONS.showTransliteration;
  const showMeaning = input?.showMeaning ?? DEFAULT_AYAH_CARD_OPTIONS.showMeaning;
  const theme: AyahCardTheme = input?.theme === 'white' ? 'white' : 'emerald';
  const customHeading = typeof input?.customHeading === 'string'
    ? input.customHeading.slice(0, 120)
    : null;

  // Ensure at least one content section is always selected
  if (!showArabic && !showTransliteration && !showMeaning) {
    return {
      showArabic: false,
      showTransliteration: false,
      showMeaning: true,
      theme,
      customHeading,
    };
  }
  return { showArabic, showTransliteration, showMeaning, theme, customHeading };
}

export function loadAyahCardPrefs(): AyahCardOptions {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_AYAH_CARD_OPTIONS;
    return sanitizeAyahCardOptions(JSON.parse(raw));
  } catch {
    return DEFAULT_AYAH_CARD_OPTIONS;
  }
}

export function saveAyahCardPrefs(opts: AyahCardOptions): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(sanitizeAyahCardOptions(opts)));
  } catch {
    // ignore storage failures
  }
}

export function getVerseArabicText(
  verse: QuranVerse,
  arabicScript: ArabicScriptType = 'uthmani'
): string {
  return arabicScript === 'indopak' && verse.textIndopak
    ? sanitizeIndoPakText(verse.textIndopak)
    : verse.textUthmani;
}

export function getVerseTransliterationText(
  verse: QuranVerse,
  lang: LanguageCode,
  useWaqfPronunciation = true
): string {
  const words = (verse.words || []).filter((w) => w.charTypeName !== 'end');
  if (words.length === 0) return '';

  const getWordBn = (word: QuranWord) =>
    useWaqfPronunciation
      ? word.transliterationBnWaqf || word.transliterationBn
      : word.transliterationBn;

  let combined = '';
  for (const w of words) {
    const raw =
      lang === 'bn'
        ? getWordBn(w) || w.transliterationEn
        : w.transliterationEn;
    if (!raw) continue;
    const joinsPrev = raw.startsWith('\u2060');
    const clean = raw.replace(/^\u2060/, '').trim();
    if (!clean) continue;
    if (!combined) {
      combined = clean;
    } else if (joinsPrev && lang === 'bn') {
      combined += clean;
    } else {
      combined += ` ${clean}`;
    }
  }
  return combined.replace(/\s+/g, ' ').trim();
}

export function getVerseMeaningText(verse: QuranVerse, lang: LanguageCode): string {
  return (lang === 'bn' ? verse.bnSegments : verse.enSegments)
    .filter((s) => s.type === 'text')
    .map((s) => s.content)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSharedCardUrl(
  verseKey: string,
  options: AyahCardOptions,
  arabicScript: ArabicScriptType,
  lang: LanguageCode,
  useWaqfPronunciation = true
): string {
  const baseUrl =
    typeof window !== 'undefined' && window.location.protocol.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://tadabbur.vartexengg.com/';

  const params = new URLSearchParams();
  params.set('sharedCard', verseKey);
  params.set('ar', options.showArabic ? '1' : '0');
  params.set('tr', options.showTransliteration ? '1' : '0');
  params.set('mn', options.showMeaning ? '1' : '0');
  params.set('theme', options.theme);
  if (options.customHeading !== null && options.customHeading !== undefined) {
    params.set('heading', options.customHeading);
  }
  params.set('script', arabicScript);
  params.set('lang', lang);
  if (lang === 'bn') {
    params.set('waqf', useWaqfPronunciation ? '1' : '0');
  }
  return `${baseUrl}?${params.toString()}`;
}

export function parseSharedCardParams(search: string): SharedAyahCardRequest | null {
  try {
    const params = new URLSearchParams(search);
    const verseKey = (params.get('sharedCard') || '').trim();
    if (!/^\d{1,3}:\d{1,3}$/.test(verseKey)) return null;
    const [chStr, vStr] = verseKey.split(':');
    const ch = Number(chStr);
    const vs = Number(vStr);
    if (ch < 1 || ch > 114 || vs < 1) return null;

    const options = sanitizeAyahCardOptions({
      showArabic: params.get('ar') !== '0',
      showTransliteration: params.get('tr') === '1',
      showMeaning: params.get('mn') !== '0',
      theme: params.get('theme') === 'white' ? 'white' : 'emerald',
      customHeading: params.has('heading') ? (params.get('heading') || '').slice(0, 120) : null,
    });

    const arabicScript: ArabicScriptType =
      params.get('script') === 'indopak' ? 'indopak' : 'uthmani';
    const lang: LanguageCode = params.get('lang') === 'en' ? 'en' : 'bn';
    const useWaqfPronunciation = params.get('waqf') !== '0';

    return { verseKey, options, arabicScript, lang, useWaqfPronunciation };
  } catch {
    return null;
  }
}

export interface AyahCardContentData {
  arabicText: string;
  translitText: string;
  meaningText: string;
  surahLabel: string;
  refLabel: string;
  translatorLabel: string;
}

export function buildAyahCardContentData(
  verse: QuranVerse,
  chapter: SurahSummary | null,
  lang: LanguageCode,
  arabicScript: ArabicScriptType = 'uthmani',
  useWaqfPronunciation = true
): AyahCardContentData {
  const arabicText = getVerseArabicText(verse, arabicScript);
  const translitText = getVerseTransliterationText(verse, lang, useWaqfPronunciation);
  const meaningText = getVerseMeaningText(verse, lang);
  const surahLabel = chapter
    ? formatSurahDisplayName(chapter, lang)
    : `${lang === 'bn' ? 'সূরা' : 'Surah'} ${toLocalizedDigits(verse.verseKey.split(':')[0], lang)}`;
  const refLabel = toLocalizedDigits(verse.verseKey, lang);
  const translatorLabel = lang === 'bn' ? verse.bnAuthor : verse.enAuthor;

  return {
    arabicText,
    translitText,
    meaningText,
    surahLabel,
    refLabel,
    translatorLabel,
  };
}

export function buildPlainShareText(
  content: AyahCardContentData,
  options: AyahCardOptions,
  shareUrl: string
): string {
  const parts: string[] = [];
  if (options.showArabic && content.arabicText) {
    parts.push(content.arabicText);
  }
  if (options.showTransliteration && content.translitText) {
    parts.push(content.translitText);
  }
  if (options.showMeaning && content.meaningText) {
    parts.push(`“${content.meaningText}”`);
  }
  const attribution = options.showMeaning
    ? `— ${content.surahLabel} (${content.refLabel}) · ${content.translatorLabel}`
    : `— ${content.surahLabel} (${content.refLabel})`;

  parts.push(attribution);
  parts.push(`Tadabburul Quran · ${shareUrl}`);
  return parts.join('\n\n');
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

export async function generateAyahCardBlob(
  content: AyahCardContentData,
  options: AyahCardOptions,
  arabicScript: ArabicScriptType = 'uthmani'
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    await document.fonts?.ready;
  } catch {
    // proceed with loaded fonts
  }

  const normalized = sanitizeAyahCardOptions(options);
  const isWhite = normalized.theme === 'white';

  const width = 1080;
  const padX = 82;
  const contentWidth = width - padX * 2;

  const includeArabic = normalized.showArabic && Boolean(content.arabicText);
  const includeTranslit = normalized.showTransliteration && Boolean(content.translitText);
  const includeMeaning = normalized.showMeaning && Boolean(content.meaningText);

  const activeSectionsCount =
    (includeArabic ? 1 : 0) + (includeTranslit ? 1 : 0) + (includeMeaning ? 1 : 0);
  const totalBodyChars =
    (includeArabic ? content.arabicText.length : 0) +
    (includeTranslit ? content.translitText.length : 0) +
    (includeMeaning ? content.meaningText.length : 0);
  const sizeBoost =
    activeSectionsCount === 1
      ? totalBodyChars < 180
        ? 1.38
        : 1.2
      : activeSectionsCount === 2
      ? totalBodyChars < 240
        ? 1.25
        : 1.12
      : totalBodyChars < 260
      ? 1.18
      : 1.05;

  const arabicPx = Math.round(48 * sizeBoost);
  const translitPx = Math.round(30 * sizeBoost);
  const meaningPx = Math.round(33 * sizeBoost);

  const arabicFontSpec =
    arabicScript === 'indopak'
      ? `600 ${arabicPx}px "Scheherazade New", "Amiri", serif`
      : `600 ${arabicPx}px "Amiri", "Scheherazade New", serif`;
  const translitFontSpec = `italic 600 ${translitPx}px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif`;
  const meaningFontSpec = `500 ${meaningPx}px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif`;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;

  mctx.font = arabicFontSpec;
  const arabicLines = includeArabic
    ? wrapTextLines(mctx, content.arabicText, contentWidth)
    : [];

  mctx.font = translitFontSpec;
  const translitLines = includeTranslit
    ? wrapTextLines(mctx, content.translitText, contentWidth)
    : [];

  mctx.font = meaningFontSpec;
  const meaningLines = includeMeaning
    ? wrapTextLines(mctx, `“${content.meaningText}”`, contentWidth)
    : [];

  const arabicLineHeight = Math.round(arabicPx * 1.72);
  const translitLineHeight = Math.round(translitPx * 1.56);
  const meaningLineHeight = Math.round(meaningPx * 1.56);
  const headerHeight = 195;
  const footerHeight = 170;

  let bodyHeight = 0;
  const sections: Array<'arabic' | 'translit' | 'meaning'> = [];
  if (arabicLines.length > 0) sections.push('arabic');
  if (translitLines.length > 0) sections.push('translit');
  if (meaningLines.length > 0) sections.push('meaning');

  if (arabicLines.length > 0) bodyHeight += arabicLines.length * arabicLineHeight;
  if (translitLines.length > 0) bodyHeight += translitLines.length * translitLineHeight;
  if (meaningLines.length > 0) bodyHeight += meaningLines.length * meaningLineHeight;
  if (sections.length > 1) {
    bodyHeight += (sections.length - 1) * 76;
  }

  const height = Math.max(920, headerHeight + bodyHeight + footerHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (isWhite) {
    // Ink-Saver White Paper Palette
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(36, 36, width - 72, height - 72);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, 48, width - 96, height - 96);
  } else {
    // Deep Emerald & Gold Palette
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
  }

  // Editable card heading (null = default reference; empty = hidden).
  const cardHeading = normalized.customHeading === null || normalized.customHeading === undefined
    ? `${content.surahLabel}  ·  ${content.refLabel}`
    : normalized.customHeading;
  if (cardHeading) {
    ctx.textAlign = 'center';
    ctx.fillStyle = isWhite ? '#065F46' : '#E6C674';
    ctx.font = '700 28px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';
    const headingLines = wrapTextLines(ctx, cardHeading, contentWidth);
    let headingY = 118 - ((headingLines.length - 1) * 34) / 2;
    for (const line of headingLines) {
      ctx.fillText(line, width / 2, headingY);
      headingY += 34;
    }
    ctx.strokeStyle = isWhite ? '#CBD5E1' : 'rgba(197, 160, 73, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 90, 146 + Math.max(0, headingLines.length - 1) * 17);
    ctx.lineTo(width / 2 + 90, 146 + Math.max(0, headingLines.length - 1) * 17);
    ctx.stroke();
  }

  // Vertically center sections comfortably inside body area
  const availableBody = height - headerHeight - footerHeight;
  let y = headerHeight + Math.max(24, (availableBody - bodyHeight) / 2) + 28;

  const drawDivider = (curY: number) => {
    ctx.direction = 'ltr';
    ctx.strokeStyle = isWhite ? '#CBD5E1' : 'rgba(197, 160, 73, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 130, curY);
    ctx.lineTo(width / 2 + 130, curY);
    ctx.stroke();
  };

  sections.forEach((sec, idx) => {
    if (idx > 0) {
      drawDivider(y - 46);
    }

    if (sec === 'arabic') {
      ctx.fillStyle = isWhite ? '#0F172A' : '#FFFFFF';
      ctx.font = arabicFontSpec;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      for (const line of arabicLines) {
        ctx.fillText(line, width / 2, y);
        y += arabicLineHeight;
      }
      y += 42;
    } else if (sec === 'translit') {
      ctx.direction = 'ltr';
      ctx.fillStyle = isWhite ? '#047857' : '#FDE68A';
      ctx.font = translitFontSpec;
      ctx.textAlign = 'center';
      for (const line of translitLines) {
        ctx.fillText(line, width / 2, y);
        y += translitLineHeight;
      }
      y += 46;
    } else if (sec === 'meaning') {
      ctx.direction = 'ltr';
      ctx.fillStyle = isWhite ? '#1E293B' : '#E2ECE8';
      ctx.font = meaningFontSpec;
      ctx.textAlign = 'center';
      for (const line of meaningLines) {
        ctx.fillText(line, width / 2, y);
        y += meaningLineHeight;
      }
      y += 44;
    }
  });

  // Footer Attribution
  ctx.direction = 'ltr';
  const footerY = height - 92;
  ctx.fillStyle = isWhite ? '#0F172A' : 'rgba(197, 160, 73, 0.9)';
  ctx.font = '700 22px "Plus Jakarta Sans", "Noto Sans Bengali", sans-serif';
  ctx.fillText('TADABBURUL QURAN  ·  VARTEX ENGINEERING', width / 2, footerY);

  ctx.fillStyle = isWhite ? '#475569' : 'rgba(203, 213, 225, 0.72)';
  ctx.font = '500 18px "Noto Sans Bengali", "Plus Jakarta Sans", sans-serif';
  const subFooter = includeMeaning
    ? `${content.translatorLabel}  ·  tadabbur.vartexengg.com`
    : 'tadabbur.vartexengg.com';
  ctx.fillText(subFooter, width / 2, footerY + 34);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
