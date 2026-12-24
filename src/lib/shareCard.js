/**
 * WhatsApp-friendly share card generator (SVG image + plain-text message).
 * Always embeds:
 * - "Last updated <date and time>" timestamp
 * - Live page link
 * - Verification badge (verified vs unverified)
 * - Prominent staleness warning if event changed, cancelled, superseded, or passed
 * - Standing anti-scam reminder
 */
import { APP_NAME, APP_NAME_TA } from '../config.js';
import { escapeHtml } from './sanitize.js';
import { formatIstDate, formatIstTime, formatIstDateTime } from './recurrence.js';

export function computeCardFreshness(event, snapshotUpdatedAt = null, now = new Date()) {
  const endMs = new Date(event.end_at).getTime();
  const isPassed = !Number.isNaN(endMs) && endMs < now.getTime();
  const isCancelled = event.status === 'cancelled';
  const isChanged = event.status === 'changed';
  const isSuperseded = Boolean(event.is_superseded);
  const updatedChanged = Boolean(snapshotUpdatedAt && snapshotUpdatedAt !== event.updated_at);
  const isStale = updatedChanged || isCancelled || isSuperseded || isPassed || isChanged;
  let reason = 'current';
  if (isSuperseded) reason = 'superseded';
  else if (isCancelled) reason = 'cancelled';
  else if (updatedChanged) reason = 'updated_since_share';
  else if (isChanged) reason = 'changed';
  else if (isPassed) reason = 'passed';
  return { isStale, reason, isPassed, isCancelled, isChanged, isSuperseded, updatedChanged };
}

