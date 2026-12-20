import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildCoachingConfig } from '../src/config/institution';
import { transformCoachingHtml } from '../src/config/coachingHtml';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('coaching html: no Tadabbur/Quran SEO leftovers', () => {
  const out = transformCoachingHtml(html, buildCoachingConfig({ nameEn: 'Uttoron Coaching', nameBn: 'উত্তরণ কোচিং' }));
  assert.ok(!/tadabbur/i.test(out), 'tadabbur');
  assert.ok(!out.includes('application/ld+json'), 'json-ld');
  assert.ok(!/og:|twitter:|canonical|hreflang/.test(out), 'social/seo tags');
  assert.ok(!out.includes('কুরআন'), 'quran text');
  assert.ok(out.includes('<title>উত্তরণ কোচিং | Uttoron Coaching</title>'));
  assert.ok(out.includes('<meta name="theme-color" content="#1D4ED8" />'));
  assert.ok(out.includes('<meta name="description"'));
  assert.ok(out.includes('<div id="root">'));
});

test('coaching html: keeps scripts and stylesheet links', () => {
  const out = transformCoachingHtml(html, buildCoachingConfig());
  assert.ok(out.includes('type="module"'));
  assert.ok(out.includes('fonts.googleapis.com'));
});

test('coaching html: escapes institute names', () => {
  const out = transformCoachingHtml(html, buildCoachingConfig({ nameEn: 'A "B" <C>' }));
  assert.ok(out.includes('A &quot;B&quot; &lt;C&gt;'));
  assert.ok(!out.includes('<C>'));
});
