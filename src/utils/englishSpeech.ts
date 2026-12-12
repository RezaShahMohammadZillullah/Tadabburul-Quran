const EN_MALE_HINTS = [
  'google uk english male',
  'microsoft guy',
  'microsoft david',
  'microsoft mark',
  'microsoft andrew',
  'microsoft ryan',
  'microsoft george',
  'microsoft christopher',
  'microsoft eric',
  'daniel',
  'alex',
  'aaron',
  'arthur',
  'james',
  'thomas',
  'liam',
  'rishi',
  'oliver',
  'male',
  'man',
];

const EN_FEMALE_HINTS = [
  'female',
  'woman',
  'google uk english female',
  'google us english',
  'zira',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'aria',
  'jenny',
  'susan',
  'sonia',
  'libby',
  'hazel',
  'emma',
  'ava',
  'sara',
  'natasha',
  'catherine',
];

let speechSessionId = 0;
let activeTimer: number | null = null;

function clearActiveTimer() {
  if (activeTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
}

export function selectEnglishMaleVoice(): {
  voice: SpeechSynthesisVoice | null;
  pitch: number;
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, pitch: 0.9 };
  }
  const voices = window.speechSynthesis.getVoices();
  const enVoices = voices.filter((v) => {
    const l = v.lang.toLowerCase();
    const n = v.name.toLowerCase();
    return l.startsWith('en') || n.includes('english');
  });

  if (enVoices.length === 0) {
    return { voice: null, pitch: 0.8 };
  }

  for (const hint of EN_MALE_HINTS) {
    const match = enVoices.find((v) => v.name.toLowerCase().includes(hint));
    if (match) {
      return { voice: match, pitch: 0.96 };
    }
  }

  const nonFemale = enVoices.find((v) => {
    const n = v.name.toLowerCase();
    return !EN_FEMALE_HINTS.some((h) => n.includes(h));
  });

  if (nonFemale) {
    return { voice: nonFemale, pitch: 0.84 };
  }

  return { voice: enVoices[0], pitch: 0.74 };
}

export function stopEnglishSpeech(): void {
  speechSessionId += 1;
  clearActiveTimer();
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

export function speakEnglishMale(
  rawText: string,
  rate: number,
  onDone: () => void
): () => void {
  const text = rawText.replace(/\s+/g, ' ').trim();
  const mySid = ++speechSessionId;
  clearActiveTimer();

  if (
    !text ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window)
  ) {
    activeTimer = window.setTimeout(() => {
      if (speechSessionId === mySid) onDone();
    }, 50);
    return () => {
      if (speechSessionId === mySid) stopEnglishSpeech();
    };
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    clearActiveTimer();
    if (speechSessionId === mySid) {
      onDone();
    }
  };

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const { voice, pitch } = selectEnglishMaleVoice();
    utter.lang = voice?.lang || 'en-US';
    if (voice) utter.voice = voice;
    utter.pitch = pitch;
    utter.rate = Math.max(0.75, Math.min(2.0, rate || 1));
    utter.onend = finish;
    utter.onerror = finish;

    const estMs = Math.max(
      2800,
      Math.min(45000, Math.round((text.length * 88) / Math.max(0.7, utter.rate)))
    );
    activeTimer = window.setTimeout(finish, estMs);
    window.speechSynthesis.speak(utter);
  } catch {
    finish();
  }

  return () => {
    if (speechSessionId === mySid) stopEnglishSpeech();
  };
}
