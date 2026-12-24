import test from 'node:test';
import assert from 'node:assert/strict';
import { computePanchangamReference, PANCHANGAM_META } from '../src/lib/panchangam.js';
import { addDays } from '../src/lib/recurrence.js';

/**
 * Reference almanac comparison anchor dates (2026 published full/new moon astronomical dates, IST).
 * Note: regional Drik vs Vakya almanacs may differ by ±1 tithi depending on sunrise vs sunset rule.
 */
const ALMANAC_ANCHORS_2026 = [
  { date: '2026-01-03', expectedTithiIndex: 14, label: 'Jan 2026 Purnima' },
  { date: '2026-01-18', expectedTithiIndex: 29, label: 'Jan 2026 Amavasya' },
  { date: '2026-02-01', expectedTithiIndex: 14, label: 'Feb 2026 Purnima' },
  { date: '2026-02-17', expectedTithiIndex: 29, label: 'Feb 2026 Amavasya' },
  { date: '2026-03-03', expectedTithiIndex: 14, label: 'Mar 2026 Purnima' },
  { date: '2026-03-19', expectedTithiIndex: 29, label: 'Mar 2026 Amavasya' },
  { date: '2026-04-02', expectedTithiIndex: 14, label: 'Apr 2026 Purnima' },
  { date: '2026-04-17', expectedTithiIndex: 29, label: 'Apr 2026 Amavasya' },
];

test('panchangam: always flagged reference-only with method, ayanamsa, and location', () => {
  const p = computePanchangamReference('2026-12-24');
  assert.equal(p.isReferenceOnly, true);
  assert.ok(PANCHANGAM_META.ayanamsa.includes('Lahiri'));
  assert.ok(PANCHANGAM_META.location.includes('Chennai'));
});

test('panchangam: 200-date sweep stays monotonic and aligns with 2026 almanac anchors within ±1 tithi', () => {
  let prev = null;
  let validDays = 0;
  for (let i = 0; i < 200; i += 1) {
    const d = addDays('2026-01-01', i);
    const p = computePanchangamReference(d);
    assert.ok(p.tithiIndex >= 0 && p.tithiIndex < 30);
    assert.ok(p.nakshatraIndex >= 0 && p.nakshatraIndex < 27);
    if (prev !== null) {
      const step = (p.tithiIndex - prev + 30) % 30;
      // Daily advance of tithi at 06:00 IST is normally 0 (adhika), 1, or 2 (kshaya)
      assert.ok(step >= 0 && step <= 2, `Unexpected tithi jump on ${d}: ${prev} -> ${p.tithiIndex}`);
    }
    prev = p.tithiIndex;
    validDays += 1;
  }
  assert.equal(validDays, 200);

  const discrepancies = [];
  for (const anchor of ALMANAC_ANCHORS_2026) {
    const p = computePanchangamReference(anchor.date);
    const rawDiff = Math.abs(p.tithiIndex - anchor.expectedTithiIndex);
    const diff = Math.min(rawDiff, 30 - rawDiff);
    if (diff > 0) discrepancies.push(`${anchor.label}: computed=${p.tithiIndex} expected=${anchor.expectedTithiIndex} (diff=${diff})`);
    assert.ok(diff <= 1, `Excessive discrepancy on ${anchor.label}: diff=${diff}`);
  }
  assert.ok(discrepancies.length <= ALMANAC_ANCHORS_2026.length);
});
