import { CONFIG } from '../config.js';
import { sendHtml, redirect, parseBody } from '../lib/http.js';
import { verifyCsrf, canModerate, generateHighEntropyToken } from '../lib/security.js';
import { sanitizeText, sanitizeSlug, isSafeExternalUrl, detectImageMime, stripImageMetadata } from '../lib/sanitize.js';
import { buildIstIso } from '../lib/recurrence.js';
import { recordAudit, getRecentAudit } from '../lib/audit.js';
import { renderLayout } from '../views/layout.js';
import { renderCuratorSubmitPage, renderReportPage, renderModerationPage } from '../views/adminPages.js';

export function registerCuratorRoutes(router) {
  // Community curator submission form
  router.get('/submit', (req, res, ctx, params, url) => {
    const orgs = ctx.db.prepare("SELECT id, name_en, name_ta FROM organisations WHERE verification_status != 'removed' ORDER BY name_en ASC").all();
    sendHtml(res, 200, renderLayout({
      title: 'Submit event',
      lang: ctx.lang,
      currentPath: url.pathname,
      content: renderCuratorSubmitPage({
        lang: ctx.lang,
        csrfToken: ctx.csrfToken,
        orgs,
        message: url.searchParams.get('msg') || '',
        error: url.searchParams.get('err') || '',
      }),
      user: ctx.user,
      noindex: true,
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
  });

  router.post('/submit', async (req, res, ctx) => {
    const { fields, files } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/submit?err=Invalid+security+token', ctx.setCookies);
    const orgId = Number.parseInt(fields.org_id, 10);
    const org = ctx.db.prepare("SELECT * FROM organisations WHERE id = ? AND verification_status != 'removed'").get(orgId);
    if (!org) return redirect(res, '/submit?err=Select+a+valid+organisation', ctx.setCookies);

    const titleEn = sanitizeText(fields.title_en, 160);
    const titleTa = sanitizeText(fields.title_ta || titleEn, 160);
    const startAt = buildIstIso(fields.date, fields.start_time);
    const endAt = buildIstIso(fields.date, fields.end_time);
    const srcCheck = isSafeExternalUrl(fields.source_url);
    if (!titleEn || !startAt || !endAt || !srcCheck.ok) {
      return redirect(res, `/submit?err=${encodeURIComponent(srcCheck.ok ? 'Missing required fields.' : `Source URL rejected: ${srcCheck.reason}`)}`, ctx.setCookies);
    }

    let noticeImagePath = '';
    if (files.notice_image && files.notice_image.buffer?.length > 0) {
      const buf = files.notice_image.buffer;
      if (buf.length > CONFIG.maxUploadBytes) return redirect(res, '/submit?err=Image+exceeds+2MB+limit', ctx.setCookies);
      const mime = detectImageMime(buf);
      if (!mime || !CONFIG.allowedImageTypes.includes(mime)) return redirect(res, '/submit?err=Only+PNG,+JPEG,+or+WebP+images+allowed', ctx.setCookies);
      const cleanBuf = stripImageMetadata(buf, mime);
      const assetId = generateHighEntropyToken(16);
      ctx.db.prepare('INSERT INTO uploaded_assets (id, mime_type, size_bytes, data_blob, uploaded_by_role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(assetId, mime, cleanBuf.length, cleanBuf, 'curator', new Date().toISOString());
      noticeImagePath = `/uploads/${assetId}`;
    }

    const category = ['daily_pooja', 'special_pooja', 'festival_day', 'procession', 'annadhanam', 'cultural', 'discourse', 'closure', 'other'].includes(fields.category) ? fields.category : 'other';
    const publisher = sanitizeText(fields.publisher_name || 'Community curator', 100);
    const now = new Date().toISOString();
    const r = ctx.db.prepare(`
      INSERT INTO events (
        uid, org_id, title_en, title_ta, category, start_at, end_at, timezone,
        notes_en, status, sequence_num, verification_state, source_label, source_url, notice_image_path,
        publisher_name, is_fictional, is_superseded, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,'Asia/Kolkata',?,'scheduled',0,'unverified','Community submission',?,?,?,?,0,?,?)
    `).run(
      `cur-${generateHighEntropyToken(12)}@koyilkalam.local`,
      org.id, titleEn, titleTa, category, startAt, endAt,
      sanitizeText(fields.notes_en || '', 800),
      srcCheck.url, noticeImagePath, publisher, org.is_fictional ? 1 : 0, now, now
    );

    recordAudit(ctx.db, {
      actorName: publisher, actorRole: 'curator',
      action: 'curator_submission_created', targetType: 'event', targetId: r.lastInsertRowid,
      summary: `Submitted unverified event for ${org.name_en}: ${titleEn}`,
    });

    redirect(res, `/submit?msg=${encodeURIComponent('Submitted! It is labelled Unverified and hidden from default calendar feeds until the organiser confirms.')}`, ctx.setCookies);
  });

  // Public report form
  router.get('/report', (req, res, ctx, params, url) => {
    sendHtml(res, 200, renderLayout({
      title: 'Report issue',
      lang: ctx.lang,
      currentPath: url.pathname,
      content: renderReportPage({
        lang: ctx.lang,
        csrfToken: ctx.csrfToken,
        targetType: url.searchParams.get('target_type') || 'event',
        targetId: url.searchParams.get('target_id') || '',
        message: url.searchParams.get('msg') || '',
        error: url.searchParams.get('err') || '',
      }),
      user: ctx.user,
      noindex: true,
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
  });

  router.post('/report', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/report?err=Invalid+security+token', ctx.setCookies);
    const targetType = ['event', 'org', 'festival'].includes(fields.target_type) ? fields.target_type : 'event';
    const targetId = Number.parseInt(fields.target_id || '0', 10) || 0;
    const reason = ['outdated', 'fake', 'scam', 'political', 'hate', 'commercial', 'privacy', 'other'].includes(fields.reason) ? fields.reason : 'other';
    const details = sanitizeText(fields.details, 1000);
    if (!details) return redirect(res, '/report?err=Please+describe+the+issue', ctx.setCookies);

    ctx.db.prepare("INSERT INTO reports (target_type, target_id, reason, details, reporter_note, status, created_at) VALUES (?,?,?,?,?,'open',?)")
      .run(targetType, targetId, reason, details, sanitizeText(fields.reporter_note || '', 200), new Date().toISOString());

    recordAudit(ctx.db, {
      actorName: 'Public reporter', actorRole: 'public',
      action: 'report_submitted', targetType, targetId, summary: `Reported (${reason}): ${details.slice(0, 120)}`,
    });

    redirect(res, `/report?msg=${encodeURIComponent('Thank you. Your report has been added to the moderation review queue.')}`, ctx.setCookies);
  });

  // Admin moderation queue & audit log
  router.get('/moderation', (req, res, ctx, params, url) => {
    if (!canModerate(ctx.user)) return redirect(res, '/auth/login?err=Moderator+access+required', ctx.setCookies);
    const claims = ctx.db.prepare("SELECT * FROM org_claims WHERE status = 'pending' ORDER BY id DESC").all();
    const reports = ctx.db.prepare("SELECT * FROM reports WHERE status = 'open' ORDER BY id DESC").all();
    const users = ctx.db.prepare('SELECT id, email, name, role, org_id, revoked FROM users ORDER BY id ASC').all();
    const audit = getRecentAudit(ctx.db, 50);

    sendHtml(res, 200, renderLayout({
      title: 'Moderation',
      lang: ctx.lang,
      currentPath: url.pathname,
      content: renderModerationPage({
        lang: ctx.lang,
        csrfToken: ctx.csrfToken,
        claims,
        reports,
        users,
        audit,
        message: url.searchParams.get('msg') || '',
      }),
      user: ctx.user,
      noindex: true,
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
  });

  router.post('/moderation/claims/:id/approve', async (req, res, ctx, params) => {
    if (!canModerate(ctx.user)) return redirect(res, '/auth/login', ctx.setCookies);
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/moderation', ctx.setCookies);
    const claim = ctx.db.prepare('SELECT * FROM org_claims WHERE id = ?').get(Number.parseInt(params.id, 10));
    if (!claim || claim.status !== 'pending') return redirect(res, '/moderation', ctx.setCookies);

    const now = new Date().toISOString();
    let orgId = claim.org_id;
    if (!orgId) {
      const slug = `${sanitizeSlug(claim.org_name_en)}-${Date.now().toString(36)}`;
      const r = ctx.db.prepare(`
        INSERT INTO organisations (slug, name_en, name_ta, type, area_en, area_ta, address_en, address_ta, verification_status, verification_method, verification_note, verified_at, permission_status, permission_date, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?, 'verified', ?, ?, ?, 'granted', ?, ?, ?)
      `).run(slug, claim.org_name_en, claim.org_name_ta || claim.org_name_en, claim.org_type, claim.area_en, claim.area_en, claim.area_en, claim.area_en, claim.verification_method_requested, claim.evidence_note, now, now.slice(0, 10), now, now);
      orgId = r.lastInsertRowid;
    } else {
      ctx.db.prepare("UPDATE organisations SET verification_status = 'verified', verification_method = ?, verified_at = ?, permission_status = 'granted', permission_date = ?, updated_at = ? WHERE id = ?")
        .run(claim.verification_method_requested, now, now.slice(0, 10), now, orgId);
    }

    const existingUser = ctx.db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(claim.requester_email.toLowerCase());
    if (!existingUser) {
      ctx.db.prepare("INSERT INTO users (email, name, role, org_id, revoked, created_at) VALUES (?,?, 'organiser', ?, 0, ?)")
        .run(claim.requester_email.toLowerCase(), claim.requester_name, orgId, now);
    }
    ctx.db.prepare("UPDATE org_claims SET status = 'approved', reviewed_by = ?, reviewed_at = ? WHERE id = ?")
      .run(ctx.user.id, now, claim.id);

    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'claim_approved', targetType: 'org_claim', targetId: claim.id,
      summary: `Approved claim and verified ${claim.org_name_en} (${claim.verification_method_requested}).`,
    });
    redirect(res, `/moderation?msg=${encodeURIComponent('Organiser claim verified and approved.')}`, ctx.setCookies);
  });

  router.post('/moderation/claims/:id/reject', async (req, res, ctx, params) => {
    if (!canModerate(ctx.user)) return redirect(res, '/auth/login', ctx.setCookies);
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/moderation', ctx.setCookies);
    const now = new Date().toISOString();
    ctx.db.prepare("UPDATE org_claims SET status = 'rejected', reviewed_by = ?, reviewed_at = ? WHERE id = ?")
      .run(ctx.user.id, now, Number.parseInt(params.id, 10));
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'claim_rejected', targetType: 'org_claim', targetId: params.id, summary: `Rejected claim #${params.id}.`,
    });
    redirect(res, `/moderation?msg=${encodeURIComponent('Claim rejected.')}`, ctx.setCookies);
  });

  router.post('/moderation/reports/:id/resolve', async (req, res, ctx, params) => {
    if (!canModerate(ctx.user)) return redirect(res, '/auth/login', ctx.setCookies);
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/moderation', ctx.setCookies);
    const report = ctx.db.prepare('SELECT * FROM reports WHERE id = ?').get(Number.parseInt(params.id, 10));
    if (!report) return redirect(res, '/moderation', ctx.setCookies);
    const now = new Date().toISOString();
    const takedown = fields.takedown === '1';
    if (takedown && report.target_type === 'event' && report.target_id > 0) {
      ctx.db.prepare("UPDATE events SET status = 'removed', updated_at = ? WHERE id = ?").run(now, report.target_id);
    } else if (takedown && report.target_type === 'org' && report.target_id > 0) {
      ctx.db.prepare("UPDATE organisations SET verification_status = 'removed', permission_status = 'removed', updated_at = ? WHERE id = ?").run(now, report.target_id);
      ctx.db.prepare("UPDATE events SET status = 'removed', updated_at = ? WHERE org_id = ?").run(now, report.target_id);
    }
    ctx.db.prepare('UPDATE reports SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = ? WHERE id = ?')
      .run(takedown ? 'resolved' : 'dismissed', takedown ? 'Taken down' : 'Dismissed', ctx.user.id, now, report.id);
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: takedown ? 'report_takedown' : 'report_dismissed', targetType: report.target_type, targetId: report.target_id,
      summary: `${takedown ? 'Took down content' : 'Dismissed report'} for ${report.target_type} #${report.target_id} (${report.reason}).`,
    });
    redirect(res, `/moderation?msg=${encodeURIComponent(takedown ? 'Content taken down and logged.' : 'Report dismissed.')}`, ctx.setCookies);
  });

  // Instant user revocation (invalidates all active sessions immediately!)
  router.post('/moderation/users/:id/revoke', async (req, res, ctx, params) => {
    if (!canModerate(ctx.user)) return redirect(res, '/auth/login', ctx.setCookies);
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/moderation', ctx.setCookies);
    const targetId = Number.parseInt(params.id, 10);
    const now = new Date().toISOString();
    ctx.db.prepare('UPDATE users SET revoked = 1, revoked_at = ? WHERE id = ?').run(now, targetId);
    ctx.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'user_revoked', targetType: 'user', targetId, summary: `Instantly revoked user #${targetId} and cleared all sessions.`,
    });
    redirect(res, `/moderation?msg=${encodeURIComponent('Organiser account revoked immediately.')}`, ctx.setCookies);
  });
}
