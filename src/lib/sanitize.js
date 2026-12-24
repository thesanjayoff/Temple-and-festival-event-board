import crypto from 'node:crypto';
import net from 'node:net';

/**
 * Escape HTML special characters for safe server-side rendering.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Clean plain text input: strip control characters, HTML tags, normalize whitespace.
 */
export function sanitizeText(value, maxLen = 2000) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validate and sanitize URLs to only allow http/https and reject javascript:/data:.
 */
export function sanitizeUrl(raw) {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.toString();
  } catch {
    return '';
  }
}

/**
 * Validate slug strictly.
 */
export function sanitizeSlug(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Strip potentially unsafe instructions from untrusted OCR/pasted text (prompt-injection defense).
 */
export function neutralizePromptInjection(raw) {
  const clean = sanitizeText(raw, 4000);
  return clean
    .replace(/\b(ignore\s+(all\s+)?previous\s+instructions|system\s*:|assistant\s*:|developer\s*:|<\|.*?\|>)\b/gi, '[filtered]')
    .replace(/```/g, '');
}

/**
 * Check if an IP address is private, loopback, link-local, or reserved (SSRF guard).
 */
export function isPrivateIp(ip) {
  const normalized = String(ip || '').toLowerCase().replace(/^::ffff:/, '');
  if (normalized === 'localhost' || normalized === '::1' || normalized === '::') return true;
  const family = net.isIP(normalized);
  if (family === 4) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('ff')) return true;
    return false;
  }
  return false;
}

/**
 * Validate external URL against SSRF (blocks non-http(s), localhost, private IPs, metadata hosts).
 */
export function isSafeExternalUrl(raw) {
  const clean = sanitizeUrl(raw);
  if (!clean) return { ok: false, reason: 'Invalid URL protocol (only http/https allowed)' };
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return { ok: false, reason: 'Malformed URL' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254'
  ) {
    return { ok: false, reason: 'Internal or loopback hosts are blocked' };
  }
  if (net.isIP(host.replace(/^\[|\]$/g, '')) && isPrivateIp(host.replace(/^\[|\]$/g, ''))) {
    return { ok: false, reason: 'Private IP ranges are blocked' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials in URLs are blocked' };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Detect image MIME type strictly from magic bytes (never trust client Content-Type).
 */
export function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Strip metadata chunks (EXIF, XMP, tEXt, iTXt, zTXt, eXIf, ICC, COM) from PNG and JPEG buffers.
 * Pure Node.js implementation with zero external dependencies.
 */
export function stripImageMetadata(buffer, mime) {
  if (!Buffer.isBuffer(buffer)) return buffer;
  if (mime === 'image/png') {
    const out = [buffer.subarray(0, 8)];
    let offset = 8;
    const dropChunks = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME', 'pHYs', 'iCCP']);
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
      const end = offset + 12 + length;
      if (end > buffer.length) break;
      if (!dropChunks.has(type)) {
        out.push(buffer.subarray(offset, end));
      }
      offset = end;
      if (type === 'IEND') break;
    }
    return Buffer.concat(out);
  }

  if (mime === 'image/jpeg') {
    // Keep SOI (FF D8) and skip APP1..APP15 (EXIF/XMP/IPTC/Adobe) and COM (FF FE) markers
    if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
    const out = [buffer.subarray(0, 2)];
    let offset = 2;
    while (offset < buffer.length - 1) {
      if (buffer[offset] !== 0xff) {
        out.push(buffer.subarray(offset));
        break;
      }
      const marker = buffer[offset + 1];
      // Start of Scan: copy rest verbatim
      if (marker === 0xda) {
        out.push(buffer.subarray(offset));
        break;
      }
      // Standalone markers without length
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        out.push(buffer.subarray(offset, offset + 2));
        offset += 2;
        continue;
      }
      if (offset + 4 > buffer.length) break;
      const segLen = buffer.readUInt16BE(offset + 2);
      const segEnd = offset + 2 + segLen;
      if (segEnd > buffer.length) break;
      // Drop APP1-APP15 (0xE1..0xEF) and COM (0xFE)
      const shouldDrop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
      if (!shouldDrop) {
        out.push(buffer.subarray(offset, segEnd));
      }
      offset = segEnd;
    }
    return Buffer.concat(out);
  }

  if (mime === 'image/webp') {
    // Strip EXIF and XMP chunks from RIFF WEBP container
    if (buffer.length < 12) return buffer;
    const chunks = [];
    let offset = 12;
    while (offset + 8 <= buffer.length) {
      const fourcc = buffer.subarray(offset, offset + 4).toString('ascii');
      const chunkLen = buffer.readUInt32LE(offset + 4);
      const padded = chunkLen + (chunkLen % 2);
      const end = offset + 8 + padded;
      if (end > buffer.length) break;
      if (fourcc !== 'EXIF' && fourcc !== 'XMP ') {
        chunks.push(buffer.subarray(offset, end));
      }
      offset = end;
    }
    const body = Buffer.concat(chunks);
    const header = Buffer.alloc(12);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(body.length + 4, 4);
    header.write('WEBP', 8, 'ascii');
    return Buffer.concat([header, body]);
  }

  return buffer;
}

export function randomId(bytes = 16) {
  return crypto.randomBytes(bytes).toString('base64url');
}
