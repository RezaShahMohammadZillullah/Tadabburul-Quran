import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Eraser,
  Eye,
  EyeOff,
  Pause,
  PenTool,
  Volume2,
} from 'lucide-react';
import { QaidaLesson, QaidaTile } from '../data/qaidaData';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { playQaidaTileAudio, stopQaidaSpeechSynthesis } from '../utils/qaidaAudio';

interface QaidaTracingPadProps {
  lang: LanguageCode;
  activeLesson: QaidaLesson;
  initialTileId?: string;
  onPracticeTick?: () => void;
}

interface StrokePoint {
  nx: number;
  ny: number;
}

interface SavedStroke {
  points: StrokePoint[];
  color: string;
  width: number;
}

const PEN_COLORS = [
  { id: 'emerald', value: '#059669', labelBn: 'সবুজ কালি', labelEn: 'Emerald Ink' },
  { id: 'gold', value: '#D97706', labelBn: 'সোনালি কালি', labelEn: 'Amber Ink' },
  { id: 'sky', value: '#0284C7', labelBn: 'নীল কালি', labelEn: 'Sky Ink' },
] as const;

const PEN_WIDTHS = [
  { value: 5, labelBn: 'চিকন', labelEn: 'Fine' },
  { value: 8, labelBn: 'মাঝারি', labelEn: 'Medium' },
  { value: 12, labelBn: 'মোটা', labelEn: 'Bold' },
] as const;

