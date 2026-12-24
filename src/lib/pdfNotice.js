/**
 * Pure-Node minimal PDF 1.4 generator for printable A4 temple notice boards.
 * Generates a valid binary PDF containing the English weekly schedule, verification
 * status, last updated timestamp, live URL, and standing anti-scam warning.
 * For full complex-script Tamil glyph shaping (HarfBuzz), the companion HTML print
 * route (/orgs/:slug/notice) provides a pixel-crisp @media print A4 Tamil & English sheet.
 */
import { APP_NAME } from '../config.js';
import { formatIstDate, formatIstTime, formatIstDateTime } from './recurrence.js';

function pdfEscape(str) {
  // PDF standard Helvetica uses WinAnsi; strip non-ASCII cleanly while preserving readable punctuation.
  const ascii = String(str || '')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text, maxLen = 84) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const out = [];
  let line = '';
  for (const w of words) {
    if (`${line} ${w}`.trim().length <= maxLen) {
      line = `${line} ${w}`.trim();
    } else {
      if (line) out.push(line);
      line = w;
    }
  }
  if (line) out.push(line);
  return out;
}

export function generateNoticeBoardPdf({ org, events, baseUrl, weekStart, weekEnd }) {
  const lines = [];
  let y = 790;
  const pageWidth = 595; // A4 pt
  const margin = 48;

  const pushText = (text, size = 10, bold = false, x = margin, color = '0.12 0.11 0.09') => {
    if (y < 54) return;
    const font = bold ? '/F2' : '/F1';
    lines.push(`BT ${color} rg ${font} ${size} Tf ${x} ${y} Td (${pdfEscape(text)}) Tj ET`);
  };

  // Header maroon bar
  lines.push(`0.42 0.11 0.11 rg ${margin} 800 ${pageWidth - margin * 2} 8 re f`);

  pushText(`${APP_NAME.toUpperCase()} - WEEKLY NOTICE BOARD`, 10, true, margin, '0.42 0.11 0.11');
  y -= 20;
  pushText(org.name_en, 16, true, margin);
  y -= 16;
  pushText(`${org.address_en}`, 9, false, margin, '0.36 0.33 0.29');
  y -= 14;
  pushText(
    `Schedule: ${formatIstDate(weekStart, 'en')} to ${formatIstDate(weekEnd, 'en')} (IST)   |   Status: ${org.verification_status.toUpperCase()}`,
    9,
    false,
    margin,
    '0.36 0.33 0.29'
  );
  y -= 14;
  lines.push(`0.85 0.80 0.74 RG 0.75 w ${margin} ${y} m ${pageWidth - margin} ${y} l S`);
  y -= 16;

  // Standing safety notice box
  lines.push(`0.99 0.94 0.92 rg ${margin} ${y - 22} ${pageWidth - margin * 2} 28 re f`);
  lines.push(`0.66 0.20 0.10 rg ${margin} ${y - 22} 4 28 re f`);
  pushText(
    'SAFETY: Do not pay through links in forwarded messages. Confirm with the temple office directly.',
    9,
    true,
    margin + 12,
    '0.36 0.11 0.05'
  );
  y -= 42;

  const visibleEvents = events.filter((e) => !e.is_superseded && e.status !== 'removed' && e.verification_state === 'verified');
  if (visibleEvents.length === 0) {
    pushText('No verified events scheduled for this period.', 10, false, margin);
    y -= 18;
  } else {
    for (const ev of visibleEvents.slice(0, 18)) {
      if (y < 86) break;
      const dateStr = formatIstDate(ev.occurrence_start_at || ev.start_at, 'en');
      const timeStr = `${formatIstTime(ev.occurrence_start_at || ev.start_at, 'en')} - ${formatIstTime(ev.occurrence_end_at || ev.end_at, 'en')}`;
      const statusTag = ev.status === 'cancelled' ? ' [CANCELLED]' : ev.status === 'changed' ? ' [CHANGED]' : '';

      pushText(`${dateStr}  |  ${timeStr}${statusTag}`, 9, true, margin, ev.status === 'cancelled' ? '0.50 0.11 0.11' : '0.42 0.11 0.11');
      y -= 13;
      pushText(`${ev.title_en}${ev.venue_en ? ` - ${ev.venue_en}` : ''}`, 11, true, margin);
      y -= 13;

      if (ev.status === 'changed' && ev.change_reason_en) {
        for (const l of wrapText(`Change note: ${ev.change_reason_en}`, 92).slice(0, 2)) {
          pushText(l, 8.5, false, margin + 8, '0.47 0.21 0.06');
          y -= 11;
        }
      }
      if (ev.status === 'cancelled' && ev.change_reason_en) {
        for (const l of wrapText(`Cancellation reason: ${ev.change_reason_en}`, 92).slice(0, 2)) {
          pushText(l, 8.5, false, margin + 8, '0.50 0.11 0.11');
          y -= 11;
        }
      }
      if (ev.diversion_notice_en) {
        for (const l of wrapText(`Traffic diversion (${ev.diversion_source_name || 'Official'}): ${ev.diversion_notice_en}`, 92).slice(0, 2)) {
          pushText(l, 8.5, false, margin + 8, '0.36 0.11 0.05');
          y -= 11;
        }
      }
      y -= 6;
      lines.push(`0.90 0.87 0.82 RG 0.5 w ${margin} ${y} m ${pageWidth - margin} ${y} l S`);
      y -= 12;
    }
  }

  // Footer
  lines.push(`0.85 0.80 0.74 RG 0.75 w ${margin} 50 m ${pageWidth - margin} 50 l S`);
  const generated = formatIstDateTime(new Date().toISOString(), 'en');
  lines.push(`BT 0.36 0.33 0.29 rg /F1 8 Tf ${margin} 36 Td (${pdfEscape(`Live schedule (always check for latest updates): ${baseUrl}/orgs/${org.slug}`)}) Tj ET`);
  lines.push(`BT 0.36 0.33 0.29 rg /F1 8 Tf ${margin} 24 Td (${pdfEscape(`Printed: ${generated} | For bilingual Tamil+English print layout open ${baseUrl}/orgs/${org.slug}/notice`)}) Tj ET`);

  const contentStream = lines.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${Buffer.byteLength(contentStream, 'utf8')} >> stream\n${contentStream}\nendstream endobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
