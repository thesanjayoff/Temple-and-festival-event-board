import { APP_NAME, APP_NAME_TA, CONFIG } from '../config.js';
import { t, pickLoc } from '../lib/i18n.js';
import { escapeHtml, sanitizeUrl } from '../lib/sanitize.js';
import { formatIstDate, formatIstTime, formatIstDateTime } from '../lib/recurrence.js';
import { renderEventCard, renderPanchangamStrip, renderFilterBar, renderOrgCard, renderStatusBadges } from './components.js';
import { buildShareText, computeCardFreshness } from '../lib/shareCard.js';

export function renderDiscoveryPage({
  lang,
  mode = 'today',
  events = [],
  areas = [],
  panchangam = null,
  filters = {},
}) {
  const titleMap = {
    today: t(lang, 'home.todayTitle'),
    week: t(lang, 'home.weekTitle'),
  };
  const actionPath = mode === 'week' ? '/week' : '/';

  return `
    <h1>${escapeHtml(titleMap[mode] || t(lang, 'home.todayTitle'))}</h1>
    <p class="page-lead">${escapeHtml(t(lang, 'home.todayLead'))}</p>

    ${renderPanchangamStrip(panchangam, lang)}

    ${renderFilterBar({
      lang,
      actionPath,
      q: filters.q || '',
      area: filters.area || '',
      category: filters.category || '',
      areas,
      includeUnverified: Boolean(filters.includeUnverified),
    })}

    <div class="btn-row" style="justify-content:space-between;margin-bottom:0.85rem;">
      <strong>${escapeHtml(t(lang, 'home.eventCount', { count: events.length }))}</strong>
      ${filters.area ? `<a class="btn btn-secondary btn-sm" href="/feeds/area/${encodeURIComponent(filters.area)}.ics">${escapeHtml(t(lang, 'feeds.areaFeed'))}</a>` : ''}
    </div>

    ${events.length === 0
      ? `<div class="card"><p>${escapeHtml(t(lang, 'common.noResults'))}</p></div>`
      : `<div class="card-grid card-grid-2">${events.map((ev) => renderEventCard(ev, lang, { showDate: mode === 'week' || Boolean(filters.q) })).join('')}</div>`}
  `;
}

export function renderOrgsPage({ lang, orgs = [], followedOrgIds = new Set(), csrfToken = '' }) {
  return `
    <h1>${escapeHtml(t(lang, 'nav.organisations'))}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'எழுத்துப்பூர்வ அனுமதி, அதிகாரப்பூர்வ மின்னஞ்சல் அல்லது தொலைபேசி அழைப்பின் மூலம் உறுதிப்படுத்தப்பட்ட அமைப்புகள் மட்டுமே சரிபார்க்கப்பட்டவையாகக் காட்டப்படும்.'
      : 'Only organisations with recorded consent (written permission, official email, or callback verification) are marked verified. One-click removal available on request.')}</p>
    <div class="card-grid card-grid-2">
      ${orgs.map((o) => renderOrgCard(o, lang, { isFollowed: followedOrgIds.has(o.id), csrfToken, returnTo: '/orgs' })).join('')}
    </div>
  `;
}

