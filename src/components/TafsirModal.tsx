import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Pause, Play, ShieldCheck, Square, Volume2, X } from 'lucide-react';
import { CONTEXTUAL_CLARIFICATIONS } from '../data/contextualNotes';
import { TRANSLATIONS } from '../i18n/translations';
import {
  BN_TAFSIRS,
  EN_TAFSIRS,
  fetchFootnoteText,
  fetchTafsirForAyah,
} from '../services/quranApi';
import { ArabicScriptType, LanguageCode, QuranVerse, VoiceGender } from '../types/app';
import { sanitizeIndoPakText } from '../utils/tajweed';

interface TafsirModalProps {
  lang: LanguageCode;
  verse: QuranVerse | null;
  activeFootnoteId: string | null;
  arabicScript?: ArabicScriptType;
  onClose: () => void;
}

interface SpeechSubChunk {
  sectionId: string;
  text: string;
  speechLang: LanguageCode;
}

const MALE_HINTS = [
  'male', 'man', 'bnm', 'pradeep', 'bashkar', 'hemant', 'prabhat', 'nabid', 'rafiq',
  'david', 'daniel', 'mark', 'james', 'george', 'alex', 'rishi', 'aaron', 'arthur',
  'guy', 'andrew', 'christopher', 'ryan', 'eric', 'thomas', 'liam',
];
const FEMALE_HINTS = [
  'female', 'woman', 'bnf', 'nabanita', 'tanisha', 'tanishaa', 'kalpana', 'swara',
  'neerja', 'heera', 'zira', 'samantha', 'victoria', 'karen', 'moira', 'tessa',
  'aria', 'jenny', 'susan', 'sonia', 'libby', 'hazel', 'emma', 'ava', 'sara',
];

function findVoicesForLang(
  voices: SpeechSynthesisVoice[],
  targetLang: LanguageCode
): SpeechSynthesisVoice[] {
  return voices.filter((v) => {
    const l = v.lang.toLowerCase();
    const n = v.name.toLowerCase();
    if (targetLang === 'bn') {
      return (
        l.startsWith('bn') ||
        n.includes('bengali') ||
        n.includes('bangla') ||
        v.name.includes('বাংলা')
      );
    }
    return l.startsWith('en') || n.includes('english');
  });
}

function findApprovedMaleBanglaVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  const bnVoices = findVoicesForLang(voices, 'bn');
  // Use only the two male voices the user personally approved.
  // Match both provider IDs and browser-exposed display names.
  return (
    bnVoices.find((v) => {
      const identity = `${v.name} ${v.voiceURI}`.toLowerCase();
      return identity.includes('bn-bd-pradeepneural') || identity.includes('pradeep');
    }) ??
    bnVoices.find((v) => {
      const identity = `${v.name} ${v.voiceURI}`.toLowerCase();
      return identity.includes('bn-in-bashkarneural') || identity.includes('bashkar');
    }) ??
    null
  );
}

function hasGenuineMaleBanglaVoice(voices: SpeechSynthesisVoice[]): boolean {
  return findApprovedMaleBanglaVoice(voices) !== null;
}

function selectVoiceForGender(
  voices: SpeechSynthesisVoice[],
  targetLang: LanguageCode,
  gender: VoiceGender
): { voice: SpeechSynthesisVoice | null; usePitchShift: number } {
  const pool = findVoicesForLang(voices, targetLang);
  if (pool.length === 0) {
    return { voice: null, usePitchShift: gender === 'male' ? 0.72 : 1.18 };
  }

  const hints = gender === 'male' ? MALE_HINTS : FEMALE_HINTS;
  const oppHints = gender === 'male' ? FEMALE_HINTS : MALE_HINTS;

  const exactMatch = pool.find((v) => {
    const name = v.name.toLowerCase();
    return hints.some((h) => name.includes(h));
  });

  if (exactMatch) {
    return { voice: exactMatch, usePitchShift: gender === 'male' ? 0.94 : 1.04 };
  }

  const nonOpposite = pool.find((v) => {
    const name = v.name.toLowerCase();
    return !oppHints.some((h) => name.includes(h));
  });

  if (pool.length >= 2) {
    const fallbackIdx = gender === 'male' ? 0 : pool.length - 1;
    const chosen = nonOpposite ?? pool[fallbackIdx];
    return {
      voice: chosen,
      usePitchShift: gender === 'male' ? 0.75 : 1.18,
    };
  }

  return {
    voice: pool[0],
    usePitchShift: gender === 'male' ? 0.68 : 1.2,
  };
}

