import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { QaidaLesson, QaidaTile } from '../data/qaidaData';
import { LanguageCode } from '../types/app';
import { toLocalizedDigits } from '../utils/astronomy';
import { playQaidaTileAudio, stopQaidaSpeechSynthesis } from '../utils/qaidaAudio';

interface QaidaMicPracticeProps {
  lang: LanguageCode;
  activeLesson: QaidaLesson;
  initialTileId?: string;
  onPracticeTick?: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function normalizeArabicForMatch(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06EDـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

export const QaidaMicPractice: React.FC<QaidaMicPracticeProps> = ({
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

  const activeTile: QaidaTile | undefined = useMemo(
    () => tiles[tileIdx] ?? tiles[0],
    [tiles, tileIdx]
  );

  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [isPlayingRefAudio, setIsPlayingRefAudio] = useState(false);
  const [isPlayingUserAudio, setIsPlayingUserAudio] = useState(false);
  const [recognizedText, setRecognizedText] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [selfRating, setSelfRating] = useState<number | null>(null);

  const refAudioEl = useRef<HTMLAudioElement | null>(null);
  const userAudioEl = useRef<HTMLAudioElement | null>(null);
  const playSeqRef = useRef(0);
  const recordedUrlRef = useRef<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);

  const revokeRecordedUrl = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecordedUrl(null);
  }, []);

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

