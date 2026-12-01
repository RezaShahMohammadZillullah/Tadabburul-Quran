import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Volume2,
  X,
} from 'lucide-react';

interface DemoVerse {
  verseNumber: number;
  verseKey: string;
  arabic: string;
  bnSpoken: string;
  bnTaisir: string;
  bnStartMs: number;
  bnEndMs: number;
}

interface DemoSurah {
  id: number;
  nameBn: string;
  nameAr: string;
  versesCount: number;
  bnAudio: string;
  verses: DemoVerse[];
}

type DemoDataMap = Record<string, DemoSurah>;
type PlaybackMode = 'arabic-bangla' | 'bangla-only';
type PlaybackPhase = 'idle' | 'arabic' | 'bangla';
type ArabicScript = 'uthmani' | 'indopak';

const INDOPAK_BISMILLAH = 'بِسۡمِ اللهِ الرَّحۡمٰنِ الرَّحِيۡمِ';

const toBnDigits = (val: number | string): string => {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(val).replace(/\d/g, (d) => digits[Number(d)]);
};

const formatSec = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${toBnDigits(String(min).padStart(2, '0'))}:${toBnDigits(String(sec).padStart(2, '0'))}`;
};

interface DemoReciter {
  id: number;
  nameBn: string;
  titleBn: string;
  folder: string;
}

const RECITERS: DemoReciter[] = [
  {
    id: 3,
    nameBn: 'শায়খ আবদুর রহমান আস-সুদাইস',
    titleBn: 'ইমাম, মসজিদুল হারাম (কাবা শরীফ)',
    folder: 'Abdurrahmaan_As-Sudais_192kbps',
  },
  {
    id: 10,
    nameBn: 'শায়খ সৌদ আশ-শুরাইম',
    titleBn: 'ইমাম, মসজিদুল হারাম (কাবা শরীফ)',
    folder: 'Saood_ash-Shuraym_128kbps',
  },
  {
    id: 97,
    nameBn: 'শায়খ ইয়াসির আদ-দোসারি',
    titleBn: 'ইমাম, মসজিদুল হারাম (কাবা শরীফ)',
    folder: 'Yasser_Ad-Dussary_128kbps',
  },
  {
    id: 7,
    nameBn: 'শায়খ মিশারি রশিদ আল-আফাসি',
    titleBn: 'গ্র্যান্ড মসজিদ, কুয়েত · মুরাত্তাল',
    folder: 'Alafasy_128kbps',
  },
  {
    id: 6,
    nameBn: 'শায়খ মাহমুদ খলিল আল-হুসারি',
    titleBn: 'ক্লাসিক্যাল তাজউইদ ও স্পষ্ট উচ্চারণ',
    folder: 'Husary_128kbps',
  },
  {
    id: 2,
    nameBn: 'শায়খ আবদুল বাসিত আবদুস সামাদ',
    titleBn: 'বিখ্যাত ক্লাসিক্যাল মুরাত্তাল',
    folder: 'Abdul_Basit_Murattal_192kbps',
  },
];

const PREFS_STORAGE_KEY = 'noor_vartex_quran_prefs';

const readInitialReciterId = (): number => {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const id = Number(parsed?.reciterId);
      if (RECITERS.some((r) => r.id === id)) return id;
    }
  } catch {
    // ignore storage errors
  }
  return 3;
};

const readInitialArabicScript = (): ArabicScript => {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.arabicScript === 'indopak') return 'indopak';
    }
  } catch {
    // ignore storage errors
  }
  return 'uthmani';
};

const pad3 = (n: number): string => String(n).padStart(3, '0');

const REMOTE_BN_BASE = 'https://tadabbur.vartexengg.com/audio/';
const BUNDLED_LOCAL_SURAHS = new Set([1, 20, 36, 56, 67]);

const getArabicAudioUrl = (reciterId: number, surahId: number, verseNumber: number): string => {
  const reciter = RECITERS.find((r) => r.id === reciterId) ?? RECITERS[0];
  if (verseNumber === 0) {
    return `https://everyayah.com/data/${reciter.folder}/001001.mp3`;
  }
  return `https://everyayah.com/data/${reciter.folder}/${pad3(surahId)}${pad3(verseNumber)}.mp3`;
};

