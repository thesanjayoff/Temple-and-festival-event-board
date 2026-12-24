import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIstIso,
  expandEventOccurrences,
  formatIstTime,
  toSchemaOrgEvent,
  distanceKm,
} from '../src/lib/recurrence.js';
import { openDatabase, closeDb } from '../src/db/database.js';
import { seedDemoData } from '../src/db/seed.js';

test('recurrence: DAILY rule respects EXDATE exception dates', () => {
  const ev = {
    id: 1,
    start_at: buildIstIso('2026-12-24', '06:00'),
    end_at: buildIstIso('2026-12-24', '07:00'),
    recurrence_rule: 'FREQ=DAILY',
    recurrence_exceptions: '2026-12-26',
  };
  const occs = expandEventOccurrences(ev, '2026-12-24', '2026-12-28');
  const dates = occs.map((o) => o.occurrence_date);
  assert.deepEqual(dates, ['2026-12-24', '2026-12-25', '2026-12-27', '2026-12-28']);
  assert.equal(formatIstTime(occs[0].occurrence_start_at, 'en'), '6:00 am');
});

test('recurrence: WEEKLY BYDAY filters correctly', () => {
  const ev = {
    id: 2,
    start_at: buildIstIso('2026-12-24', '12:30'),
    end_at: buildIstIso('2026-12-24', '14:00'),
    recurrence_rule: 'FREQ=WEEKLY;BYDAY=SU,TU,FR',
    recurrence_exceptions: '',
  };
  const occs = expandEventOccurrences(ev, '2026-12-24', '2026-12-31');
  // 2026-12-25 Fri, 2026-12-27 Sun, 2026-12-29 Tue
  assert.deepEqual(occs.map((o) => o.occurrence_date), ['2026-12-25', '2026-12-27', '2026-12-29']);
});

test('event model: demo data has 3 temples, 1 committee, 10-day festival, change history, cancellation, unverified curator submission', () => {
  const db = openDatabase(':memory:');
  seedDemoData(db, { force: true, today: '2026-12-24' });
  const orgs = db.prepare('SELECT * FROM organisations').all();
  assert.equal(orgs.length, 4);
  assert.equal(orgs.filter((o) => o.type === 'temple').length, 3);
  assert.equal(orgs.filter((o) => o.type === 'festival_committee').length, 1);
  assert.ok(orgs.every((o) => o.is_fictional === 1 && o.permission_status === 'granted' && o.permission_date));

  const festEvents = db.prepare('SELECT * FROM events WHERE festival_id IS NOT NULL ORDER BY festival_day ASC').all();
  assert.equal(festEvents.length, 10);
  assert.equal(festEvents[0].festival_day, 1);
  assert.equal(festEvents[9].festival_day, 10);

  const changed = db.prepare("SELECT * FROM events WHERE status = 'changed'").get();
  assert.ok(changed && changed.supersedes_id && changed.sequence_num >= 1);
  const superseded = db.prepare('SELECT * FROM events WHERE id = ?').get(changed.supersedes_id);
  assert.equal(superseded.is_superseded, 1);

  const cancelled = db.prepare("SELECT * FROM events WHERE status = 'cancelled'").get();
  assert.ok(cancelled && cancelled.change_reason_en.length > 0);

  const unverified = db.prepare("SELECT * FROM events WHERE verification_state = 'unverified'").get();
  assert.ok(unverified);

  const jsonLd = toSchemaOrgEvent(changed, orgs[0], 'https://koyilkalam.example');
  assert.equal(jsonLd['@type'], 'Event');
  assert.equal(jsonLd.eventStatus, 'https://schema.org/EventRescheduled');
  assert.ok(distanceKm(13.0339, 80.2696, 13.0067, 80.2571) < 5);

  closeDb();
});
