import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COACHING_DEFAULT_CONFIG,
  COACHING_TERMS,
  MADRASA_CONFIG,
  MADRASA_TERMS,
  buildCoachingConfig,
  isFeatureOn,
  term,
} from '../src/config/institution';
import { resolveEdition } from '../src/config/edition';

test('edition: standard and enterprise detection unchanged', () => {
  assert.equal(resolveEdition('standard', 'tadabbur.vartexengg.com'), 'standard');
  assert.equal(resolveEdition('enterprise', 'localhost'), 'enterprise');
  assert.equal(resolveEdition('standard', 'academy.vartexengg.com'), 'enterprise');
  assert.equal(resolveEdition('standard', 'ACADEMY.vartexengg.com'), 'enterprise');
  assert.equal(resolveEdition(undefined, undefined), 'standard');
});

test('edition: coaching mode always wins', () => {
  assert.equal(resolveEdition('coaching', 'academy.vartexengg.com'), 'coaching');
  assert.equal(resolveEdition('coaching', undefined), 'coaching');
});

test('coaching config turns every Islamic feature off and keeps the academy portal on', () => {
  const c = buildCoachingConfig();
  for (const f of ['quran', 'qaida', 'hifz', 'prayerTimes', 'qibla', 'dua', 'hijriDate', 'islamicNotifications', 'mainAppReturn'] as const) {
    assert.equal(isFeatureOn(c, f), false, f);
  }
  assert.equal(isFeatureOn(c, 'academyPortal'), true);
});

test('madrasa config keeps every feature on', () => {
  for (const v of Object.values(MADRASA_CONFIG.features)) assert.equal(v, true);
});

test('terminology: both languages exist for every key in both vocabularies', () => {
  for (const vocab of [MADRASA_TERMS, COACHING_TERMS]) {
    for (const [k, v] of Object.entries(vocab)) {
      assert.ok(v.bn.trim().length > 0, `bn ${k}`);
      assert.ok(v.en.trim().length > 0, `en ${k}`);
    }
  }
  assert.deepEqual(Object.keys(MADRASA_TERMS).sort(), Object.keys(COACHING_TERMS).sort());
});

test('terminology: coaching renames madrasa words', () => {
  const c = buildCoachingConfig();
  assert.equal(term(c, 'teacher', 'en'), 'Teacher');
  assert.equal(term(c, 'teacher', 'bn'), 'শিক্ষক');
  assert.equal(term(MADRASA_CONFIG, 'teacher', 'en'), 'Ustad');
  assert.equal(term(c, 'admin', 'en'), 'Admin');
});

test('overrides: name, tagline, colour, language', () => {
  const c = buildCoachingConfig({ nameBn: ' উত্তরণ ', nameEn: 'Uttoron', brandColor: '#112233', defaultLanguage: 'en' });
  assert.equal(c.name.bn, 'উত্তরণ');
  assert.equal(c.name.en, 'Uttoron');
  assert.equal(c.brandColor, '#112233');
  assert.equal(c.defaultLanguage, 'en');
  assert.equal(c.tagline.en, COACHING_DEFAULT_CONFIG.tagline.en);
});

test('overrides: invalid colour/language fall back to safe defaults', () => {
  const c = buildCoachingConfig({ brandColor: 'red', defaultLanguage: 'fr', nameEn: '   ' });
  assert.equal(c.brandColor, COACHING_DEFAULT_CONFIG.brandColor);
  assert.equal(c.defaultLanguage, 'bn');
  assert.equal(c.name.en, COACHING_DEFAULT_CONFIG.name.en);
});

test('overrides do not mutate shared defaults', () => {
  buildCoachingConfig({ nameEn: 'X' });
  assert.equal(COACHING_DEFAULT_CONFIG.name.en, 'Coaching Center');
});
