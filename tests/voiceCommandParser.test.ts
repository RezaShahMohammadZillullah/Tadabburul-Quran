import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceCommand } from '../src/utils/voiceCommandParser';

test('recognizes Romanized Bangla Quran recitation commands', () => {
  for (const phrase of [
    'tilwat koro',
    'tilawat koro',
    'tilawat korun',
    'tilawat koren',
    'tilawat shuru koro',
    'poro',
    'porun',
    'quran poro',
  ]) {
    const parsed = parseVoiceCommand(phrase);
    assert.equal(parsed.matched, true, phrase);
    assert.equal(parsed.tab, 'quran', phrase);
    assert.equal(parsed.action, 'play', phrase);
  }
});

test('recognizes Bangla and Arabic paired audio requests', () => {
  for (const phrase of [
    'bangla o arbi',
    'arbi o bangla',
    'bangla ar arbi',
    'bangla and arabic',
    'arabic and bangla',
    'বাংলা ও আরবি',
    'আরবি ও বাংলা',
  ]) {
    const parsed = parseVoiceCommand(phrase);
    assert.equal(parsed.matched, true, phrase);
    assert.equal(parsed.tab, 'quran', phrase);
    assert.equal(parsed.audioMode, 'arabic-bangla', phrase);
  }
});

test('recognizes Romanized and Bangla meaning-with requests', () => {
  for (const phrase of [
    'orthosoho',
    'ortho soho',
    'ortho shoho',
    'meaning soho',
    'meaning shoho',
    'with meaning',
    'অর্থসহ',
    'অর্থ সহ',
  ]) {
    const parsed = parseVoiceCommand(phrase);
    assert.equal(parsed.matched, true, phrase);
    assert.equal(parsed.tab, 'quran', phrase);
    assert.equal(parsed.audioMode, 'arabic-bangla', phrase);
  }
});

test('combines recitation and meaning requests without losing either intent', () => {
  for (const phrase of [
    'tilwat koro orthosoho',
    'tilawat korun meaning soho',
    'কুরআন তিলাওয়াত করুন অর্থসহ',
  ]) {
    const parsed = parseVoiceCommand(phrase);
    assert.equal(parsed.tab, 'quran', phrase);
    assert.equal(parsed.action, 'play', phrase);
    assert.equal(parsed.audioMode, 'arabic-bangla', phrase);
  }
});

test('keeps Dua audio requests routed to Dua instead of Quran', () => {
  const parsed = parseVoiceCommand('dua bangla o arbi');
  assert.equal(parsed.tab, 'dua');
  assert.equal(parsed.audioMode, 'arabic-bangla');
});

test('preserves existing Bangla Dua, Azkar, Hifz, and stop commands', () => {
  const azkar = parseVoiceCommand('আজকার শোনাও');
  assert.equal(azkar.tab, 'dua');
  assert.equal(azkar.duaSection, 'azkar');
  assert.equal(azkar.action, 'play');

  const hifzCases: Array<[string, number]> = [
    ['হিফজ ০ পার্সেন্ট', 0],
    ['হিফজ ২০ পার্সেন্ট', 20],
    ['হিফজ ৫০ পার্সেন্ট', 50],
    ['হিফজ ১০০ পার্সেন্ট', 100],
    ['hifz 0 percent', 0],
    ['hifz 20 percent', 20],
    ['hifz 50 percent', 50],
    ['hifz 100 percent', 100],
  ];
  for (const [phrase, expected] of hifzCases) {
    const hifz = parseVoiceCommand(phrase);
    assert.equal(hifz.tab, 'hifz', phrase);
    assert.equal(hifz.hifzHidePercent, expected, phrase);
  }

  const stop = parseVoiceCommand('stop');
  assert.equal(stop.action, 'stop');
});


test('recognizes Qaida navigation commands in Bangla and English', () => {
  for (const phrase of ['কায়দা', 'কায়দা', 'নূরানী', 'নাদিয়া', 'qaida', 'noorani']) {
    const parsed = parseVoiceCommand(phrase);
    assert.equal(parsed.matched, true, phrase);
    assert.equal(parsed.tab, 'qaida', phrase);
  }
});
