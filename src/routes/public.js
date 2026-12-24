import { CONFIG } from '../config.js';
import { sendHtml, sendText } from '../lib/http.js';
import { todayIstDate, addDays, expandEventOccurrences, distanceKm, toSchemaOrgEvent } from '../lib/recurrence.js';
import { matchesTamilSearch } from '../lib/tamilSearch.js';
import { computePanchangamReference } from '../lib/panchangam.js';
import { getOutdoorWeatherNote } from '../lib/weather.js';
import { generateIcalendar, validateIcalendar } from '../lib/ical.js';
import { renderLayout } from '../views/layout.js';
import {
  renderDiscoveryPage,
  renderOrgsPage,
  renderOrgDetailPage,
  renderFestivalsPage,
  renderFestivalDetailPage,
  renderEventDetailPage,
  renderMapPage,
  renderNearbyPage,
  renderPrivacyPage,
  renderGuidelinesPage,
} from '../views/pages.js';
import { renderEvaluationPage } from '../views/adminPages.js';

function getVisibleEventsRaw(db, includeUnverified = false) {
  const unverFilter = includeUnverified ? "e.verification_state IN ('verified','unverified')" : "e.verification_state = 'verified'";
  return db.prepare(`
    SELECT e.*,
           o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta,
           o.area_en AS org_area_en, o.area_ta AS org_area_ta,
           o.lat AS org_lat, o.lng AS org_lng, o.permission_status AS org_permission_status
    FROM events e
    JOIN organisations o ON o.id = e.org_id
    WHERE e.is_superseded = 0
      AND e.status != 'removed'
      AND o.verification_status != 'removed'
      AND o.permission_status != 'removed'
      AND ${unverFilter}
    ORDER BY e.start_at ASC
  `).all();
}

function getAreas(db) {
  return db.prepare(`
    SELECT DISTINCT area_en, area_ta FROM organisations
    WHERE verification_status != 'removed'
    ORDER BY area_en ASC
  `).all();
}

