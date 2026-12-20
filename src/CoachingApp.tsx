import React, { useEffect, useState } from 'react';
import { EnterpriseAcademyModal } from './components/EnterpriseAcademyModal';
import { getCoachingConfig } from './config/runtime';
import type { LangCode } from './config/institution';

const LANG_KEY = 'coaching_lang';
const config = getCoachingConfig();

function readLang(): LangCode {
  try {
    const v = localStorage.getItem(LANG_KEY);
    if (v === 'bn' || v === 'en') return v;
  } catch {
    /* storage unavailable */
  }
  return config.defaultLanguage;
}

/**
 * Coaching edition shell. Unlike Standard/Enterprise it does not mount the Quran / prayer
 * app at all (no GPS prompt, no Islamic notifications). The institute portal IS the app.
 */
export default function CoachingApp() {
  const [lang, setLang] = useState<LangCode>(readLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${config.name[lang]}`;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* ignore */
    }
  }, [lang]);

  return (
    <EnterpriseAcademyModal
      lang={lang}
      onChangeLang={setLang}
      open
      forcePortal
      hideMainApp
      onClose={() => {}}
    />
  );
}
