export type QuranReadingMode =
  | 'arabic-pronunciation-meaning'
  | 'arabic-meaning'
  | 'arabic-pronunciation';

export interface QuranReadingVisibility {
  showPronunciation?: boolean;
  showMeaning?: boolean;
}

/** Legacy saved preferences are normalized to one of the three safe Arabic-first modes. */
export function getQuranReadingMode(
  visibility: QuranReadingVisibility
): QuranReadingMode {
  const pronunciation = visibility.showPronunciation ?? true;
  const meaning = visibility.showMeaning ?? true;

  if (pronunciation && meaning) return 'arabic-pronunciation-meaning';
  if (meaning) return 'arabic-meaning';
  if (pronunciation) return 'arabic-pronunciation';

  // Never allow an empty reading view; restore the complete default.
  return 'arabic-pronunciation-meaning';
}

export function applyQuranReadingMode(
  mode: QuranReadingMode
): { showArabic: true; showPronunciation: boolean; showMeaning: boolean } {
  switch (mode) {
    case 'arabic-meaning':
      return { showArabic: true, showPronunciation: false, showMeaning: true };
    case 'arabic-pronunciation':
      return { showArabic: true, showPronunciation: true, showMeaning: false };
    case 'arabic-pronunciation-meaning':
    default:
      return { showArabic: true, showPronunciation: true, showMeaning: true };
  }
}
