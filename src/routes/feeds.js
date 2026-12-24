import { APP_NAME, CONFIG } from '../config.js';
import { sendHtml, sendJson, sendText } from '../lib/http.js';
import { sha256Hex } from '../lib/security.js';
import { escapeHtml } from '../lib/sanitize.js';
import { generateIcalendar, validateIcalendar } from '../lib/ical.js';
import { generateShareCardSvg } from '../lib/shareCard.js';
import { generateNoticeBoardPdf } from '../lib/pdfNotice.js';
import { todayIstDate, addDays, expandEventOccurrences, formatIstDate, formatIstTime, toSchemaOrgEvent } from '../lib/recurrence.js';
import { renderLayout } from '../views/layout.js';
import { renderPrintableNoticePage } from '../views/pages.js';
import { renderValidatorPage } from '../views/adminPages.js';

export function registerFeedRoutes(router) {
  // Organisation iCalendar feed
  router.get('/feeds/org/:slug.ics', (req, res, ctx, params, url) => {
    const org = ctx.db.prepare("SELECT * FROM organisations WHERE slug = ? AND verification_status != 'removed'").get(params.slug);
    if (!org) return sendText(res, 404, 'Organisation feed not found');
    const includeUnverified = url.searchParams.get('include_unverified') === '1';
    const events = ctx.db.prepare(`
      SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta
      FROM events e JOIN organisations o ON o.id = e.org_id
      WHERE e.org_id = ? AND e.is_superseded = 0 AND e.status != 'removed'
        AND ${includeUnverified ? "e.verification_state IN ('verified','unverified')" : "e.verification_state = 'verified'"}
      ORDER BY e.start_at ASC
    `).all(org.id);

    const ics = generateIcalendar({
      calName: `${org.name_en} (${APP_NAME})`,
      calDesc: `Verified schedule feed for ${org.name_en}.`,
      events,
      baseUrl: CONFIG.baseUrl,
      lang: ctx.lang,
    });
    sendText(res, 200, ics, 'text/calendar; charset=utf-8', {
      'Content-Disposition': `inline; filename="${org.slug}.ics"`,
      'Cache-Control': 'public, max-age=300',
    });
  });

  // Festival iCalendar feed
  router.get('/feeds/festival/:slug.ics', (req, res, ctx, params) => {
    const fest = ctx.db.prepare("SELECT * FROM festivals WHERE slug = ? AND status = 'active'").get(params.slug);
    if (!fest) return sendText(res, 404, 'Festival feed not found');
    const events = ctx.db.prepare(`
      SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta
      FROM events e JOIN organisations o ON o.id = e.org_id
      WHERE e.festival_id = ? AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'
      ORDER BY COALESCE(e.festival_day, 999) ASC, e.start_at ASC
    `).all(fest.id);
    const ics = generateIcalendar({
      calName: `${fest.title_en} (${APP_NAME})`,
      calDesc: `Day-by-day festival feed for ${fest.title_en}.`,
      events,
      baseUrl: CONFIG.baseUrl,
      lang: ctx.lang,
    });
    sendText(res, 200, ics, 'text/calendar; charset=utf-8', {
      'Content-Disposition': `inline; filename="${fest.slug}.ics"`,
      'Cache-Control': 'public, max-age=300',
    });
  });

  // Area iCalendar feed
  router.get('/feeds/area/:area.ics', (req, res, ctx, params) => {
    const area = params.area;
    const events = ctx.db.prepare(`
      SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta
      FROM events e JOIN organisations o ON o.id = e.org_id
      WHERE lower(o.area_en) = lower(?) AND o.verification_status != 'removed'
        AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'
      ORDER BY e.start_at ASC
    `).all(area);
    const ics = generateIcalendar({
      calName: `${area} — ${APP_NAME}`,
      calDesc: `Verified area schedule feed for ${area}.`,
      events,
      baseUrl: CONFIG.baseUrl,
      lang: ctx.lang,
    });
    sendText(res, 200, ics, 'text/calendar; charset=utf-8', {
      'Cache-Control': 'public, max-age=300',
    });
  });

  // Personal secret feed (high-entropy token, no indexing, revocable!)
  router.get('/feeds/personal/:token.ics', (req, res, ctx, params) => {
    const tokenHash = sha256Hex(params.token);
    const sub = ctx.db.prepare('SELECT * FROM subscribers WHERE feed_token_hash = ?').get(tokenHash);
    if (!sub || sub.feed_revoked) {
      return sendText(res, 404, 'Personal calendar feed not found or revoked.', 'text/plain; charset=utf-8', {
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      });
    }
    const orgIds = ctx.db.prepare("SELECT target_id FROM follows WHERE subscriber_hash = ? AND target_type = 'org'").all(sub.subscriber_hash).map((r) => r.target_id);
    const festIds = ctx.db.prepare("SELECT target_id FROM follows WHERE subscriber_hash = ? AND target_type = 'festival'").all(sub.subscriber_hash).map((r) => r.target_id);

    let events = [];
    if (orgIds.length > 0 || festIds.length > 0) {
      const unverCond = sub.include_unverified ? "e.verification_state IN ('verified','unverified')" : "e.verification_state = 'verified'";
      const all = ctx.db.prepare(`
        SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta
        FROM events e JOIN organisations o ON o.id = e.org_id
        WHERE e.is_superseded = 0 AND e.status != 'removed' AND o.verification_status != 'removed' AND ${unverCond}
        ORDER BY e.start_at ASC
      `).all();
      const orgSet = new Set(orgIds);
      const festSet = new Set(festIds);
      events = all.filter((e) => orgSet.has(e.org_id) || (e.festival_id && festSet.has(e.festival_id)));
    }

    const ics = generateIcalendar({
      calName: `${APP_NAME} — My Followed Schedule`,
      calDesc: 'Private personal feed generated from your followed temples and festivals.',
      events,
      baseUrl: CONFIG.baseUrl,
      lang: ctx.lang,
      includeAlarm: Boolean(sub.reminders_enabled),
      alarmMinutesBefore: 30,
    });
    sendText(res, 200, ics, 'text/calendar; charset=utf-8', {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    });
  });

  // Live RFC 5545 Feed Validator page
  router.get('/feeds/validator', (req, res, ctx, params, url) => {
    const reports = [];
    const orgs = ctx.db.prepare("SELECT * FROM organisations WHERE verification_status != 'removed' ORDER BY name_en ASC").all();
    for (const org of orgs) {
      const events = ctx.db.prepare(`
        SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta
        FROM events e JOIN organisations o ON o.id = e.org_id
        WHERE e.org_id = ? AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'
      `).all(org.id);
      const ics = generateIcalendar({ calName: org.name_en, events, baseUrl: CONFIG.baseUrl });
      reports.push({ name: org.name_en, url: `/feeds/org/${org.slug}.ics`, ...validateIcalendar(ics) });
    }
    const fests = ctx.db.prepare("SELECT * FROM festivals WHERE status = 'active'").all();
    for (const f of fests) {
      const events = ctx.db.prepare(`
        SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta
        FROM events e JOIN organisations o ON o.id = e.org_id
        WHERE e.festival_id = ? AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'
      `).all(f.id);
      const ics = generateIcalendar({ calName: f.title_en, events, baseUrl: CONFIG.baseUrl });
      reports.push({ name: `Festival: ${f.title_en}`, url: `/feeds/festival/${f.slug}.ics`, ...validateIcalendar(ics) });
    }
    sendHtml(res, 200, renderLayout({
      title: 'Feed Validator',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderValidatorPage({ lang: ctx.lang, reports }),
      user: ctx.user,
    }));
  });

  // WhatsApp-friendly Share Card SVG
  router.get('/share/event/:id.svg', (req, res, ctx, params, url) => {
    const id = Number.parseInt(params.id, 10);
    const event = ctx.db.prepare("SELECT * FROM events WHERE id = ? AND status != 'removed'").get(id);
    if (!event) return sendText(res, 404, 'Event not found');
    const org = ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(event.org_id);
    const cardTs = url.searchParams.get('card_ts') || null;
    const svg = generateShareCardSvg(event, org, CONFIG.baseUrl, ctx.lang, cardTs);
    sendText(res, 200, svg, 'image/svg+xml; charset=utf-8', {
      'Cache-Control': 'no-cache',
    });
  });

  // Printable bilingual HTML notice board (flawless Tamil shaping via browser @media print)
  router.get('/orgs/:slug/notice', (req, res, ctx, params, url) => {
    const org = ctx.db.prepare("SELECT * FROM organisations WHERE slug = ? AND verification_status != 'removed'").get(params.slug);
    if (!org) return sendText(res, 404, 'Organisation not found');
    const weekStart = todayIstDate();
    const weekEnd = addDays(weekStart, 6);
    const raw = ctx.db.prepare(`
      SELECT * FROM events WHERE org_id = ? AND is_superseded = 0 AND status != 'removed' AND verification_state = 'verified'
      ORDER BY start_at ASC
    `).all(org.id);
    const events = raw.flatMap((ev) => expandEventOccurrences(ev, weekStart, weekEnd, 14))
      .sort((a, b) => new Date(a.occurrence_start_at).getTime() - new Date(b.occurrence_start_at).getTime());

    sendHtml(res, 200, renderLayout({
      title: `Notice board — ${org.name_en}`,
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderPrintableNoticePage({ lang: ctx.lang, org, events, weekStart, weekEnd }),
      user: ctx.user,
    }));
  });

  // Printable binary PDF notice board
  router.get('/orgs/:slug/notice.pdf', (req, res, ctx, params) => {
    const org = ctx.db.prepare("SELECT * FROM organisations WHERE slug = ? AND verification_status != 'removed'").get(params.slug);
    if (!org) return sendText(res, 404, 'Organisation not found');
    const weekStart = todayIstDate();
    const weekEnd = addDays(weekStart, 6);
    const raw = ctx.db.prepare(`
      SELECT * FROM events WHERE org_id = ? AND is_superseded = 0 AND status != 'removed' AND verification_state = 'verified'
      ORDER BY start_at ASC
    `).all(org.id);
    const events = raw.flatMap((ev) => expandEventOccurrences(ev, weekStart, weekEnd, 14))
      .sort((a, b) => new Date(a.occurrence_start_at).getTime() - new Date(b.occurrence_start_at).getTime());

    const pdf = generateNoticeBoardPdf({ org, events, baseUrl: CONFIG.baseUrl, weekStart, weekEnd });
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${org.slug}-notice.pdf"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Length': pdf.length,
    });
    res.end(pdf);
  });

  // Embeddable website widget (for a temple's own website)
  router.get('/embed/:slug', (req, res, ctx, params) => {
    const org = ctx.db.prepare("SELECT * FROM organisations WHERE slug = ? AND verification_status != 'removed'").get(params.slug);
    if (!org) return sendText(res, 404, 'Widget not found');
    const today = todayIstDate();
    const raw = ctx.db.prepare(`
      SELECT * FROM events WHERE org_id = ? AND is_superseded = 0 AND status != 'removed' AND verification_state = 'verified'
      ORDER BY start_at ASC
    `).all(org.id);
    const events = raw.flatMap((ev) => expandEventOccurrences(ev, today, addDays(today, 6), 8))
      .sort((a, b) => new Date(a.occurrence_start_at).getTime() - new Date(b.occurrence_start_at).getTime())
      .slice(0, 8);

    const html = `<!DOCTYPE html><html lang="${ctx.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(org.name_en)}</title>
<style>body{margin:0;padding:12px;font-family:system-ui,'Nirmala UI',sans-serif;background:#faf7f2;color:#1f1b18;font-size:14px}h2{margin:0 0 8px;font-size:16px;color:#6b1d1d}.item{background:#fff;border:1px solid #dfd6c7;border-left:3px solid #6b1d1d;border-radius:6px;padding:8px 10px;margin-bottom:8px}.meta{font-size:12px;color:#594f45}.cancel{color:#7f1d1d;font-weight:700}a{color:#6b1d1d}</style></head><body>
<h2>${escapeHtml(ctx.lang === 'ta' ? org.name_ta : org.name_en)}</h2>
${events.map((ev) => `<div class="item"><div class="meta">${escapeHtml(formatIstDate(ev.occurrence_start_at, ctx.lang))} · ${escapeHtml(formatIstTime(ev.occurrence_start_at, ctx.lang))} IST ${ev.status === 'cancelled' ? '<span class="cancel">[CANCELLED]</span>' : ''}</div><strong><a href="${CONFIG.baseUrl}/events/${ev.id}" target="_blank" rel="noopener noreferrer">${escapeHtml(ctx.lang === 'ta' ? ev.title_ta : ev.title_en)}</a></strong></div>`).join('')}
<p class="meta">Powered by <a href="${CONFIG.baseUrl}/orgs/${escapeHtml(org.slug)}" target="_blank" rel="noopener noreferrer">${escapeHtml(APP_NAME)}</a> · Do not pay via forwarded links.</p>
</body></html>`;
    // Allow embedding on temple's own website (override X-Frame-Options)
    sendHtml(res, 200, html, {
      'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors *",
      'X-Frame-Options': 'ALLOWALL',
    });
  });

  // Open JSON API v1 (no trackers, CORS open for civic reuse)
  router.get('/api/v1/organisations.json', (req, res, ctx) => {
    const orgs = ctx.db.prepare(`
      SELECT id, slug, name_en, name_ta, type, deity_or_tradition_en, deity_or_tradition_ta,
             area_en, area_ta, address_en, address_ta, lat, lng,
             verification_status, verification_method, permission_status, permission_date, is_fictional, updated_at
      FROM organisations WHERE verification_status != 'removed' ORDER BY name_en ASC
    `).all();
    sendJson(res, 200, { app: APP_NAME, generated_at: new Date().toISOString(), organisations: orgs }, {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    });
  });

  router.get('/api/v1/festivals.json', (req, res, ctx) => {
    const festivals = ctx.db.prepare("SELECT * FROM festivals WHERE status = 'active' ORDER BY start_date ASC").all();
    sendJson(res, 200, { app: APP_NAME, generated_at: new Date().toISOString(), festivals }, {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    });
  });

  router.get('/api/v1/events.json', (req, res, ctx, params, url) => {
    const orgSlug = url.searchParams.get('org');
    let rows;
    if (orgSlug) {
      rows = ctx.db.prepare(`
        SELECT e.*, o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta, o.address_en, o.lat, o.lng
        FROM events e JOIN organisations o ON o.id = e.org_id
        WHERE o.slug = ? AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'
        ORDER BY e.start_at ASC
      `).all(orgSlug);
    } else {
      rows = ctx.db.prepare(`
        SELECT e.*, o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta, o.address_en, o.lat, o.lng
        FROM events e JOIN organisations o ON o.id = e.org_id
        WHERE e.is_superseded = 0 AND e.status != 'removed' AND o.verification_status != 'removed' AND e.verification_state = 'verified'
        ORDER BY e.start_at ASC
      `).all();
    }
    const items = rows.map((e) => ({
      id: e.id,
      uid: e.uid,
      org_slug: e.org_slug,
      title_en: e.title_en,
      title_ta: e.title_ta,
      category: e.category,
      start_at: e.start_at,
      end_at: e.end_at,
      timezone: e.timezone,
      status: e.status,
      sequence_num: e.sequence_num,
      verification_state: e.verification_state,
      change_reason_en: e.change_reason_en,
      change_reason_ta: e.change_reason_ta,
      is_fictional: Boolean(e.is_fictional),
      updated_at: e.updated_at,
      schema_org: toSchemaOrgEvent(e, { name_en: e.org_name_en, slug: e.org_slug, address_en: e.address_en, lat: e.lat, lng: e.lng }, CONFIG.baseUrl),
    }));
    sendJson(res, 200, { app: APP_NAME, timezone: 'Asia/Kolkata', generated_at: new Date().toISOString(), events: items }, {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=300',
    });
  });
}