export function registerPublicRoutes(router) {
  // Discovery: Today & Week
  async function handleDiscovery(req, res, ctx, url, mode) {
    const today = todayIstDate();
    const rangeEnd = mode === 'week' ? addDays(today, 6) : today;
    const q = (url.searchParams.get('q') || '').trim();
    const area = (url.searchParams.get('area') || '').trim();
    const category = (url.searchParams.get('category') || '').trim();
    const includeUnverified = url.searchParams.get('unverified') === '1';

    const rawEvents = getVisibleEventsRaw(ctx.db, includeUnverified);
    let expanded = [];
    const searchEnd = q ? addDays(today, 30) : rangeEnd;
    for (const ev of rawEvents) {
      if (area && ev.org_area_en !== area) continue;
      if (category && ev.category !== category) continue;
      if (q && !matchesTamilSearch(q, [ev.title_en, ev.title_ta, ev.org_name_en, ev.org_name_ta, ev.org_area_en, ev.org_area_ta, ev.venue_en, ev.venue_ta, ev.notes_en, ev.notes_ta, ev.category])) {
        continue;
      }
      const occs = expandEventOccurrences(ev, today, searchEnd, mode === 'week' || q ? 14 : 2);
      expanded.push(...occs);
    }
    // Chronological sort strictly (NO popularity ranking!)
    expanded.sort((a, b) => new Date(a.occurrence_start_at).getTime() - new Date(b.occurrence_start_at).getTime());

    const panchangam = computePanchangamReference(today);
    const body = renderDiscoveryPage({
      lang: ctx.lang,
      mode,
      events: expanded,
      areas: getAreas(ctx.db),
      panchangam,
      filters: { q, area, category, includeUnverified },
    });

    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    if (includeUnverified) headers['X-Robots-Tag'] = 'noindex, nofollow';

    sendHtml(res, 200, renderLayout({
      title: mode === 'week' ? 'This week' : 'Today',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: body,
      user: ctx.user,
      noindex: includeUnverified,
    }), headers);
  }

  router.get('/', (req, res, ctx, params, url) => handleDiscovery(req, res, ctx, url, 'today'));
  router.get('/today', (req, res, ctx, params, url) => handleDiscovery(req, res, ctx, url, 'today'));
  router.get('/week', (req, res, ctx, params, url) => handleDiscovery(req, res, ctx, url, 'week'));

  // Organisations directory
  router.get('/orgs', (req, res, ctx, params, url) => {
    const orgs = ctx.db.prepare(`
      SELECT * FROM organisations WHERE verification_status != 'removed' ORDER BY name_en ASC
    `).all();
    const followed = new Set(
      ctx.db.prepare("SELECT target_id FROM follows WHERE subscriber_hash = ? AND target_type = 'org'")
        .all(ctx.subscriberHash)
        .map((r) => r.target_id)
    );
    const body = renderOrgsPage({ lang: ctx.lang, orgs, followedOrgIds: followed, csrfToken: ctx.csrfToken });
    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    sendHtml(res, 200, renderLayout({
      title: 'Temples & organisers',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: body,
      user: ctx.user,
    }), headers);
  });

  // Organisation detail page
  router.get('/orgs/:slug', (req, res, ctx, params, url) => {
    const org = ctx.db.prepare("SELECT * FROM organisations WHERE slug = ? AND verification_status != 'removed'").get(params.slug);
    if (!org) {
      return sendHtml(res, 404, renderLayout({ title: 'Not found', lang: ctx.lang, content: '<h1>Organisation not found</h1><p>This listing may have been removed on request.</p>', noindex: true }));
    }
    const today = todayIstDate();
    const rawEvents = ctx.db.prepare(`
      SELECT e.*, o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta, o.area_en AS org_area_en, o.area_ta AS org_area_ta
      FROM events e JOIN organisations o ON o.id = e.org_id
      WHERE e.org_id = ? AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'
      ORDER BY e.start_at ASC
    `).all(org.id);
    const expanded = rawEvents.flatMap((ev) => expandEventOccurrences(ev, today, addDays(today, 9), 7));
    expanded.sort((a, b) => new Date(a.occurrence_start_at).getTime() - new Date(b.occurrence_start_at).getTime());

    const festivals = ctx.db.prepare("SELECT * FROM festivals WHERE org_id = ? AND status = 'active' ORDER BY start_date ASC").all(org.id);
    const isFollowed = Boolean(ctx.db.prepare("SELECT 1 FROM follows WHERE subscriber_hash = ? AND target_type = 'org' AND target_id = ?").get(ctx.subscriberHash, org.id));

    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    sendHtml(res, 200, renderLayout({
      title: org.name_en,
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderOrgDetailPage({ lang: ctx.lang, org, events: expanded, festivals, isFollowed, csrfToken: ctx.csrfToken, baseUrl: CONFIG.baseUrl }),
      user: ctx.user,
    }), headers);
  });

  // Festivals calendar
  router.get('/festivals', (req, res, ctx, params, url) => {
    const festivals = ctx.db.prepare("SELECT * FROM festivals WHERE status = 'active' ORDER BY start_date ASC").all();
    const followed = new Set(
      ctx.db.prepare("SELECT target_id FROM follows WHERE subscriber_hash = ? AND target_type = 'festival'")
        .all(ctx.subscriberHash)
        .map((r) => r.target_id)
    );
    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    sendHtml(res, 200, renderLayout({
      title: 'Festivals',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderFestivalsPage({ lang: ctx.lang, festivals, followedFestivalIds: followed, csrfToken: ctx.csrfToken }),
      user: ctx.user,
    }), headers);
  });

  // Festival detail (10-day schedule, route SVG, diversion notice)
  router.get('/festivals/:slug', (req, res, ctx, params, url) => {
    const festival = ctx.db.prepare("SELECT * FROM festivals WHERE slug = ? AND status = 'active'").get(params.slug);
    if (!festival) {
      return sendHtml(res, 404, renderLayout({ title: 'Not found', lang: ctx.lang, content: '<h1>Festival not found</h1>', noindex: true }));
    }
    const org = ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(festival.org_id);
    const events = ctx.db.prepare(`
      SELECT e.*, o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta, o.area_en AS org_area_en, o.area_ta AS org_area_ta
      FROM events e JOIN organisations o ON o.id = e.org_id
      WHERE e.festival_id = ? AND e.is_superseded = 0 AND e.status != 'removed'
      ORDER BY COALESCE(e.festival_day, 999) ASC, e.start_at ASC
    `).all(festival.id);
    const isFollowed = Boolean(ctx.db.prepare("SELECT 1 FROM follows WHERE subscriber_hash = ? AND target_type = 'festival' AND target_id = ?").get(ctx.subscriberHash, festival.id));
    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    sendHtml(res, 200, renderLayout({
      title: festival.title_en,
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderFestivalDetailPage({ lang: ctx.lang, festival, org, events, isFollowed, csrfToken: ctx.csrfToken }),
      user: ctx.user,
    }), headers);
  });

  // Event detail (with change history, supersession, staleness detection, weather, panchangam, share card)
  router.get('/events/:id', async (req, res, ctx, params, url) => {
    const id = Number.parseInt(params.id, 10);
    const event = Number.isInteger(id)
      ? ctx.db.prepare(`
          SELECT e.*, o.slug AS org_slug, o.name_en AS org_name_en, o.name_ta AS org_name_ta,
                 o.area_en AS org_area_en, o.area_ta AS org_area_ta, o.lat AS org_lat, o.lng AS org_lng
          FROM events e JOIN organisations o ON o.id = e.org_id
          WHERE e.id = ? AND e.status != 'removed' AND o.verification_status != 'removed'
        `).get(id)
      : null;
    if (!event) {
      return sendHtml(res, 404, renderLayout({ title: 'Not found', lang: ctx.lang, content: '<h1>Event not found</h1>', noindex: true }));
    }
    const org = ctx.db.prepare('SELECT * FROM organisations WHERE id = ?').get(event.org_id);
    const history = ctx.db.prepare('SELECT * FROM event_history WHERE event_id = ? ORDER BY version_seq DESC').all(event.id);
    const supersededEvent = event.supersedes_id
      ? ctx.db.prepare('SELECT id, title_en, start_at FROM events WHERE id = ?').get(event.supersedes_id)
      : null;

    const cardTs = url.searchParams.get('card_ts');
    if (cardTs) {
      const wasStale = cardTs !== event.updated_at || event.status === 'cancelled' || event.status === 'changed' ? 1 : 0;
      ctx.db.prepare('INSERT INTO share_card_views (event_id, snapshot_updated_at, viewed_at, was_stale) VALUES (?, ?, ?, ?)')
        .run(event.id, cardTs, new Date().toISOString(), wasStale);
    }

    const eventDate = String(event.start_at).slice(0, 10);
    const panchangam = computePanchangamReference(eventDate);
    const weatherNote = event.is_outdoor
      ? await getOutdoorWeatherNote(ctx.db, org.lat, org.lng, eventDate)
      : null;

    const isUnverified = event.verification_state !== 'verified';
    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    if (isUnverified) headers['X-Robots-Tag'] = 'noindex, nofollow';

    sendHtml(res, 200, renderLayout({
      title: event.title_en,
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderEventDetailPage({
        lang: ctx.lang,
        event,
        org,
        history,
        supersededEvent,
        weatherNote,
        panchangam,
        baseUrl: CONFIG.baseUrl,
        snapshotUpdatedAt: cardTs,
      }),
      user: ctx.user,
      noindex: isUnverified,
      jsonLd: isUnverified ? null : toSchemaOrgEvent(event, org, CONFIG.baseUrl),
    }), headers);
  });

  // Offline privacy-safe Map view
  router.get('/map', (req, res, ctx, params, url) => {
    const orgs = ctx.db.prepare("SELECT * FROM organisations WHERE verification_status != 'removed' ORDER BY name_en ASC").all();
    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    sendHtml(res, 200, renderLayout({
      title: 'Map',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderMapPage({ lang: ctx.lang, orgs }),
      user: ctx.user,
    }), headers);
  });

  // Nearby events (ordered strictly by distance, no popularity ranking)
  router.get('/nearby', (req, res, ctx, params, url) => {
    const lat = Number.parseFloat(url.searchParams.get('lat') || '13.0339');
    const lng = Number.parseFloat(url.searchParams.get('lng') || '80.2696');
    const safeLat = Number.isFinite(lat) ? lat : 13.0339;
    const safeLng = Number.isFinite(lng) ? lng : 80.2696;
    const today = todayIstDate();
    const raw = getVisibleEventsRaw(ctx.db, false);
    const expanded = raw.flatMap((ev) => expandEventOccurrences(ev, today, addDays(today, 3), 2))
      .map((ev) => ({
        ...ev,
        distance_km: ev.org_lat != null && ev.org_lng != null ? distanceKm(safeLat, safeLng, ev.org_lat, ev.org_lng) : 999,
      }))
      .sort((a, b) => a.distance_km - b.distance_km);

    const headers = ctx.setCookies.length ? { 'Set-Cookie': ctx.setCookies } : {};
    sendHtml(res, 200, renderLayout({
      title: 'Nearby',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderNearbyPage({ lang: ctx.lang, events: expanded, lat: safeLat, lng: safeLng }),
      user: ctx.user,
    }), headers);
  });

  // Privacy & Guidelines
  router.get('/privacy', (req, res, ctx, params, url) => {
    sendHtml(res, 200, renderLayout({
      title: 'Privacy Notice',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderPrivacyPage(ctx.lang),
      user: ctx.user,
    }));
  });

  router.get('/guidelines', (req, res, ctx, params, url) => {
    sendHtml(res, 200, renderLayout({
      title: 'Content Guidelines',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderGuidelinesPage(ctx.lang),
      user: ctx.user,
    }));
  });

  // Evaluation & Pilot Readiness dashboard
  router.get('/evaluation', (req, res, ctx, params, url) => {
    const db = ctx.db;
    const orgs = db.prepare("SELECT * FROM organisations WHERE verification_status = 'verified'").all();
    let passCount = 0;
    for (const org of orgs) {
      const evs = db.prepare("SELECT e.*, o.name_en AS org_name_en, o.name_ta AS org_name_ta FROM events e JOIN organisations o ON o.id = e.org_id WHERE e.org_id = ? AND e.is_superseded = 0 AND e.status != 'removed' AND e.verification_state = 'verified'").all(org.id);
      const ics = generateIcalendar({ calName: org.name_en, events: evs, baseUrl: CONFIG.baseUrl });
      if (validateIcalendar(ics).valid) passCount += 1;
    }
    const summary = {
      verifiedOrgs: orgs.length,
      publishedEvents: db.prepare("SELECT COUNT(*) AS c FROM events WHERE is_superseded = 0 AND status != 'removed' AND verification_state = 'verified'").get().c,
      changeCount: db.prepare('SELECT COUNT(*) AS c FROM event_history').get().c,
      cancelledCount: db.prepare("SELECT COUNT(*) AS c FROM events WHERE status = 'cancelled'").get().c,
      unverifiedCount: db.prepare("SELECT COUNT(*) AS c FROM events WHERE verification_state = 'unverified' AND status != 'removed'").get().c,
      followCount: db.prepare('SELECT COUNT(*) AS c FROM follows').get().c,
      staleCardViews: db.prepare('SELECT COUNT(*) AS c FROM share_card_views WHERE was_stale = 1').get().c,
      totalCardViews: db.prepare('SELECT COUNT(*) AS c FROM share_card_views').get().c,
      openReports: db.prepare("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").get().c,
      icalPassRate: `${passCount}/${orgs.length} (${orgs.length ? Math.round((passCount / orgs.length) * 100) : 100}%)`,
    };
    sendHtml(res, 200, renderLayout({
      title: 'Evaluation',
      lang: ctx.lang,
      currentPath: url.pathname,
      queryString: url.search.slice(1),
      content: renderEvaluationPage({ lang: ctx.lang, summary }),
      user: ctx.user,
    }));
  });

  // Serve sanitized uploaded notice assets
  router.get('/uploads/:id', (req, res, ctx, params) => {
    const asset = ctx.db.prepare('SELECT mime_type, data_blob FROM uploaded_assets WHERE id = ?').get(params.id);
    if (!asset) return sendText(res, 404, 'Not found');
    res.writeHead(200, {
      'Content-Type': asset.mime_type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400',
    });
    res.end(Buffer.from(asset.data_blob));
  });

  // robots.txt blocking private/unverified/secret feed paths from indexing
  router.get('/robots.txt', (req, res) => {
    sendText(res, 200, [
      'User-agent: *',
      'Disallow: /feeds/personal/',
      'Disallow: /dashboard',
      'Disallow: /auth/',
      'Disallow: /moderation',
      'Disallow: /following',
      'Disallow: /submit',
      'Allow: /',
      '',
    ].join('\n'), 'text/plain; charset=utf-8');
  });
}