  const stopRecordingResources = useCallback(() => {
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    setMicLevel(0);

    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {
        // ignore
      });
      audioCtxRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const stopAllAudio = useCallback(() => {
    playSeqRef.current += 1;
    stopQaidaSpeechSynthesis();
    if (refAudioEl.current) {
      refAudioEl.current.onended = null;
      refAudioEl.current.onerror = null;
      refAudioEl.current.pause();
      refAudioEl.current.currentTime = 0;
    }
    if (userAudioEl.current) {
      userAudioEl.current.onended = null;
      userAudioEl.current.onerror = null;
      userAudioEl.current.pause();
      userAudioEl.current.currentTime = 0;
    }
    setIsPlayingRefAudio(false);
    setIsPlayingUserAudio(false);
  }, []);

  // Reset recording & audio on tile/lesson change
  useEffect(() => {
    stopRecordingResources();
    stopAllAudio();
    revokeRecordedUrl();
    setRecognizedText(null);
    setSelfRating(null);
    setMicError(null);
  }, [activeLesson.id, activeTile?.id, stopRecordingResources, stopAllAudio, revokeRecordedUrl]);

  useEffect(() => {
    const onAppExit = () => {
      stopRecordingResources();
      stopAllAudio();
    };
    window.addEventListener('tadabbur-app-exit', onAppExit);
    return () => {
      window.removeEventListener('tadabbur-app-exit', onAppExit);
      stopRecordingResources();
      stopAllAudio();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [stopRecordingResources, stopAllAudio]);

  const playReferenceAudio = useCallback(() => {
    if (!activeTile) return;
    if (isPlayingRefAudio) {
      stopAllAudio();
      return;
    }

    const el = refAudioEl.current;
    if (!el) return;

    stopAllAudio();
    const seq = playSeqRef.current;
    void playQaidaTileAudio({
      el,
      tile: activeTile,
      isCurrentSeq: () => playSeqRef.current === seq,
      onStart: () => setIsPlayingRefAudio(true),
      onComplete: () => setIsPlayingRefAudio(false),
      onFailure: () => {
        setIsPlayingRefAudio(false);
        setMicError(
          lang === 'bn'
            ? `এই প্রিভিউতে "/qaida-audio/${activeTile.id}.mp3" ফাইলটি নেই এবং ব্রাউজারে আরবি ভয়েস পাওয়া যায়নি।`
            : `Local clip "/qaida-audio/${activeTile.id}.mp3" is not bundled here and no Arabic browser voice was found.`
        );
      },
    });
  }, [activeTile, isPlayingRefAudio, lang, stopAllAudio]);

  const playUserRecording = useCallback(() => {
    if (!recordedUrl) return;
    if (isPlayingUserAudio) {
      stopAllAudio();
      return;
    }
    const el = userAudioEl.current;
    if (!el) return;

    stopAllAudio();
    const seq = playSeqRef.current;
    el.onended = () => {
      if (playSeqRef.current !== seq) return;
      setIsPlayingUserAudio(false);
    };
    el.onerror = () => {
      if (playSeqRef.current !== seq) return;
      setIsPlayingUserAudio(false);
    };
    el.src = recordedUrl;
    el.currentTime = 0;
    setIsPlayingUserAudio(true);
    el.play().catch(() => {
      if (playSeqRef.current !== seq) return;
      setIsPlayingUserAudio(false);
    });
  }, [recordedUrl, isPlayingUserAudio, stopAllAudio]);

  const startRecording = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError(
        lang === 'bn'
          ? 'এই ব্রাউজারে মাইক্রোফোন রেকর্ডিং সমর্থিত নয়।'
          : 'Microphone recording is not supported in this browser.'
      );
      return;
    }

    stopAllAudio();
    stopRecordingResources();
    revokeRecordedUrl();
    setMicError(null);
    setRecognizedText(null);
    setSelfRating(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      // Live level meter
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        const ctx = new AudioCtxCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const centered = (buf[i] - 128) / 128;
            sum += centered * centered;
          }
          const rms = Math.sqrt(sum / buf.length);
          setMicLevel(Math.min(100, Math.round(rms * 280)));
          analyserRafRef.current = requestAnimationFrame(updateMeter);
        };
        analyserRafRef.current = requestAnimationFrame(updateMeter);
      }

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const nextUrl = URL.createObjectURL(blob);
        if (recordedUrlRef.current) {
          URL.revokeObjectURL(recordedUrlRef.current);
        }
        recordedUrlRef.current = nextUrl;
        setRecordedUrl(nextUrl);
        onPracticeTick?.();
      };
      recorder.start();
      setIsRecording(true);

      // Optional Arabic SpeechRecognition if available
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.lang = 'ar-SA';
        rec.interimResults = false;
        rec.maxAlternatives = 3;
        rec.onresult = (event) => {
          const alts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const r = event.results[i];
            if (r[0]?.transcript) alts.push(r[0].transcript);
          }
          if (alts.length > 0) {
            setRecognizedText(alts[0]);
          }
        };
        rec.onerror = () => {
          // optional check, ignore errors silently
        };
        rec.onend = () => {
          speechRecRef.current = null;
        };
        speechRecRef.current = rec;
        try {
          rec.start();
        } catch {
          // ignore
        }
      }
    } catch {
      stopRecordingResources();
      setMicError(
        lang === 'bn'
          ? 'মাইক্রোফোন অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক চালু করুন।'
          : 'Microphone permission denied. Please allow microphone access.'
      );
    }
  };

  if (!activeTile) return null;

  const isSpeechMatched = useMemo(() => {
    if (!recognizedText) return null;
    const expected = normalizeArabicForMatch(activeTile.arabic);
    const heard = normalizeArabicForMatch(recognizedText);
    if (!expected || !heard) return null;
    return heard.includes(expected) || expected.includes(heard);
  }, [recognizedText, activeTile.arabic]);

  return (
    <div className="rounded-2xl bg-white dark:bg-[#0D1E19] border border-emerald-950/10 dark:border-emerald-200/15 p-4 sm:p-5 space-y-5">
      <audio ref={refAudioEl} preload="none" />
      <audio ref={userAudioEl} preload="none" />

      {/* Header + Tile Nav */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Mic className="w-4 h-4 text-emerald-700 dark:text-amber-300 shrink-0" />
            <span>
              {lang === 'bn' ? 'মাইক রেকর্ড ও উচ্চারণ যাচাই' : 'Microphone Practice & Self-Check'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bn'
              ? 'প্রথমে ক্বারীর উচ্চারণ শুনুন, তারপর রেকর্ড করে নিজের কণ্ঠের সাথে মিলিয়ে দেখুন'
              : 'Listen to the reference clip, record your voice, and compare side by side'}
          </p>
        </div>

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

      {/* Spotlight Card */}
      <div className="rounded-2xl bg-slate-50 dark:bg-[#081511] border border-emerald-950/10 dark:border-emerald-200/15 p-5 text-center space-y-3">
        <div
          dir="rtl"
          className="font-arabic text-5xl sm:text-6xl leading-[1.7] text-slate-900 dark:text-amber-200"
        >
          {activeTile.arabic}
        </div>
        <div className="space-y-0.5">
          <div className="text-base font-bold text-slate-900 dark:text-white">
            {activeTile.bnPronunciation}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {activeTile.makhrajOrRuleBn}
          </div>
        </div>

        {/* Audio & Record Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={playReferenceAudio}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isPlayingRefAudio ? (
              <Pause className="w-4 h-4 shrink-0" />
            ) : (
              <Volume2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isPlayingRefAudio
                ? lang === 'bn'
                  ? 'থামান'
                  : 'Stop Reference'
                : lang === 'bn'
                  ? 'সঠিক উচ্চারণ শুনুন'
                  : 'Play Reference'}
            </span>
          </button>

          {!isRecording ? (
            <button
              type="button"
              onClick={startRecording}
              className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-amber-600 hover:bg-slate-800 dark:hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>
                {recordedUrl
                  ? lang === 'bn'
                    ? 'আবার রেকর্ড করুন'
                    : 'Re-record'
                  : lang === 'bn'
                    ? 'রেকর্ড শুরু করুন'
                    : 'Start Recording'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecordingResources}
              className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer animate-pulse"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{lang === 'bn' ? 'রেকর্ড থামান' : 'Stop Recording'}</span>
            </button>
          )}

          {recordedUrl && !isRecording && (
            <button
              type="button"
              onClick={playUserRecording}
              className="min-h-[42px] px-4 rounded-xl border border-emerald-700/40 bg-white dark:bg-[#0D1E19] text-emerald-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isPlayingUserAudio ? (
                <Pause className="w-4 h-4 shrink-0" />
              ) : (
                <Play className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isPlayingUserAudio
                  ? lang === 'bn'
                    ? 'থামান'
                    : 'Stop'
                  : lang === 'bn'
                    ? 'নিজের রেকর্ড শুনুন'
                    : 'Play My Voice'}
              </span>
            </button>
          )}
        </div>

        {/* Live Mic RMS Bar */}
        {isRecording && (
          <div className="max-w-xs mx-auto pt-1 space-y-1">
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#0D1E19] overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-75"
                style={{ width: `${micLevel}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'মাইকে স্পষ্ট করে বলুন...' : 'Speak clearly into the microphone...'}
            </div>
          </div>
        )}

        {micError && (
          <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2 max-w-md mx-auto">
            {micError}
          </div>
        )}

        {recognizedText && (
          <div
            className={`text-xs rounded-xl px-3 py-2 max-w-md mx-auto border inline-flex items-center gap-2 ${
              isSpeechMatched
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-500/30 text-amber-800 dark:text-amber-200'
            }`}
          >
            {isSpeechMatched && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>
              {lang === 'bn' ? 'শনাক্তকৃত আরবি: ' : 'Detected: '}
              <strong dir="rtl" className="font-arabic text-base">
                {recognizedText}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Self / Ustad Score Assessment */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {lang === 'bn' ? 'নিজের / ওস্তাদ মূল্যায়ন (স্কোর):' : 'Self / Teacher Score:'}
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {[5, 6, 7, 8, 9, 10].map((score) => (
            <button
              key={score}
              type="button"
              onClick={() => setSelfRating(score)}
              className={`min-w-[36px] min-h-[34px] px-2.5 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                selfRating === score
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-[#081511] text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
              }`}
            >
              {lang === 'bn' ? toLocalizedDigits(score, 'bn') : score}
            </button>
          ))}

          {(recordedUrl || selfRating !== null) && (
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                revokeRecordedUrl();
                setRecognizedText(null);
                setSelfRating(null);
              }}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-emerald-900 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