function wrapLines(text, maxChars = 42, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((`${line} ${w}`).trim().length <= maxChars) {
      line = (`${line} ${w}`).trim();
    } else {
      if (line) lines.push(line);
      line = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

export function buildShareText(event, org, baseUrl, lang = 'en') {
  const liveUrl = `${baseUrl}/events/${event.id}?card_ts=${encodeURIComponent(event.updated_at)}`;
  const dateStr = formatIstDate(event.start_at, lang);
  const timeRange = `${formatIstTime(event.start_at, lang)} – ${formatIstTime(event.end_at, lang)}`;
  const updatedStr = formatIstDateTime(event.updated_at, lang);
  const statusLine = event.status === 'cancelled'
    ? (lang === 'ta' ? '⚠️ நிலை: ரத்து செய்யப்பட்டது' : '⚠️ STATUS: CANCELLED')
    : event.status === 'changed'
      ? (lang === 'ta' ? `⚠️ நேரம் மாற்றப்பட்டது: ${event.change_reason_ta || event.change_reason_en}` : `⚠️ SCHEDULE CHANGED: ${event.change_reason_en}`)
      : event.verification_state === 'unverified'
        ? (lang === 'ta' ? '⚠️ உறுதிப்படுத்தப்படாத சமூகச் சமர்ப்பிப்பு' : '⚠️ UNVERIFIED community submission')
        : (lang === 'ta' ? '✓ உறுதிப்படுத்தப்பட்ட நிருவாகி அறிவிப்பு' : '✓ Verified organiser announcement');

  if (lang === 'ta') {
    return [
      `${APP_NAME_TA} — ${event.title_ta || event.title_en}`,
      `${org.name_ta || org.name_en}`,
      `தேதி: ${dateStr} | நேரம்: ${timeRange}`,
      `இடம்: ${event.venue_ta || event.venue_en || org.area_ta}`,
      statusLine,
      `கடைசியாகப் புதுப்பிக்கப்பட்டது: ${updatedStr}`,
      `நேரடிப் பக்கம் (நடப்பு நிலையைச் சரிபார்க்க): ${liveUrl}`,
      `முன்னனுப்பப்பட்ட இணைப்புகள் வழியாகப் பணம் செலுத்த வேண்டாம்.`,
    ].join('\n');
  }

  return [
    `${APP_NAME} — ${event.title_en}`,
    `${org.name_en}`,
    `Date: ${dateStr} | Time: ${timeRange} IST`,
    `Venue: ${event.venue_en || org.area_en}`,
    statusLine,
    `Last updated: ${updatedStr}`,
    `Live page (check latest status): ${liveUrl}`,
    `Warning: Do not pay through links in forwarded messages.`,
  ].join('\n');
}

export function generateShareCardSvg(event, org, baseUrl, lang = 'en', snapshotUpdatedAt = null) {
  const freshness = computeCardFreshness(event, snapshotUpdatedAt);
  const width = 1080;
  const height = 620;
  const isTa = lang === 'ta';
  const title = isTa ? (event.title_ta || event.title_en) : event.title_en;
  const subtitle = isTa ? (event.title_en || '') : (event.title_ta || '');
  const orgName = isTa ? (org.name_ta || org.name_en) : org.name_en;
  const venue = isTa ? (event.venue_ta || event.venue_en || org.area_ta) : (event.venue_en || org.area_en);
  const dateStr = formatIstDate(event.start_at, lang);
  const timeStr = `${formatIstTime(event.start_at, lang)} – ${formatIstTime(event.end_at, lang)} IST`;
  const updatedStr = formatIstDateTime(event.updated_at, lang);
  const liveUrl = `${baseUrl}/events/${event.id}`;

  const badgeBg = event.status === 'cancelled'
    ? '#7F1D1D'
    : event.status === 'changed'
      ? '#9A5B13'
      : event.verification_state === 'unverified'
        ? '#7C2D12'
        : '#14532D';
  const badgeText = event.status === 'cancelled'
    ? (isTa ? 'ரத்து செய்யப்பட்டது' : 'CANCELLED')
    : event.status === 'changed'
      ? (isTa ? 'அட்டவணை மாற்றப்பட்டது' : 'SCHEDULE CHANGED')
      : event.verification_state === 'unverified'
        ? (isTa ? 'உறுதிப்படுத்தப்படாதது' : 'UNVERIFIED SUBMISSION')
        : (isTa ? 'உறுதிப்படுத்தப்பட்ட நிருவாகி' : 'VERIFIED ORGANISER');

  const titleLines = wrapLines(title, isTa ? 28 : 34, 2);
  const titleTspans = titleLines
    .map((l, i) => `<tspan x="64" dy="${i === 0 ? 0 : 54}">${escapeHtml(l)}</tspan>`)
    .join('');

  const bannerText = freshness.isCancelled
    ? (isTa ? 'இந்த நிகழ்வு ரத்து செய்யப்பட்டுள்ளது — நேரடிப் பக்கத்தைப் பார்க்கவும்' : 'This event was CANCELLED — check live page for details')
    : freshness.updatedChanged
      ? (isTa ? 'இந்தப் பகிர்வு அட்டைக்குப் பிறகு தகவல் மாறியுள்ளது — நேரடிப் பக்கத்தைப் பார்க்கவும்' : 'UPDATED since this card was shared — check live page')
      : freshness.isChanged
        ? (isTa ? (event.change_reason_ta || event.change_reason_en) : event.change_reason_en)
        : freshness.isPassed
          ? (isTa ? 'இந்த நிகழ்வு ஏற்கனவே நிறைவடைந்தது' : 'Notice: This event has already ended')
          : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(title)}">
  <rect width="${width}" height="${height}" fill="#FAF7F2"/>
  <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="16" fill="#FFFFFF" stroke="#D9CEBD" stroke-width="2"/>
  <rect x="20" y="20" width="${width - 40}" height="12" rx="6" fill="#6B1D1D"/>

  <!-- Brand -->
  <text x="64" y="84" font-family="Georgia, 'Nirmala UI', serif" font-size="26" font-weight="700" fill="#6B1D1D">${escapeHtml(APP_NAME)} · ${escapeHtml(APP_NAME_TA)}</text>

  <!-- Status Badge -->
  <rect x="690" y="54" width="326" height="44" rx="8" fill="${badgeBg}"/>
  <text x="853" y="83" text-anchor="middle" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="18" font-weight="700" fill="#FFFFFF">${escapeHtml(badgeText)}</text>

  <!-- Org Name -->
  <text x="64" y="138" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="22" font-weight="600" fill="#5C5349">${escapeHtml(orgName.slice(0, 56))}</text>

  <!-- Title -->
  <text x="64" y="206" font-family="Georgia, 'Nirmala UI', serif" font-size="44" font-weight="700" fill="#1F1B18">${titleTspans}</text>
  ${subtitle ? `<text x="64" y="302" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="24" fill="#5C5349">${escapeHtml(subtitle.slice(0, 62))}</text>` : ''}

  <!-- Schedule Block -->
  <rect x="64" y="330" width="952" height="106" rx="12" fill="#F2ECE1" stroke="#E0D6C5" stroke-width="1"/>
  <text x="92" y="374" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="28" font-weight="700" fill="#1F1B18">${escapeHtml(dateStr)}   •   ${escapeHtml(timeStr)}</text>
  <text x="92" y="414" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="22" fill="#5C5349">${escapeHtml(venue.slice(0, 66))}</text>

  ${bannerText ? `
  <rect x="64" y="452" width="952" height="46" rx="8" fill="#FDF1EC" stroke="#A8321A" stroke-width="1.5"/>
  <text x="86" y="482" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="19" font-weight="600" fill="#5C1D0E">${escapeHtml(bannerText.slice(0, 76))}</text>
  ` : ''}

  <!-- Freshness & Live Link Footer -->
  <line x1="64" y1="520" x2="1016" y2="520" stroke="#E5DDD0" stroke-width="1"/>
  <text x="64" y="554" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="20" font-weight="700" fill="#6B1D1D">${escapeHtml(isTa ? 'கடைசியாகப் புதுப்பிக்கப்பட்டது' : 'Last updated')}: ${escapeHtml(updatedStr)}</text>
  <text x="64" y="582" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="17" fill="#5C5349">${escapeHtml(liveUrl)}</text>
  <text x="1016" y="582" text-anchor="end" font-family="system-ui, 'Nirmala UI', sans-serif" font-size="15" font-weight="600" fill="#7F1D1D">${escapeHtml(isTa ? 'முன்னனுப்பப்பட்ட இணைப்பில் பணம் செலுத்த வேண்டாம்' : 'Do not pay via forwarded links')}</text>
</svg>`;
}
