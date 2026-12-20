// Terminology layer for the coaching edition (phase P1b).
// Every portal string already goes through a per-file tx(bn, en) helper. Instead of
// rewriting thousands of strings, tx now passes its result through applyTerms(), which
// swaps madrasa wording for the institute's vocabulary. For Standard/Enterprise builds it
// is the identity function, so the madrasa app is unchanged.

type Rule = [RegExp, string];

// Bengali: "সবক" is deliberately not replaced here ("সবকিছু" = "everything" would break);
// lesson wording moves to the generic content model in P3.
const COACHING_RULES_BN: Rule[] = [
  [/ওস্তাদ|উস্তাদ/g, 'শিক্ষক'],
  [/প্রিন্সিপাল/g, 'অ্যাডমিন'],
  [/মাদরাসা|মাদ্রাসা/g, 'কোচিং সেন্টার'],
];

const COACHING_RULES_EN: Rule[] = [
  [/Ustad/g, 'Teacher'],
  [/ustad/g, 'teacher'],
  [/Principal/g, 'Admin'],
  [/principal/g, 'admin'],
  [/Madrasa|Madrassa|Madrasah/g, 'Coaching Center'],
  [/madrasa|madrassa|madrasah/g, 'coaching center'],
];

export function applyTerms(text: string, lang: 'bn' | 'en', coaching: boolean): string {
  if (!coaching || !text) return text;
  const rules = lang === 'bn' ? COACHING_RULES_BN : COACHING_RULES_EN;
  let out = text;
  for (const [re, to] of rules) out = out.replace(re, to);
  return out;
}

const IS_COACHING_BUILD =
  ((import.meta as unknown as { env?: { MODE?: string } }).env?.MODE ?? '') === 'coaching';

/** Drop-in replacement for the per-file `tx` helpers. */
export function makeTx(lang: 'bn' | 'en', coaching: boolean = IS_COACHING_BUILD) {
  return (bn: string, en: string): string => applyTerms(lang === 'bn' ? bn : en, lang, coaching);
}

/** For module-level helpers without a `lang` prop: follows <html lang> (the shells keep it in sync). */
export function txDoc(bn: string, en: string, coaching: boolean = IS_COACHING_BUILD): string {
  const lang: 'bn' | 'en' =
    typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'bn';
  return applyTerms(lang === 'bn' ? bn : en, lang, coaching);
}
