/**
 * Optional reminders (off by default, quiet hours enforced) and digest builder.
 */
import { APP_NAME, APP_NAME_TA } from '../config.js';
import { formatIstDate, formatIstTime } from './recurrence.js';

function hhmmToMinutes(hhmm) {
  const m = String(hhmm || '').match(/^(\d{2}):(\d{2})$/);
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Return true if the given HH:MM local IST time falls within quiet hours (supports overnight ranges like 22:00-06:00).
 */
export function isQuietHour(currentHhMm, quietStart = '22:00', quietEnd = '06:00') {
  const now = hhmmToMinutes(currentHhMm);
  const start = hhmmToMinutes(quietStart);
  const end = hhmmToMinutes(quietEnd);
  if (start === end) return false;
  if (start < end) return now >= start && now < end;
  return now >= start || now < end;
}

/**
 * Build a plain-language digest (daily or weekly) for followed organisations & festivals.
 */
export function buildDigestText({ events, frequency = 'daily', baseUrl, unsubscribeUrl, lang = 'en' }) {
  const isTa = lang === 'ta';
  const heading = isTa
    ? `${APP_NAME_TA} — ${frequency === 'weekly' ? 'வாராந்திர' : 'தினசரி'} சுருக்கம்`
    : `${APP_NAME} — ${frequency === 'weekly' ? 'Weekly' : 'Daily'} digest`;

  const lines = [heading, ''];
  if (events.length === 0) {
    lines.push(isTa ? 'பின்தொடரும் கோயில்களில் நிகழ்வுகள் எதுவும் இல்லை.' : 'No upcoming events from your followed temples or festivals.');
  } else {
    for (const ev of events) {
      const dateStr = formatIstDate(ev.occurrence_start_at || ev.start_at, lang);
      const timeStr = formatIstTime(ev.occurrence_start_at || ev.start_at, lang);
      const title = isTa ? (ev.title_ta || ev.title_en) : ev.title_en;
      const status = ev.status === 'cancelled'
        ? (isTa ? ' [ரத்து]' : ' [CANCELLED]')
        : ev.status === 'changed'
          ? (isTa ? ' [மாற்றப்பட்டது]' : ' [CHANGED]')
          : '';
      lines.push(`• ${dateStr}, ${timeStr} — ${title}${status}`);
      lines.push(`  ${baseUrl}/events/${ev.id}`);
    }
  }
  lines.push('');
  lines.push(isTa ? 'முன்னனுப்பப்பட்ட இணைப்புகள் வழியாகப் பணம் செலுத்த வேண்டாம்.' : 'Safety: Do not pay through links in forwarded messages.');
  if (unsubscribeUrl) {
    lines.push(`${isTa ? 'விலக' : 'Unsubscribe'}: ${unsubscribeUrl}`);
  }
  return lines.join('\n');
}
