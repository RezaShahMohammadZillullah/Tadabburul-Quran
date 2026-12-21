import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyQuranReadingMode,
  getQuranReadingMode,
} from '../src/utils/quranDisplayMode';

test('defaults to Arabic, pronunciation, and meaning', () => {
  assert.equal(getQuranReadingMode({}), 'arabic-pronunciation-meaning');
  assert.deepEqual(applyQuranReadingMode('arabic-pronunciation-meaning'), {
    showArabic: true, showPronunciation: true, showMeaning: true,
  });
});

test('supports Arabic with meaning and no pronunciation', () => {
  assert.equal(getQuranReadingMode({ showPronunciation: false, showMeaning: true }), 'arabic-meaning');
  assert.deepEqual(applyQuranReadingMode('arabic-meaning'), {
    showArabic: true, showPronunciation: false, showMeaning: true,
  });
});

test('supports Arabic with pronunciation and no meaning', () => {
  assert.equal(getQuranReadingMode({ showPronunciation: true, showMeaning: false }), 'arabic-pronunciation');
  assert.deepEqual(applyQuranReadingMode('arabic-pronunciation'), {
    showArabic: true, showPronunciation: true, showMeaning: false,
  });
});

test('repairs legacy empty visibility preferences to the safe default', () => {
  assert.equal(getQuranReadingMode({ showPronunciation: false, showMeaning: false }), 'arabic-pronunciation-meaning');
});

test('every reading mode keeps Arabic enabled', () => {
  for (const mode of ['arabic-pronunciation-meaning', 'arabic-meaning', 'arabic-pronunciation'] as const) {
    assert.equal(applyQuranReadingMode(mode).showArabic, true);
  }
});
