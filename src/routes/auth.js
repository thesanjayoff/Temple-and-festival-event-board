import { CONFIG } from '../config.js';
import { sendHtml, redirect, parseBody, formatCookie } from '../lib/http.js';
import {
  sha256Hex,
  generateOtpCode,
  generateHighEntropyToken,
  verifyCsrf,
  verifyTotp,
  checkRateLimit,
} from '../lib/security.js';
import { sanitizeText } from '../lib/sanitize.js';
import { recordAudit } from '../lib/audit.js';
import { renderLayout } from '../views/layout.js';
import { renderLoginPage, renderClaimPage } from '../views/dashboardPages.js';

export function registerAuthRoutes(router) {
  router.get('/auth/login', (req, res, ctx, params, url) => {
    if (ctx.user) return redirect(res, '/dashboard', ctx.setCookies);
    const headers = { 'X-Robots-Tag': 'noindex, nofollow' };
    if (ctx.setCookies.length) headers['Set-Cookie'] = ctx.setCookies;
    sendHtml(res, 200, renderLayout({
      title: 'Organiser sign in',
      lang: ctx.lang,
      currentPath: url.pathname,
      content: renderLoginPage({ lang: ctx.lang, csrfToken: ctx.csrfToken, error: url.searchParams.get('err') || '', message: url.searchParams.get('msg') || '' }),
      noindex: true,
    }), headers);
  });

  router.post('/auth/request-otp', async (req, res, ctx) => {
    const rl = checkRateLimit(`auth:${ctx.ip}`, CONFIG.authRateLimitMax);
    if (!rl.allowed) {
      return sendHtml(res, 429, renderLayout({
        title: 'Rate limited',
        lang: ctx.lang,
        content: '<div class="callout callout-bad">Too many sign-in attempts. Please wait a minute.</div>',
        noindex: true,
      }));
    }
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) {
      return redirect(res, '/auth/login?err=Invalid+security+token', ctx.setCookies);
    }
    const email = sanitizeText(fields.email || '', 160).toLowerCase();
    const user = ctx.db.prepare('SELECT * FROM users WHERE lower(email) = ? AND revoked = 0').get(email);
    if (!user) {
      return sendHtml(res, 200, renderLayout({
        title: 'Organiser sign in',
        lang: ctx.lang,
        content: renderLoginPage({ lang: ctx.lang, csrfToken: ctx.csrfToken, email, error: 'Account not found or access has been revoked.' }),
        noindex: true,
      }), { 'X-Robots-Tag': 'noindex, nofollow' });
    }

    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    ctx.db.prepare('INSERT INTO otp_tokens (user_id, code_hash, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)')
      .run(user.id, sha256Hex(code), expiresAt, new Date().toISOString());

    sendHtml(res, 200, renderLayout({
      title: 'Enter OTP',
      lang: ctx.lang,
      content: renderLoginPage({
        lang: ctx.lang,
        csrfToken: ctx.csrfToken,
        step: 'verify',
        email,
        demoOtp: CONFIG.demoOtpMode ? code : '',
        mfaRequired: Boolean(user.mfa_enabled),
        message: 'A 6-digit one-time password was issued (valid for 10 minutes).',
      }),
      noindex: true,
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
  });

  router.post('/auth/verify-otp', async (req, res, ctx) => {
    const rl = checkRateLimit(`auth:${ctx.ip}`, CONFIG.authRateLimitMax);
    if (!rl.allowed) return redirect(res, '/auth/login?err=Too+many+attempts', ctx.setCookies);
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) {
      return redirect(res, '/auth/login?err=Invalid+security+token', ctx.setCookies);
    }
    const email = sanitizeText(fields.email || '', 160).toLowerCase();
    const otp = sanitizeText(fields.otp || '', 10);
    const user = ctx.db.prepare('SELECT * FROM users WHERE lower(email) = ? AND revoked = 0').get(email);
    if (!user) return redirect(res, '/auth/login?err=Account+not+available', ctx.setCookies);

    const tokenRow = ctx.db.prepare(`
      SELECT * FROM otp_tokens WHERE user_id = ? AND code_hash = ? AND used = 0 AND expires_at > ?
      ORDER BY id DESC LIMIT 1
    `).get(user.id, sha256Hex(otp), new Date().toISOString());
    if (!tokenRow) {
      return sendHtml(res, 401, renderLayout({
        title: 'Invalid OTP',
        lang: ctx.lang,
        content: renderLoginPage({ lang: ctx.lang, csrfToken: ctx.csrfToken, step: 'verify', email, mfaRequired: Boolean(user.mfa_enabled), error: 'Invalid or expired OTP code.' }),
        noindex: true,
      }), { 'X-Robots-Tag': 'noindex, nofollow' });
    }

    if (user.mfa_enabled && !verifyTotp(user.mfa_secret, fields.totp || '')) {
      return sendHtml(res, 401, renderLayout({
        title: 'Invalid MFA',
        lang: ctx.lang,
        content: renderLoginPage({ lang: ctx.lang, csrfToken: ctx.csrfToken, step: 'verify', email, mfaRequired: true, error: 'Invalid authenticator MFA code.' }),
        noindex: true,
      }), { 'X-Robots-Tag': 'noindex, nofollow' });
    }

    ctx.db.prepare('UPDATE otp_tokens SET used = 1 WHERE id = ?').run(tokenRow.id);
    const sessionToken = generateHighEntropyToken(32);
    const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
    ctx.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(sha256Hex(sessionToken), user.id, expiresAt, new Date().toISOString());

    recordAudit(ctx.db, {
      actorUserId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'sign_in',
      targetType: 'user',
      targetId: user.id,
      summary: `Signed in via OTP${user.mfa_enabled ? ' + MFA' : ''}.`,
    });

    const cookies = [...ctx.setCookies, formatCookie(CONFIG.sessionCookie, sessionToken, { maxAge: 7 * 86400, httpOnly: true })];
    redirect(res, user.role === 'admin' ? '/moderation' : '/dashboard', cookies);
  });

  router.post('/auth/logout', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (verifyCsrf(ctx.csrfToken, fields.csrf) && ctx.cookies[CONFIG.sessionCookie]) {
      ctx.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(ctx.cookies[CONFIG.sessionCookie]));
    }
    const cookies = [...ctx.setCookies, formatCookie(CONFIG.sessionCookie, '', { maxAge: 0, httpOnly: true })];
    redirect(res, '/', cookies);
  });

  // Organiser claim & permission form
  router.get('/auth/claim', (req, res, ctx, params, url) => {
    const orgs = ctx.db.prepare("SELECT id, name_en, name_ta FROM organisations WHERE verification_status != 'removed' ORDER BY name_en ASC").all();
    sendHtml(res, 200, renderLayout({
      title: 'Claim organisation',
      lang: ctx.lang,
      currentPath: url.pathname,
      content: renderClaimPage({ lang: ctx.lang, csrfToken: ctx.csrfToken, orgs, message: url.searchParams.get('msg') || '', error: url.searchParams.get('err') || '' }),
      noindex: true,
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
  });

  router.post('/auth/claim', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/auth/claim?err=Invalid+security+token', ctx.setCookies);
    const orgId = fields.org_id ? Number.parseInt(fields.org_id, 10) : null;
    const orgNameEn = sanitizeText(fields.org_name_en, 160);
    const orgNameTa = sanitizeText(fields.org_name_ta, 160);
    const orgType = ['temple', 'church', 'mosque', 'gurudwara', 'trust', 'festival_committee', 'community_hall'].includes(fields.org_type) ? fields.org_type : 'temple';
    const areaEn = sanitizeText(fields.area_en, 100);
    const reqName = sanitizeText(fields.requester_name, 120);
    const reqEmail = sanitizeText(fields.requester_email, 160).toLowerCase();
    const reqPhone = sanitizeText(fields.requester_phone, 40);
    const method = ['written_permission', 'official_email', 'callback'].includes(fields.verification_method_requested) ? fields.verification_method_requested : 'written_permission';
    const statement = fields.permission_statement === '1' ? 1 : 0;
    const evidence = sanitizeText(fields.evidence_note, 600);

    if (!orgNameEn || !areaEn || !reqName || !reqEmail || !statement) {
      return redirect(res, '/auth/claim?err=Please+complete+all+required+fields+and+consent+statement', ctx.setCookies);
    }

    const r = ctx.db.prepare(`
      INSERT INTO org_claims (
        org_id, org_name_en, org_name_ta, org_type, area_en,
        requester_name, requester_email, requester_phone,
        verification_method_requested, permission_statement, evidence_note,
        status, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?, 'pending', ?)
    `).run(orgId, orgNameEn, orgNameTa, orgType, areaEn, reqName, reqEmail, reqPhone, method, statement, evidence, new Date().toISOString());

    recordAudit(ctx.db, {
      actorName: reqName,
      actorRole: 'public',
      action: 'claim_submitted',
      targetType: 'org_claim',
      targetId: r.lastInsertRowid,
      summary: `Claim submitted for ${orgNameEn} (${method}).`,
    });

    redirect(res, `/auth/claim?msg=${encodeURIComponent('Claim submitted. A moderator will verify your authority before granting access.')}`, ctx.setCookies);
  });
}