export function renderOrgDetailPage({ lang, org, events = [], festivals = [], isFollowed = false, csrfToken = '', baseUrl = CONFIG.baseUrl }) {
  const name = pickLoc(org, 'name', lang);
  const altName = lang === 'ta' ? org.name_en : org.name_ta;
  const routeUrl = org.lat != null && org.lng != null
    ? `https://www.openstreetmap.org/directions?to=${org.lat}%2C${org.lng}`
    : '';
  const embedSnippet = `<iframe src="${baseUrl}/embed/${org.slug}" width="100%" height="420" style="border:1px solid #dfd6c7;border-radius:8px;" title="${APP_NAME} — ${org.name_en}"></iframe>`;

  return `
    <p><a href="/orgs">← ${escapeHtml(t(lang, 'common.back'))}</a></p>
    <div class="card">
      <div class="badge-row" style="margin-bottom:0.5rem;">
        ${org.verification_status === 'verified'
          ? `<span class="badge badge-verified">✓ ${escapeHtml(t(lang, 'status.verified'))}</span>`
          : `<span class="badge badge-unverified">${escapeHtml(t(lang, `status.${org.verification_status}`))}</span>`}
        <span class="badge badge-ref">${escapeHtml(t(lang, `orgTypes.${org.type}`))}</span>
        ${org.is_fictional ? `<span class="badge badge-fictional">${escapeHtml(t(lang, 'common.fictionalBadge'))}</span>` : ''}
      </div>
      <h1>${escapeHtml(name)}</h1>
      ${altName && altName !== name ? `<p class="page-lead" style="margin-bottom:0.5rem;">${escapeHtml(altName)}</p>` : ''}
      <p>${escapeHtml(pickLoc(org, 'address', lang))}</p>

      <div class="btn-row no-print" style="margin:0.85rem 0;">
        <form method="post" action="/following/toggle" style="display:inline;">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <input type="hidden" name="target_type" value="org">
          <input type="hidden" name="target_id" value="${org.id}">
          <input type="hidden" name="return_to" value="/orgs/${escapeHtml(org.slug)}">
          <button class="btn ${isFollowed ? 'btn-primary' : 'btn-secondary'}" type="submit">
            ${escapeHtml(isFollowed ? `✓ ${t(lang, 'home.following')}` : t(lang, 'home.follow'))}
          </button>
        </form>
        <a class="btn btn-secondary" href="/feeds/org/${escapeHtml(org.slug)}.ics">${escapeHtml(t(lang, 'home.calendarFeed'))}</a>
        <a class="btn btn-secondary" href="/orgs/${escapeHtml(org.slug)}/notice">${escapeHtml(t(lang, 'home.printableNotice'))}</a>
        <a class="btn btn-secondary" href="/orgs/${escapeHtml(org.slug)}/notice.pdf">PDF</a>
        <a class="btn btn-secondary" href="/report?target_type=org&amp;target_id=${org.id}">${escapeHtml(t(lang, 'home.reportIssue'))}</a>
      </div>

      <dl class="info-dl" style="margin-top:1rem;">
        <dt>${escapeHtml(lang === 'ta' ? 'மரபு / தெய்வம்' : 'Deity / Tradition')}</dt>
        <dd>${escapeHtml(pickLoc(org, 'deity_or_tradition', lang) || '—')}</dd>

        <dt>${escapeHtml(lang === 'ta' ? 'அனுமதி & சரிபார்ப்பு' : 'Permission & Verification')}</dt>
        <dd>
          ${escapeHtml(org.permission_status)} ${org.permission_date ? `(${escapeHtml(formatIstDate(org.permission_date, lang))})` : ''}
          ${org.verification_method ? ` · ${escapeHtml(org.verification_method.replace(/_/g, ' '))}` : ''}
          ${org.verification_note ? `<br><small style="color:var(--ink-muted);">${escapeHtml(org.verification_note)}</small>` : ''}
        </dd>

        ${org.show_contact && (org.contact_phone || org.contact_email) ? `
        <dt>${escapeHtml(lang === 'ta' ? 'தொடர்புக்கு' : 'Office contact')}</dt>
        <dd>${escapeHtml([org.contact_phone, org.contact_email].filter(Boolean).join(' · '))}</dd>` : ''}

        <dt>${escapeHtml(t(lang, 'common.entryNotes'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'visiting_entry', lang) || '—')}</dd>

        <dt>${escapeHtml(t(lang, 'home.dressCode'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'dress_code', lang) || '—')}</dd>

        <dt>${escapeHtml(t(lang, 'home.accessibility'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'accessibility', lang) || '—')}</dd>

        <dt>${escapeHtml(t(lang, 'home.queueInfo'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'queue_info', lang) || '—')}</dd>

        <dt>${escapeHtml(t(lang, 'home.photoRules'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'photo_rules', lang) || '—')}</dd>
      </dl>
    </div>

    <section class="card section-gap">
      <h2>${escapeHtml(t(lang, 'home.gettingThere'))}</h2>
      <dl class="info-dl">
        <dt>${escapeHtml(t(lang, 'home.nearestMetro'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'nearest_metro', lang) || '—')}</dd>
        <dt>${escapeHtml(t(lang, 'home.nearestBus'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'nearest_bus', lang) || '—')}</dd>
        <dt>${escapeHtml(t(lang, 'home.parking'))}</dt>
        <dd>${escapeHtml(pickLoc(org, 'parking', lang) || '—')}</dd>
      </dl>
      ${routeUrl ? `<p style="margin-top:0.75rem;"><a class="btn btn-secondary btn-sm" href="${escapeHtml(routeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t(lang, 'home.routePlanner'))}</a></p>` : ''}
    </section>

    ${festivals.length > 0 ? `
    <section class="section-gap">
      <h2>${escapeHtml(t(lang, 'nav.festivals'))}</h2>
      <div class="card-grid card-grid-2">
        ${festivals.map((f) => `
        <article class="card">
          <h3><a href="/festivals/${escapeHtml(f.slug)}">${escapeHtml(pickLoc(f, 'title', lang))}</a></h3>
          <p class="event-subtitle">${escapeHtml(formatIstDate(f.start_date, lang))} – ${escapeHtml(formatIstDate(f.end_date, lang))}</p>
        </article>`).join('')}
      </div>
    </section>` : ''}

    <section class="section-gap">
      <h2>${escapeHtml(t(lang, 'home.weekTitle'))}</h2>
      ${events.length === 0
        ? `<div class="card"><p>${escapeHtml(t(lang, 'common.noResults'))}</p></div>`
        : `<div class="card-grid card-grid-2">${events.map((ev) => renderEventCard(ev, lang, { showDate: true })).join('')}</div>`}
    </section>

    <section class="card section-gap no-print">
      <h2>${escapeHtml(t(lang, 'feeds.embedWidget'))} &amp; ${escapeHtml(t(lang, 'feeds.subscribe'))}</h2>
      <p style="font-size:0.88rem;color:var(--ink-muted);">${escapeHtml(t(lang, 'feeds.refreshNote'))}</p>
      <div class="field">
        <label for="embed-code">${escapeHtml(t(lang, 'feeds.embedWidget'))}</label>
        <textarea id="embed-code" readonly style="min-height:68px;font-family:monospace;font-size:0.84rem;">${escapeHtml(embedSnippet)}</textarea>
      </div>
      <div class="btn-row" style="margin-top:0.5rem;">
        <button type="button" class="btn btn-secondary btn-sm" data-copy-target="embed-code" data-copied-label="${escapeHtml(t(lang, 'share.copied'))}">${escapeHtml(t(lang, 'share.copyText'))}</button>
        <a class="btn btn-secondary btn-sm" href="/api/v1/events.json?org=${escapeHtml(org.slug)}">${escapeHtml(t(lang, 'feeds.jsonFeed'))}</a>
      </div>
    </section>
  `;
}

export function renderFestivalsPage({ lang, festivals = [], followedFestivalIds = new Set(), csrfToken = '' }) {
  return `
    <h1>${escapeHtml(t(lang, 'home.festivalsTitle'))}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'பல நாள் விழாக்களின் நாள் வாரியான அட்டவணைகள், வீதியுலா வழித்தடங்கள் மற்றும் அதிகாரப்பூர்வ போக்குவரத்து மாற்ற அறிவிப்புகள்.'
      : 'Multi-day festival schedules, day-by-day programmes, procession routes, and traffic diversion notices linked to official sources.')}</p>
    <div class="card-grid">
      ${festivals.map((f) => `
      <article class="card">
        <div class="badge-row" style="margin-bottom:0.4rem;">
          <span class="badge badge-festival">${escapeHtml(formatIstDate(f.start_date, lang))} – ${escapeHtml(formatIstDate(f.end_date, lang))}</span>
          ${f.is_fictional ? `<span class="badge badge-fictional">${escapeHtml(t(lang, 'common.fictionalBadge'))}</span>` : ''}
        </div>
        <h2><a href="/festivals/${escapeHtml(f.slug)}">${escapeHtml(pickLoc(f, 'title', lang))}</a></h2>
        <p>${escapeHtml(pickLoc(f, 'description', lang))}</p>
        ${pickLoc(f, 'diversion_notice', lang) ? `
        <div class="callout callout-info" style="margin:0.65rem 0;">
          <strong>${escapeHtml(t(lang, 'home.officialDiversion'))}:</strong> ${escapeHtml(pickLoc(f, 'diversion_notice', lang))}
        </div>` : ''}
        <div class="btn-row" style="margin-top:0.75rem;">
          <a class="btn btn-primary btn-sm" href="/festivals/${escapeHtml(f.slug)}">${escapeHtml(t(lang, 'common.viewDetails'))}</a>
          <a class="btn btn-secondary btn-sm" href="/feeds/festival/${escapeHtml(f.slug)}.ics">${escapeHtml(t(lang, 'feeds.festivalFeed'))}</a>
          <form method="post" action="/following/toggle" style="display:inline;">
            <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
            <input type="hidden" name="target_type" value="festival">
            <input type="hidden" name="target_id" value="${f.id}">
            <input type="hidden" name="return_to" value="/festivals">
            <button class="btn ${followedFestivalIds.has(f.id) ? 'btn-primary' : 'btn-secondary'} btn-sm" type="submit">
              ${escapeHtml(followedFestivalIds.has(f.id) ? `✓ ${t(lang, 'home.following')}` : t(lang, 'home.follow'))}
            </button>
          </form>
        </div>
      </article>`).join('')}
    </div>
  `;
}

function renderProcessionRouteSvg(stops, lang) {
  if (!stops || stops.length < 2) return '';
  const lats = stops.map((s) => Number(s.lat));
  const lngs = stops.map((s) => Number(s.lng));
  const minLat = Math.min(...lats) - 0.0008;
  const maxLat = Math.max(...lats) + 0.0008;
  const minLng = Math.min(...lngs) - 0.0008;
  const maxLng = Math.max(...lngs) + 0.0008;
  const w = 640;
  const h = 240;
  const px = (lng) => 48 + ((lng - minLng) / (maxLng - minLng || 1)) * (w - 96);
  const py = (lat) => h - 42 - ((lat - minLat) / (maxLat - minLat || 1)) * (h - 84);
  const pts = stops.map((s) => `${px(s.lng).toFixed(1)},${py(s.lat).toFixed(1)}`).join(' ');

  return `
  <div class="map-box">
    <svg class="map-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Procession route map">
      <rect width="${w}" height="${h}" rx="8" fill="#f9f5ee"/>
      <polyline points="${pts}" fill="none" stroke="#6b1d1d" stroke-width="4" stroke-dasharray="8 5"/>
      ${stops.map((s, idx) => {
        const cx = px(s.lng).toFixed(1);
        const cy = py(s.lat).toFixed(1);
        const label = lang === 'ta' ? (s.name_ta || s.name_en) : s.name_en;
        return `
        <circle cx="${cx}" cy="${cy}" r="8" fill="${idx === 0 ? '#14532d' : '#6b1d1d'}" stroke="#fff" stroke-width="2"/>
        <text x="${cx}" y="${Number(cy) - 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#1f1b18">${escapeHtml(`${idx + 1}. ${label}`)}</text>
        ${s.time ? `<text x="${cx}" y="${Number(cy) + 21}" text-anchor="middle" font-size="10" fill="#594f45">${escapeHtml(s.time)}</text>` : ''}`;
      }).join('')}
    </svg>
  </div>`;
}

export function renderFestivalDetailPage({ lang, festival, org, events = [], isFollowed = false, csrfToken = '' }) {
  let stops = [];
  try { stops = JSON.parse(festival.route_stops_json || '[]'); } catch { stops = []; }
  return `
    <p><a href="/festivals">← ${escapeHtml(t(lang, 'common.back'))}</a></p>
    <div class="card">
      <div class="badge-row" style="margin-bottom:0.4rem;">
        <span class="badge badge-festival">${escapeHtml(formatIstDate(festival.start_date, lang))} – ${escapeHtml(formatIstDate(festival.end_date, lang))}</span>
        ${festival.is_fictional ? `<span class="badge badge-fictional">${escapeHtml(t(lang, 'common.fictionalBadge'))}</span>` : ''}
      </div>
      <h1>${escapeHtml(pickLoc(festival, 'title', lang))}</h1>
      <p><a href="/orgs/${escapeHtml(org.slug)}">${escapeHtml(pickLoc(org, 'name', lang))}</a></p>
      <p>${escapeHtml(pickLoc(festival, 'description', lang))}</p>

      <div class="btn-row no-print" style="margin:0.85rem 0;">
        <form method="post" action="/following/toggle" style="display:inline;">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <input type="hidden" name="target_type" value="festival">
          <input type="hidden" name="target_id" value="${festival.id}">
          <input type="hidden" name="return_to" value="/festivals/${escapeHtml(festival.slug)}">
          <button class="btn ${isFollowed ? 'btn-primary' : 'btn-secondary'}" type="submit">
            ${escapeHtml(isFollowed ? `✓ ${t(lang, 'home.following')}` : t(lang, 'home.follow'))}
          </button>
        </form>
        <a class="btn btn-secondary" href="/feeds/festival/${escapeHtml(festival.slug)}.ics">${escapeHtml(t(lang, 'feeds.festivalFeed'))}</a>
      </div>

      ${pickLoc(festival, 'diversion_notice', lang) ? `
      <div class="callout callout-info">
        <strong>${escapeHtml(t(lang, 'home.officialDiversion'))}:</strong> ${escapeHtml(pickLoc(festival, 'diversion_notice', lang))}
        <br><small>${escapeHtml(t(lang, 'common.source'))}:
          ${festival.diversion_source_url ? `<a href="${escapeHtml(sanitizeUrl(festival.diversion_source_url))}" rel="noopener noreferrer">${escapeHtml(festival.diversion_source_name)}</a>` : escapeHtml(festival.diversion_source_name)}
          ${festival.diversion_verified_date ? ` · ${escapeHtml(formatIstDate(festival.diversion_verified_date, lang))}` : ''}
        </small>
      </div>` : ''}
    </div>

    ${stops.length >= 2 ? `
    <section class="card section-gap">
      <h2>${escapeHtml(lang === 'ta' ? 'வீதியுலா வழித்தடம்' : 'Procession route')}</h2>
      <p>${escapeHtml(pickLoc(festival, 'route_notes', lang))}</p>
      ${renderProcessionRouteSvg(stops, lang)}
    </section>` : ''}

    <section class="section-gap">
      <h2>${escapeHtml(lang === 'ta' ? 'நாள் வாரியான அட்டவணை' : 'Day-by-day schedule')}</h2>
      <div class="card-grid card-grid-2">
        ${events.map((ev) => renderEventCard(ev, lang, { showDate: true })).join('')}
      </div>
    </section>
  `;
}

export function renderEventDetailPage({ lang, event, org, history = [], supersededEvent = null, weatherNote = null, panchangam = null, baseUrl = CONFIG.baseUrl, snapshotUpdatedAt = null }) {
  const freshness = computeCardFreshness(event, snapshotUpdatedAt);
  const shareText = buildShareText(event, org, baseUrl, lang);
  const shareSvgUrl = `/share/event/${event.id}.svg?lang=${lang}${snapshotUpdatedAt ? `&card_ts=${encodeURIComponent(snapshotUpdatedAt)}` : ''}`;

  return `
    <p><a href="/">← ${escapeHtml(t(lang, 'common.back'))}</a></p>

    ${freshness.updatedChanged ? `
    <div class="callout callout-bad" role="alert" style="margin-bottom:0.85rem;">
      <strong>${escapeHtml(t(lang, 'share.staleBanner'))}</strong>
      <br>${escapeHtml(t(lang, 'common.lastUpdated'))}: ${escapeHtml(formatIstDateTime(event.updated_at, lang))}
    </div>` : ''}

    ${event.is_superseded ? `
    <div class="callout callout-warn" role="alert" style="margin-bottom:0.85rem;">
      ${escapeHtml(t(lang, 'home.supersededWarning'))}
    </div>` : ''}

    ${event.status === 'cancelled' ? `
    <div class="callout callout-bad" role="alert" style="margin-bottom:0.85rem;">
      <strong>${escapeHtml(t(lang, 'home.cancelledWarning'))}</strong>
      ${pickLoc(event, 'change_reason', lang) ? `<br>${escapeHtml(pickLoc(event, 'change_reason', lang))}` : ''}
    </div>` : ''}

    ${event.verification_state !== 'verified' ? `
    <div class="callout callout-unver" role="alert" style="margin-bottom:0.85rem;">
      <strong>${escapeHtml(t(lang, 'home.unverifiedWarning'))}</strong>
    </div>` : ''}

    ${freshness.isPassed && event.status !== 'cancelled' ? `
    <div class="callout callout-info" style="margin-bottom:0.85rem;">${escapeHtml(t(lang, 'home.passedWarning'))}</div>` : ''}

    <article class="card">
      <div class="event-card-top" style="margin-bottom:0.5rem;">
        <span class="event-time">${escapeHtml(formatIstDate(event.start_at, lang))} · ${escapeHtml(formatIstTime(event.start_at, lang))} – ${escapeHtml(formatIstTime(event.end_at, lang))} IST</span>
        ${renderStatusBadges(event, lang)}
      </div>
      <h1>${escapeHtml(pickLoc(event, 'title', lang))}</h1>
      <p class="page-lead">${escapeHtml(lang === 'ta' ? event.title_en : event.title_ta)}</p>

      ${event.status === 'changed' && pickLoc(event, 'change_reason', lang) ? `
      <div class="callout callout-warn" style="margin-bottom:0.9rem;">
        <strong>${escapeHtml(t(lang, 'status.changed'))}:</strong> ${escapeHtml(pickLoc(event, 'change_reason', lang))}
      </div>` : ''}

      <dl class="info-dl">
        <dt>${escapeHtml(t(lang, 'nav.organisations'))}</dt>
        <dd><a href="/orgs/${escapeHtml(org.slug)}">${escapeHtml(pickLoc(org, 'name', lang))}</a></dd>

        <dt>${escapeHtml(t(lang, 'common.category'))}</dt>
        <dd>${escapeHtml(t(lang, `categories.${event.category}`))}</dd>

        <dt>${escapeHtml(t(lang, 'common.venue'))}</dt>
        <dd>${escapeHtml(pickLoc(event, 'venue', lang) || pickLoc(org, 'area', lang))}</dd>

        ${event.recurrence_label_en || event.recurrence_rule ? `
        <dt>${escapeHtml(lang === 'ta' ? 'மீண்டும் நிகழும் விதி' : 'Recurrence')}</dt>
        <dd>${escapeHtml(pickLoc(event, 'recurrence_label', lang) || event.recurrence_rule)}${event.recurrence_exceptions ? `<br><small>${escapeHtml(lang === 'ta' ? 'விலக்கு தேதிகள்' : 'Exceptions')}: ${escapeHtml(event.recurrence_exceptions)}</small>` : ''}</dd>` : ''}

        <dt>${escapeHtml(t(lang, 'common.notes'))}</dt>
        <dd>${escapeHtml(pickLoc(event, 'notes', lang) || '—')}</dd>

        <dt>${escapeHtml(t(lang, 'common.entryNotes'))}</dt>
        <dd>${escapeHtml(pickLoc(event, 'entry_info', lang) || '—')}</dd>

        <dt>${escapeHtml(t(lang, 'common.publishedBy'))}</dt>
        <dd>${escapeHtml(event.publisher_name || pickLoc(org, 'name', lang))}</dd>

        <dt>${escapeHtml(t(lang, 'common.source'))}</dt>
        <dd>${escapeHtml(event.source_label || '—')}${event.source_url ? ` · <a href="${escapeHtml(sanitizeUrl(event.source_url))}" rel="noopener noreferrer">${escapeHtml(lang === 'ta' ? 'ஆதார இணைப்பு' : 'Source link')}</a>` : ''}</dd>

        <dt>${escapeHtml(t(lang, 'common.lastUpdated'))}</dt>
        <dd>${escapeHtml(formatIstDateTime(event.updated_at, lang))} (SEQ ${event.sequence_num})</dd>
      </dl>

      ${event.notice_image_path ? `
      <div style="margin-top:1rem;">
        <img src="${escapeHtml(event.notice_image_path)}" alt="Uploaded notice image" style="max-width:420px;width:100%;border:1px solid var(--border);border-radius:8px;">
      </div>` : ''}

      ${pickLoc(event, 'diversion_notice', lang) ? `
      <div class="callout callout-info" style="margin-top:1rem;">
        <strong>${escapeHtml(t(lang, 'home.officialDiversion'))}:</strong> ${escapeHtml(pickLoc(event, 'diversion_notice', lang))}
        <br><small>${escapeHtml(t(lang, 'common.source'))}: ${event.diversion_source_url ? `<a href="${escapeHtml(sanitizeUrl(event.diversion_source_url))}" rel="noopener noreferrer">${escapeHtml(event.diversion_source_name)}</a>` : escapeHtml(event.diversion_source_name)} (${escapeHtml(formatIstDate(event.diversion_verified_date || event.updated_at, lang))})</small>
      </div>` : ''}

      ${weatherNote ? `
      <div class="callout callout-info" style="margin-top:0.85rem;">
        <strong>${escapeHtml(t(lang, 'home.weatherNote'))}:</strong> ${escapeHtml(lang === 'ta' ? weatherNote.summary_ta : weatherNote.summary_en)}
        <br><small>${escapeHtml(t(lang, 'home.weatherAttribution'))} <a href="${escapeHtml(weatherNote.providerUrl)}" rel="noopener noreferrer">${escapeHtml(weatherNote.provider)}</a> · <a href="${escapeHtml(weatherNote.officialAlertUrl)}" rel="noopener noreferrer">${escapeHtml(weatherNote.officialAlertName)}</a></small>
      </div>` : ''}

      <div class="btn-row no-print" style="margin-top:1rem;">
        <a class="btn btn-secondary btn-sm" href="/feeds/org/${escapeHtml(org.slug)}.ics">${escapeHtml(t(lang, 'home.calendarFeed'))}</a>
        <a class="btn btn-secondary btn-sm" href="/report?target_type=event&amp;target_id=${event.id}">${escapeHtml(t(lang, 'home.reportIssue'))}</a>
      </div>
    </article>

    ${renderPanchangamStrip(panchangam, lang)}

    <section class="card section-gap" id="history">
      <h2>${escapeHtml(t(lang, 'home.viewHistory'))}</h2>
      ${history.length === 0
        ? `<p style="color:var(--ink-muted);margin:0;">${escapeHtml(lang === 'ta' ? 'வெளியீட்டிற்குப் பிறகு மாற்றங்கள் எதுவும் பதிவு செய்யப்படவில்லை.' : 'No schedule changes recorded since initial publication.')}</p>`
        : `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>SEQ</th><th>${escapeHtml(lang === 'ta' ? 'முந்தைய' : 'Previous')}</th><th>${escapeHtml(lang === 'ta' ? 'புதிய' : 'New')}</th><th>${escapeHtml(lang === 'ta' ? 'காரணம்' : 'Reason')}</th><th>${escapeHtml(lang === 'ta' ? 'எப்போது' : 'When')}</th></tr></thead><tbody>
          ${history.map((h) => `<tr>
            <td>${h.version_seq}</td>
            <td>${escapeHtml(formatIstTime(h.previous_start_at, lang))} (${escapeHtml(h.previous_status)})</td>
            <td>${escapeHtml(formatIstTime(h.new_start_at, lang))} (${escapeHtml(h.new_status)})</td>
            <td>${escapeHtml(pickLoc(h, 'reason', lang) || h.reason_en)}</td>
            <td>${escapeHtml(formatIstDateTime(h.created_at, lang))}<br><small>${escapeHtml(h.actor_name)}</small></td>
          </tr>`).join('')}
        </tbody></table></div>`}
      ${supersededEvent ? `<p style="margin-top:0.65rem;font-size:0.9rem;"><a href="/events/${supersededEvent.id}">${escapeHtml(lang === 'ta' ? 'முந்தைய (மாற்றப்பட்ட) பதிவைக் காண்க' : 'View previous superseded version')}</a></p>` : ''}
    </section>

    <section class="card section-gap no-print" id="share">
      <h2>${escapeHtml(t(lang, 'share.title'))}</h2>
      <p style="font-size:0.9rem;color:var(--ink-muted);margin-top:0;">${escapeHtml(t(lang, 'share.lastUpdatedPrefix'))}: <strong>${escapeHtml(formatIstDateTime(event.updated_at, lang))}</strong></p>
      <img class="share-card-img" src="${escapeHtml(shareSvgUrl)}" alt="${escapeHtml(pickLoc(event, 'title', lang))}">
      <div class="field" style="margin-top:0.85rem;">
        <label for="share-text-box">${escapeHtml(t(lang, 'share.copyText'))}</label>
        <textarea id="share-text-box" readonly style="min-height:130px;">${escapeHtml(shareText)}</textarea>
      </div>
      <div class="btn-row" style="margin-top:0.6rem;">
        <button type="button" class="btn btn-primary" data-copy-target="share-text-box" data-copied-label="${escapeHtml(t(lang, 'share.copied'))}">${escapeHtml(t(lang, 'share.copyText'))}</button>
        <a class="btn btn-secondary" href="${escapeHtml(shareSvgUrl)}" download="koyil-kalam-event-${event.id}.svg">${escapeHtml(t(lang, 'share.downloadSvg'))}</a>
      </div>
    </section>
  `;
}

export function renderMapPage({ lang, orgs = [] }) {
  const geoOrgs = orgs.filter((o) => o.lat != null && o.lng != null);
  const w = 720;
  const h = 380;
  const minLat = Math.min(...geoOrgs.map((o) => o.lat), 12.90) - 0.02;
  const maxLat = Math.max(...geoOrgs.map((o) => o.lat), 13.08) + 0.02;
  const minLng = Math.min(...geoOrgs.map((o) => o.lng), 80.10) - 0.02;
  const maxLng = Math.max(...geoOrgs.map((o) => o.lng), 80.30) + 0.02;
  const px = (lng) => 55 + ((lng - minLng) / (maxLng - minLng || 1)) * (w - 110);
  const py = (lat) => h - 48 - ((lat - minLat) / (maxLat - minLat || 1)) * (h - 96);

  return `
    <h1>${escapeHtml(t(lang, 'home.mapTitle'))}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'மூன்றாம் தரப்பு வரைபடக் கண்காணிப்பான்கள் இன்றி எளிய ஆஃப்லைன் வரைபடக் காட்சி.'
      : 'Privacy-preserving offline pin map with zero third-party map trackers. Select any temple below for directions.')}</p>
    <div class="map-box">
      <svg class="map-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Area temple map">
        <rect width="${w}" height="${h}" rx="10" fill="#f7f2e8"/>
        <path d="M560 0 Q595 190 545 380 L720 380 L720 0 Z" fill="#dfecf2"/>
        <text x="640" y="190" font-size="13" fill="#46697a" font-weight="600" text-anchor="middle">Bay of Bengal</text>
        ${geoOrgs.map((o, i) => {
          const cx = px(o.lng).toFixed(1);
          const cy = py(o.lat).toFixed(1);
          const label = lang === 'ta' ? (o.area_ta || o.area_en) : o.area_en;
          return `
          <g>
            <circle cx="${cx}" cy="${cy}" r="10" fill="${o.type === 'festival_committee' ? '#8c5210' : '#6b1d1d'}" stroke="#fff" stroke-width="2.5"/>
            <text x="${cx}" y="${Number(cy) + (i % 2 === 0 ? -16 : 24)}" text-anchor="middle" font-size="12" font-weight="700" fill="#1f1b18">${escapeHtml(`${o.name_en.slice(0, 20)} (${label})`)}</text>
          </g>`;
        }).join('')}
      </svg>
    </div>
    <div class="card-grid card-grid-2 section-gap">
      ${geoOrgs.map((o) => `
      <article class="card">
        <h3><a href="/orgs/${escapeHtml(o.slug)}">${escapeHtml(pickLoc(o, 'name', lang))}</a></h3>
        <p class="event-subtitle">${escapeHtml(pickLoc(o, 'address', lang))}</p>
        <p style="font-size:0.86rem;color:var(--ink-muted);">${o.lat.toFixed(4)}, ${o.lng.toFixed(4)}</p>
        <a class="btn btn-secondary btn-sm" href="https://www.openstreetmap.org/directions?to=${o.lat}%2C${o.lng}" target="_blank" rel="noopener noreferrer">${escapeHtml(t(lang, 'home.routePlanner'))}</a>
      </article>`).join('')}
    </div>
  `;
}

export function renderNearbyPage({ lang, events = [], lat = null, lng = null }) {
  return `
    <h1>${escapeHtml(t(lang, 'home.nearbyTitle'))}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'உங்கள் இருப்பிடம் சேவையகத்தில் சேமிக்கப்படாது. தூரம் மட்டும் கணக்கிடப்படுகிறது (பிரபலத் தரவரிசை இல்லை).'
      : 'Your location is never stored or tracked. Events are ordered strictly by distance — never by popularity.')}</p>
    <div class="card no-print" style="margin-bottom:1rem;">
      <form method="get" action="/nearby" class="btn-row" style="align-items:end;">
        <div class="field" style="max-width:180px;">
          <label for="lat">Lat</label>
          <input id="lat" name="lat" type="text" value="${lat != null ? escapeHtml(lat) : '13.0339'}">
        </div>
        <div class="field" style="max-width:180px;">
          <label for="lng">Lng</label>
          <input id="lng" name="lng" type="text" value="${lng != null ? escapeHtml(lng) : '80.2696'}">
        </div>
        <button class="btn btn-primary" type="submit">${escapeHtml(t(lang, 'common.filter'))}</button>
        <button class="btn btn-secondary" type="button" data-locate-nearby>${escapeHtml(lang === 'ta' ? 'என் இருப்பிடத்தைப் பயன்படுத்து' : 'Use my location')}</button>
      </form>
    </div>
    <div class="card-grid card-grid-2">
      ${events.map((ev) => renderEventCard(ev, lang, { showDate: true })).join('')}
    </div>
  `;
}

export function renderFollowingPage({ lang, subscriber, feedToken = '', followedOrgs = [], followedFestivals = [], events = [], digestPreview = '', csrfToken = '', baseUrl = CONFIG.baseUrl, message = '' }) {
  const personalFeedUrl = feedToken && !subscriber.feed_revoked
    ? `${baseUrl}/feeds/personal/${feedToken}.ics`
    : '';

  return `
    <h1>${escapeHtml(t(lang, 'nav.following'))}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'கணக்குத் தேவையின்றி அநாமதேயமாகக் கோயில்கள் மற்றும் விழாக்களைப் பின்தொடரலாம். உங்கள் தனிப்பட்ட ரகசிய ஊட்ட இணைப்பை எப்போதும் புதுப்பிக்கவோ ரத்து செய்யவோ முடியும்.'
      : 'Follow temples and festivals anonymously with no account required. Your personal calendar feed uses a high-entropy secret link that you can regenerate or revoke anytime.')}</p>

    ${message ? `<div class="callout callout-ok" style="margin-bottom:1rem;">${escapeHtml(message)}</div>` : ''}

    <div class="card">
      <h2>${escapeHtml(t(lang, 'feeds.personalFeed'))}</h2>
      ${personalFeedUrl ? `
      <div class="field">
        <label for="personal-feed-url">${escapeHtml(lang === 'ta' ? 'ரகசிய இணைப்பு (பகிர வேண்டாம்)' : 'Secret calendar URL (keep private)')}</label>
        <input id="personal-feed-url" type="text" readonly value="${escapeHtml(personalFeedUrl)}" style="font-family:monospace;font-size:0.86rem;">
      </div>
      <div class="btn-row" style="margin-top:0.6rem;">
        <button class="btn btn-primary btn-sm" type="button" data-copy-target="personal-feed-url" data-copied-label="${escapeHtml(t(lang, 'share.copied'))}">${escapeHtml(t(lang, 'share.copyText'))}</button>
        <a class="btn btn-secondary btn-sm" href="${escapeHtml(personalFeedUrl)}">${escapeHtml(lang === 'ta' ? '.ics பதிவிறக்கு' : 'Download .ics')}</a>
      </div>` : `
      <div class="callout callout-warn">${escapeHtml(lang === 'ta' ? 'உங்கள் தனிப்பட்ட ஊட்டம் ரத்து செய்யப்பட்டுள்ளது. புதிய இணைப்பை உருவாக்க கீழே அழுத்தவும்.' : 'Your personal feed link has been revoked (or is not active yet). Generate a new secret link below.')}</div>`}

      <div class="btn-row" style="margin-top:0.75rem;">
        <form method="post" action="/following/feed/regenerate">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <button class="btn btn-secondary btn-sm" type="submit">${escapeHtml(t(lang, 'feeds.regenerateFeed'))}</button>
        </form>
        ${!subscriber.feed_revoked ? `
        <form method="post" action="/following/feed/revoke">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <button class="btn btn-danger btn-sm" type="submit">${escapeHtml(t(lang, 'feeds.revokeFeed'))}</button>
        </form>` : ''}
      </div>
      <p style="font-size:0.84rem;color:var(--ink-muted);margin-bottom:0;">${escapeHtml(t(lang, 'feeds.refreshNote'))}</p>
    </div>

    <div class="card section-gap">
      <h2>${escapeHtml(lang === 'ta' ? 'விருப்ப நினைவூட்டல்கள் & சுருக்கச் செய்தி' : 'Optional reminders & digest')}</h2>
      <form method="post" action="/following/preferences" class="form-stack">
        <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
        <label class="checkbox-row" style="margin-top:0;">
          <input type="checkbox" name="include_unverified" value="1"${subscriber.include_unverified ? ' checked' : ''}>
          <span>${escapeHtml(t(lang, 'home.includeUnverified'))}</span>
        </label>
        <label class="checkbox-row" style="margin-top:0;">
          <input type="checkbox" name="reminders_enabled" value="1"${subscriber.reminders_enabled ? ' checked' : ''}>
          <span>${escapeHtml(lang === 'ta' ? 'நாட்காட்டி எச்சரிக்கை (VALARM) நினைவூட்டல்களை இயக்கு (இயல்புநிலையில் நிறுத்தப்பட்டுள்ளது)' : 'Include calendar alarm reminders (VALARM) in my personal feed (off by default)')}</span>
        </label>
        <div class="form-row-2">
          <div class="field">
            <label for="quiet_start">${escapeHtml(lang === 'ta' ? 'அமைதி நேரம் தொடக்கம்' : 'Quiet hours start')}</label>
            <input id="quiet_start" name="quiet_start" type="time" value="${escapeHtml(subscriber.quiet_start || '22:00')}">
          </div>
          <div class="field">
            <label for="quiet_end">${escapeHtml(lang === 'ta' ? 'அமைதி நேரம் முடிவு' : 'Quiet hours end')}</label>
            <input id="quiet_end" name="quiet_end" type="time" value="${escapeHtml(subscriber.quiet_end || '06:00')}">
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="digest_frequency">${escapeHtml(lang === 'ta' ? 'சுருக்கச் செய்தி (இயல்புநிலையில் இல்லை)' : 'Digest frequency (opt-in)')}</label>
            <select id="digest_frequency" name="digest_frequency">
              <option value="none"${subscriber.digest_frequency === 'none' ? ' selected' : ''}>${escapeHtml(lang === 'ta' ? 'வேண்டாம்' : 'Off')}</option>
              <option value="daily"${subscriber.digest_frequency === 'daily' ? ' selected' : ''}>${escapeHtml(lang === 'ta' ? 'தினசரி' : 'Daily')}</option>
              <option value="weekly"${subscriber.digest_frequency === 'weekly' ? ' selected' : ''}>${escapeHtml(lang === 'ta' ? 'வாராந்திரம்' : 'Weekly')}</option>
            </select>
          </div>
          <div class="field">
            <label for="digest_contact">${escapeHtml(lang === 'ta' ? 'மின்னஞ்சல் (விருப்பத்திற்கு)' : 'Email / contact for digest (optional)')}</label>
            <input id="digest_contact" name="digest_contact" type="text" value="${escapeHtml(subscriber.digest_contact || '')}" placeholder="name@example.org">
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" type="submit">${escapeHtml(t(lang, 'common.save'))}</button>
        </div>
      </form>
      ${digestPreview ? `
      <details style="margin-top:0.85rem;">
        <summary style="cursor:pointer;font-weight:700;">${escapeHtml(lang === 'ta' ? 'சுருக்கச் செய்தி முன்னோட்டம்' : 'Preview digest text')}</summary>
        <pre style="white-space:pre-wrap;background:var(--surface-alt);padding:0.75rem;border-radius:6px;font-size:0.85rem;">${escapeHtml(digestPreview)}</pre>
      </details>` : ''}
    </div>

    <section class="section-gap">
      <h2>${escapeHtml(lang === 'ta' ? 'பின்தொடரும் கோயில்கள் & விழாக்கள்' : 'Followed temples & festivals')}</h2>
      ${followedOrgs.length === 0 && followedFestivals.length === 0
        ? `<div class="card"><p>${escapeHtml(t(lang, 'home.noFollowsYet'))}</p><a class="btn btn-secondary btn-sm" href="/orgs">${escapeHtml(t(lang, 'nav.organisations'))}</a></div>`
        : `<div class="card-grid card-grid-2">
          ${followedOrgs.map((o) => renderOrgCard(o, lang, { isFollowed: true, csrfToken, returnTo: '/following' })).join('')}
          ${followedFestivals.map((f) => `<article class="card"><h3><a href="/festivals/${escapeHtml(f.slug)}">${escapeHtml(pickLoc(f, 'title', lang))}</a></h3><form method="post" action="/following/toggle"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><input type="hidden" name="target_type" value="festival"><input type="hidden" name="target_id" value="${f.id}"><input type="hidden" name="return_to" value="/following"><button class="btn btn-secondary btn-sm" type="submit">${escapeHtml(t(lang, 'home.unfollow'))}</button></form></article>`).join('')}
        </div>`}
    </section>

    ${events.length > 0 ? `
    <section class="section-gap">
      <h2>${escapeHtml(lang === 'ta' ? 'வரவிருக்கும் நிகழ்வுகள்' : 'Upcoming events from your list')}</h2>
      <div class="card-grid card-grid-2">
        ${events.map((ev) => renderEventCard(ev, lang, { showDate: true })).join('')}
      </div>
    </section>` : ''}
  `;
}

export function renderPrintableNoticePage({ lang, org, events = [], weekStart, weekEnd }) {
  return `
    <div class="no-print" style="margin-bottom:1rem;display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;justify-content:space-between;">
      <a class="btn btn-secondary btn-sm" href="/orgs/${escapeHtml(org.slug)}">← ${escapeHtml(t(lang, 'common.back'))}</a>
      <div class="btn-row">
        <button type="button" class="btn btn-primary btn-sm" data-print-page>${escapeHtml(lang === 'ta' ? 'அச்சிடு (A4 தமிழ் + ஆங்கிலம்)' : 'Print A4 (Tamil + English)')}</button>
        <a class="btn btn-secondary btn-sm" href="/orgs/${escapeHtml(org.slug)}/notice.pdf">Download PDF (EN)</a>
      </div>
    </div>
    <article class="card" style="border:2px solid var(--ink);">
      <div style="border-bottom:2px solid var(--brand);padding-bottom:0.65rem;margin-bottom:0.85rem;">
        <p style="margin:0;font-weight:700;color:var(--brand);">${escapeHtml(APP_NAME)} · ${escapeHtml(APP_NAME_TA)} — ${escapeHtml(t(lang, 'home.printableNotice'))}</p>
        <h1 style="margin:0.2rem 0;">${escapeHtml(org.name_ta)}<br>${escapeHtml(org.name_en)}</h1>
        <p style="margin:0.2rem 0;color:var(--ink-muted);">${escapeHtml(formatIstDate(weekStart, 'ta'))} – ${escapeHtml(formatIstDate(weekEnd, 'en'))} IST</p>
      </div>
      <div class="callout callout-bad" style="margin-bottom:0.9rem;">
        <strong>${escapeHtml(t('ta', 'common.safetyTitle'))}:</strong> ${escapeHtml(t('ta', 'common.safetyText'))}<br>
        <strong>${escapeHtml(t('en', 'common.safetyTitle'))}:</strong> ${escapeHtml(t('en', 'common.safetyText'))}
      </div>
      <table class="data-table">
        <thead><tr><th>தேதி / Date</th><th>நேரம் / Time</th><th>நிகழ்வு / Event</th><th>இடம் / Venue</th></tr></thead>
        <tbody>
          ${events.map((ev) => `
          <tr>
            <td>${escapeHtml(formatIstDate(ev.occurrence_start_at || ev.start_at, 'en'))}</td>
            <td>${escapeHtml(formatIstTime(ev.occurrence_start_at || ev.start_at, 'en'))} – ${escapeHtml(formatIstTime(ev.occurrence_end_at || ev.end_at, 'en'))}</td>
            <td>
              <strong>${escapeHtml(ev.title_ta)}</strong><br>${escapeHtml(ev.title_en)}
              ${ev.status === 'cancelled' ? `<br><span class="badge badge-cancelled">ரத்து / CANCELLED</span>` : ''}
              ${ev.status === 'changed' ? `<br><span class="badge badge-changed">மாற்றப்பட்டது / CHANGED</span> ${escapeHtml(ev.change_reason_en)}` : ''}
            </td>
            <td>${escapeHtml(ev.venue_ta)}<br>${escapeHtml(ev.venue_en)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
      <p style="font-size:0.82rem;color:var(--ink-muted);margin-top:1rem;margin-bottom:0;">
        ${escapeHtml(t('ta', 'common.lastUpdated'))} / ${escapeHtml(t('en', 'common.lastUpdated'))}: ${escapeHtml(formatIstDateTime(new Date().toISOString(), 'en'))} · ${escapeHtml(`${CONFIG.baseUrl}/orgs/${org.slug}`)}
      </p>
    </article>
  `;
}

export function renderPrivacyPage(lang) {
  return `
    <h1>${escapeHtml(lang === 'ta' ? 'தனியுரிமை அறிவிப்பு (DPDP சட்டம் 2023)' : 'Privacy Notice (aligned with India’s DPDP Act, 2023)')}</h1>
    <div class="callout callout-warn" style="margin-bottom:1rem;">
      <strong>${escapeHtml(lang === 'ta' ? 'சட்ட ஆலோசனை அல்ல' : 'Not legal advice')}:</strong>
      ${escapeHtml(lang === 'ta'
        ? 'இந்த அறிவிப்பு எளிய மொழியில் எழுதப்பட்ட தகவல் வழிகாட்டுதல் மட்டுமே; இது சட்ட ஆலோசனை அல்ல.'
        : 'This plain-language notice explains our technical privacy design. It is not legal advice; consult qualified counsel before deploying publicly.')}
    </div>
    <div class="card form-stack">
      <section>
        <h2>${escapeHtml(lang === 'ta' ? '1. நாம் சேகரிக்கும் குறைந்தபட்சத் தரவு' : '1. Minimal data collected')}</h2>
        <ul>
          <li>${escapeHtml(lang === 'ta' ? 'பக்தர்கள் கணக்கு உருவாக்காமலேயே கோயில்களைப் பின்தொடரலாம். உங்கள் உலாவியில் அநாமதேய அடையாள குக்கீ மட்டுமே சேமிக்கப்படும்.' : 'Devotees do not need an account to browse, follow temples, or subscribe to calendar feeds. Anonymous follow lists use a random HttpOnly cookie.')}</li>
          <li>${escapeHtml(lang === 'ta' ? 'மூன்றாம் தரப்பு விளம்பரங்கள், கண்காணிப்பு குக்கீகள் அல்லது பகுப்பாய்வு ஸ்கிரிப்டுகள் எதுவும் இல்லை.' : 'Zero ads, zero third-party scripts, zero analytics trackers, and zero data sales.')}</li>
          <li>${escapeHtml(lang === 'ta' ? 'உறுதிப்படுத்தப்பட்ட நிருவாகிகளுக்கு மட்டுமே பெயர், மின்னஞ்சல் மற்றும் அனுமதிப் பதிவு சேமிக்கப்படும்.' : 'For verified organisers, we store only name, official email, verification method, and permission record date.')}</li>
        </ul>
      </section>
      <section>
        <h2>${escapeHtml(lang === 'ta' ? '2. புகைப்படங்கள் மற்றும் கோப்புப் பாதுகாப்பு' : '2. Photographs & uploads')}</h2>
        <p>${escapeHtml(lang === 'ta' ? 'பக்தர்கள் மற்றும் குழந்தைகளின் புகைப்படங்களைப் பதிவேற்ற வேண்டாம். பதிவேற்றப்படும் அனைத்து அறிவிப்புப் படங்களிலிருந்தும் EXIF/இருப்பிடத் தரவு தானாக நீக்கப்படும்.' : 'Please avoid photographs of devotees and children. Uploaded notice images are limited to committee-owned posters; metadata (EXIF/GPS/text chunks) is stripped automatically.')}</p>
      </section>
      <section>
        <h2>${escapeHtml(lang === 'ta' ? '3. உங்கள் உரிமைகள் (நீக்கம் மற்றும் விலகல்)' : '3. Your rights & one-click removal')}</h2>
        <p>${escapeHtml(lang === 'ta' ? 'எந்தவொரு கோயில் குழுவும் தனது அட்டவணையை ஒரே கிளிக்கில் நீக்கக் கோரலாம். தனிப்பட்ட ரகசிய நாட்காட்டி ஊட்டங்களை எப்போதும் புதுப்பிக்கலாம் அல்லது ரத்து செய்யலாம்.' : 'Organisers may withdraw consent and remove their entire schedule immediately with one click. Devotees may revoke secret calendar feeds or unsubscribe from opt-in digests at any time.')}</p>
      </section>
    </div>
  `;
}

export function renderGuidelinesPage(lang) {
  return `
    <h1>${escapeHtml(t(lang, 'nav.guidelines'))}</h1>
    <div class="card form-stack">
      <p>${escapeHtml(lang === 'ta' ? 'அனைத்துச் சமர்ப்பிப்புகளும் கீழ்க்காணும் எளிய விதிகளுக்கு உட்பட்டவை:' : 'All listings, curator submissions, and notices must follow these rules:')}</p>
      <ul>
        <li><strong>${escapeHtml(lang === 'ta' ? 'அதிகாரப்பூர்வ ஒப்புதல்:' : 'Consent first:')}</strong> ${escapeHtml(lang === 'ta' ? 'கோயில் குழுவின் அனுமதியின்றி எந்த அட்டவணையும் சரிபார்க்கப்பட்டதாக வெளியிடப்படாது.' : 'Never publish a temple schedule as verified without recorded organiser permission.')}</li>
        <li><strong>${escapeHtml(lang === 'ta' ? 'பணம் / நன்கொடை இல்லை:' : 'No money or donations:')}</strong> ${escapeHtml(lang === 'ta' ? 'UPI, வங்கி விவரங்கள், QR குறியீடுகள் அல்லது கட்டண இணைப்புகள் அனுமதிக்கப்படாது.' : 'No donation links, UPI IDs, QR codes, bank details, or ticket payment flows.')}</li>
        <li><strong>${escapeHtml(lang === 'ta' ? 'வெறுப்புப் பேச்சு & அரசியல் இல்லை:' : 'No hate, scams, or political campaigning:')}</strong> ${escapeHtml(lang === 'ta' ? 'மத/சமூக வெறுப்புப் பேச்சு, வணிக விளம்பரங்கள், அரசியல் பிரச்சாரம் மற்றும் வதந்திகள் உடனடியாக நீக்கப்படும்.' : 'Hate speech, scams, political campaigning, and commercial promotion are prohibited and removed.')}</li>
        <li><strong>${escapeHtml(lang === 'ta' ? 'பாதுகாப்பு அறிவிப்புகள்:' : 'Safety notices:')}</strong> ${escapeHtml(lang === 'ta' ? 'போக்குவரத்து மாற்றம் மற்றும் கூட்டம் குறித்த அறிவிப்புகள் அதிகாரப்பூர்வ ஆதாரத்துடன் மட்டுமே வெளியிடப்பட வேண்டும்.' : 'Crowd, closure, and traffic diversion notices must cite the organiser or an official advisory with date.')}</li>
      </ul>
    </div>
  `;
}
