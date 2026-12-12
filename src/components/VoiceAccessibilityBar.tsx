import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GripHorizontal, Mic, MicOff, X } from 'lucide-react';
import { LanguageCode } from '../types/app';
import { parseVoiceCommand } from '../utils/voiceCommandParser';
import { dispatchVoiceCommand } from '../voiceAppBridge';

interface VoiceAccessibilityBarProps {
  lang: LanguageCode;
  enabled: boolean;
  onDisable: () => void;
}

interface FloatingPos {
  x: number;
  y: number;
}

const POS_STORAGE_KEY = 'noor_vartex_voice_bar_pos_v1';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function clampPosition(x: number, y: number): FloatingPos {
  if (typeof window === 'undefined') return { x: 16, y: 84 };
  const maxX = Math.max(8, window.innerWidth - 220);
  const maxY = Math.max(8, window.innerHeight - 90);
  return {
    x: Math.min(maxX, Math.max(8, x)),
    y: Math.min(maxY, Math.max(8, y)),
  };
}

export const VoiceAccessibilityBar: React.FC<VoiceAccessibilityBarProps> = ({
  lang,
  enabled,
  onDisable,
}) => {
  const [pos, setPos] = useState<FloatingPos>(() => {
    try {
      const raw = localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FloatingPos;
        if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
          return clampPosition(parsed.x, parsed.y);
        }
      }
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      return clampPosition(window.innerWidth - 236, Math.max(76, window.innerHeight - 170));
    }
    return { x: 16, y: 120 };
  });

  const [listening, setListening] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setFeedback(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3800);
  }, []);

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampPosition(prev.x, prev.y));
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  if (!enabled) return null;

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const next = clampPosition(
      origin.origX + (e.clientX - origin.startX),
      origin.origY + (e.clientY - origin.startY)
    );
    setPos(next);
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    dragOriginRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
    } catch {
      // ignore
    }
  };

  const handleToggleMic = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast(
        lang === 'bn'
          ? 'ভয়েস কমান্ডের জন্য ইন্টারনেট প্রয়োজন'
          : 'Voice command needs internet connection'
      );
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      showToast(
        lang === 'bn'
          ? 'এই ব্রাউজারে ভয়েস কমান্ড সাপোর্ট নেই'
          : 'Voice commands unsupported in this browser'
      );
      return;
    }

    try {
      const rec = new Rec();
      rec.lang = lang === 'bn' ? 'bn-BD' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      rec.continuous = false;

      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        const cmd = parseVoiceCommand(transcript);
        if (cmd.matched) {
          dispatchVoiceCommand(cmd);
          showToast(lang === 'bn' ? cmd.summaryBn : cmd.summaryEn);
        } else {
          showToast(
            lang === 'bn'
              ? `বোঝা যায়নি: "${transcript}"`
              : `Not recognized: "${transcript}"`
          );
        }
      };

      rec.onerror = () => {
        setListening(false);
        showToast(
          lang === 'bn'
            ? 'মাইক্রোফোন অনুমতি বা নেটওয়ার্ক পরীক্ষা করুন'
            : 'Check microphone permission or connection'
        );
      };

      rec.onend = () => {
        setListening(false);
      };

      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      className={`fixed z-40 select-none flex flex-col items-end gap-1.5 ${
        isDragging ? 'cursor-grabbing' : ''
      }`}
    >
      <div className="flex items-center gap-1 rounded-2xl bg-emerald-950/95 dark:bg-[#0D211B]/95 text-white border border-amber-400/45 shadow-xl px-1.5 py-1.5 backdrop-blur-md">
        {/* Draggable handle */}
        <div
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerUp}
          onPointerCancel={handleDragPointerUp}
          role="button"
          tabIndex={0}
          title={lang === 'bn' ? 'টেনে যেকোনো জায়গায় সরান' : 'Drag anywhere'}
          aria-label={lang === 'bn' ? 'টেনে সরান' : 'Drag handle'}
          className="min-h-[34px] min-w-[28px] flex items-center justify-center rounded-xl text-amber-300/85 hover:text-amber-200 hover:bg-white/10 touch-none cursor-grab active:cursor-grabbing"
        >
          <GripHorizontal className="w-4 h-4" />
        </div>

        {/* Mic trigger */}
        <button
          type="button"
          onClick={handleToggleMic}
          className={`min-h-[34px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            listening
              ? 'bg-red-500 text-white animate-pulse'
              : 'bg-emerald-700 hover:bg-emerald-600 text-white'
          }`}
        >
          {listening ? (
            <MicOff className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Mic className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          )}
          <span>
            {listening
              ? lang === 'bn'
                ? 'শুনছি...'
                : 'Listening...'
              : lang === 'bn'
              ? 'ভয়েস'
              : 'Voice'}
          </span>
        </button>

        {/* Close / Disable button */}
        <button
          type="button"
          onClick={onDisable}
          title={lang === 'bn' ? 'ভয়েস বার বন্ধ করুন' : 'Hide voice bar'}
          aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          className="min-h-[34px] min-w-[30px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {feedback && (
        <div className="max-w-[240px] rounded-xl bg-slate-950/92 text-amber-200 border border-amber-400/35 px-3 py-1.5 text-[11px] font-medium shadow-lg pointer-events-none">
          {feedback}
        </div>
      )}
    </div>
  );
};
