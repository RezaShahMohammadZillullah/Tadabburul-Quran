import { QaidaTile } from '../data/qaidaData';

export const QAIDA_AUDIO_VERSION = '2';

export type QaidaAudioFailureReason = 'missing-local-asset' | 'network-error';

const JSDELIVR_ALPHABET_BASE =
  'https://cdn.jsdelivr.net/gh/adnan/Arabic-Alphabet@master/sounds';
const QURAN_WBW_BASE = 'https://audio.qurancdn.com/wbw';

const ALPHABET_CDN_FALLBACK: Record<string, string> = {
  alif: '1_alif.mp3',
  ba: '2_baa.mp3',
  ta: '3_taa.mp3',
  tha: '4_thaa.mp3',
  jim: '5_jeem.mp3',
  ha_small: '6_haa.mp3',
  kha: '7_khaa.mp3',
  dal: '8_daal.mp3',
  dhal: '9_zaal.mp3',
  ra: '10_raa.mp3',
  za: '11_zaa.mp3',
  sin: '12_seen.mp3',
  shin: '13_sheen.mp3',
  sad: '14_saad.mp3',
  dad: '15_daad.mp3',
  taw: '16_taah.mp3',
  zaw: '17_zhaa.mp3',
  ain: '18_ain.mp3',
  ghain: '19_ghain.mp3',
  fa: '20_faa.mp3',
  qaf: '21_qaaf.mp3',
  kaf: '22_kaaf.mp3',
  lam: '23_laam.mp3',
  mim: '24_meem.mp3',
  nun: '25_noon.mp3',
  ha_round: '26_haah.mp3',
  waw: '27_waw.mp3',
  hamzah: '28_hamzah.mp3',
  ya: '30_yaa.mp3',
  // Compound letter shape tiles (Nadia Lesson 2)
  'n2-1': '2_baa.mp3',
  'n2-2': '3_taa.mp3',
  'n2-3': '5_jeem.mp3',
  'n2-4': '12_seen.mp3',
  'n2-5': '18_ain.mp3',
  'n2-6': '20_faa.mp3',
  'n2-7': '22_kaaf.mp3',
  'n2-8': '24_meem.mp3',
  'n2-9': '26_haah.mp3',
  'n2-10': '30_yaa.mp3',
  'n2-11': '29_laaa.mp3',
  'nr2-1': '29_laaa.mp3',
};

// Verified Quran.com Word-by-Word (WBW) audio clips for Quranic words & phrases
const QURAN_WBW_FALLBACK: Record<string, string[]> = {
  'n2-12': ['001_001_001.mp3'],
  'n4-6': ['006_012_009.mp3'],
  'n4-7': ['113_002_004.mp3'],
  'n4-8': ['041_046_002.mp3'],
  'n5-3': ['002_030_002.mp3'],
  'n5-4': ['002_030_012.mp3'],
  'n5-5': ['005_015_021.mp3'],
  'n5-6': ['001_004_001.mp3'],
  'n6-2': ['106_004_007.mp3'],
  'n6-3': ['003_096_003.mp3'],
  'n6-4': ['009_035_001.mp3'],
  'n7-2': ['043_021_003.mp3'],
  'n7-3': ['024_018_006.mp3'],
  'n7-4': ['111_001_004.mp3'],
  'n8-1': ['002_062_008.mp3', '002_062_009.mp3'],
  'n8-2': ['002_008_003.mp3', '002_008_004.mp3'],
  'n8-3': ['002_027_005.mp3', '002_027_006.mp3'],
  'n8-4': ['113_002_001.mp3', '113_002_002.mp3'],
  'n9-3': ['112_001_004.mp3'],
  'n9-4': ['016_017_005.mp3'],
  'n10-2': ['045_036_003.mp3'],
  'n10-3': ['030_022_009.mp3'],
  'n10-4': ['040_067_006.mp3'],
  'n11-1': ['001_005_001.mp3'],
  'n11-2': ['001_005_004.mp3'],
  'n11-3': ['001_006_003.mp3'],
  'n11-4': ['014_025_012.mp3'],
  'n12-1': ['110_001_002.mp3'],
  'n12-2': ['002_235_012.mp3', '002_235_013.mp3'],
  'n13-2': ['013_031_037.mp3'],
  'n13-3': ['110_003_007.mp3'],
  'nr4-4': ['016_075_001.mp3'],
  'nr4-5': ['002_108_007.mp3'],
  'nr6-3': ['016_051_009.mp3'],
  'nr6-4': ['002_026_030.mp3'],
  'nr11-1': ['112_001_001.mp3', '112_001_002.mp3', '112_001_003.mp3'],
  'nr11-2': ['001_001_001.mp3', '001_001_002.mp3'],
  'nr11-3': ['020_114_015.mp3', '002_022_016.mp3'],
  'nr11-4': ['011_011_007.mp3', '011_011_008.mp3'],
  'd5-2': ['006_012_009.mp3'],
  'd5-3': ['012_053_010.mp3'],
  'd5-4': ['112_001_004.mp3'],
  'd5-6': ['098_002_005.mp3'],
};

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

export function getHusaryVerseUrl(chapterId: number, verseNumber: number): string {
  return `https://everyayah.com/data/Husary_128kbps/${pad3(chapterId)}${pad3(Math.max(1, verseNumber))}.mp3`;
}

