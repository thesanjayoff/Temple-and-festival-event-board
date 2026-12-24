import { CONFIG } from '../config.js';
import { sendHtml, redirect, parseBody } from '../lib/http.js';
import {
  verifyCsrf,
  canManageOrg,
  generateTotpSecret,
  generateHighEntropyToken,
} from '../lib/security.js';
import { sanitizeText, detectImageMime, stripImageMetadata } from '../lib/sanitize.js';
import { buildIstIso, formatIstTime } from '../lib/recurrence.js';
import { extractDraftFromPosterText } from '../lib/posterParser.js';
import { recordAudit } from '../lib/audit.js';
import { renderLayout } from '../views/layout.js';
import { renderDashboardPage, renderEditEventPage } from '../views/dashboardPages.js';

function requireUser(ctx, res) {
  if (!ctx.user || ctx.user.revoked) {
    redirect(res, '/auth/login', ctx.setCookies);
    return false;
  }
  return true;
}

export function registerDashboardRoutes(router) {
  function loadDashboard(res, ctx, opts = {}) {
    const org = ctx.user.org_id
      ? ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(ctx.user.org_id)
      : null;
    const events = org
      ? ctx.db.prepare("SELECT * FROM events WHERE org_id = ? AND is_superseded = 0 AND status != 'removed' AND verification_state = 'verified' ORDER BY start_at ASC").all(org.id)
      : [];
    const unverifiedEvents = org
      ? ctx.db.prepare("SELECT * FROM events WHERE org_id = ? AND is_superseded = 0 AND status != 'removed' AND verification_state = 'unverified' ORDER BY created_at DESC").all(org.id)
      : [];
    const headers = { 'X-Robots-Tag': 'noindex, nofollow' };
    if (ctx.setCookies.length) headers['Set-Cookie'] = ctx.setCookies;
    sendHtml(res, 200, renderLayout({
      title: 'Organiser dashboard',
      lang: ctx.lang,
      currentPath: '/dashboard',
      content: renderDashboardPage({
        lang: ctx.lang,
        user: ctx.user,
        org,
        events,
        unverifiedEvents,
        csrfToken: ctx.csrfToken,
        posterResult: opts.posterResult || null,
        message: opts.message || '',
        error: opts.error || '',
        mfaSetupSecret: opts.mfaSetupSecret || '',
      }),
      user: ctx.user,
      noindex: true,
    }), headers);
  }

  router.get('/dashboard', (req, res, ctx, params, url) => {
    if (!requireUser(ctx, res)) return;
    loadDashboard(res, ctx, {
      message: url.searchParams.get('msg') || '',
      error: url.searchParams.get('err') || '',
    });
  });

  // Create verified event
  router.post('/dashboard/events', async (req, res, ctx) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard?err=Invalid+security+token', ctx.setCookies);
    if (!canManageOrg(ctx.user, ctx.user.org_id)) return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);

    const org = ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(ctx.user.org_id);
    if (!org || org.verification_status !== 'verified' || org.permission_status !== 'granted') {
      return redirect(res, '/dashboard?err=Organisation+must+be+verified+with+recorded+consent', ctx.setCookies);
    }

    const titleEn = sanitizeText(fields.title_en, 160);
    const titleTa = sanitizeText(fields.title_ta || titleEn, 160);
    const category = ['daily_pooja', 'special_pooja', 'festival_day', 'procession', 'annadhanam', 'cultural', 'discourse', 'closure', 'other'].includes(fields.category) ? fields.category : 'other';
    const startAt = buildIstIso(fields.date, fields.start_time);
    const endAt = buildIstIso(fields.date, fields.end_time);
    if (!titleEn || !startAt || !endAt) {
      return redirect(res, '/dashboard?err=Title,+date,+start+and+end+times+are+required', ctx.setCookies);
    }

    const uid = `ev-${generateHighEntropyToken(12)}@koyilkalam.local`;
    const now = new Date().toISOString();
    const r = ctx.db.prepare(`
      INSERT INTO events (
        uid, org_id, title_en, title_ta, category, start_at, end_at, timezone, is_outdoor,
        recurrence_rule, recurrence_exceptions, venue_en, venue_ta, notes_en, notes_ta,
        entry_info_en, status, sequence_num, verification_state, source_label,
        publisher_name, published_by_user_id, is_fictional, is_superseded, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,'Asia/Kolkata',?,?,?,?,?,?,?,?,'scheduled',0,'verified',?,?,?,?,0,?,?)
    `).run(
      uid, org.id, titleEn, titleTa, category, startAt, endAt, fields.is_outdoor === '1' ? 1 : 0,
      sanitizeText(fields.recurrence_rule || '', 160),
      sanitizeText(fields.recurrence_exceptions || '', 240),
      sanitizeText(fields.venue_en || '', 140),
      sanitizeText(fields.venue_ta || '', 140),
      sanitizeText(fields.notes_en || '', 1200),
      sanitizeText(fields.notes_ta || '', 1200),
      sanitizeText(fields.entry_info_en || '', 400),
      `Organiser dashboard (${org.name_en})`,
      ctx.user.name, ctx.user.id, org.is_fictional ? 1 : 0, now, now
    );

    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'event_created', targetType: 'event', targetId: r.lastInsertRowid,
      summary: `Published verified event: ${titleEn}`,
    });

    redirect(res, `/dashboard?msg=${encodeURIComponent('Event published and added to calendar feeds.')}`, ctx.setCookies);
  });

  // Edit event & create change history + supersede snapshot + increment SEQUENCE
  router.get('/dashboard/events/:id/edit', (req, res, ctx, params) => {
    if (!requireUser(ctx, res)) return;
    const ev = ctx.db.prepare('SELECT * FROM events WHERE id = ?').get(Number.parseInt(params.id, 10));
    if (!ev || !canManageOrg(ctx.user, ev.org_id)) return redirect(res, '/dashboard?err=Not+allowed', ctx.setCookies);
    sendHtml(res, 200, renderLayout({
      title: 'Edit event',
      lang: ctx.lang,
      content: renderEditEventPage({ lang: ctx.lang, event: ev, csrfToken: ctx.csrfToken }),
      user: ctx.user,
      noindex: true,
    }), { 'X-Robots-Tag': 'noindex, nofollow' });
  });

  router.post('/dashboard/events/:id/edit', async (req, res, ctx, params) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard?err=Invalid+security+token', ctx.setCookies);
    const evId = Number.parseInt(params.id, 10);
    const ev = ctx.db.prepare('SELECT * FROM events WHERE id = ?').get(evId);
    if (!ev || !canManageOrg(ctx.user, ev.org_id)) return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);

    const newStart = buildIstIso(fields.date, fields.start_time) || ev.start_at;
    const newEnd = buildIstIso(fields.date, fields.end_time) || ev.end_at;
    const newStatus = ['scheduled', 'changed', 'cancelled'].includes(fields.status) ? fields.status : 'changed';
    const effectiveStatus = newStatus === 'scheduled' && (newStart !== ev.start_at || newEnd !== ev.end_at) ? 'changed' : newStatus;
    const newSeq = Number(ev.sequence_num || 0) + 1;
    const now = new Date().toISOString();

    const defaultReason = newStart !== ev.start_at
      ? `Changed from ${formatIstTime(ev.start_at, 'en')} to ${formatIstTime(newStart, 'en')}`
      : 'Schedule details updated by organiser.';
    const reasonEn = sanitizeText(fields.change_reason_en || defaultReason, 400);
    const reasonTa = sanitizeText(fields.change_reason_ta || '', 400);

    // Preserve previous version as superseded record
    const snapUid = `${ev.uid}-v${ev.sequence_num}-${Date.now()}`;
    const snap = ctx.db.prepare(`
      INSERT INTO events (
        uid, org_id, festival_id, festival_day, title_en, title_ta, category, start_at, end_at, timezone,
        venue_en, venue_ta, notes_en, notes_ta, entry_info_en, status, sequence_num, verification_state,
        source_label, publisher_name, is_fictional, is_superseded, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)
    `).run(
      snapUid, ev.org_id, ev.festival_id, ev.festival_day, ev.title_en, ev.title_ta, ev.category, ev.start_at, ev.end_at, ev.timezone,
      ev.venue_en, ev.venue_ta, ev.notes_en, ev.notes_ta, ev.entry_info_en, ev.status, ev.sequence_num, ev.verification_state,
      ev.source_label, ev.publisher_name, ev.is_fictional, ev.created_at, now
    );

    ctx.db.prepare(`
      UPDATE events SET
        title_en = ?, title_ta = ?, start_at = ?, end_at = ?, venue_en = ?, venue_ta = ?,
        recurrence_exceptions = ?, status = ?, supersedes_id = ?, sequence_num = ?,
        change_reason_en = ?, change_reason_ta = ?, updated_at = ?
      WHERE id = ?
    `).run(
      sanitizeText(fields.title_en || ev.title_en, 160),
      sanitizeText(fields.title_ta || ev.title_ta, 160),
      newStart, newEnd,
      sanitizeText(fields.venue_en || ev.venue_en, 140),
      sanitizeText(fields.venue_ta || ev.venue_ta, 140),
      sanitizeText(fields.recurrence_exceptions || '', 240),
      effectiveStatus, snap.lastInsertRowid, newSeq, reasonEn, reasonTa, now, ev.id
    );

    ctx.db.prepare(`
      INSERT INTO event_history (
        event_id, version_seq, previous_start_at, previous_end_at, previous_venue_en, previous_status,
        new_start_at, new_end_at, new_venue_en, new_status, reason_en, reason_ta, actor_name, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      ev.id, newSeq, ev.start_at, ev.end_at, ev.venue_en, ev.status,
      newStart, newEnd, sanitizeText(fields.venue_en || ev.venue_en, 140), effectiveStatus,
      reasonEn, reasonTa, ctx.user.name, now
    );

    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'event_changed', targetType: 'event', targetId: ev.id,
      summary: `Updated event #${ev.id} (SEQ ${newSeq}): ${reasonEn}`,
    });

    redirect(res, `/dashboard?msg=${encodeURIComponent('Change saved, history logged, and calendar SEQUENCE incremented.')}`, ctx.setCookies);
  });

  // Cancel event (propagates STATUS:CANCELLED in iCalendar!)
  router.post('/dashboard/events/:id/cancel', async (req, res, ctx, params) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard?err=Invalid+security+token', ctx.setCookies);
    const ev = ctx.db.prepare('SELECT * FROM events WHERE id = ?').get(Number.parseInt(params.id, 10));
    if (!ev || !canManageOrg(ctx.user, ev.org_id)) return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);

    const newSeq = Number(ev.sequence_num || 0) + 1;
    const now = new Date().toISOString();
    const reason = sanitizeText(fields.reason_en || 'Cancelled by organiser.', 300);
    ctx.db.prepare("UPDATE events SET status = 'cancelled', sequence_num = ?, change_reason_en = ?, updated_at = ? WHERE id = ?")
      .run(newSeq, reason, now, ev.id);
    ctx.db.prepare(`
      INSERT INTO event_history (event_id, version_seq, previous_start_at, previous_end_at, previous_venue_en, previous_status, new_start_at, new_end_at, new_venue_en, new_status, reason_en, actor_name, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(ev.id, newSeq, ev.start_at, ev.end_at, ev.venue_en, ev.status, ev.start_at, ev.end_at, ev.venue_en, 'cancelled', reason, ctx.user.name, now);

    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'event_cancelled', targetType: 'event', targetId: ev.id, summary: `Cancelled event #${ev.id}: ${reason}`,
    });
    redirect(res, `/dashboard?msg=${encodeURIComponent('Event marked cancelled and propagated to feeds.')}`, ctx.setCookies);
  });

  // Confirm or reject community curator submission
  router.post('/dashboard/events/:id/confirm', async (req, res, ctx, params) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard', ctx.setCookies);
    const ev = ctx.db.prepare('SELECT * FROM events WHERE id = ?').get(Number.parseInt(params.id, 10));
    if (!ev || !canManageOrg(ctx.user, ev.org_id)) return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);
    ctx.db.prepare("UPDATE events SET verification_state = 'verified', sequence_num = sequence_num + 1, updated_at = ? WHERE id = ?")
      .run(new Date().toISOString(), ev.id);
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'curator_submission_confirmed', targetType: 'event', targetId: ev.id, summary: `Confirmed curator event #${ev.id}: ${ev.title_en}`,
    });
    redirect(res, `/dashboard?msg=${encodeURIComponent('Curator submission verified and added to feeds.')}`, ctx.setCookies);
  });

  router.post('/dashboard/events/:id/remove', async (req, res, ctx, params) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard', ctx.setCookies);
    const ev = ctx.db.prepare('SELECT * FROM events WHERE id = ?').get(Number.parseInt(params.id, 10));
    if (!ev || !canManageOrg(ctx.user, ev.org_id)) return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);
    ctx.db.prepare("UPDATE events SET status = 'removed', updated_at = ? WHERE id = ?").run(new Date().toISOString(), ev.id);
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'event_removed', targetType: 'event', targetId: ev.id, summary: `Removed event #${ev.id}`,
    });
    redirect(res, `/dashboard?msg=${encodeURIComponent('Submission removed.')}`, ctx.setCookies);
  });

  // Daily pooja template (adds 3 recurring daily entries)
  router.post('/dashboard/templates/daily-pooja', async (req, res, ctx) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf) || !canManageOrg(ctx.user, ctx.user.org_id)) {
      return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);
    }
    const startDate = fields.start_date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '')) return redirect(res, '/dashboard?err=Valid+start+date+required', ctx.setCookies);
    const org = ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(ctx.user.org_id);
    const slots = [
      ['Morning Kalasanthi Pooja', 'காலை காலசந்தி பூஜை', '06:30', '07:15'],
      ['Noon Uchikalam Pooja', 'உச்சிகால பூஜை', '12:00', '12:30'],
      ['Evening Sayarakshai Pooja', 'மாலை சாயரட்சை பூஜை', '18:30', '19:15'],
    ];
    const now = new Date().toISOString();
    const stmt = ctx.db.prepare(`
      INSERT INTO events (uid, org_id, title_en, title_ta, category, start_at, end_at, timezone, recurrence_rule, recurrence_label_en, status, sequence_num, verification_state, source_label, publisher_name, published_by_user_id, is_fictional, is_superseded, created_at, updated_at)
      VALUES (?,?,?,?,'daily_pooja',?,?,'Asia/Kolkata','FREQ=DAILY','Daily','scheduled',0,'verified',?,?,?,?,0,?,?)
    `);
    for (const [en, ta, st, et] of slots) {
      stmt.run(`tpl-${generateHighEntropyToken(10)}@koyilkalam.local`, org.id, en, ta, buildIstIso(startDate, st), buildIstIso(startDate, et), 'Daily template', ctx.user.name, ctx.user.id, org.is_fictional ? 1 : 0, now, now);
    }
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'daily_template_applied', targetType: 'org', targetId: org.id, summary: `Applied 3-slot daily pooja template starting ${startDate}.`,
    });
    redirect(res, `/dashboard?msg=${encodeURIComponent('Daily pooja template applied (3 recurring entries created).')}`, ctx.setCookies);
  });

  // Bulk festival entry
  router.post('/dashboard/events/bulk', async (req, res, ctx) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf) || !canManageOrg(ctx.user, ctx.user.org_id)) {
      return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);
    }
    const org = ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(ctx.user.org_id);
    const lines = String(fields.bulk_lines || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let created = 0;
    const now = new Date().toISOString();
    const stmt = ctx.db.prepare(`
      INSERT INTO events (uid, org_id, festival_day, title_en, title_ta, category, start_at, end_at, timezone, status, sequence_num, verification_state, source_label, publisher_name, published_by_user_id, is_fictional, is_superseded, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?, 'Asia/Kolkata','scheduled',0,'verified','Bulk festival entry',?,?,?,?,0,?,?)
    `);
    for (const line of lines.slice(0, 30)) {
      const [dayStr, dateStr, st, et, titleEn, titleTa, cat] = line.split('|').map((s) => (s || '').trim());
      const startAt = buildIstIso(dateStr, st);
      const endAt = buildIstIso(dateStr, et);
      if (!titleEn || !startAt || !endAt) continue;
      const safeCat = ['daily_pooja', 'special_pooja', 'festival_day', 'procession', 'annadhanam', 'cultural', 'discourse', 'closure', 'other'].includes(cat) ? cat : 'festival_day';
      stmt.run(`bulk-${generateHighEntropyToken(10)}@koyilkalam.local`, org.id, Number.parseInt(dayStr, 10) || null, sanitizeText(titleEn, 160), sanitizeText(titleTa || titleEn, 160), safeCat, startAt, endAt, ctx.user.name, ctx.user.id, org.is_fictional ? 1 : 0, now, now);
      created += 1;
    }
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'bulk_events_created', targetType: 'org', targetId: org.id, summary: `Created ${created} events via bulk festival entry.`,
    });
    redirect(res, `/dashboard?msg=${encodeURIComponent(`Created ${created} festival events.`)}`, ctx.setCookies);
  });

  // Poster-to-event helper (never auto-publishes; strips image metadata!)
  router.post('/dashboard/poster-parse', async (req, res, ctx) => {
    if (!requireUser(ctx, res)) return;
    const { fields, files } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard?err=Invalid+security+token', ctx.setCookies);

    let uploadedNote = '';
    if (files.poster_image && files.poster_image.buffer?.length > 0) {
      const buf = files.poster_image.buffer;
      if (buf.length > CONFIG.maxUploadBytes) {
        return loadDashboard(res, ctx, { error: 'Poster image exceeds 2 MB limit.' });
      }
      const mime = detectImageMime(buf);
      if (!mime || !CONFIG.allowedImageTypes.includes(mime)) {
        return loadDashboard(res, ctx, { error: 'Only PNG, JPEG, or WebP poster images are allowed.' });
      }
      const cleanBuf = stripImageMetadata(buf, mime);
      uploadedNote = ` (Image validated as ${mime} and metadata stripped: ${buf.length} → ${cleanBuf.length} bytes.)`;
    }

    const parsed = extractDraftFromPosterText(fields.poster_text || '');
    if (uploadedNote) parsed.warnings.push(`Poster upload sanitized${uploadedNote}`);
    loadDashboard(res, ctx, { posterResult: parsed, message: 'Draft extracted below — review and confirm in the Add Event form before publishing.' });
  });

  // Enable optional TOTP MFA
  router.post('/dashboard/mfa/enable', async (req, res, ctx) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/dashboard', ctx.setCookies);
    const secret = generateTotpSecret();
    ctx.db.prepare('UPDATE users SET mfa_enabled = 1, mfa_secret = ? WHERE id = ?').run(secret, ctx.user.id);
    ctx.user.mfa_enabled = 1;
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'mfa_enabled', targetType: 'user', targetId: ctx.user.id, summary: 'Enabled optional TOTP MFA.',
    });
    loadDashboard(res, ctx, { mfaSetupSecret: secret, message: 'TOTP MFA enabled. Save the secret key below in your authenticator app.' });
  });

  // One-click removal on organiser request
  router.post('/dashboard/org/remove', async (req, res, ctx) => {
    if (!requireUser(ctx, res)) return;
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf) || !canManageOrg(ctx.user, ctx.user.org_id)) {
      return redirect(res, '/dashboard?err=Permission+denied', ctx.setCookies);
    }
    const now = new Date().toISOString();
    ctx.db.prepare("UPDATE organisations SET verification_status = 'removed', permission_status = 'removed', updated_at = ? WHERE id = ?")
      .run(now, ctx.user.org_id);
    ctx.db.prepare("UPDATE events SET status = 'removed', updated_at = ? WHERE org_id = ?").run(now, ctx.user.org_id);
    recordAudit(ctx.db, {
      actorUserId: ctx.user.id, actorName: ctx.user.name, actorRole: ctx.user.role,
      action: 'org_removed_on_request', targetType: 'org', targetId: ctx.user.org_id, summary: 'Organisation withdrew consent and removed all schedules (one-click removal).',
    });
    redirect(res, '/', ctx.setCookies);
  });
}
