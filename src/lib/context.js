import { CONFIG } from '../config.js';
import { parseCookies, formatCookie } from './http.js';
import {
  sha256Hex,
  signValue,
  verifySignedValue,
  generateHighEntropyToken,
  createCsrfToken,
} from './security.js';
import { normalizeLang } from './i18n.js';

export function buildRequestContext(req, url, db) {
  const cookies = parseCookies(req.headers.cookie);
  const setCookies = [];

  // Language preference (query param overrides cookie and persists it)
  const queryLang = url.searchParams.get('lang');
  let lang = CONFIG.defaultLang;
  if (queryLang === 'ta' || queryLang === 'en') {
    lang = queryLang;
    setCookies.push(formatCookie(CONFIG.langCookie, lang, { maxAge: 365 * 86400, httpOnly: false }));
  } else if (cookies[CONFIG.langCookie] === 'ta' || cookies[CONFIG.langCookie] === 'en') {
    lang = normalizeLang(cookies[CONFIG.langCookie]);
  }

  // CSRF token cookie
  let csrfToken = cookies[CONFIG.csrfCookie];
  if (!csrfToken || csrfToken.length < 16) {
    csrfToken = createCsrfToken();
    setCookies.push(formatCookie(CONFIG.csrfCookie, csrfToken, { maxAge: 7 * 86400, httpOnly: true }));
  }

  // Anonymous subscriber cookie (no account needed to follow temples!)
  let subscriberId = verifySignedValue(cookies[CONFIG.followCookie]);
  if (!subscriberId) {
    subscriberId = generateHighEntropyToken(24);
    setCookies.push(formatCookie(CONFIG.followCookie, signValue(subscriberId), { maxAge: 365 * 86400, httpOnly: true }));
  }
  const subscriberHash = sha256Hex(subscriberId);

  // Authenticated user session (checks instant revocation flag!)
  let user = null;
  const sessionToken = cookies[CONFIG.sessionCookie];
  if (sessionToken) {
    const tokenHash = sha256Hex(sessionToken);
    const row = db.prepare(`
      SELECT u.* FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.revoked = 0
    `).get(tokenHash, new Date().toISOString());
    if (row) {
      user = row;
    }
  }

  return {
    db,
    lang,
    csrfToken,
    subscriberHash,
    user,
    setCookies,
    ip: String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim(),
    cookies,
  };
}

export function ensureSubscriber(db, subscriberHash) {
  let sub = db.prepare('SELECT * FROM subscribers WHERE subscriber_hash = ?').get(subscriberHash);
  let plaintextToken = '';
  if (!sub) {
    plaintextToken = generateHighEntropyToken(32);
    const unsubToken = generateHighEntropyToken(24);
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO subscribers (
        subscriber_hash, feed_token_hash, feed_token_hint, feed_revoked,
        include_unverified, reminders_enabled, quiet_start, quiet_end,
        digest_frequency, digest_contact, unsubscribe_token_hash, created_at, updated_at
      ) VALUES (?, ?, ?, 0, 0, 0, '22:00', '06:00', 'none', '', ?, ?, ?)
    `).run(subscriberHash, sha256Hex(plaintextToken), plaintextToken.slice(0, 6), sha256Hex(unsubToken), now, now);
    sub = db.prepare('SELECT * FROM subscribers WHERE subscriber_hash = ?').get(subscriberHash);
  }
  return { subscriber: sub, plaintextToken };
}
