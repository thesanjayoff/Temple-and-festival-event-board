/**
 * Reusable Event Model, Asia/Kolkata timezone helpers, and RFC 5545 recurrence + exception expander.
 * Designed as a clean standalone module with zero external dependencies.
 */

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
export const IST_TZ = 'Asia/Kolkata';

/**
 * Convert an ISO timestamp string (with offset or Z) into a local Asia/Kolkata date-time parts object.
 */
export function toIstParts(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const weekday = shifted.getUTCDay(); // 0=Sun..6=Sat
  const pad = (n) => String(n).padStart(2, '0');
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday,
    dateStr: `${year}-${pad(month)}-${pad(day)}`,
    timeStr: `${pad(hour)}:${pad(minute)}`,
    icsLocal: `${year}${pad(month)}${pad(day)}T${pad(hour)}${pad(minute)}${pad(second)}`,
    utcMs: date.getTime(),
  };
}

/**
 * Build an ISO string in Asia/Kolkata (+05:30) from date (YYYY-MM-DD) and time (HH:MM).
 */
export function buildIstIso(dateStr, timeStr = '00:00') {
  const cleanDate = String(dateStr || '').trim();
  const cleanTime = String(timeStr || '00:00').trim().slice(0, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return '';
  if (!/^\d{2}:\d{2}$/.test(cleanTime)) return '';
  return `${cleanDate}T${cleanTime}:00+05:30`;
}

/**
 * Get today's YYYY-MM-DD in Asia/Kolkata.
 */
export function todayIstDate(now = new Date()) {
  return toIstParts(now.toISOString()).dateStr;
}

/**
 * Format time in 12-hour human style (e.g. "6:30 pm" or "6:30 மாலை").
 */
export function formatIstTime(isoString, lang = 'en') {
  const p = toIstParts(isoString);
  if (!p) return '';
  const periodEn = p.hour >= 12 ? 'pm' : 'am';
  const h12 = p.hour % 12 || 12;
  const min = String(p.minute).padStart(2, '0');
  if (lang === 'ta') {
    const periodTa = p.hour < 12 ? 'காலை' : p.hour < 16 ? 'மதியம்' : p.hour < 19 ? 'மாலை' : 'இரவு';
    return `${periodTa} ${h12}:${min}`;
  }
  return `${h12}:${min} ${periodEn}`;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_TA = ['ஜன', 'பிப்', 'மார்', 'ஏப்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆக', 'செப்', 'அக்', 'நவ', 'டிச'];

export function formatIstDate(isoOrDate, lang = 'en') {
  const str = String(isoOrDate || '');
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return str;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthName = lang === 'ta' ? MONTHS_TA[monthIdx] : MONTHS_EN[monthIdx];
  return `${day} ${monthName} ${year}`;
}

export function formatIstDateTime(isoString, lang = 'en') {
  const p = toIstParts(isoString);
  if (!p) return '';
  return `${formatIstDate(p.dateStr, lang)}, ${formatIstTime(isoString, lang)} IST`;
}

/**
 * Add days to a YYYY-MM-DD string.
 */
export function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/**
 * Parse an RRULE string like "FREQ=DAILY" or "FREQ=WEEKLY;BYDAY=TU,FR;INTERVAL=1" into an object.
 */
export function parseRRule(rruleStr) {
  if (!rruleStr || typeof rruleStr !== 'string') return null;
  const clean = rruleStr.trim().replace(/^RRULE:/i, '');
  if (!clean) return null;
  const parts = {};
  for (const seg of clean.split(';')) {
    const idx = seg.indexOf('=');
    if (idx === -1) continue;
    parts[seg.slice(0, idx).trim().toUpperCase()] = seg.slice(idx + 1).trim().toUpperCase();
  }
  if (!parts.FREQ) return null;
  return {
    freq: parts.FREQ,
    interval: Math.max(1, Number.parseInt(parts.INTERVAL || '1', 10) || 1),
    count: parts.COUNT ? Math.max(1, Number.parseInt(parts.COUNT, 10) || 1) : null,
    until: parts.UNTIL || null,
    byday: parts.BYDAY ? parts.BYDAY.split(',').map((s) => s.trim()).filter(Boolean) : [],
    bymonthday: parts.BYMONTHDAY ? parts.BYMONTHDAY.split(',').map(Number).filter(Boolean) : [],
  };
}

/**
 * Parse comma-separated exception dates (YYYY-MM-DD) into a Set.
 */
export function parseExceptions(exStr) {
  if (!exStr) return new Set();
  return new Set(
    String(exStr)
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
  );
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/**
 * Check if an event occurs within [rangeStartDate, rangeEndDate] (YYYY-MM-DD inclusive)
 * honoring RRULE (DAILY, WEEKLY, MONTHLY) and EXDATE exceptions.
 * Returns an array of occurrence objects { occurrence_date, start_at, end_at, is_exception_free }.
 */
export function expandEventOccurrences(event, rangeStartDate, rangeEndDate, maxOccurrences = 90) {
  const startParts = toIstParts(event.start_at);
  const endParts = toIstParts(event.end_at);
  if (!startParts || !endParts) return [];
  const durationMs = Math.max(0, endParts.utcMs - startParts.utcMs);
  const exceptions = parseExceptions(event.recurrence_exceptions);
  const rule = parseRRule(event.recurrence_rule);

  // Non-recurring event
  if (!rule) {
    if (startParts.dateStr >= rangeStartDate && startParts.dateStr <= rangeEndDate && !exceptions.has(startParts.dateStr)) {
      return [{
        ...event,
        occurrence_date: startParts.dateStr,
        occurrence_start_at: event.start_at,
        occurrence_end_at: event.end_at,
      }];
    }
    return [];
  }

  const results = [];
  const untilDate = rule.until
    ? (rule.until.length >= 8 ? `${rule.until.slice(0, 4)}-${rule.until.slice(4, 6)}-${rule.until.slice(6, 8)}` : null)
    : null;
  const effectiveEnd = untilDate && untilDate < rangeEndDate ? untilDate : rangeEndDate;

  let cursor = startParts.dateStr;
  let emittedCount = 0;
  let safetySteps = 0;
  const [startY, startM, startD] = startParts.dateStr.split('-').map(Number);

  while (cursor <= effectiveEnd && results.length < maxOccurrences && safetySteps < 2000) {
    safetySteps += 1;
    const [cy, cm, cd] = cursor.split('-').map(Number);
    const cursorDt = new Date(Date.UTC(cy, cm - 1, cd));
    const diffDays = Math.round((cursorDt.getTime() - Date.UTC(startY, startM - 1, startD)) / 86400000);
    const dayCode = DAY_CODES[cursorDt.getUTCDay()];

    let matches = false;
    if (rule.freq === 'DAILY') {
      matches = diffDays >= 0 && diffDays % rule.interval === 0;
    } else if (rule.freq === 'WEEKLY') {
      const weeks = Math.floor(diffDays / 7);
      const allowedDays = rule.byday.length > 0 ? rule.byday : [DAY_CODES[new Date(Date.UTC(startY, startM - 1, startD)).getUTCDay()]];
      matches = diffDays >= 0 && weeks % rule.interval === 0 && allowedDays.includes(dayCode);
    } else if (rule.freq === 'MONTHLY') {
      const monthsDiff = (cy - startY) * 12 + (cm - startM);
      if (monthsDiff >= 0 && monthsDiff % rule.interval === 0) {
        if (rule.bymonthday.length > 0) {
          matches = rule.bymonthday.includes(cd);
        } else if (rule.byday.length > 0) {
          const nth = Math.ceil(cd / 7);
          const isLast = new Date(Date.UTC(cy, cm - 1, cd + 7)).getUTCMonth() !== cursorDt.getUTCMonth();
          matches = rule.byday.some((spec) => {
            const m = spec.match(/^(-?\d)?([A-Z]{2})$/);
            if (!m) return false;
            if (m[2] !== dayCode) return false;
            if (!m[1]) return true;
            const n = Number(m[1]);
            return n === -1 ? isLast : n === nth;
          });
        } else {
          matches = cd === startD;
        }
      }
    }

    if (matches) {
      emittedCount += 1;
      if (rule.count && emittedCount > rule.count) break;
      if (cursor >= rangeStartDate && !exceptions.has(cursor)) {
        const occStart = buildIstIso(cursor, startParts.timeStr);
        const occStartMs = new Date(occStart).getTime();
        const occEnd = new Date(occStartMs + durationMs + IST_OFFSET_MS);
        const pad = (n) => String(n).padStart(2, '0');
        const occEndIso = `${occEnd.getUTCFullYear()}-${pad(occEnd.getUTCMonth() + 1)}-${pad(occEnd.getUTCDate())}T${pad(occEnd.getUTCHours())}:${pad(occEnd.getUTCMinutes())}:00+05:30`;
        results.push({
          ...event,
          occurrence_date: cursor,
          occurrence_start_at: occStart,
          occurrence_end_at: occEndIso,
        });
      }
    }

    cursor = addDays(cursor, 1);
  }

  return results;
}

/**
 * Haversine distance in kilometers between two lat/lng coordinates.
 */
export function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Build schema.org Event JSON-LD representation for an event + organisation.
 */
export function toSchemaOrgEvent(event, org, baseUrl) {
  const statusMap = {
    scheduled: 'https://schema.org/EventScheduled',
    changed: 'https://schema.org/EventRescheduled',
    cancelled: 'https://schema.org/EventCancelled',
    completed: 'https://schema.org/EventScheduled',
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: event.title_en,
    alternateName: event.title_ta,
    startDate: event.start_at,
    endDate: event.end_at,
    eventStatus: statusMap[event.status] || 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    isAccessibleForFree: true,
    description: event.notes_en || event.notes_ta || '',
    url: `${baseUrl}/events/${event.id}`,
    location: {
      '@type': 'Place',
      name: event.venue_en || (org ? org.name_en : ''),
      address: org ? org.address_en : '',
      ...(org && org.lat != null && org.lng != null ? {
        geo: { '@type': 'GeoCoordinates', latitude: org.lat, longitude: org.lng },
      } : {}),
    },
    organizer: org ? {
      '@type': 'Organization',
      name: org.name_en,
      url: `${baseUrl}/orgs/${org.slug}`,
    } : undefined,
  };
}
