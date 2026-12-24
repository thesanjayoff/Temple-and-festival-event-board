/**
 * Reusable RFC 5545 iCalendar Engine & Built-in Validator.
 * Supports:
 * - UTF-8 Tamil & English text escaping
 * - 75-octet safe line folding without splitting multi-byte UTF-8 characters
 * - CRLF line endings
 * - VTIMEZONE definition for Asia/Kolkata (IST, UTC+05:30, no DST)
 * - Stable UIDs, SEQUENCE increments, STATUS:CONFIRMED / STATUS:CANCELLED
 * - RRULE & EXDATE exceptions
 * - Optional VALARM reminders (when opted in)
 */
import { APP_NAME } from '../config.js';
import { toIstParts, parseExceptions } from './recurrence.js';

export function escapeIcalText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Fold an iCalendar content line to at most 75 UTF-8 octets (RFC 5545 §3.1).
 * Never splits a multi-byte UTF-8 character sequence (critical for Tamil!).
 */
export function foldIcalLine(line) {
  const maxBytes = 75;
  if (Buffer.byteLength(line, 'utf8') <= maxBytes) return line;
  const chars = Array.from(line);
  const lines = [];
  let current = '';
  let currentBytes = 0;
  let limit = maxBytes;
  for (const ch of chars) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    if (currentBytes + chBytes > limit && current.length > 0) {
      lines.push(current);
      current = ` ${ch}`;
      currentBytes = 1 + chBytes;
      limit = maxBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) lines.push(current);
  return lines.join('\r\n');
}