export function getLocalQaidaAudioUrl(tileId: string): string {
  return `/qaida-audio/${tileId}.mp3?v=${QAIDA_AUDIO_VERSION}`;
}

export function getFallbackCdnAudioUrls(tile: QaidaTile): string[] {
  if (tile.audioSurahAyah) {
    return [getHusaryVerseUrl(tile.audioSurahAyah.chapterId, tile.audioSurahAyah.verseNumber)];
  }
  const wbwFiles = QURAN_WBW_FALLBACK[tile.id];
  if (wbwFiles && wbwFiles.length > 0) {
    return wbwFiles.map((f) => `${QURAN_WBW_BASE}/${f}`);
  }
  const letterFile = ALPHABET_CDN_FALLBACK[tile.id];
  return letterFile ? [`${JSDELIVR_ALPHABET_BASE}/${letterFile}`] : [];
}

export function isValidAudioContentType(contentType: string | null): boolean {
  if (!contentType) return true;
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
    return false;
  }
  return ct.startsWith('audio/') || ct.includes('octet-stream');
}

// Cache HEAD check results per session so missing local files fail instantaneously without repeated network noise
const localAudioAvailabilityCache = new Map<string, boolean>();

export async function checkLocalQaidaAudioExists(url: string): Promise<boolean> {
  const cached = localAudioAvailabilityCache.get(url);
  if (cached !== undefined) return cached;

  try {
    const resp = await fetch(url, { method: 'HEAD' });
    const exists = resp.ok && isValidAudioContentType(resp.headers.get('content-type'));
    localAudioAvailabilityCache.set(url, exists);
    return exists;
  } catch {
    return false;
  }
}

async function findArabicSpeechVoice(): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

  let voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener?.('voiceschanged', done);
        resolve();
      };
      window.speechSynthesis.addEventListener?.('voiceschanged', done);
      window.setTimeout(done, 150);
    });
    voices = window.speechSynthesis.getVoices();
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === 'ar-sa') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('ar')) ??
    null
  );
}

export function stopQaidaSpeechSynthesis(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export interface PlayQaidaAudioOptions {
  el: HTMLAudioElement;
  tile: QaidaTile;
  isCurrentSeq: () => boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onFailure?: (reason: QaidaAudioFailureReason) => void;
}

export async function playQaidaTileAudio({
  el,
  tile,
  isCurrentSeq,
  onStart,
  onComplete,
  onFailure,
}: PlayQaidaAudioOptions): Promise<void> {
  if (!isCurrentSeq()) return;

  const localUrl = getLocalQaidaAudioUrl(tile.id);
  const backupCdnUrls = getFallbackCdnAudioUrls(tile);

  const playSequence = (urls: string[], onSequenceError: () => void) => {
    let idx = 0;
    let startedNotified = false;

    const step = () => {
      if (!isCurrentSeq()) return;
      if (idx >= urls.length) {
        onComplete?.();
        return;
      }

      const url = urls[idx];
      idx += 1;

      el.onended = () => {
        if (!isCurrentSeq()) return;
        step();
      };
      el.onerror = () => {
        if (!isCurrentSeq()) return;
        onSequenceError();
      };
      el.src = url;
      el.currentTime = 0;

      if (!startedNotified) {
        startedNotified = true;
        onStart?.();
      }
      el.play().catch(() => {
        if (!isCurrentSeq()) return;
        onSequenceError();
      });
    };

    step();
  };

  const trySpeechOrFail = async () => {
    if (!isCurrentSeq()) return;
    const arVoice = await findArabicSpeechVoice();
    if (!isCurrentSeq()) return;

    if (arVoice && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(tile.arabic);
        utterance.voice = arVoice;
        utterance.lang = arVoice.lang || 'ar-SA';
        utterance.rate = 0.85;

        let finished = false;
        const safetyTimer = window.setTimeout(() => {
          if (finished || !isCurrentSeq()) return;
          finished = true;
          onComplete?.();
        }, 6500);

        utterance.onend = () => {
          if (finished) return;
          finished = true;
          window.clearTimeout(safetyTimer);
          if (!isCurrentSeq()) return;
          onComplete?.();
        };
        utterance.onerror = () => {
          if (finished) return;
          finished = true;
          window.clearTimeout(safetyTimer);
          if (!isCurrentSeq()) return;
          onFailure?.('missing-local-asset');
          onComplete?.();
        };

        onStart?.();
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // fall through to failure report
      }
    }

    onFailure?.('missing-local-asset');
    onComplete?.();
  };

  const localExists = await checkLocalQaidaAudioExists(localUrl);
  if (!isCurrentSeq()) return;

  if (localExists) {
    playSequence([localUrl], () => {
      if (backupCdnUrls.length > 0) {
        playSequence(backupCdnUrls, () => {
          onFailure?.('network-error');
          onComplete?.();
        });
      } else {
        void trySpeechOrFail();
      }
    });
    return;
  }

  if (backupCdnUrls.length > 0) {
    playSequence(backupCdnUrls, () => {
      onFailure?.('network-error');
      onComplete?.();
    });
    return;
  }

  await trySpeechOrFail();
}
