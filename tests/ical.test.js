import test from 'node:test';
import assert from 'node:assert/strict';
import { generateIcalendar, validateIcalendar, foldIcalLine } from '../src/lib/ical.js';

test('iCalendar: folds long Tamil UTF-8 lines without exceeding 75 octets or corrupting characters', () => {
  const longTamil = 'SUMMARY:அருள்மிகு நீல அம்மன் கோயில் சித்திரை பிரம்மோற்சவப் பெருவிழா வீதியுலா மற்றும் சிறப்பு அன்னதானம்';
  const folded = foldIcalLine(longTamil);
  for (const part of folded.split('\r\n')) {
    assert.ok(Buffer.byteLength(part, 'utf8') <= 75, `Line exceeded 75 bytes: ${Buffer.byteLength(part, 'utf8')}`);
    assert.ok(!part.includes('\uFFFD'), 'Replacement character detected — split mid-codepoint!');
  }
});

test('iCalendar: generates valid RFC 5545 output with VTIMEZONE, RRULE, EXDATE, SEQUENCE, CANCELLED, and VALARM', () => {
  const events = [
    {
      id: 1,
      uid: 'pooja-daily@test',
      title_en: 'Daily Morning Pooja',
      title_ta: 'தினசரி காலை பூஜை',
      org_name_en: 'Sri Vairava Perumal Temple',
      venue_en: 'Main Sanctum',
      category: 'daily_pooja',
      start_at: '2026-12-24T06:00:00+05:30',
      end_at: '2026-12-24T07:00:00+05:30',
      recurrence_rule: 'FREQ=DAILY',
      recurrence_exceptions: '2026-12-28',
      status: 'scheduled',
      sequence_num: 0,
      verification_state: 'verified',
      updated_at: '2026-12-24T05:00:00Z',
    },
    {
      id: 2,
      uid: 'deepam-cancel@test',
      title_en: 'Evening Deepam',
      title_ta: 'மாலை தீப வழிபாடு',
      org_name_en: 'Arulmigu Neela Amman Temple',
      category: 'special_pooja',
      start_at: '2026-12-24T18:00:00+05:30',
      end_at: '2026-12-24T19:30:00+05:30',
      status: 'cancelled',
      sequence_num: 2,
      change_reason_en: 'Rain forecast',
      verification_state: 'verified',
      updated_at: '2026-12-24T06:00:00Z',
    },
  ];
  const ics = generateIcalendar({
    calName: 'Demo Feed',
    events,
    includeAlarm: true,
    alarmMinutesBefore: 30,
  });
  const result = validateIcalendar(ics);
  assert.equal(result.valid, true, `Validation errors: ${result.errors.join('; ')}`);
  assert.equal(result.stats.eventCount, 2);
  assert.equal(result.stats.cancelledCount, 1);
  assert.equal(result.stats.recurringCount, 1);
  assert.equal(result.stats.hasTimezone, true);
  assert.ok(ics.includes('STATUS:CANCELLED'));
  assert.ok(ics.includes('SEQUENCE:2'));
  assert.ok(ics.includes('EXDATE;TZID=Asia/Kolkata:20261228T060000'));
  assert.ok(ics.includes('BEGIN:VALARM'));
});
