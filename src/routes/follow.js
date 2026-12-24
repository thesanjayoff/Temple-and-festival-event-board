import { CONFIG } from '../config.js';
import { sendHtml, redirect, parseBody } from '../lib/http.js';
import { ensureSubscriber } from '../lib/context.js';
import { generateHighEntropyToken, sha256Hex, verifyCsrf } from '../lib/security.js';
import { sanitizeText } from '../lib/sanitize.js';
import { todayIstDate, addDays, expandEventOccurrences } from '../lib/recurrence.js';
import { buildDigestText } from '../lib/reminders.js';
import { renderLayout } from '../views/layout.js';
import { renderFollowingPage } from '../views/pages.js';

export function registerFollowRoutes(router) {
  router.get('/following', (req, res, ctx, params, url) => {
    const { subscriber, plaintextToken } = ensureSubscriber(ctx.db, ctx.subscriberHash);
    const orgRows = ctx.db.prepare(`
      SELECT o.* FROM follows f JOIN organisations o ON o.id = f.target_id
      WHERE f.subscriber_hash = ? AND f.target_type = 'org' AND o.verification_status != 'removed'
      ORDER BY o.name_en ASC
    `).all(ctx.subscriberHash);
    const festRows = ctx.db.prepare(`
      SELECT fe.* FROM follows f JOIN festivals fe ON fe.id = f.target_id
      WHERE f.subscriber_hash = ? AND f.target_type = 'festival' AND fe.status = 'active'
      ORDER BY fe.start_date ASC
    `).all(ctx.subscriberHash);

    const orgSet = new Set(orgRows.map((o) => o.id));
    const festSet = new Set(festRows.map((f) => f.id));
    const today = todayIstDate();
    const unverFilter = subscriber.include_unverified ? "e.verification_state IN ('verified','unverified')" : "e.verification_state = 'verified'";
    const allEvents = ctx.db.prepare(`
      SELECT e.*, o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta, o.area_en AS org_area_en, o.area_ta AS org_area_ta
      FROM events e JOIN organisations o ON o.id = e.org_id
      WHERE e.is_superseded = 0 AND e.status != 'removed' AND o.verification_status != 'removed' AND ${unverFilter}
    `).all();
    const matching = allEvents.filter((e) => orgSet.has(e.org_id) || (e.festival_id && festSet.has(e.festival_id)));
    const expanded = matching.flatMap((ev) => expandEventOccurrences(ev, today, addDays(today, 6), 5))
      .sort((a, b) => new Date(a.occurrence_start_at).getTime() - new Date(b.occurrence_start_at).getTime());

    const digestPreview = subscriber.digest_frequency !== 'none'
      ? buildDigestText({
          events: expanded.slice(0, 10),
          frequency: subscriber.digest_frequency,
          baseUrl: CONFIG.baseUrl,
          unsubscribeUrl: `${CONFIG.baseUrl}/following/unsubscribe?id=${encodeURIComponent(subscriber.feed_token_hint)}`,
          lang: ctx.lang,
        })
      : '';

    const message = url.searchParams.get('msg') || '';
    const displayToken = url.searchParams.get('new_token') || plaintextToken;

    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    headers['X-Robots-Tag'] = 'noindex, nofollow';

    sendHtml(res, 200, renderLayout({
      title: 'Following',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: '',
      content: renderFollowingPage({
        lang: ctx.lang,
        subscriber,
        feedToken: displayToken,
        followedOrgs: orgRows,
        followedFestivals: festRows,
        events: expanded,
        digestPreview,
        csrfToken: ctx.csrfToken,
        baseUrl: CONFIG.baseUrl,
        message,
      }),
      user: ctx.user,
      noindex: true,
    }), headers);
  });

  router.post('/following/toggle', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) {
      return redirect(res, '/', ctx.setCookies);
    }
    ensureSubscriber(ctx.db, ctx.subscriberHash);
    const targetType = fields.target_type === 'festival' ? 'festival' : 'org';
    const targetId = Number.parseInt(fields.target_id, 10);
    const returnTo = typeof fields.return_to === 'string' && fields.return_to.startsWith('/') ? fields.return_to : '/following';
    if (Number.isInteger(targetId) && targetId > 0) {
      const existing = ctx.db.prepare('SELECT id FROM follows WHERE subscriber_hash = ? AND target_type = ? AND target_id = ?')
        .get(ctx.subscriberHash, targetType, targetId);
      if (existing) {
        ctx.db.prepare('DELETE FROM follows WHERE id = ?').run(existing.id);
      } else {
        ctx.db.prepare('INSERT INTO follows (subscriber_hash, target_type, target_id, created_at) VALUES (?, ?, ?, ?)')
          .run(ctx.subscriberHash, targetType, targetId, new Date().toISOString());
      }
    }
    redirect(res, returnTo, ctx.setCookies);
  });

  router.post('/following/feed/regenerate', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/following', ctx.setCookies);
    ensureSubscriber(ctx.db, ctx.subscriberHash);
    const newToken = generateHighEntropyToken(32);
    ctx.db.prepare(`
      UPDATE subscribers SET feed_token_hash = ?, feed_token_hint = ?, feed_revoked = 0, updated_at = ?
      WHERE subscriber_hash = ?
    `).run(sha256Hex(newToken), newToken.slice(0, 6), new Date().toISOString(), ctx.subscriberHash);
    redirect(res, `/following?msg=${encodeURIComponent('New secret calendar link generated. Old link no longer works.')}&new_token=${encodeURIComponent(newToken)}`, ctx.setCookies);
  });

  router.post('/following/feed/revoke', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/following', ctx.setCookies);
    ensureSubscriber(ctx.db, ctx.subscriberHash);
    ctx.db.prepare('UPDATE subscribers SET feed_revoked = 1, updated_at = ? WHERE subscriber_hash = ?')
      .run(new Date().toISOString(), ctx.subscriberHash);
    redirect(res, `/following?msg=${encodeURIComponent('Personal calendar feed revoked immediately.')}`, ctx.setCookies);
  });

  router.post('/following/preferences', async (req, res, ctx) => {
    const { fields } = await parseBody(req);
    if (!verifyCsrf(ctx.csrfToken, fields.csrf)) return redirect(res, '/following', ctx.setCookies);
    ensureSubscriber(ctx.db, ctx.subscriberHash);
    const includeUnver = fields.include_unverified === '1' ? 1 : 0;
    const reminders = fields.reminders_enabled === '1' ? 1 : 0;
    const quietStart = /^\d{2}:\d{2}$/.test(fields.quiet_start || '') ? fields.quiet_start : '22:00';
    const quietEnd = /^\d{2}:\d{2}$/.test(fields.quiet_end || '') ? fields.quiet_end : '06:00';
    const freq = ['none', 'daily', 'weekly'].includes(fields.digest_frequency) ? fields.digest_frequency : 'none';
    const contact = sanitizeText(fields.digest_contact || '', 120);
    ctx.db.prepare(`
      UPDATE subscribers SET include_unverified = ?, reminders_enabled = ?, quiet_start = ?, quiet_end = ?,
        digest_frequency = ?, digest_contact = ?, updated_at = ?
      WHERE subscriber_hash = ?
    `).run(includeUnver, reminders, quietStart, quietEnd, freq, contact, new Date().toISOString(), ctx.subscriberHash);
    redirect(res, `/following?msg=${encodeURIComponent('Preferences saved.')}`, ctx.setCookies);
  });

  router.get('/following/unsubscribe', (req, res, ctx, params, url) => {
    const hint = url.searchParams.get('id') || '';
    if (hint) {
      ctx.db.prepare("UPDATE subscribers SET digest_frequency = 'none', digest_contact = '', updated_at = ? WHERE feed_token_hint = ?")
        .run(new Date().toISOString(), hint);
    }
    sendHtml(res, 200, renderLayout({
      title: 'Unsubscribed',
      lang: ctx.lang,
      content: '<div class="card"><h1>Unsubscribed</h1><p>Opt-in digests have been turned off.</p><a class="btn btn-secondary" href="/">Back to schedule</a></div>',
      noindex: true,
    }));
  });
}