function getMaleDeepPitchPlaybackRate(userSpeed: number): number {
  if (userSpeed <= 1) return 0.86;
  if (userSpeed <= 1.25) return 0.9;
  if (userSpeed <= 1.5) return 0.94;
  return 0.98;
}

function sanitizeDisplayText(raw: string): string {
  if (!raw) return '';
  return raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^[\s\-–—−_─═*~•·.=|]+$/.test(line))
    .map((line) => line.replace(/[-–—−_─═]{3,}/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

function sanitizeForSpeech(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, ', ')
    .replace(/(^|\s)রা[:ঃ\.]/g, '$1রাদিয়াল্লাহু আনহু ')
    .replace(/(^|\s)সা[:ঃ\.]/g, '$1সাল্লাল্লাহু আলাইহি ওয়া সাল্লাম ')
    .replace(/(^|\s)আ[:ঃ\.]/g, '$1আলাইহিস সালাম ')
    .replace(/(^|\s)হা[:ঃ\.]/g, '$1হাদীস ')
    .replace(/ঃ/g, ', ')
    .replace(/[:;]/g, ', ')
    .replace(/[\/\\|()[\]{}<>"'‘’“”`^~*•·+=_─═\-–—−]+/g, ' ')
    .replace(/([।.,?!])\s*([।.,?!])+/g, '$1')
    .replace(/^\s*[.,?!]+\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectSpeechLang(text: string, fallback: LanguageCode): LanguageCode {
  const bnMatches = text.match(/[\u0980-\u09FF]/g);
  if (bnMatches && bnMatches.length >= 2) return 'bn';
  const enMatches = text.match(/[A-Za-z]/g);
  if (enMatches && enMatches.length >= 3 && (!bnMatches || bnMatches.length === 0)) {
    return 'en';
  }
  return fallback;
}

function splitIntoSpeechSegments(raw: string, maxLen = 120): string[] {
  const cleaned = sanitizeForSpeech(raw);
  if (!cleaned) return [];

  const rawSentences = cleaned
    .split(/(?<=[।.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && /[\u0980-\u09FFA-Za-z]/.test(s));

  const segments: string[] = [];

  for (const sentence of rawSentences) {
    if (sentence.length <= maxLen) {
      segments.push(sentence);
      continue;
    }

    const clauses = sentence.split(/(?<=,)\s+/);
    let buffer = '';

    for (const clause of clauses) {
      if (clause.length > maxLen) {
        if (buffer) {
          segments.push(buffer.trim());
          buffer = '';
        }
        const words = clause.split(/\s+/);
        for (const word of words) {
          if ((buffer + ' ' + word).trim().length > maxLen) {
            if (buffer) segments.push(buffer.trim());
            buffer = word;
          } else {
            buffer = buffer ? `${buffer} ${word}` : word;
          }
        }
      } else if ((buffer + ' ' + clause).trim().length > maxLen) {
        if (buffer) segments.push(buffer.trim());
        buffer = clause;
      } else {
        buffer = buffer ? `${buffer} ${clause}` : clause;
      }
    }

    if (buffer.trim() && /[\u0980-\u09FFA-Za-z]/.test(buffer)) {
      segments.push(buffer.trim());
    }
  }

  return segments;
}

export const TafsirModal: React.FC<TafsirModalProps> = ({
  lang,
  verse,
  activeFootnoteId,
  arabicScript = 'uthmani',
  onClose,
}) => {
  const t = TRANSLATIONS[lang].quran;

  const [tafsirLang, setTafsirLang] = useState<LanguageCode>(lang);
  const [selectedSlug, setSelectedSlug] = useState<string>(
    lang === 'bn' ? BN_TAFSIRS[0].slug : EN_TAFSIRS[0].slug
  );
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [loadingTafsir, setLoadingTafsir] = useState(false);
  const [tafsirError, setTafsirError] = useState(false);
  const [footnotesMap, setFootnotesMap] = useState<Record<string, string>>({});

  // Tafsir Audio state
  const [voiceGender, setVoiceGender] = useState<VoiceGender>('male');
  const [voiceSpeed, setVoiceSpeed] = useState<number>(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechState, setSpeechState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [spokenChunkIndex, setSpokenChunkIndex] = useState<number | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  const playbackSessionIdRef = useRef(0);
  const chunkIndexRef = useRef(0);
  const speechStateRef = useRef<'idle' | 'playing' | 'paused'>('idle');
  const cancelTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const cloudAudioRef = useRef<HTMLAudioElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const lastScrolledSectionIdRef = useRef<string | null>(null);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopCloudAudio = useCallback(() => {
    const a = cloudAudioRef.current;
    if (a) {
      a.onended = null;
      a.onerror = null;
      a.pause();
      a.removeAttribute('src');
      a.load();
      cloudAudioRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (cancelTimerRef.current !== null) {
      window.clearTimeout(cancelTimerRef.current);
      cancelTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearInterval(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    loadVoices();
    const t1 = window.setTimeout(loadVoices, 300);
    const t2 = window.setTimeout(loadVoices, 1000);
    window.speechSynthesis.onvoiceschanged = loadVoices;
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (window.speechSynthesis.onvoiceschanged === loadVoices) {
        window.speechSynthesis.onvoiceschanged = null;
      }
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [speechSupported]);

  const stopSpeech = useCallback(() => {
    playbackSessionIdRef.current += 1;
    clearTimers();
    stopCloudAudio();
    speechStateRef.current = 'idle';
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeechState('idle');
    setSpokenChunkIndex(null);
    setAudioNotice(null);
  }, [speechSupported, clearTimers, stopCloudAudio]);

  useEffect(() => {
    setTafsirLang(lang);
    setSelectedSlug(lang === 'bn' ? BN_TAFSIRS[0].slug : EN_TAFSIRS[0].slug);
    stopSpeech();
  }, [lang, stopSpeech]);

  useEffect(() => {
    setVoiceSpeed((prev) => {
      if (tafsirLang === 'bn' && voiceGender === 'male' && prev < 1) return 1;
      if ((tafsirLang !== 'bn' || voiceGender !== 'male') && prev > 1.5) return 1.5;
      return prev;
    });
  }, [tafsirLang, voiceGender]);


  useEffect(() => {
    if (!verse) {
      stopSpeech();
      return;
    }

    let cancelled = false;
    setLoadingTafsir(true);
    setTafsirError(false);
    setFootnotesMap({});
    stopSpeech();

    fetchTafsirForAyah(selectedSlug, verse.verseKey)
      .then((res) => {
        if (!cancelled) {
          setParagraphs(res.map(sanitizeDisplayText).filter(Boolean));
          setLoadingTafsir(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTafsirError(true);
          setLoadingTafsir(false);
        }
      });

    const fnIds = Array.from(
      new Set(
        [...verse.bnSegments, ...verse.enSegments]
          .filter((s) => s.type === 'footnote' && s.footnoteId)
          .map((s) => s.footnoteId as string)
      )
    );

    if (activeFootnoteId && !fnIds.includes(activeFootnoteId)) {
      fnIds.unshift(activeFootnoteId);
    }

    fnIds.forEach((id) => {
      fetchFootnoteText(id)
        .then((txt) => {
          const cleaned = sanitizeDisplayText(txt);
          if (!cancelled && cleaned) {
            setFootnotesMap((prev) => ({ ...prev, [id]: cleaned }));
          }
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      stopSpeech();
    };
  }, [verse, selectedSlug, activeFootnoteId, stopSpeech]);

  const contextualNote = verse ? CONTEXTUAL_CLARIFICATIONS[verse.verseKey] : undefined;

  const speechChunks = useMemo<SpeechSubChunk[]>(() => {
    const chunks: SpeechSubChunk[] = [];
    if (contextualNote) {
      const cText =
        tafsirLang === 'bn'
          ? `${contextualNote.titleBn}। ${contextualNote.metaphorBn}। ${contextualNote.contextBn}। ${contextualNote.misconceptionVsTruthBn}`
          : `${contextualNote.titleEn}. ${contextualNote.metaphorEn}. ${contextualNote.contextEn}. ${contextualNote.misconceptionVsTruthEn}`;
      for (const seg of splitIntoSpeechSegments(cText)) {
        chunks.push({
          sectionId: 'contextual',
          text: seg,
          speechLang: detectSpeechLang(seg, tafsirLang),
        });
      }
    }

    Object.entries(footnotesMap).forEach(([id, txt]) => {
      for (const seg of splitIntoSpeechSegments(txt)) {
        chunks.push({
          sectionId: `fn_${id}`,
          text: seg,
          speechLang: detectSpeechLang(seg, tafsirLang),
        });
      }
    });

    paragraphs.forEach((p, idx) => {
      for (const seg of splitIntoSpeechSegments(p)) {
        chunks.push({
          sectionId: `tafsir_${idx}`,
          text: seg,
          speechLang: detectSpeechLang(seg, tafsirLang),
        });
      }
    });

    return chunks;
  }, [contextualNote, footnotesMap, paragraphs, tafsirLang]);

  useEffect(() => {
    if (speechState !== 'playing' || spokenChunkIndex === null) {
      if (speechState === 'idle') {
        lastScrolledSectionIdRef.current = null;
      }
      return;
    }
    const sectionId = speechChunks[spokenChunkIndex]?.sectionId;
    if (!sectionId || lastScrolledSectionIdRef.current === sectionId) return;
    const el = sectionRefs.current[sectionId];
    if (el) {
      lastScrolledSectionIdRef.current = sectionId;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [speechState, spokenChunkIndex, speechChunks]);

  const mainTafsirStartIndex = useMemo(
    () => speechChunks.findIndex((c) => c.sectionId.startsWith('tafsir_')),
    [speechChunks]
  );

  const speakFromIndex = useCallback(
    (startIdx: number, gender: VoiceGender, rate: number) => {
      if (speechChunks.length === 0) return;

      const safeStart = Math.max(0, Math.min(startIdx, speechChunks.length - 1));
      const sessionId = ++playbackSessionIdRef.current;
      clearTimers();
      stopCloudAudio();

      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }

      speechStateRef.current = 'playing';
      chunkIndexRef.current = safeStart;
      setSpeechState('playing');
      setSpokenChunkIndex(safeStart);
      setAudioNotice(null);

      const finishSession = () => {
        if (playbackSessionIdRef.current !== sessionId) return;
        clearTimers();
        stopCloudAudio();
        speechStateRef.current = 'idle';
        setSpeechState('idle');
        setSpokenChunkIndex(null);
      };

      const speakNext = (idx: number) => {
        if (
          playbackSessionIdRef.current !== sessionId ||
          speechStateRef.current !== 'playing'
        ) {
          return;
        }
        if (idx >= speechChunks.length) {
          finishSession();
          return;
        }

        clearTimers();
        stopCloudAudio();
        chunkIndexRef.current = idx;
        setSpokenChunkIndex(idx);

        const chunk = speechChunks[idx];
        const liveVoices = speechSupported ? window.speechSynthesis.getVoices() : [];
        const availableVoices = liveVoices.length > 0 ? liveVoices : voices;
        const langVoices = findVoicesForLang(availableVoices, chunk.speechLang);

        const approvedMaleBanglaVoice =
          chunk.speechLang === 'bn' && gender === 'male'
            ? findApprovedMaleBanglaVoice(availableVoices)
            : null;

        // Never substitute Google Translate or an unknown/local voice for the
        // user's approved male Bangla narrators. Pitch-shifting a female voice
        // does not turn it into the approved male voice.
        if (chunk.speechLang === 'bn' && gender === 'male' && !approvedMaleBanglaVoice) {
          setAudioNotice(
            'এই ডিভাইসে Pradeep বা Bashkar voice পাওয়া যায়নি। অন্য/নারী কণ্ঠ ব্যবহার করা হয়নি। Microsoft Edge-এ অনুমোদিত voice ইনস্টল/সক্রিয় করে আবার চেষ্টা করুন।'
          );
          finishSession();
          return;
        }

        // Preserve the existing female-voice fallback only. Male Bangla is
        // spoken exclusively by Pradeep (Bangladesh) or Bashkar (India).
        const useCloudAudioFallback =
          chunk.speechLang === 'bn' &&
          gender === 'female' &&
          langVoices.length === 0;

        if (useCloudAudioFallback) {
          const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=bn&client=tw-ob&q=${encodeURIComponent(
            chunk.text
          )}`;
          const audio = new Audio(ttsUrl) as HTMLAudioElement & {
            mozPreservesPitch?: boolean;
            webkitPreservesPitch?: boolean;
          };

          if (gender === 'male') {
            audio.preservesPitch = false;
            audio.mozPreservesPitch = false;
            audio.webkitPreservesPitch = false;
            audio.playbackRate = getMaleDeepPitchPlaybackRate(rate);
          } else {
            audio.preservesPitch = true;
            audio.mozPreservesPitch = true;
            audio.webkitPreservesPitch = true;
            audio.playbackRate = rate;
          }

          cloudAudioRef.current = audio;

          let settled = false;
          audio.onended = () => {
            if (settled || playbackSessionIdRef.current !== sessionId) return;
            settled = true;
            speakNext(idx + 1);
          };
          audio.onerror = () => {
            if (settled || playbackSessionIdRef.current !== sessionId) return;
            settled = true;
            if (langVoices.length > 0 && speechSupported) {
              // Offline / network fallback to available native Bangla voice with pitch contour
              const { voice, usePitchShift } = selectVoiceForGender(
                availableVoices,
                chunk.speechLang,
                gender
              );
              const utt = new SpeechSynthesisUtterance(chunk.text);
              utt.lang = voice?.lang || 'bn-BD';
              if (voice) utt.voice = voice;
              utt.rate = rate;
              utt.pitch = usePitchShift;
              utt.onend = () => speakNext(idx + 1);
              utt.onerror = () => speakNext(idx + 1);
              window.speechSynthesis.speak(utt);
              return;
            }
            setAudioNotice(
              lang === 'bn'
                ? 'এই ব্রাউজারে অফলাইন বাংলা ভয়েস নেই এবং অনলাইন অডিও লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন অথবা English তাফসির নির্বাচন করে শুনুন।'
                : 'No Bangla voice is installed in this browser and online audio failed. Check connection or switch Tafsir to English.'
            );
            finishSession();
          };
          audio.play().catch(() => {
            if (settled || playbackSessionIdRef.current !== sessionId) return;
            settled = true;
            setAudioNotice(
              lang === 'bn'
                ? 'বাংলা অডিও চালু করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন অথবা English তাফসির শুনুন।'
                : 'Could not play Bangla audio. Please try again or switch Tafsir to English.'
            );
            finishSession();
          });
          return;
        }

        if (!speechSupported || langVoices.length === 0) {
          finishSession();
          return;
        }

        const { voice, usePitchShift } =
          chunk.speechLang === 'bn' && gender === 'male'
            ? { voice: approvedMaleBanglaVoice, usePitchShift: 0.94 }
            : selectVoiceForGender(availableVoices, chunk.speechLang, gender);

        const utt = new SpeechSynthesisUtterance(chunk.text);
        utt.lang =
          voice?.lang || (chunk.speechLang === 'bn' ? 'bn-BD' : 'en-US');
        if (voice) utt.voice = voice;
        utt.rate = rate;
        utt.pitch = usePitchShift;

        let settled = false;
        const advanceOnce = () => {
          if (settled || playbackSessionIdRef.current !== sessionId) return;
          settled = true;
          if (watchdogTimerRef.current !== null) {
            window.clearInterval(watchdogTimerRef.current);
            watchdogTimerRef.current = null;
          }
          speakNext(idx + 1);
        };

        utt.onend = () => advanceOnce();
        utt.onerror = (ev) => {
          const errCode = (ev as SpeechSynthesisErrorEvent)?.error;
          if (errCode === 'canceled' || errCode === 'interrupted') return;
          advanceOnce();
        };

        let idleTicks = 0;
        const startedAt = Date.now();
        watchdogTimerRef.current = window.setInterval(() => {
          if (playbackSessionIdRef.current !== sessionId || settled) {
            if (watchdogTimerRef.current !== null) {
              window.clearInterval(watchdogTimerRef.current);
              watchdogTimerRef.current = null;
            }
            return;
          }
          if (speechStateRef.current !== 'playing') return;
          const elapsed = Date.now() - startedAt;
          if (
            elapsed > 1800 &&
            !window.speechSynthesis.speaking &&
            !window.speechSynthesis.pending
          ) {
            idleTicks += 1;
            if (idleTicks >= 2) {
              advanceOnce();
            }
          } else {
            idleTicks = 0;
          }
        }, 1000);

        try {
          window.speechSynthesis.speak(utt);
        } catch {
          advanceOnce();
        }
      };

      cancelTimerRef.current = window.setTimeout(() => {
        if (playbackSessionIdRef.current === sessionId) {
          speakNext(safeStart);
        }
      }, 90);
    },
    [speechSupported, speechChunks, voices, lang, clearTimers, stopCloudAudio]
  );

  const handleTogglePlaySpeech = () => {
    if (speechChunks.length === 0) return;

    if (speechState === 'playing') {
      playbackSessionIdRef.current += 1;
      clearTimers();
      stopCloudAudio();
      speechStateRef.current = 'paused';
      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      setSpeechState('paused');
      return;
    }

    if (speechState === 'paused') {
      speakFromIndex(chunkIndexRef.current, voiceGender, voiceSpeed);
      return;
    }

    speakFromIndex(0, voiceGender, voiceSpeed);
  };

  const handleChangeGender = (nextGender: VoiceGender) => {
    let adjustedSpeed = voiceSpeed;
    if (tafsirLang === 'bn' && nextGender === 'male' && voiceSpeed < 1) {
      adjustedSpeed = 1;
      setVoiceSpeed(1);
    } else if ((tafsirLang !== 'bn' || nextGender !== 'male') && voiceSpeed > 1.5) {
      adjustedSpeed = 1.5;
      setVoiceSpeed(1.5);
    }
    setVoiceGender(nextGender);
    if (speechState === 'playing' || speechState === 'paused') {
      speakFromIndex(chunkIndexRef.current, nextGender, adjustedSpeed);
    }
  };

  const handleChangeSpeed = (nextSpeed: number) => {
    setVoiceSpeed(nextSpeed);
    if (speechState === 'playing' || speechState === 'paused') {
      speakFromIndex(chunkIndexRef.current, voiceGender, nextSpeed);
    }
  };

  const handleJumpToSectionSpeech = (sectionId: string) => {
    const idx = speechChunks.findIndex((c) => c.sectionId === sectionId);
    if (idx >= 0) {
      speakFromIndex(idx, voiceGender, voiceSpeed);
    }
  };

  if (!verse) return null;

  const tafsirOptions = tafsirLang === 'bn' ? BN_TAFSIRS : EN_TAFSIRS;
  const speedOptions =
    tafsirLang === 'bn' && voiceGender === 'male'
      ? [1, 1.25, 1.5, 1.75]
      : [0.75, 1, 1.25, 1.5];
  const activeChunkId =
    spokenChunkIndex !== null ? speechChunks[spokenChunkIndex]?.sectionId : null;
  const canPlayAudio = speechChunks.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0E1D18] border border-emerald-950/10 dark:border-emerald-200/10 max-h-[88vh] flex flex-col shadow-2xl"
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 sm:hidden" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-emerald-950/10 dark:border-emerald-100/10 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-emerald-700 dark:text-amber-300 font-semibold">
              {verse.verseKey}
            </p>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.tafsirModalTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-emerald-950 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-5 space-y-6">
          {/* Arabic Reference */}
          <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-[#07110E] text-right">
            <p
              className={`${
                arabicScript === 'indopak' ? 'font-arabic-indopak' : 'font-arabic'
              } text-2xl leading-[2] text-emerald-950 dark:text-emerald-50`}
              dir="rtl"
            >
              {arabicScript === 'indopak' && verse.textIndopak
                ? sanitizeIndoPakText(verse.textIndopak)
                : verse.textUthmani}
            </p>
          </div>

          {/* Tafsir Audio Reader Controls (Male / Female Voice + Speed) */}
          <section className="rounded-2xl bg-emerald-50/80 dark:bg-[#07110E] border border-emerald-700/15 dark:border-emerald-300/15 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-900 dark:text-amber-300">
                <Volume2 className="w-4 h-4 shrink-0" />
                <span className="text-xs sm:text-sm font-bold">{t.tafsirAudioTitle}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlaySpeech}
                  disabled={!canPlayAudio}
                  className="min-h-[44px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {speechState === 'playing' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>{t.tafsirPause}</span>
                    </>
                  ) : speechState === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{t.tafsirResume}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{t.tafsirListen}</span>
                    </>
                  )}
                </button>

                {mainTafsirStartIndex > 0 && speechState === 'idle' && (
                  <button
                    type="button"
                    onClick={() => speakFromIndex(mainTafsirStartIndex, voiceGender, voiceSpeed)}
                    className="min-h-[44px] px-3 rounded-xl border border-emerald-700/30 dark:border-amber-300/30 text-emerald-900 dark:text-amber-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'মূল তাফসির শুনুন' : 'Play Main Tafsir'}</span>
                  </button>
                )}

                {speechState !== 'idle' && (
                  <button
                    type="button"
                    onClick={stopSpeech}
                    className="min-h-[44px] px-3 rounded-xl border border-emerald-950/15 dark:border-emerald-200/15 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>{t.tafsirStop}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-emerald-950/10 dark:border-emerald-100/10">
              {/* Male / Female Voice Selector */}
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.voiceGenderLabel}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'male' as VoiceGender, label: t.maleVoice },
                      { id: 'female' as VoiceGender, label: t.femaleVoice },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleChangeGender(g.id)}
                      className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        voiceGender === g.id
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white dark:bg-[#0E1D18] border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Speed Selector */}
              <div>
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.voiceSpeedLabel}
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {speedOptions.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => handleChangeSpeed(spd)}
                      className={`min-h-[40px] rounded-xl text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                        voiceSpeed === spd
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white dark:bg-[#0E1D18] border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {audioNotice && (
              <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed pt-1">
                {audioNotice}
              </p>
            )}
          </section>

          {/* Curated Contextual & Metaphorical Guardrail Note (100% Offline) */}
          {contextualNote && (
            <section
              ref={(el) => {
                sectionRefs.current['contextual'] = el;
              }}
              className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors ${
                activeChunkId === 'contextual'
                  ? 'bg-amber-100/90 dark:bg-amber-900/40 border-amber-500'
                  : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-600/25 dark:border-amber-400/25'
              }`}
            >
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <h4 className="text-sm sm:text-base font-bold">
                  {t.contextualSectionTitle}
                </h4>
              </div>

              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? contextualNote.titleBn : contextualNote.titleEn}
              </p>

              <p className="font-arabic text-lg text-emerald-900 dark:text-amber-200" dir="rtl">
                {contextualNote.arabicFocus}
              </p>

              <div className="space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                <div>
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                    {t.metaphorLabel}
                  </p>
                  <p className="mt-1">
                    {lang === 'bn' ? contextualNote.metaphorBn : contextualNote.metaphorEn}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                    {t.contextLabel}
                  </p>
                  <p className="mt-1">
                    {lang === 'bn' ? contextualNote.contextBn : contextualNote.contextEn}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                    {t.truthLabel}
                  </p>
                  <p className="mt-1">
                    {lang === 'bn'
                      ? contextualNote.misconceptionVsTruthBn
                      : contextualNote.misconceptionVsTruthEn}
                  </p>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                  {t.sourceLabel}:{' '}
                  {lang === 'bn' ? contextualNote.sourcesBn : contextualNote.sourcesEn}
                </p>
              </div>
            </section>
          )}

          {/* Footnotes Section */}
          {Object.keys(footnotesMap).length > 0 && (
            <section className="space-y-2.5">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t.footnotesTitle}
              </h4>
              <div className="space-y-2">
                {Object.entries(footnotesMap).map(([id, text]) => (
                  <div
                    key={id}
                    ref={(el) => {
                      sectionRefs.current[`fn_${id}`] = el;
                    }}
                    className={`p-3.5 rounded-xl border text-sm leading-relaxed transition-colors flex items-start justify-between gap-2 ${
                      activeChunkId === `fn_${id}` || activeFootnoteId === id
                        ? 'bg-emerald-50 dark:bg-emerald-900/35 border-emerald-600/40 text-slate-900 dark:text-slate-100'
                        : 'bg-slate-50 dark:bg-[#07110E] border-emerald-950/10 dark:border-emerald-200/10 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1 whitespace-pre-line">
                      <span className="font-bold text-emerald-700 dark:text-amber-300 mr-1.5">
                        *
                      </span>
                      <span>{text}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToSectionSpeech(`fn_${id}`)}
                      title={lang === 'bn' ? 'এই টীকা শুনুন' : 'Play this footnote'}
                      className="shrink-0 min-h-[34px] min-w-[34px] rounded-lg hover:bg-emerald-950/10 dark:hover:bg-emerald-100/10 text-emerald-700 dark:text-amber-300 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Scholarly Tafsir */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>{t.scholarlyTafsirTitle}</span>
                </h4>
                {mainTafsirStartIndex >= 0 && (
                  <button
                    type="button"
                    onClick={() => speakFromIndex(mainTafsirStartIndex, voiceGender, voiceSpeed)}
                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-700/10 dark:bg-amber-400/15 text-emerald-800 dark:text-amber-300 hover:bg-emerald-700/20 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'এখান থেকে শুনুন' : 'Listen'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#07110E]">
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setTafsirLang('bn');
                    setSelectedSlug(BN_TAFSIRS[0].slug);
                    if (voiceGender === 'male' && voiceSpeed < 1) {
                      setVoiceSpeed(1);
                    }
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    tafsirLang === 'bn'
                      ? 'bg-white dark:bg-emerald-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  বাংলা
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setTafsirLang('en');
                    setSelectedSlug(EN_TAFSIRS[0].slug);
                    if (voiceSpeed > 1.5) {
                      setVoiceSpeed(1.5);
                    }
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    tafsirLang === 'en'
                      ? 'bg-white dark:bg-emerald-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  English
                </button>
              </div>
            </div>

            <select
              value={selectedSlug}
              onChange={(e) => {
                stopSpeech();
                setSelectedSlug(e.target.value);
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#07110E] text-sm text-slate-900 dark:text-slate-100 border border-emerald-950/10 dark:border-emerald-200/10"
            >
              {tafsirOptions.map((opt) => (
                <option key={opt.slug} value={opt.slug}>
                  {opt.label}
                </option>
              ))}
            </select>

            {loadingTafsir ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                {t.tafsirLoading}
              </p>
            ) : tafsirError || paragraphs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                {t.tafsirUnavailableOffline}
              </p>
            ) : (
              <div className="space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {paragraphs.map((p, idx) => (
                  <p
                    key={idx}
                    ref={(el) => {
                      sectionRefs.current[`tafsir_${idx}`] = el;
                    }}
                    onClick={() => handleJumpToSectionSpeech(`tafsir_${idx}`)}
                    className={`rounded-xl p-2.5 -mx-2 transition-colors whitespace-pre-line cursor-pointer hover:bg-emerald-950/5 dark:hover:bg-emerald-100/5 ${
                      activeChunkId === `tafsir_${idx}`
                        ? 'bg-amber-100/80 dark:bg-amber-500/20 text-slate-950 dark:text-amber-100'
                        : ''
                    }`}
                  >
                    {p}
                  </p>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
