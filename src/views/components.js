import { t, pickLoc } from '../lib/i18n.js';
import { escapeHtml, sanitizeUrl } from '../lib/sanitize.js';
import { formatIstDate, formatIstTime, formatIstDateTime } from '../lib/recurrence.js';

export function renderStatusBadges(ev, lang) {
  const badges = [];
  if (ev.verification_state === 'verified') {
    badges.push(`<span class="badge badge-verified">✓ ${escapeHtml(t(lang, 'status.verified'))}</span>`);
  } else {
    badges.push(`<span class="badge badge-unverified">! ${escapeHtml(t(lang, 'status.unverified'))}</span>`);
  }
  if (ev.status === 'changed') {
    badges.push(`<span class="badge badge-changed">${escapeHtml(t(lang, 'status.changed'))}</span>`);
  } else if (ev.status === 'cancelled') {
    badges.push(`<span class="badge badge-cancelled">${escapeHtml(t(lang, 'status.cancelled'))}</span>`);
  }
  if (ev.festival_day) {
    badges.push(`<span class="badge badge-festival">${escapeHtml(t(lang, 'home.dayNumber', { n: ev.festival_day }))}</span>`);
  }
  if (ev.is_fictional) {
    badges.push(`<span class="badge badge-fictional">${escapeHtml(t(lang, 'common.fictionalBadge'))}</span>`);
  }
  return `<div class="badge-row">${badges.join('')}</div>`;
}

export function renderEventCard(ev, lang, opts = {}) {
  const startIso = ev.occurrence_start_at || ev.start_at;
  const endIso = ev.occurrence_end_at || ev.end_at;
  const title = pickLoc(ev, 'title', lang);
  const altTitle = lang === 'ta' ? ev.title_en : ev.title_ta;
  const orgName = lang === 'ta' ? (ev.org_name_ta || ev.org_name_en) : (ev.org_name_en || ev.org_name_ta);
  const venue = pickLoc(ev, 'venue', lang);
  const area = lang === 'ta' ? (ev.org_area_ta || ev.org_area_en) : (ev.org_area_en || ev.org_area_ta);
  const changeReason = pickLoc(ev, 'change_reason', lang);
  const diversion = pickLoc(ev, 'diversion_notice', lang);

  const classes = ['event-card'];
  if (ev.status === 'changed') classes.push('status-changed');
  if (ev.status === 'cancelled') classes.push('status-cancelled');
  if (ev.verification_state !== 'verified') classes.push('is-unverified');

  return `
  <article class="${classes.join(' ')}">
    <div class="event-card-top">
      <div class="event-time">
        ${escapeHtml(opts.showDate ? `${formatIstDate(startIso, lang)} · ` : '')}${escapeHtml(formatIstTime(startIso, lang))} – ${escapeHtml(formatIstTime(endIso, lang))} IST
      </div>
      ${renderStatusBadges(ev, lang)}
    </div>

    <div>
      <h3 class="event-title"><a href="/events/${ev.id}">${escapeHtml(title)}</a></h3>
      ${altTitle && altTitle !== title ? `<p class="event-subtitle">${escapeHtml(altTitle)}</p>` : ''}
    </div>

    <div class="event-meta">
      ${ev.org_slug ? `<span><strong><a href="/orgs/${escapeHtml(ev.org_slug)}">${escapeHtml(orgName)}</a></strong></span>` : ''}
      ${area ? `<span>${escapeHtml(area)}</span>` : ''}
      <span>${escapeHtml(t(lang, `categories.${ev.category}`))}</span>
      ${venue ? `<span>${escapeHtml(venue)}</span>` : ''}
      ${ev.distance_km !== undefined ? `<span>${escapeHtml(ev.distance_km.toFixed(1))} km</span>` : ''}
    </div>

    ${ev.verification_state !== 'verified' ? `
    <div class="callout callout-unver">${escapeHtml(t(lang, 'home.unverifiedWarning'))}</div>` : ''}

    ${ev.status === 'changed' && changeReason ? `
    <div class="callout callout-warn"><strong>${escapeHtml(t(lang, 'status.changed'))}:</strong> ${escapeHtml(changeReason)}</div>` : ''}

    ${ev.status === 'cancelled' ? `
    <div class="callout callout-bad"><strong>${escapeHtml(t(lang, 'status.cancelled'))}:</strong> ${escapeHtml(changeReason || t(lang, 'home.cancelledWarning'))}</div>` : ''}

    ${diversion ? `
    <div class="callout callout-info">
      <strong>${escapeHtml(t(lang, 'home.officialDiversion'))}:</strong> ${escapeHtml(diversion)}
      ${ev.diversion_source_name ? `<br><small>${escapeHtml(t(lang, 'common.source'))}: ${ev.diversion_source_url ? `<a href="${escapeHtml(sanitizeUrl(ev.diversion_source_url))}" rel="noopener noreferrer">${escapeHtml(ev.diversion_source_name)}</a>` : escapeHtml(ev.diversion_source_name)}${ev.diversion_verified_date ? ` (${escapeHtml(formatIstDate(ev.diversion_verified_date, lang))})` : ''}</small>` : ''}
    </div>` : ''}

    <div class="event-card-footer">
      <span>${escapeHtml(t(lang, 'common.lastUpdated'))}: ${escapeHtml(formatIstDateTime(ev.updated_at, lang))}</span>
      <div class="btn-row">
        <a class="btn btn-secondary btn-sm" href="/events/${ev.id}#share">${escapeHtml(t(lang, 'home.shareCard'))}</a>
        <a class="btn btn-secondary btn-sm" href="/events/${ev.id}">${escapeHtml(t(lang, 'common.viewDetails'))}</a>
      </div>
    </div>
  </article>`;
}