function formatUtcStamp(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${safe.getUTCFullYear()}${pad(safe.getUTCMonth() + 1)}${pad(safe.getUTCDate())}` +
    `T${pad(safe.getUTCHours())}${pad(safe.getUTCMinutes())}${pad(safe.getUTCSeconds())}Z`
  );
}

function buildKolkataVTimezone() {
  return [
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Kolkata',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0530',
    'TZOFFSETTO:+0530',
    'TZNAME:IST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];
}

/**
 * Generate a complete RFC 5545 VCALENDAR string for a list of events.
 */
export function generateIcalendar({
  calName,
  calDesc = '',
  events = [],
  baseUrl = 'http://localhost:3000',
  lang = 'en',
  includeAlarm = false,
  alarmMinutesBefore = 30,
  prodId = `-//${APP_NAME}//Event Board 1.0//EN`,
}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${escapeIcalText(prodId)}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcalText(calName || APP_NAME)}`,
    'X-WR-TIMEZONE:Asia/Kolkata',
  ];
  if (calDesc) {
    lines.push(`X-WR-CALDESC:${escapeIcalText(calDesc)}`);
  }

  lines.push(...buildKolkataVTimezone());

  for (const ev of events) {
    if (ev.is_superseded || ev.status === 'removed') continue;
    const startParts = toIstParts(ev.start_at);
    const endParts = toIstParts(ev.end_at);
    if (!startParts || !endParts) continue;

    const title = lang === 'ta'
      ? (ev.title_ta || ev.title_en)
      : (ev.title_ta && ev.title_ta !== ev.title_en ? `${ev.title_en} (${ev.title_ta})` : ev.title_en);
    const orgName = ev.org_name_en ? (lang === 'ta' ? (ev.org_name_ta || ev.org_name_en) : ev.org_name_en) : '';
    const venue = lang === 'ta' ? (ev.venue_ta || ev.venue_en) : (ev.venue_en || ev.venue_ta);
    const location = [venue, orgName].filter(Boolean).join(', ');
    const notesParts = [];
    if (ev.verification_state === 'unverified') {
      notesParts.push('UNVERIFIED community curator submission — awaiting organiser confirmation.');
    }
    if (ev.status === 'cancelled') {
      notesParts.push(`CANCELLED: ${ev.change_reason_en || 'Cancelled by organiser.'}`);
    } else if (ev.status === 'changed' && ev.change_reason_en) {
      notesParts.push(`SCHEDULE CHANGED: ${ev.change_reason_en}`);
    }
    if (ev.notes_en) notesParts.push(ev.notes_en);
    if (ev.notes_ta && ev.notes_ta !== ev.notes_en) notesParts.push(ev.notes_ta);
    if (ev.entry_info_en) notesParts.push(`Entry: ${ev.entry_info_en}`);
    if (ev.diversion_notice_en) {
      notesParts.push(`Traffic diversion (${ev.diversion_source_name || 'Official source'}): ${ev.diversion_notice_en}`);
    }
    if (ev.publisher_name) notesParts.push(`Published by: ${ev.publisher_name}`);
    notesParts.push(`Live page: ${baseUrl}/events/${ev.id}`);
    notesParts.push('Safety: Do not pay through links in forwarded messages.');

    const icalStatus = ev.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED';
    const seq = Math.max(0, Number.parseInt(String(ev.sequence_num || 0), 10) || 0);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.uid}`);
    lines.push(`DTSTAMP:${formatUtcStamp(ev.updated_at || ev.created_at)}`);
    lines.push(`LAST-MODIFIED:${formatUtcStamp(ev.updated_at || ev.created_at)}`);
    lines.push(`SEQUENCE:${seq}`);
    lines.push(`STATUS:${icalStatus}`);
    lines.push(`DTSTART;TZID=Asia/Kolkata:${startParts.icsLocal}`);
    lines.push(`DTEND;TZID=Asia/Kolkata:${endParts.icsLocal}`);
    lines.push(`SUMMARY:${escapeIcalText(title)}`);
    if (location) {
      lines.push(`LOCATION:${escapeIcalText(location)}`);
    }
    lines.push(`DESCRIPTION:${escapeIcalText(notesParts.join('\n'))}`);
    lines.push(`URL:${baseUrl}/events/${ev.id}`);
    lines.push(`CATEGORIES:${escapeIcalText(String(ev.category || 'other').toUpperCase())}`);
    if (ev.org_name_en) {
      lines.push(`ORGANIZER;CN=${escapeIcalText(ev.org_name_en)}:mailto:noreply@koyilkalam.local`);
    }

    if (ev.recurrence_rule && String(ev.recurrence_rule).trim()) {
      const cleanRule = String(ev.recurrence_rule).trim().replace(/^RRULE:/i, '');
      lines.push(`RRULE:${cleanRule}`);
    }

    const exceptions = parseExceptions(ev.recurrence_exceptions);
    if (exceptions.size > 0) {
      const timeSuffix = `${String(startParts.hour).padStart(2, '0')}${String(startParts.minute).padStart(2, '0')}${String(startParts.second).padStart(2, '0')}`;
      const exVals = [...exceptions]
        .sort()
        .map((d) => `${d.replace(/-/g, '')}T${timeSuffix}`);
      lines.push(`EXDATE;TZID=Asia/Kolkata:${exVals.join(',')}`);
    }

    if (includeAlarm && ev.status !== 'cancelled') {
      const mins = Math.max(5, Math.min(1440, Number(alarmMinutesBefore) || 30));
      lines.push('BEGIN:VALARM');
      lines.push(`TRIGGER:-PT${mins}M`);
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcalText(`${title} starts in ${mins} minutes`)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcalLine).join('\r\n')}\r\n`;
}

/**
 * Unfold RFC 5545 folded lines for validation and inspection.
 */
export function unfoldIcalLines(icsText) {
  return String(icsText || '')
    .replace(/\r\n[ \t]/g, '')
    .split(/\r\n/)
    .filter((l) => l.length > 0);
}

/**
 * Built-in RFC 5545 validator checking structural & semantic compliance.
 */
export function validateIcalendar(icsText) {
  const errors = [];
  const warnings = [];
  const raw = String(icsText || '');

  if (!raw.includes('\r\n')) {
    errors.push('Lines must use CRLF (\\r\\n) endings per RFC 5545 §3.1.');
  }
  const rawLines = raw.split('\r\n');
  for (let i = 0; i < rawLines.length; i += 1) {
    const byteLen = Buffer.byteLength(rawLines[i], 'utf8');
    if (byteLen > 75) {
      errors.push(`Line ${i + 1} exceeds 75 octets (${byteLen} bytes): ${rawLines[i].slice(0, 40)}...`);
    }
  }

  const lines = unfoldIcalLines(raw);
  if (lines[0] !== 'BEGIN:VCALENDAR') errors.push('Calendar must start with BEGIN:VCALENDAR.');
  if (lines[lines.length - 1] !== 'END:VCALENDAR') errors.push('Calendar must end with END:VCALENDAR.');

  const hasVersion = lines.some((l) => l === 'VERSION:2.0');
  const hasProdId = lines.some((l) => l.startsWith('PRODID:'));
  if (!hasVersion) errors.push('Missing required VERSION:2.0 property.');
  if (!hasProdId) errors.push('Missing required PRODID property.');

  const hasTz = lines.some((l) => l === 'BEGIN:VTIMEZONE');
  const seenUids = new Set();
  const stack = [];
  let currentEvent = null;
  let eventCount = 0;
  let cancelledCount = 0;
  let recurringCount = 0;

  for (const line of lines) {
    if (line.startsWith('BEGIN:')) {
      const comp = line.slice(6);
      stack.push(comp);
      if (comp === 'VEVENT') {
        eventCount += 1;
        currentEvent = { hasUid: false, hasDtStamp: false, hasDtStart: false, hasSummary: false, seq: null, status: null, uid: null, hasRrule: false };
      }
      continue;
    }
    if (line.startsWith('END:')) {
      const comp = line.slice(4);
      const top = stack.pop();
      if (top !== comp) {
        errors.push(`Mismatched BEGIN/END nesting: expected END:${top}, got END:${comp}.`);
      }
      if (comp === 'VEVENT' && currentEvent) {
        if (!currentEvent.hasUid) errors.push(`VEVENT #${eventCount} missing required UID.`);
        if (!currentEvent.hasDtStamp) errors.push(`VEVENT #${eventCount} missing required DTSTAMP.`);
        if (!currentEvent.hasDtStart) errors.push(`VEVENT #${eventCount} missing required DTSTART.`);
        if (!currentEvent.hasSummary) warnings.push(`VEVENT #${eventCount} missing SUMMARY.`);
        if (currentEvent.uid) {
          if (seenUids.has(currentEvent.uid)) {
            errors.push(`Duplicate UID detected: ${currentEvent.uid}`);
          }
          seenUids.add(currentEvent.uid);
        }
        if (currentEvent.status === 'CANCELLED') cancelledCount += 1;
        if (currentEvent.hasRrule) recurringCount += 1;
        currentEvent = null;
      }
      continue;
    }

    if (currentEvent && stack[stack.length - 1] === 'VEVENT') {
      if (line.startsWith('UID:')) {
        currentEvent.hasUid = true;
        currentEvent.uid = line.slice(4).trim();
      } else if (line.startsWith('DTSTAMP:')) {
        currentEvent.hasDtStamp = /^\d{8}T\d{6}Z$/.test(line.slice(8).trim());
        if (!currentEvent.hasDtStamp) errors.push(`Invalid DTSTAMP format: ${line}`);
      } else if (line.startsWith('DTSTART')) {
        currentEvent.hasDtStart = true;
        if (line.includes('TZID=Asia/Kolkata') && !hasTz) {
          errors.push('DTSTART references TZID=Asia/Kolkata but VTIMEZONE is missing.');
        }
      } else if (line.startsWith('SUMMARY:')) {
        currentEvent.hasSummary = line.slice(8).trim().length > 0;
      } else if (line.startsWith('SEQUENCE:')) {
        const s = Number(line.slice(9).trim());
        if (!Number.isInteger(s) || s < 0) errors.push(`Invalid SEQUENCE: ${line}`);
        currentEvent.seq = s;
      } else if (line.startsWith('STATUS:')) {
        currentEvent.status = line.slice(7).trim();
      } else if (line.startsWith('RRULE:')) {
        currentEvent.hasRrule = true;
        if (!/FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.test(line)) {
          errors.push(`Invalid RRULE syntax: ${line}`);
        }
      }
    }
  }

  if (stack.length > 0) {
    errors.push(`Unclosed iCalendar components: ${stack.join(', ')}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stats: { eventCount, cancelledCount, recurringCount, hasTimezone: hasTz, lineCount: lines.length },
  };
}
