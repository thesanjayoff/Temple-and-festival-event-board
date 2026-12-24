import crypto from 'node:crypto';
import { CONFIG } from '../config.js';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function getAppSecret() {
  return CONFIG.secretKey || EPHEMERAL_SECRET;
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateHighEntropyToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signValue(value) {
  const sig = crypto.createHmac('sha256', getAppSecret()).update(String(value)).digest('base64url');
  return `${value}.${sig}`;
}

export function verifySignedValue(signed) {
  if (!signed || typeof signed !== 'string') return null;
  const dot = signed.lastIndexOf('.');
  if (dot <= 0) return null;
  const raw = signed.slice(0, dot);
  const sig = signed.slice(dot + 1);
  const expected = crypto.createHmac('sha256', getAppSecret()).update(raw).digest('base64url');
  if (!timingSafeEqualStr(sig, expected)) return null;
  return raw;
}

/**
 * Generate a 6-digit numeric OTP.
 */
export function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * RFC 6238-compatible Base32 TOTP secret generator & verifier (no external deps).
 */
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytes = 20) {
  const buf = crypto.randomBytes(bytes);
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i += 1) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function computeTotp(secret, timestampMs = Date.now(), stepSec = 30, digits = 6) {
  const key = base32Decode(secret);
  const counter = Math.floor(timestampMs / 1000 / stepSec);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 10 ** digits).padStart(digits, '0');
}

export function verifyTotp(secret, token, windowSteps = 1, timestampMs = Date.now()) {
  if (!secret || !token) return false;
  const clean = String(token).replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  for (let w = -windowSteps; w <= windowSteps; w += 1) {
    const candidate = computeTotp(secret, timestampMs + w * 30000);
    if (timingSafeEqualStr(candidate, clean)) return true;
  }
  return false;
}

/**
 * Strict security headers and Content Security Policy (zero third-party scripts or trackers).
 */
export function applySecurityHeaders(res, extra = {}) {
  const defaults = {
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), payment=(), usb=(), interest-cohort=()',
    'X-Frame-Options': 'SAMEORIGIN',
    'Cross-Origin-Opener-Policy': 'same-origin',
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(extra, k)) {
      res.setHeader(k, v);
    }
  }
}

/**
 * Simple sliding-window in-memory rate limiter keyed by IP + bucket.
 */
const rateBuckets = new Map();

export function checkRateLimit(key, max = CONFIG.rateLimitMax, windowMs = CONFIG.rateLimitWindowMs) {
  const now = Date.now();
  let entry = rateBuckets.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    entry = { windowStart: now, count: 0 };
    rateBuckets.set(key, entry);
  }
  entry.count += 1;
  // Opportunistic cleanup to keep memory bounded
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (now - v.windowStart >= windowMs) rateBuckets.delete(k);
    }
  }
  return {
    allowed: entry.count <= max,
    remaining: Math.max(0, max - entry.count),
    resetAt: entry.windowStart + windowMs,
  };
}

export function resetRateLimits() {
  rateBuckets.clear();
}

/**
 * RBAC permission checks (enforces instant revocation).
 */
export function canManageOrg(user, orgId) {
  if (!user || user.revoked) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'organiser' && Number(user.org_id) === Number(orgId)) return true;
  return false;
}

export function canModerate(user) {
  if (!user || user.revoked) return false;
  return user.role === 'admin';
}

export function canSubmitAsCurator(user) {
  if (!user) return true; // public community curator submission allowed (goes to unverified queue)
  return !user.revoked;
}

export function createCsrfToken() {
  return generateHighEntropyToken(18);
}

export function verifyCsrf(cookieToken, bodyToken) {
  if (!cookieToken || !bodyToken) return false;
  return timingSafeEqualStr(cookieToken, bodyToken);
}