export function renderPanchangamStrip(panch, lang) {
  if (!panch) return '';
  const tithi = lang === 'ta' ? panch.tithi_ta : panch.tithi_en;
  const paksha = lang === 'ta' ? panch.paksha_ta : panch.paksha_en;
  const nakshatra = lang === 'ta' ? panch.nakshatra_ta : panch.nakshatra_en;
  const notable = (panch.notableObservances || []).map((n) => (lang === 'ta' ? n.ta : n.en)).join(', ');

  return `
  <section class="panchangam-strip" aria-label="${escapeHtml(t(lang, 'home.panchangamHeading'))}">
    <div class="panchangam-main">
      <strong>${escapeHtml(t(lang, 'home.panchangamHeading'))}</strong>
      <span class="badge badge-ref">${escapeHtml(t(lang, 'home.referenceOnly'))}</span>
      <span>${escapeHtml(formatIstDate(panch.date, lang))}</span>
      <span>${escapeHtml(tithi)} (${escapeHtml(paksha)})</span>
      <span>${escapeHtml(nakshatra)}</span>
      ${notable ? `<span>${escapeHtml(notable)}</span>` : ''}
    </div>
    <p class="panchangam-note">
      ${escapeHtml(t(lang, 'home.panchangamDisclaimer', {
        method: panch.meta.method,
        ayanamsa: panch.meta.ayanamsa,
        location: panch.meta.location,
      }))}
    </p>
  </section>`;
}

