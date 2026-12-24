import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesTamilSearch, tamilToLatin } from '../src/lib/tamilSearch.js';

test('tamilSearch: matches Tamil Unicode, English, and Tanglish transliteration variants', () => {
  const fields = [
    'Morning Abhishekam & Pooja',
    'காலை அபிஷேகம் மற்றும் பூஜை',
    'Sri Vairava Perumal Temple',
    'மயிலாப்பூர்',
  ];
  assert.equal(matchesTamilSearch('மயிலாப்பூர்', fields), true);
  assert.equal(matchesTamilSearch('mayilai', fields), true);
  assert.equal(matchesTamilSearch('poojai', fields), true);
  assert.equal(matchesTamilSearch('puja', fields), true);
  assert.equal(matchesTamilSearch('abishegam', fields), true);
  assert.equal(matchesTamilSearch('kovil', fields), true);
  assert.equal(matchesTamilSearch('பூஜை', fields), true);
  assert.equal(matchesTamilSearch('unrelated-xyz-term', fields), false);
});

test('tamilSearch: tamilToLatin produces readable phonetic output', () => {
  const latin = tamilToLatin('கோயில்');
  assert.ok(latin.toLowerCase().includes('k'));
  assert.ok(latin.toLowerCase().includes('y'));
  assert.ok(latin.toLowerCase().includes('l'));
});