export const QaidaTracingPad: React.FC<QaidaTracingPadProps> = ({
  lang,
  activeLesson,
  initialTileId,
  onPracticeTick,
}) => {
  const tiles = activeLesson.tiles;

  const [tileIdx, setTileIdx] = useState<number>(() => {
    if (!initialTileId) return 0;
    const found = tiles.findIndex((t) => t.id === initialTileId);
    return found >= 0 ? found : 0;
  });

  const [showGuide, setShowGuide] = useState(true);
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].value);
  const [penWidth, setPenWidth] = useState<number>(8);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasCssSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const strokesRef = useRef<SavedStroke[]>([]);
  const activeStrokeRef = useRef<SavedStroke | null>(null);
  const isDrawingRef = useRef(false);
  const strokeLoggedRef = useRef(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playSeqRef = useRef(0);

  const activeTile: QaidaTile | undefined = useMemo(
    () => tiles[tileIdx] ?? tiles[0],
    [tiles, tileIdx]
  );

  // Sync tile index when lesson or initialTileId changes
  useEffect(() => {
    if (initialTileId) {
      const idx = tiles.findIndex((t) => t.id === initialTileId);
      if (idx >= 0) {
        setTileIdx(idx);
        return;
      }
    }
    setTileIdx(0);
  }, [activeLesson.id, initialTileId, tiles]);

  const redrawStrokes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvasCssSizeRef.current;
    if (width <= 0 || height <= 0) return;

    ctx.clearRect(0, 0, width, height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;

    for (const stroke of allStrokes) {
      if (stroke.points.length === 0) continue;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;

      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.beginPath();
        ctx.arc(pt.nx * width, pt.ny * height, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(stroke.points[0].nx * width, stroke.points[0].ny * height);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].nx * width, stroke.points[i].ny * height);
      }
      ctx.stroke();
    }
  }, []);

  const clearCanvas = useCallback(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    strokeLoggedRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = canvasCssSizeRef.current;
    ctx.clearRect(0, 0, width || canvas.width, height || canvas.height);
  }, []);

  const stopAudio = useCallback(() => {
    playSeqRef.current += 1;
    stopQaidaSpeechSynthesis();
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlayingAudio(false);
  }, []);

  // Reset canvas and stop audio whenever active lesson or tile changes
  useEffect(() => {
    clearCanvas();
    stopAudio();
  }, [activeLesson.id, activeTile?.id, clearCanvas, stopAudio]);

  useEffect(() => {
    const onAppExit = () => stopAudio();
    window.addEventListener('tadabbur-app-exit', onAppExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', onAppExit);
      stopAudio();
    };
  }, [stopAudio]);

  // Responsive High-DPI canvas sizing with stroke preservation
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncCanvasResolution = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.round(rect.width);
      const cssH = Math.round(rect.height);

      canvasCssSizeRef.current = { width: cssW, height: cssH };
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      redrawStrokes();
    };

    syncCanvasResolution();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => syncCanvasResolution());
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', syncCanvasResolution);
    return () => window.removeEventListener('resize', syncCanvasResolution);
  }, [redrawStrokes]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { nx, ny };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    activeStrokeRef.current = {
      points: [pt],
      color: penColor,
      width: penWidth,
    };

    if (!strokeLoggedRef.current) {
      strokeLoggedRef.current = true;
      onPracticeTick?.();
    }
    redrawStrokes();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    activeStrokeRef.current.points.push(pt);
    redrawStrokes();
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeStrokeRef.current && activeStrokeRef.current.points.length > 0) {
      strokesRef.current.push(activeStrokeRef.current);
    }
    activeStrokeRef.current = null;
    redrawStrokes();
  };

  const playActiveAudio = useCallback(() => {
    if (!activeTile) return;
    if (isPlayingAudio) {
      stopAudio();
      return;
    }

    const el = audioRef.current;
    if (!el) return;

    stopAudio();
    const seq = playSeqRef.current;
    void playQaidaTileAudio({
      el,
      tile: activeTile,
      isCurrentSeq: () => playSeqRef.current === seq,
      onStart: () => setIsPlayingAudio(true),
      onComplete: () => setIsPlayingAudio(false),
      onFailure: () => setIsPlayingAudio(false),
    });
  }, [activeTile, isPlayingAudio, stopAudio]);

  if (!activeTile) return null;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-4">
      <audio ref={audioRef} preload="none" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <PenTool className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
            <span>
              {lang === 'bn' ? 'আঙুল বা মাউসে লেখা অনুশীলন' : 'Arabic Handwriting & Tracing Pad'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {activeTile.bnPronunciation} · {activeTile.makhrajOrRuleBn}
          </p>
        </div>

        {/* Tile Navigation */}
        <div className="flex items-center gap-1.5 text-xs tabular-nums">
          <button
            type="button"
            disabled={tileIdx <= 0}
            onClick={() => setTileIdx((i) => Math.max(0, i - 1))}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'আগের' : 'Prev'}</span>
          </button>

          <span className="px-2 font-semibold text-slate-600 dark:text-slate-300">
            {lang === 'bn'
              ? `${toLocalizedDigits(tileIdx + 1, 'bn')} / ${toLocalizedDigits(tiles.length, 'bn')}`
              : `${tileIdx + 1} / ${tiles.length}`}
          </span>

          <button
            type="button"
            disabled={tileIdx >= tiles.length - 1}
            onClick={() => setTileIdx((i) => Math.min(tiles.length - 1, i + 1))}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
          >
            <span>{lang === 'bn' ? 'পরের' : 'Next'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Toolbar: Audio, Guide Toggle, Colors, Sizes, Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/10">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={playActiveAudio}
            className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isPlayingAudio ? (
              <Pause className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isPlayingAudio
                ? lang === 'bn'
                  ? 'থামান'
                  : 'Stop'
                : lang === 'bn'
                  ? 'শুনুন'
                  : 'Listen'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showGuide
                ? 'bg-white dark:bg-[#132A23] border-emerald-600/40 text-emerald-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-emerald-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            {showGuide ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>
              {showGuide
                ? lang === 'bn'
                  ? 'ছায়া অক্ষর চালু'
                  : 'Guide On'
                : lang === 'bn'
                  ? 'ছায়া অক্ষর বন্ধ'
                  : 'Guide Off'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Pen Color Swatches */}
          <div className="inline-flex items-center gap-1.5">
            {PEN_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={lang === 'bn' ? c.labelBn : c.labelEn}
                onClick={() => setPenColor(c.value)}
                className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                  penColor === c.value
                    ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-amber-300 dark:ring-offset-[#081511] scale-110'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>

          {/* Pen Sizes */}
          <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-[#0D1E19] border border-slate-200 dark:border-emerald-900">
            {PEN_WIDTHS.map((w) => (
              <button
                key={w.value}
                type="button"
                onClick={() => setPenWidth(w.value)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                  penWidth === w.value
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? w.labelBn : w.labelEn}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={clearCanvas}
            className="min-h-[34px] px-3 rounded-lg border border-rose-300 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <Eraser className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'মুছে আবার লিখুন' : 'Clear'}</span>
          </button>
        </div>
      </div>

      {/* Ruled Canvas Tracing Area */}
      <div
        ref={containerRef}
        className="relative w-full h-[270px] sm:h-[320px] rounded-2xl bg-[#FAF8F2] dark:bg-[#07110E] border-2 border-dashed border-emerald-700/30 dark:border-amber-300/30 overflow-hidden select-none"
      >
        {/* Center Crosshairs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-emerald-800/15 dark:border-amber-200/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-emerald-800/15 dark:border-amber-200/15"
        />

        {/* Ghost Arabic Guide */}
        {showGuide && (
          <div
            aria-hidden="true"
            dir="rtl"
            className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center"
          >
            <span className="font-arabic text-[116px] sm:text-[148px] leading-none text-slate-900/10 dark:text-amber-200/15">
              {activeTile.arabic}
            </span>
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="relative z-10 w-full h-full touch-none cursor-crosshair block"
        />
      </div>

      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center">
        {lang === 'bn'
          ? 'ডান দিক থেকে বাঁ দিকে (আরবি লেখার নিয়মে) অক্ষরটির ওপর হাত ঘুরিয়ে লিখুন। লেখা বড় বা ছোট করতে চিকন/মোটা কলম বেছে নিতে পারেন।'
          : 'Trace from right to left following standard Arabic stroke direction. Switch brush sizes or toggle the ghost guide anytime.'}
      </p>
    </div>
  );
};