export function renderFilterBar({ lang, actionPath = '/', q = '', area = '', category = '', areas = [], showUnverifiedToggle = true, includeUnverified = false }) {
  const categories = ['daily_pooja', 'special_pooja', 'festival_day', 'procession', 'annadhanam', 'cultural', 'discourse', 'closure', 'other'];
  return `
  <form class="filter-panel no-print" method="get" action="${escapeHtml(actionPath)}" role="search">
    <div class="filter-grid">
      <div class="field">
        <label for="q">${escapeHtml(t(lang, 'common.search'))}</label>
        <input id="q" name="q" type="search" value="${escapeHtml(q)}" placeholder="${escapeHtml(t(lang, 'common.searchPlaceholder'))}">
      </div>
      <div class="field">
        <label for="area">${escapeHtml(t(lang, 'common.area'))}</label>
        <select id="area" name="area">
          <option value="">${escapeHtml(t(lang, 'common.allAreas'))}</option>
          ${areas.map((a) => `<option value="${escapeHtml(a.area_en)}"${area === a.area_en ? ' selected' : ''}>${escapeHtml(lang === 'ta' ? (a.area_ta || a.area_en) : a.area_en)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="category">${escapeHtml(t(lang, 'common.category'))}</label>
        <select id="category" name="category">
          <option value="">${escapeHtml(t(lang, 'common.allCategories'))}</option>
          ${categories.map((c) => `<option value="${c}"${category === c ? ' selected' : ''}>${escapeHtml(t(lang, `categories.${c}`))}</option>`).join('')}
        </select>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" type="submit">${escapeHtml(t(lang, 'common.filter'))}</button>
        ${(q || area || category) ? `<a class="btn btn-secondary" href="${escapeHtml(actionPath)}">${escapeHtml(t(lang, 'common.clearFilters'))}</a>` : ''}
      </div>
    </div>
    ${showUnverifiedToggle ? `
    <label class="checkbox-row">
      <input type="checkbox" name="unverified" value="1"${includeUnverified ? ' checked' : ''}>
      <span>${escapeHtml(t(lang, 'home.includeUnverified'))}</span>
    </label>` : ''}
  </form>`;
}

export function renderOrgCard(org, lang, { isFollowed = false, csrfToken = '', returnTo = '/orgs' } = {}) {
  const name = pickLoc(org, 'name', lang);
  const altName = lang === 'ta' ? org.name_en : org.name_ta;
  const area = pickLoc(org, 'area', lang);
  const tradition = pickLoc(org, 'deity_or_tradition', lang);
  return `
  <article class="card">
    <div class="badge-row" style="margin-bottom:0.4rem;">
      ${org.verification_status === 'verified'
        ? `<span class="badge badge-verified">✓ ${escapeHtml(t(lang, 'status.verified'))}</span>`
        : `<span class="badge badge-unverified">${escapeHtml(t(lang, `status.${org.verification_status}`))}</span>`}
      <span class="badge badge-ref">${escapeHtml(t(lang, `orgTypes.${org.type}`))}</span>
      ${org.is_fictional ? `<span class="badge badge-fictional">${escapeHtml(t(lang, 'common.fictionalBadge'))}</span>` : ''}
    </div>
    <h3><a href="/orgs/${escapeHtml(org.slug)}">${escapeHtml(name)}</a></h3>
    ${altName && altName !== name ? `<p class="event-subtitle">${escapeHtml(altName)}</p>` : ''}
    <p style="font-size:0.9rem;color:var(--ink-muted);margin:0.4rem 0;">
      ${escapeHtml(area)}${tradition ? ` · ${escapeHtml(tradition)}` : ''}
    </p>
    <div class="btn-row" style="margin-top:0.7rem;">
      <a class="btn btn-secondary btn-sm" href="/orgs/${escapeHtml(org.slug)}">${escapeHtml(t(lang, 'common.viewDetails'))}</a>
      <a class="btn btn-secondary btn-sm" href="/feeds/org/${escapeHtml(org.slug)}.ics">${escapeHtml(t(lang, 'home.calendarFeed'))}</a>
      ${csrfToken ? `
      <form method="post" action="/following/toggle" style="display:inline;">
        <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
        <input type="hidden" name="target_type" value="org">
        <input type="hidden" name="target_id" value="${org.id}">
        <input type="hidden" name="return_to" value="${escapeHtml(returnTo)}">
        <button class="btn ${isFollowed ? 'btn-primary' : 'btn-secondary'} btn-sm" type="submit">
          ${escapeHtml(isFollowed ? `✓ ${t(lang, 'home.following')}` : t(lang, 'home.follow'))}
        </button>
      </form>` : ''}
    </div>
  </article>`;
}
