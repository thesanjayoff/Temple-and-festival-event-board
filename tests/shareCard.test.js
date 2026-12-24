import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCardFreshness, generateShareCardSvg, buildShareText } from '../src/lib/shareCard.js';

const baseOrg = { name_en: 'Sri Vairava Perumal Temple', name_ta: 'ஸ்ரீ வைரவர் பெருமாள் கோயில்', area_en: 'Mylapore', area_ta: 'மயிலாப்பூர்' };

test('shareCard: shows last updated, live link, and detects stale snapshots after change', () => {
  const ev = {
    id: 42,
    title_en: 'Evening Sayarakshai Pooja',
    title_ta: 'மாலை சாயரட்சை பூஜை',
    start_at: '2026-12-30T19:00:00+05:30',
    end_at: '2026-12-30T19:45:00+05:30',
    venue_en: 'Main Sanctum',
    venue_ta: 'முக்கிய கருவறை',
    status: 'changed',
    verification_state: 'verified',
    change_reason_en: 'Changed from 6:30 pm to 7:00 pm',
    change_reason_ta: 'மாலை 6:30 இலிருந்து 7:00 ஆக மாற்றப்பட்டது',
    updated_at: '2026-12-24T06:00:00Z',
  };

  const freshness = computeCardFreshness(ev, '2026-12-23T06:00:00Z', new Date('2026-12-24T08:00:00Z'));
  assert.equal(freshness.isStale, true);
  assert.equal(freshness.updatedChanged, true);

  const svg = generateShareCardSvg(ev, baseOrg, 'https://koyilkalam.example', 'en', '2026-12-23T06:00:00Z');
  assert.ok(svg.includes('Last updated'));
  assert.ok(svg.includes('https://koyilkalam.example/events/42'));
  assert.ok(svg.includes('UPDATED since this card was shared'));

  const textTa = buildShareText(ev, baseOrg, 'https://koyilkalam.example', 'ta');
  assert.ok(textTa.includes('கடைசியாகப் புதுப்பிக்கப்பட்டது'));
  assert.ok(textTa.includes('பணம் செலுத்த வேண்டாம்'));
});
