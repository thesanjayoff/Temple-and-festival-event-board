/**
 * Poster-to-event helper:
 * - Accepts pasted notice text or uploaded poster image (strictly validated + EXIF stripped).
 * - Treats all OCR/pasted text as untrusted data (neutralizes prompt injection).
 * - Uses deterministic extraction for dates, times, categories, and venues.
 * - Optional AI assist is OFF by default (only calls a configured local model endpoint if enabled
 *   and always shows the exact minimized payload before sending).
 * - NEVER publishes directly; always returns a draft for mandatory organiser confirmation.
 */
import { CONFIG } from '../config.js';
import { neutralizePromptInjection, isSafeExternalUrl } from './sanitize.js';
import { todayIstDate } from './recurrence.js';

const CATEGORY_HINTS = [
  { cat: 'annadhanam', re: /\b(annadhanam|annadanam|meal|food)\b|அன்னதானம்/i },
  { cat: 'procession', re: /\b(procession|ratham|ther|chariot|veedhi\s*ula)\b|வீதியுலா|ஊர்வலம்|தேர்/i },
  { cat: 'closure', re: /\b(closed|closure|maintenance|shut)\b|மூடல்|மூடப்படும்/i },
  { cat: 'discourse', re: /\b(discourse|upanyasam|lecture|recital|parayanam)\b|சொற்பொழிவு|பாராயணம்/i },
  { cat: 'cultural', re: /\b(concert|nadaswaram|bharatanatyam|dance|music|bhajan|cultural)\b|இசை|கலை|பரதநாட்டியம்|பஜனை/i },
  { cat: 'special_pooja', re: /\b(pradosham|sankatahara|ekadashi|pournami|amavasya|abhishekam|special)\b|பிரதோஷம்|அபிஷேகம்|சிறப்பு/i },
  { cat: 'festival_day', re: /\b(festival|brahmotsavam|kumbabhishekam|dwajarohanam|theerthavari)\b|விழா|உற்சவம்|கொடியேற்றம்|தீர்த்தவாரி/i },
  { cat: 'daily_pooja', re: /\b(daily|pooja|puja|deeparadhana|sayarakshai|suprabhatam)\b|தினசரி|பூஜை|தீபாராதனை/i },
];

function parseTimeTo24h(raw) {
  const m = String(raw || '').trim().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2] || '0');
  const mer = (m[3] || '').toLowerCase().replace(/\./g, '');
  if (mer === 'pm' && hh < 12) hh += 12;
  if (mer === 'am' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function extractDraftFromPosterText(rawText, fallbackDate = todayIstDate()) {
  const sanitized = neutralizePromptInjection(rawText);
  const lines = sanitized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const full = lines.join(' ');

  // Extract ISO date YYYY-MM-DD or DD/MM/YYYY or DD-MM-YYYY
  let detectedDate = fallbackDate;
  const isoMatch = full.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const dmyMatch = full.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
  if (isoMatch) {
    detectedDate = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  } else if (dmyMatch) {
    detectedDate = `${dmyMatch[3]}-${String(dmyMatch[2]).padStart(2, '0')}-${String(dmyMatch[1]).padStart(2, '0')}`;
  }

  // Extract up to two times (start & end)
  const timeMatches = [...full.matchAll(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.m\.|p\.m\.))\b/gi)];
  const startTime = timeMatches[0] ? parseTimeTo24h(timeMatches[0][1]) || '18:00' : '18:00';
  let endTime = timeMatches[1] ? parseTimeTo24h(timeMatches[1][1]) : null;
  if (!endTime) {
    const [h, m] = startTime.split(':').map(Number);
    endTime = `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  let category = 'other';
  for (const hint of CATEGORY_HINTS) {
    if (hint.re.test(full)) {
      category = hint.cat;
      break;
    }
  }

  // Detect venue line
  const venueLine = lines.find((l) => /\b(venue|hall|mandapam|sanctum|street|courtyard|tank)\b|இடம்|மண்டபம்|சந்நிதி|வீதி/i.test(l)) || '';
  const venue = venueLine.replace(/^(venue|location|இடம்)\s*[:\-]\s*/i, '').slice(0, 120);

  // Detect if text contains suspicious payment/donation solicitation
  const hasMoneyWarning = /\b(upi|gpay|paytm|phonepe|bank|account|ifsc|donate|donation|qr|pay now)\b|நன்கொடை|பணம்/i.test(full);

  const titleCandidate = (lines[0] || '').slice(0, 120);
  const hasTamil = /[\u0B80-\u0BFF]/.test(titleCandidate);

  return {
    sanitizedSourceText: sanitized,
    requiresOrganiserConfirmation: true,
    aiUsed: false,
    aiAvailable: Boolean(CONFIG.enableAiAssist && CONFIG.aiEndpoint),
    aiPayloadPreview: {
      note: 'Optional AI is OFF by default. If enabled with a local model, only sanitized poster text below is sent (no personal data, no cookies).',
      payload: sanitized.slice(0, 800),
    },
    warnings: [
      'Review every date, time, and venue carefully before publishing — OCR/text parsing can miss details.',
      ...(hasMoneyWarning ? ['Detected payment/donation keywords: this app never publishes donation links, QR codes, or payment requests. Remove them before saving.'] : []),
      ...(sanitized.includes('[filtered]') ? ['Prompt-injection-like instructions were neutralized from the input text.'] : []),
    ],
    draft: {
      title_en: hasTamil ? '' : titleCandidate,
      title_ta: hasTamil ? titleCandidate : '',
      category,
      date: detectedDate,
      start_time: startTime,
      end_time: endTime,
      venue_en: hasTamil ? '' : venue,
      venue_ta: hasTamil ? venue : '',
      notes_en: hasTamil ? '' : lines.slice(1).join(' ').slice(0, 600),
      notes_ta: hasTamil ? lines.slice(1).join(' ').slice(0, 600) : '',
    },
  };
}

/**
 * Safely check an external poster/notice URL (SSRF-guarded) without fetching internal hosts.
 */
export function validateNoticeReferenceUrl(rawUrl) {
  if (!rawUrl) return { ok: true, url: '' };
  return isSafeExternalUrl(rawUrl);
}