const getRemoteBnAudioUrl = (surahId: number): string => `${REMOTE_BN_BASE}${pad3(surahId)}_bn.mp3`;

export const BnAudioDemo: React.FC = () => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [data, setData] = useState<DemoDataMap | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedSurah, setSelectedSurah] = useState<string>('1');
  const [reciterId, setReciterId] = useState<number>(readInitialReciterId);
  const [arabicScript, setArabicScript] = useState<ArabicScript>(readInitialArabicScript);
  const [indopakBySurah, setIndopakBySurah] = useState<Record<number, Record<number, string>>>({});
  const [mode, setMode] = useState<PlaybackMode>('arabic-bangla');
  const [showTaisirCompare, setShowTaisirCompare] = useState<boolean>(false);
  const [fallbackLocalSurahs, setFallbackLocalSurahs] = useState<Record<number, boolean>>({});
  const [customAudioUrls, setCustomAudioUrls] = useState<Record<number, string>>({});
  const [bnUnavailable, setBnUnavailable] = useState<Record<number, boolean>>({});
  const [isDark, setIsDark] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark')
  );

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [phase, setPhase] = useState<PlaybackPhase>('idle');
  const [bnCurrentMs, setBnCurrentMs] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [audioNote, setAudioNote] = useState<string | null>(null);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);

  const arAudioRef = useRef<HTMLAudioElement | null>(null);
  const bnAudioRef = useRef<HTMLAudioElement | null>(null);
  const verseRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  // Single synchronous source of truth for audio transitions (prevents race/overlap)
  const engineRef = useRef<{
    sessionId: number;
    surah: DemoSurah | null;
    index: number;
    reciterId: number;
    mode: PlaybackMode;
    phase: PlaybackPhase;
    playing: boolean;
    seeking: boolean;
    rate: number;
    lastBucket: number;
  }>({
    sessionId: 0,
    surah: null,
    index: 0,
    reciterId: readInitialReciterId(),
    mode: 'arabic-bangla',
    phase: 'idle',
    playing: false,
    seeking: false,
    rate: 1,
    lastBucket: -1,
  });

  useEffect(() => {
    fetch('/demo-bn/demo-data.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: DemoDataMap) => {
        setData(json);
        const ids = Object.keys(json).sort((a, b) => Number(a) - Number(b));
        if (ids.length > 0 && !json[selectedSurah]) {
          setSelectedSurah(ids[0]);
        }
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'ডেটা লোড করা যায়নি'));
  }, []);

  const surahIds = useMemo(
    () => (data ? Object.keys(data).sort((a, b) => Number(a) - Number(b)) : []),
    [data]
  );

  const currentSurah = useMemo(
    () => (data ? data[selectedSurah] ?? null : null),
    [data, selectedSurah]
  );

  useEffect(() => {
    engineRef.current.surah = currentSurah;
  }, [currentSurah]);

  useEffect(() => {
    if (arabicScript !== 'indopak' || !currentSurah) return;
    const surahId = currentSurah.id;
    if (indopakBySurah[surahId]) return;

    let cancelled = false;
    fetch(
      `https://api.quran.com/api/v4/verses/by_chapter/${surahId}?fields=text_indopak&per_page=300`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.verses) return;
        const map: Record<number, string> = {};
        for (const v of json.verses) {
          if (v?.verse_number && v?.text_indopak) {
            map[Number(v.verse_number)] = String(v.text_indopak);
          }
        }
        setIndopakBySurah((prev) => ({ ...prev, [surahId]: map }));
      })
      .catch(() => {
        // fallback cleanly to Uthmani text when offline
      });

    return () => {
      cancelled = true;
    };
  }, [arabicScript, currentSurah, indopakBySurah]);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
  };

  // Mutual exclusion: unconditionally halt BOTH players and invalidate pending callbacks
  const haltBothAudio = (resetPhase: boolean) => {
    engineRef.current.sessionId += 1;
    engineRef.current.playing = false;
    engineRef.current.seeking = false;
    if (resetPhase) {
      engineRef.current.phase = 'idle';
      setPhase('idle');
    }

    const ar = arAudioRef.current;
    if (ar) {
      ar.onended = null;
      ar.onerror = null;
      ar.pause();
    }
    const bn = bnAudioRef.current;
    if (bn) {
      bn.onseeked = null;
      bn.onloadedmetadata = null;
      bn.muted = true;
      bn.pause();
    }
    setIsPlaying(false);
  };

  const startBanglaAt = (surah: DemoSurah, index: number) => {
    const verse = surah.verses[index];
    const bn = bnAudioRef.current;
    const ar = arAudioRef.current;
    if (!verse || !bn) return;

    if (bnUnavailable[surah.id] && !customAudioUrls[surah.id]) {
      if (engineRef.current.mode === 'arabic-bangla' && index + 1 < surah.verses.length) {
        startVerseAt(surah, index + 1, 'arabic-bangla');
      } else {
        haltBothAudio(true);
      }
      return;
    }

    // Stop Arabic completely before starting Bangla
    if (ar) {
      ar.onended = null;
      ar.onerror = null;
      ar.pause();
    }
    bn.onseeked = null;
    bn.onloadedmetadata = null;
    bn.pause();

    const sid = ++engineRef.current.sessionId;
    engineRef.current.surah = surah;
    engineRef.current.index = index;
    engineRef.current.phase = 'bangla';
    engineRef.current.playing = true;
    engineRef.current.seeking = true;

    setActiveIndex(index);
    setPhase('bangla');
    setIsPlaying(true);

    const targetSec = verse.bnStartMs / 1000;

    const beginSeekAndPlay = () => {
      if (engineRef.current.sessionId !== sid || !engineRef.current.playing) return;

      const startPlay = () => {
        if (engineRef.current.sessionId !== sid || !engineRef.current.playing) return;
        engineRef.current.seeking = false;
        bn.muted = false;
        bn.playbackRate = engineRef.current.rate;
        bn.play().catch(() => {
          if (engineRef.current.sessionId === sid) {
            haltBothAudio(true);
          }
        });
      };

      if (Math.abs(bn.currentTime - targetSec) < 0.04) {
        startPlay();
      } else {
        bn.onseeked = () => {
          bn.onseeked = null;
          startPlay();
        };
        bn.currentTime = targetSec;
      }
    };

    if (bn.readyState >= 1) {
      beginSeekAndPlay();
    } else {
      bn.onloadedmetadata = () => {
        bn.onloadedmetadata = null;
        beginSeekAndPlay();
      };
      bn.load();
    }
  };

  const startVerseAt = (
    surah: DemoSurah,
    index: number,
    targetMode: PlaybackMode,
    targetReciterId: number = engineRef.current.reciterId
  ) => {
    if (index < 0 || index >= surah.verses.length) {
      haltBothAudio(true);
      return;
    }

    // Halt both players and claim a fresh session ID synchronously
    haltBothAudio(false);
    setAudioNote(null);

    engineRef.current.surah = surah;
    engineRef.current.index = index;
    engineRef.current.mode = targetMode;
    engineRef.current.reciterId = targetReciterId;

    if (targetMode === 'bangla-only') {
      startBanglaAt(surah, index);
      return;
    }

    const ar = arAudioRef.current;
    if (!ar) return;

    const sid = ++engineRef.current.sessionId;
    const verse = surah.verses[index];

    engineRef.current.phase = 'arabic';
    engineRef.current.playing = true;
    engineRef.current.seeking = false;

    setActiveIndex(index);
    setPhase('arabic');
    setIsPlaying(true);

    ar.src = getArabicAudioUrl(targetReciterId, surah.id, verse.verseNumber);
    ar.currentTime = 0;
    ar.playbackRate = engineRef.current.rate;

    ar.onended = () => {
      if (
        engineRef.current.sessionId !== sid ||
        !engineRef.current.playing ||
        engineRef.current.mode !== 'arabic-bangla'
      ) {
        return;
      }
      startBanglaAt(surah, index);
    };

    ar.onerror = () => {
      if (
        engineRef.current.sessionId !== sid ||
        !engineRef.current.playing ||
        engineRef.current.mode !== 'arabic-bangla'
      ) {
        return;
      }
      setAudioNote('আরবি অডিও লোড না হওয়ায় সরাসরি বাংলা অংশ বাজানো হচ্ছে');
      startBanglaAt(surah, index);
    };

    ar.play().catch(() => {
      if (engineRef.current.sessionId === sid && engineRef.current.playing) {
        startBanglaAt(surah, index);
      }
    });
  };

  const handleSurahChange = (sid: string) => {
    haltBothAudio(true);
    engineRef.current.index = 0;
    setSelectedSurah(sid);
    setActiveIndex(0);
    setBnCurrentMs(0);
    setAudioNote(null);
  };

  const handleModeChange = (nextMode: PlaybackMode) => {
    engineRef.current.mode = nextMode;
    setMode(nextMode);
    if (engineRef.current.playing && currentSurah) {
      startVerseAt(currentSurah, engineRef.current.index, nextMode, engineRef.current.reciterId);
    } else if (engineRef.current.phase !== 'idle') {
      engineRef.current.phase = 'idle';
      setPhase('idle');
    }
  };

  const handleReciterChange = (nextReciterId: number) => {
    engineRef.current.reciterId = nextReciterId;
    setReciterId(nextReciterId);
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ ...(typeof parsed === 'object' && parsed ? parsed : {}), reciterId: nextReciterId })
      );
    } catch {
      // ignore storage errors
    }

    if (engineRef.current.playing && currentSurah && engineRef.current.mode === 'arabic-bangla') {
      startVerseAt(currentSurah, engineRef.current.index, 'arabic-bangla', nextReciterId);
    } else if (!engineRef.current.playing && engineRef.current.phase === 'arabic') {
      engineRef.current.phase = 'idle';
      setPhase('idle');
    }
  };

  const handleScriptChange = (nextScript: ArabicScript) => {
    setArabicScript(nextScript);
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ ...(typeof parsed === 'object' && parsed ? parsed : {}), arabicScript: nextScript })
      );
    } catch {
      // ignore storage errors
    }
  };

  const handleTogglePlay = () => {
    if (!currentSurah) return;

    if (engineRef.current.playing) {
      // Pause BOTH players cleanly while keeping current phase & position
      haltBothAudio(false);
      return;
    }

    const curPhase = engineRef.current.phase;
    const curIndex = engineRef.current.index;

    if (
      curPhase === 'arabic' &&
      engineRef.current.mode === 'arabic-bangla' &&
      arAudioRef.current &&
      arAudioRef.current.src
    ) {
      const ar = arAudioRef.current;
      const bn = bnAudioRef.current;
      if (bn) bn.pause();
      const sid = ++engineRef.current.sessionId;
      engineRef.current.playing = true;
      setIsPlaying(true);
      ar.playbackRate = engineRef.current.rate;
      ar.onended = () => {
        if (
          engineRef.current.sessionId === sid &&
          engineRef.current.playing &&
          engineRef.current.mode === 'arabic-bangla'
        ) {
          startBanglaAt(currentSurah, curIndex);
        }
      };
      ar.onerror = () => {
        if (
          engineRef.current.sessionId === sid &&
          engineRef.current.playing &&
          engineRef.current.mode === 'arabic-bangla'
        ) {
          setAudioNote('আরবি অডিও লোড না হওয়ায় সরাসরি বাংলা অংশ বাজানো হচ্ছে');
          startBanglaAt(currentSurah, curIndex);
        }
      };
      ar.play().catch(() => startVerseAt(currentSurah, curIndex, engineRef.current.mode));
    } else if (curPhase === 'bangla' && bnAudioRef.current) {
      const ar = arAudioRef.current;
      const bn = bnAudioRef.current;
      if (ar) ar.pause();
      ++engineRef.current.sessionId;
      engineRef.current.playing = true;
      engineRef.current.seeking = false;
      setIsPlaying(true);
      bn.muted = false;
      bn.playbackRate = engineRef.current.rate;
      bn.play().catch(() => startVerseAt(currentSurah, curIndex, engineRef.current.mode));
    } else {
      startVerseAt(currentSurah, curIndex, engineRef.current.mode);
    }
  };

  const cycleRate = () => {
    const rates = [1, 1.15, 1.25, 0.9];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    engineRef.current.rate = next;
    setPlaybackRate(next);
    if (arAudioRef.current) arAudioRef.current.playbackRate = next;
    if (bnAudioRef.current) bnAudioRef.current.playbackRate = next;
  };

  // Monitor Bangla playback timestamp cleanly with synchronous guards
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const eng = engineRef.current;
      const bn = bnAudioRef.current;

      if (eng.playing && eng.phase === 'bangla' && !eng.seeking && bn && eng.surah) {
        const ms = bn.currentTime * 1000;
        const bucket = Math.floor(ms / 250);
        if (bucket !== eng.lastBucket) {
          eng.lastBucket = bucket;
          setBnCurrentMs(ms);
        }

        const verses = eng.surah.verses;
        const curVerse = verses[eng.index];

        if (eng.mode === 'arabic-bangla') {
          const leadMs = Math.min(18, 8 * (eng.rate || 1));
          const stopMs = Math.max(curVerse ? curVerse.bnStartMs + 120 : 0, (curVerse?.bnEndMs ?? 0) - leadMs);
          if (curVerse && ms >= stopMs) {
            // Mute immediately before pausing so queued audio buffer cannot bleed into the next sentence
            bn.muted = true;
            bn.pause();
            if (eng.index + 1 < verses.length) {
              startVerseAt(eng.surah, eng.index + 1, 'arabic-bangla');
            } else {
              haltBothAudio(true);
            }
          }
        } else {
          const foundIdx = verses.findIndex(
            (v, idx) =>
              ms >= v.bnStartMs - 60 &&
              (idx === verses.length - 1 || ms < verses[idx + 1].bnStartMs - 40)
          );
          if (foundIdx !== -1 && foundIdx !== eng.index) {
            eng.index = foundIdx;
            setActiveIndex(foundIdx);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const el = verseRefs.current[activeIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, phase, isPlaying]);

  useEffect(() => {
    return () => {
      haltBothAudio(true);
    };
  }, []);

  const handleLocalMp3Pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentSurah) return;
    const url = URL.createObjectURL(file);
    setCustomAudioUrls((prev) => {
      if (prev[currentSurah.id]) URL.revokeObjectURL(prev[currentSurah.id]);
      return { ...prev, [currentSurah.id]: url };
    });
    setBnUnavailable((prev) => ({ ...prev, [currentSurah.id]: false }));
    setAudioNote(`লোকাল MP3 লোড হয়েছে: ${file.name}`);
    e.target.value = '';
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 z-[9999]">
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="min-h-[44px] px-4 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium shadow-lg flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>বাংলা অডিও ডেমো (১–২০ সূরা)</span>
        </button>
      </div>
    );
  }

  const activeVerse = currentSurah?.verses[activeIndex] ?? null;
  const activeReciter = RECITERS.find((r) => r.id === reciterId) ?? RECITERS[0];
  const bnAudioSrc = currentSurah
    ? customAudioUrls[currentSurah.id]
      ? customAudioUrls[currentSurah.id]
      : BUNDLED_LOCAL_SURAHS.has(currentSurah.id) || fallbackLocalSurahs[currentSurah.id]
      ? `/demo-bn/${pad3(currentSurah.id)}_bn.mp3`
      : getRemoteBnAudioUrl(currentSurah.id)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-[#F8FAF9] dark:bg-[#07110E] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden"
      style={{ fontFamily: "'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif" }}
    >
      <input
        ref={localFileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleLocalMp3Pick}
      />
      <audio ref={arAudioRef} preload="auto" />
      <audio
        ref={bnAudioRef}
        src={bnAudioSrc}
        preload="auto"
        onEnded={() => haltBothAudio(true)}
        onError={() => {
          if (!currentSurah) return;
          if (
            !customAudioUrls[currentSurah.id] &&
            !BUNDLED_LOCAL_SURAHS.has(currentSurah.id) &&
            !fallbackLocalSurahs[currentSurah.id]
          ) {
            setFallbackLocalSurahs((prev) => ({ ...prev, [currentSurah.id]: true }));
            return;
          }
          setBnUnavailable((prev) => ({ ...prev, [currentSurah.id]: true }));
          setAudioNote(
            `সূরা ${toBnDigits(currentSurah.id)}-এর বাংলা MP3 (${pad3(currentSurah.id)}_bn.mp3) এখনো পাওয়া যায়নি।`
          );
          if (engineRef.current.playing && engineRef.current.mode === 'arabic-bangla') {
            startVerseAt(currentSurah, engineRef.current.index + 1, 'arabic-bangla');
          } else if (engineRef.current.playing) {
            haltBothAudio(true);
          }
        }}
      />

      {/* Top Bar */}
      <header className="shrink-0 border-b border-slate-200 dark:border-emerald-950/80 bg-white/95 dark:bg-[#0A1713]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap truncate">
              তাদাব্বুরুল কুরআন — বাংলা অডিও টেস্ট ডেমো
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/demo-bn/bn-batch-1-20.zip"
              download="bn-batch-1-20.zip"
              title="প্রসেস করা ১–২০ সূরার বাংলা MP3 (.zip) ডাউনলোড করুন"
              className="min-h-[40px] px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 text-xs font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">১–২০ সূরা MP3 (.zip)</span>
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="থিম পরিবর্তন"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-emerald-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                haltBothAudio(true);
                setIsOpen(false);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 dark:border-emerald-900/70 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-emerald-950/60 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>মূল অ্যাপ দেখুন</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toolbar */}
      <div className="shrink-0 border-b border-slate-200/80 dark:border-emerald-950/60 bg-white dark:bg-[#091511]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0">
            {surahIds.length <= 4 ? (
              <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#0D1E18] rounded-xl overflow-x-auto">
                {surahIds.map((sid) => {
                  const s = data?.[sid];
                  const active = selectedSurah === sid;
                  return (
                    <button
                      key={sid}
                      type="button"
                      onClick={() => handleSurahChange(sid)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-emerald-950/60'
                      }`}
                    >
                      {toBnDigits(sid)}. {s ? s.nameBn : sid}
                    </button>
                  );
                })}
              </div>
            ) : (
              <select
                aria-label="সূরা নির্বাচন"
                value={selectedSurah}
                onChange={(e) => handleSurahChange(e.target.value)}
                className="min-h-[40px] max-w-[260px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-emerald-700 text-white text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600/40 cursor-pointer"
              >
                {surahIds.map((sid) => {
                  const s = data?.[sid];
                  const hasLocal = BUNDLED_LOCAL_SURAHS.has(Number(sid));
                  return (
                    <option key={sid} value={sid} className="bg-white dark:bg-[#0D1E18] text-slate-900 dark:text-slate-100">
                      {toBnDigits(sid)}. {s ? s.nameBn : sid} ({toBnDigits(s?.versesCount ?? 0)} আয়াত){hasLocal ? ' ✓' : ''}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1E18] rounded-xl">
                <button
                  type="button"
                  onClick={() => handleModeChange('arabic-bangla')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'arabic-bangla'
                      ? 'bg-white dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  আরবি + বাংলা অডিও
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('bangla-only')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'bangla-only'
                      ? 'bg-white dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  শুধু বাংলা অডিও
                </button>
              </div>

              <select
                aria-label="ক্বারী (ইমাম) নির্বাচন"
                value={reciterId}
                onChange={(e) => handleReciterChange(Number(e.target.value))}
                className="min-h-[40px] max-w-[240px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 bg-white dark:bg-[#0D1E18] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 cursor-pointer"
              >
                {RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    ক্বারী: {r.nameBn}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0D1E18] rounded-xl">
                <button
                  type="button"
                  onClick={() => handleScriptChange('uthmani')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    arabicScript === 'uthmani'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  উসমানি
                </button>
                <button
                  type="button"
                  onClick={() => handleScriptChange('indopak')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    arabicScript === 'indopak'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ইন্দো-পাক
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowTaisirCompare((v) => !v)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showTaisirCompare
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-emerald-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-emerald-950/40'
                }`}
              >
                {showTaisirCompare ? 'তাইসিরুল তুলনা: চালু' : 'তাইসিরুল তুলনা দেখুন'}
              </button>
            </div>
          </div>
        </div>

      {/* Main Verse List */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-32">
        <div className="max-w-5xl mx-auto">
          {loadError && (
            <div className="p-5 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-sm">
              ডেমো ডেটা লোড করতে সমস্যা হয়েছে: {loadError}
            </div>
          )}

          {!data && !loadError && (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              সূরা ও বাংলা অডিও টাইমস্ট্যাম্প লোড হচ্ছে...
            </div>
          )}

          {currentSurah && (
            <>
              <div className="mb-5 pb-4 border-b border-slate-200/80 dark:border-emerald-950/70 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {currentSurah.nameBn}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {currentSurah.verses.length === currentSurah.versesCount
                        ? `মোট আয়াত: ${toBnDigits(currentSurah.versesCount)}টি`
                        : `মোট আয়াত: ${toBnDigits(currentSurah.versesCount)}টি (বিসমিল্লাহসহ ${toBnDigits(currentSurah.verses.length)}টি অংশ)`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>যেকোনো আয়াতে ট্যাপ করলেই সেখান থেকে অডিও বাজবে</span>
                  </div>
                </div>
                <div
                  dir="rtl"
                  className="text-2xl sm:text-3xl text-emerald-800 dark:text-emerald-300"
                  style={{ fontFamily: "'Amiri', 'Scheherazade New', serif" }}
                >
                  {currentSurah.nameAr}
                </div>
              </div>

              {audioNote && (
                <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
                  {audioNote}
                </div>
              )}

              <div className="space-y-3">
                {currentSurah.verses.map((v, idx) => {
                  const isActive = idx === activeIndex;
                  const isArabicActive = isActive && isPlaying && phase === 'arabic';
                  const isBanglaActive = isActive && isPlaying && phase === 'bangla';
                  const verseDurationSec = ((v.bnEndMs - v.bnStartMs) / 1000).toFixed(1);

                  return (
                    <button
                      key={v.verseKey}
                      ref={(el) => {
                        verseRefs.current[idx] = el;
                      }}
                      type="button"
                      onClick={() => startVerseAt(currentSurah, idx, mode)}
                      className={`w-full text-left rounded-2xl p-4 sm:p-5 transition-all cursor-pointer border ${
                        isActive
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/45 border-emerald-500/70 shadow-sm'
                          : 'bg-white dark:bg-[#0C1B16] border-slate-200/80 dark:border-emerald-950/80 hover:border-emerald-300 dark:hover:border-emerald-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                            {v.verseNumber === 0
                              ? 'বিসমিল্লাহ'
                              : `আয়াত ${toBnDigits(currentSurah.id)}:${toBnDigits(v.verseNumber)}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatSec(v.bnStartMs)} – {formatSec(v.bnEndMs)} (
                            {toBnDigits(verseDurationSec)} সে.)
                          </span>
                        </div>
                        {isActive && (
                          <span className="font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            {isArabicActive
                              ? 'আরবি তিলাওয়াত চলছে'
                              : isBanglaActive
                              ? 'বাংলা অনুবাদ বাজছে'
                              : 'বিরতি'}
                          </span>
                        )}
                      </div>

                      <p
                        dir="rtl"
                        className={`text-right text-2xl sm:text-[28px] leading-[2.15] transition-colors ${
                          isArabicActive
                            ? 'text-emerald-800 dark:text-emerald-200 font-semibold'
                            : isActive
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                        style={{
                          fontFamily:
                            arabicScript === 'indopak'
                              ? "'Lateef', 'Scheherazade New', 'Amiri', serif"
                              : "'Amiri', 'Scheherazade New', serif",
                        }}
                      >
                        {arabicScript === 'indopak'
                          ? v.verseNumber === 0
                            ? INDOPAK_BISMILLAH
                            : indopakBySurah[currentSurah.id]?.[v.verseNumber] ?? v.arabic
                          : v.arabic}
                      </p>

                      <div
                        className={`mt-3 pt-3 border-t transition-colors ${
                          isBanglaActive
                            ? 'border-emerald-400/50 bg-emerald-100/80 dark:bg-emerald-900/45 -mx-2 px-3 py-2.5 rounded-xl'
                            : 'border-slate-100 dark:border-emerald-950/60'
                        }`}
                      >
                        <p
                          className={`text-base sm:text-[17px] leading-relaxed transition-colors ${
                            isBanglaActive
                              ? 'text-emerald-950 dark:text-white font-semibold'
                              : isActive
                              ? 'text-slate-800 dark:text-slate-100 font-medium'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {v.bnSpoken}
                        </p>
                      </div>

                      {showTaisirCompare && (
                        <div className="mt-2.5 pt-2 border-t border-dashed border-slate-200 dark:border-emerald-900/60 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            মূল তাইসিরুল কুরআন:{' '}
                          </span>
                          {v.bnTaisir}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      {/* Bottom Sticky Audio Player Bar */}
      {currentSurah && activeVerse && (
        <footer className="shrink-0 border-t border-slate-200 dark:border-emerald-950 bg-white/95 dark:bg-[#0A1713]/95 backdrop-blur-md">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                {currentSurah.nameBn} —{' '}
                {activeVerse.verseNumber === 0
                  ? 'বিসমিল্লাহ'
                  : `আয়াত ${toBnDigits(activeVerse.verseNumber)}`}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {isPlaying && phase === 'arabic'
                  ? `ধাপ ১: আরবি তিলাওয়াত (${activeReciter.nameBn})`
                  : isPlaying && phase === 'bangla'
                  ? `ধাপ ২: বাংলা অনুবাদ (${formatSec(bnCurrentMs)})`
                  : phase !== 'idle'
                  ? 'বিরতি (শুনুন চাপলে এখান থেকেই চলবে)'
                  : mode === 'arabic-bangla'
                  ? `ক্বারী: ${activeReciter.nameBn}`
                  : 'শুধু বাংলা অনুবাদ মোড'}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => startVerseAt(currentSurah, Math.max(0, activeIndex - 1), mode)}
                disabled={activeIndex === 0}
                aria-label="আগের আয়াত"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-emerald-900/70 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'বিরতি' : 'শুনুন'}
                className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'বিরতি' : 'শুনুন'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  startVerseAt(
                    currentSurah,
                    Math.min(currentSurah.verses.length - 1, activeIndex + 1),
                    mode
                  )
                }
                disabled={activeIndex >= currentSurah.verses.length - 1}
                aria-label="পরের আয়াত"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-emerald-900/70 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={cycleRate}
                aria-label="গতি পরিবর্তন"
                className="min-h-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-emerald-900/70 text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-emerald-950/60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {toBnDigits(playbackRate)}x
              </button>

              <button
                type="button"
                onClick={() => {
                  haltBothAudio(true);
                  engineRef.current.index = 0;
                  setActiveIndex(0);
                  setBnCurrentMs(0);
                }}
                aria-label="রিসেট"
                className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 dark:border-emerald-900/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};
