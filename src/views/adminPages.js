import { t, pickLoc } from '../lib/i18n.js';
import { escapeHtml } from '../lib/sanitize.js';
import { formatIstDateTime } from '../lib/recurrence.js';

export function renderCuratorSubmitPage({ lang, csrfToken, orgs = [], message = '', error = '' }) {
  return `
    <h1>${escapeHtml(lang === 'ta' ? 'சமூகப் பங்களிப்பாளர் சமர்ப்பிப்பு' : 'Community curator submission')}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'அறிவிப்புப் பலகை புகைப்படம் மற்றும் ஆதார இணைப்புடன் நிகழ்வைச் சமர்ப்பிக்கலாம். கோயில் நிருவாகி உறுதிப்படுத்தும் வரை இது "உறுதிப்படுத்தப்படாதது" எனக் காட்டப்பட்டு இயல்புநிலை ஊட்டங்களில் மறைக்கப்படும்.'
      : 'Submit a schedule from a public notice board with a source link and optional photo. Entries appear labelled “Unverified” and stay hidden from default calendar feeds until the organiser confirms.')}</p>
    ${error ? `<div class="callout callout-bad" style="margin-bottom:1rem;">${escapeHtml(error)}</div>` : ''}
    ${message ? `<div class="callout callout-ok" style="margin-bottom:1rem;">${escapeHtml(message)}</div>` : ''}
    <form method="post" action="/submit" enctype="multipart/form-data" class="card form-stack">
      <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
      <div class="field">
        <label for="org_id">${escapeHtml(t(lang, 'nav.organisations'))} *</label>
        <select id="org_id" name="org_id" required>
          ${orgs.map((o) => `<option value="${o.id}">${escapeHtml(pickLoc(o, 'name', lang))}</option>`).join('')}
        </select>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Title (English) *</label><input name="title_en" type="text" required></div>
        <div class="field"><label>தலைப்பு (தமிழ்)</label><input name="title_ta" type="text"></div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Date (IST) *</label><input name="date" type="date" required></div>
        <div class="field"><label>Category</label>
          <select name="category">
            ${['daily_pooja', 'special_pooja', 'festival_day', 'procession', 'annadhanam', 'cultural', 'discourse', 'closure', 'other'].map((c) => `<option value="${c}">${escapeHtml(t(lang, `categories.${c}`))}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Start time *</label><input name="start_time" type="time" required value="18:00"></div>
        <div class="field"><label>End time *</label><input name="end_time" type="time" required value="19:30"></div>
      </div>
      <div class="field"><label>Source link (https://) *</label><input name="source_url" type="url" required placeholder="https://example.org/notice"></div>
      <div class="field"><label>Photo of notice board (PNG/JPEG/WebP, max 2 MB — avoid devotees/children, EXIF stripped)</label><input name="notice_image" type="file" accept="image/png,image/jpeg,image/webp"></div>
      <div class="field"><label>Your name (curator attribution)</label><input name="publisher_name" type="text" placeholder="Community volunteer"></div>
      <div class="field"><label>Notes</label><textarea name="notes_en"></textarea></div>
      <div><button class="btn btn-primary" type="submit">${escapeHtml(lang === 'ta' ? 'உறுதிப்படுத்தலுக்குச் சமர்ப்பி' : 'Submit as unverified')}</button></div>
    </form>
  `;
}

export function renderReportPage({ lang, csrfToken, targetType = 'event', targetId = '', message = '', error = '' }) {
  return `
    <h1>${escapeHtml(t(lang, 'home.reportIssue'))}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'தவறான நேரம், போலி நிகழ்வு, நன்கொடை மோசடி, வெறுப்புப் பேச்சு அல்லது அரசியல் பிரச்சாரத்தைப் புகாரளிக்கவும்.'
      : 'Report outdated timings, fake events, donation scams, political campaigning, hate speech, or privacy concerns.')}</p>
    ${error ? `<div class="callout callout-bad" style="margin-bottom:1rem;">${escapeHtml(error)}</div>` : ''}
    ${message ? `<div class="callout callout-ok" style="margin-bottom:1rem;">${escapeHtml(message)}</div>` : ''}
    <form method="post" action="/report" class="card form-stack">
      <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
      <input type="hidden" name="target_type" value="${escapeHtml(targetType)}">
      <input type="hidden" name="target_id" value="${escapeHtml(targetId)}">
      <div class="field">
        <label for="reason">Reason *</label>
        <select id="reason" name="reason">
          <option value="outdated">Outdated timing / venue</option>
          <option value="fake">Fake or unauthorised event</option>
          <option value="scam">Donation / payment scam</option>
          <option value="political">Political campaigning</option>
          <option value="hate">Hate speech or harassment</option>
          <option value="commercial">Commercial promotion / ad</option>
          <option value="privacy">Privacy / devotee photo concern</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div class="field"><label>Details *</label><textarea name="details" required placeholder="Explain what is outdated or violates guidelines."></textarea></div>
      <div class="field"><label>Optional note</label><input name="reporter_note" type="text"></div>
      <div><button class="btn btn-primary" type="submit">Submit report</button></div>
    </form>
  `;
}

export function renderModerationPage({ lang, csrfToken, claims = [], reports = [], users = [], audit = [], message = '' }) {
  return `
    <h1>${escapeHtml(t(lang, 'nav.moderation'))} &amp; Audit log</h1>
    ${message ? `<div class="callout callout-ok" style="margin-bottom:1rem;">${escapeHtml(message)}</div>` : ''}

    <section class="card" style="margin-bottom:1.25rem;">
      <h2>Pending organiser claims (${claims.length})</h2>
      ${claims.length === 0 ? '<p style="color:var(--ink-muted);">No pending claims.</p>' : `
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Organisation</th><th>Requester</th><th>Method</th><th>Action</th></tr></thead><tbody>
        ${claims.map((c) => `<tr>
          <td><strong>${escapeHtml(c.org_name_en)}</strong><br>${escapeHtml(c.area_en)} · ${escapeHtml(c.org_type)}</td>
          <td>${escapeHtml(c.requester_name)}<br><small>${escapeHtml(c.requester_email)}</small></td>
          <td>${escapeHtml(c.verification_method_requested)}<br><small>${escapeHtml(c.evidence_note)}</small></td>
          <td>
            <div class="btn-row">
              <form method="post" action="/moderation/claims/${c.id}/approve"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><button class="btn btn-primary btn-sm" type="submit">Verify &amp; approve</button></form>
              <form method="post" action="/moderation/claims/${c.id}/reject"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><button class="btn btn-danger btn-sm" type="submit">Reject</button></form>
            </div>
          </td>
        </tr>`).join('')}
      </tbody></table></div>`}
    </section>

    <section class="card" style="margin-bottom:1.25rem;">
      <h2>Open reports (${reports.length})</h2>
      ${reports.length === 0 ? '<p style="color:var(--ink-muted);">No open reports.</p>' : `
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Target</th><th>Reason</th><th>Details</th><th>Action</th></tr></thead><tbody>
        ${reports.map((r) => `<tr>
          <td>${escapeHtml(r.target_type)} #${r.target_id}</td>
          <td><span class="badge badge-changed">${escapeHtml(r.reason)}</span></td>
          <td>${escapeHtml(r.details)}</td>
          <td>
            <div class="btn-row">
              <form method="post" action="/moderation/reports/${r.id}/resolve"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><input type="hidden" name="takedown" value="1"><button class="btn btn-danger btn-sm" type="submit">Take down &amp; resolve</button></form>
              <form method="post" action="/moderation/reports/${r.id}/resolve"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><button class="btn btn-secondary btn-sm" type="submit">Dismiss</button></form>
            </div>
          </td>
        </tr>`).join('')}
      </tbody></table></div>`}
    </section>

    <section class="card" style="margin-bottom:1.25rem;">
      <h2>Organiser accounts &amp; instant revocation</h2>
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>
        ${users.map((u) => `<tr>
          <td>${escapeHtml(u.name)}</td>
          <td>${escapeHtml(u.email)}</td>
          <td>${escapeHtml(u.role)}</td>
          <td>${u.revoked ? '<span class="badge badge-cancelled">Revoked</span>' : '<span class="badge badge-verified">Active</span>'}</td>
          <td>
            ${!u.revoked && u.role !== 'admin' ? `<form method="post" action="/moderation/users/${u.id}/revoke"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><button class="btn btn-danger btn-sm" type="submit">Revoke now</button></form>` : '—'}
          </td>
        </tr>`).join('')}
      </tbody></table></div>
    </section>

    <section class="card">
      <h2>Audit log (recent ${audit.length} actions)</h2>
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Summary</th></tr></thead><tbody>
        ${audit.map((a) => `<tr>
          <td>${escapeHtml(formatIstDateTime(a.created_at, lang))}</td>
          <td>${escapeHtml(a.actor_name)} (${escapeHtml(a.actor_role)})</td>
          <td><code>${escapeHtml(a.action)}</code></td>
          <td>${escapeHtml(a.summary)}</td>
        </tr>`).join('')}
      </tbody></table></div>
    </section>
  `;
}

export function renderValidatorPage({ lang, reports = [] }) {
  return `
    <h1>RFC 5545 Calendar Feed Validator</h1>
    <p class="page-lead">Live validation results across active organisation, festival, and area iCalendar feeds.</p>
    <div class="callout callout-info" style="margin-bottom:1rem;">${escapeHtml(t(lang, 'feeds.refreshNote'))}</div>
    <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Feed</th><th>Result</th><th>Events</th><th>Cancelled</th><th>Recurring</th><th>Errors</th></tr></thead><tbody>
      ${reports.map((r) => `<tr>
        <td><a href="${escapeHtml(r.url)}">${escapeHtml(r.name)}</a></td>
        <td><span class="badge ${r.valid ? 'badge-verified' : 'badge-cancelled'}">${r.valid ? 'PASS' : 'FAIL'}</span></td>
        <td>${r.stats.eventCount}</td>
        <td>${r.stats.cancelledCount}</td>
        <td>${r.stats.recurringCount}</td>
        <td>${r.errors.length === 0 ? 'None' : escapeHtml(r.errors.join('; '))}</td>
      </tr>`).join('')}
    </tbody></table></div>
  `;
}

export function renderEvaluationPage({ lang, summary }) {
  return `
    <h1>${escapeHtml(t(lang, 'nav.pilot'))} &amp; Readiness Dashboard</h1>
    <p class="page-lead">Aggregate counts only (privacy-preserving). Tracks readiness across pilot organisers, feed validation, staleness detection, and safety checks.</p>
    <div class="card-grid card-grid-2">
      <div class="card">
        <h2>Live aggregate counts</h2>
        <dl class="info-dl">
          <dt>Verified organisations</dt><dd>${summary.verifiedOrgs}</dd>
          <dt>Published events</dt><dd>${summary.publishedEvents}</dd>
          <dt>Schedule changes logged</dt><dd>${summary.changeCount}</dd>
          <dt>Cancellations propagated</dt><dd>${summary.cancelledCount}</dd>
          <dt>Unverified curator items</dt><dd>${summary.unverifiedCount}</dd>
          <dt>Total follow links (anon)</dt><dd>${summary.followCount}</dd>
          <dt>Share card stale views caught</dt><dd>${summary.staleCardViews} / ${summary.totalCardViews}</dd>
          <dt>Open outdated/safety reports</dt><dd>${summary.openReports}</dd>
        </dl>
      </div>
      <div class="card">
        <h2>Automated verification summary</h2>
        <dl class="info-dl">
          <dt>iCalendar validator</dt><dd>${summary.icalPassRate}</dd>
          <dt>Third-party trackers</dt><dd>0 (strict CSP self-only)</dd>
          <dt>Payment flows</dt><dd>0 (prohibited by policy)</dd>
          <dt>Pilot requirement</dt><dd>Ready for 5+ organisers / 8 weeks (run <code>npm run eval</code>)</dd>
        </dl>
      </div>
    </div>
    <section class="card section-gap">
      <h2>Pilot evaluation checklist &amp; known limits</h2>
      <p>This repository ships with automated unit/integration tests and fictional demo data. Live field metrics (8-week pilot with 5+ real committees, 50-event accuracy audit per organiser, 10-devotee usability sessions, and cross-client calendar refresh tests across Google Calendar, Apple Calendar, Outlook, and Thunderbird) must be executed with real participating temples before production claims.</p>
    </section>
  `;
}
