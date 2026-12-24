import { t, pickLoc } from '../lib/i18n.js';
import { escapeHtml } from '../lib/sanitize.js';
import { formatIstDate, formatIstTime, formatIstDateTime } from '../lib/recurrence.js';

export function renderLoginPage({ lang, csrfToken, step = 'email', email = '', demoOtp = '', mfaRequired = false, error = '', message = '' }) {
  return `
    <h1>${escapeHtml(lang === 'ta' ? 'நிருவாகி உள்நுழைவு (ஒருமுறைக் கடவுச்சொல்)' : 'Organiser sign in (One-Time Password)')}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'உறுதிப்படுத்தப்பட்ட கோயில் குழுக்கள் மற்றும் மதிப்பாய்வாளர்கள் மட்டும் உள்நுழையலாம். பக்தர்கள் பின்தொடர கணக்கு தேவையில்லை.'
      : 'For verified temple committees, festival trusts, and moderators. Devotees never need an account to follow or subscribe.')}</p>

    ${error ? `<div class="callout callout-bad" role="alert" style="margin-bottom:1rem;">${escapeHtml(error)}</div>` : ''}
    ${message ? `<div class="callout callout-ok" role="status" style="margin-bottom:1rem;">${escapeHtml(message)}</div>` : ''}
    ${demoOtp ? `<div class="callout callout-warn" role="status" style="margin-bottom:1rem;"><strong>Demo OTP (local demo mode only):</strong> <code style="font-size:1.15rem;font-weight:700;">${escapeHtml(demoOtp)}</code></div>` : ''}

    <div class="card-grid card-grid-2">
      <div class="card">
        ${step === 'email' ? `
        <form method="post" action="/auth/request-otp" class="form-stack">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <div class="field">
            <label for="email">${escapeHtml(lang === 'ta' ? 'மின்னஞ்சல்' : 'Official email')}</label>
            <input id="email" name="email" type="email" required value="${escapeHtml(email)}" placeholder="office@vairavaperumal.example">
          </div>
          <button class="btn btn-primary" type="submit">${escapeHtml(lang === 'ta' ? 'OTP அனுப்பு' : 'Request one-time password')}</button>
        </form>
        <div class="callout callout-info" style="margin-top:1rem;font-size:0.86rem;">
          <strong>Demo accounts:</strong><br>
          Organiser: <code>office@vairavaperumal.example</code><br>
          Organiser: <code>trust@neelaamman.example</code><br>
          Moderator / Admin: <code>admin@koyilkalam.example</code>
        </div>` : `
        <form method="post" action="/auth/verify-otp" class="form-stack">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <input type="hidden" name="email" value="${escapeHtml(email)}">
          <div class="field">
            <label for="otp">${escapeHtml(lang === 'ta' ? '6 இலக்க OTP குறியீடு' : '6-digit OTP code')}</label>
            <input id="otp" name="otp" type="text" inputmode="numeric" pattern="[0-9]{6}" required autofocus>
          </div>
          ${mfaRequired ? `
          <div class="field">
            <label for="totp">${escapeHtml(lang === 'ta' ? 'MFA குறியீடு (TOTP)' : 'Optional MFA / Authenticator code')}</label>
            <input id="totp" name="totp" type="text" inputmode="numeric" pattern="[0-9]{6}" required>
          </div>` : ''}
          <button class="btn btn-primary" type="submit">${escapeHtml(lang === 'ta' ? 'சரிபார்த்து உள்நுழை' : 'Verify & sign in')}</button>
          <a class="btn btn-secondary btn-sm" href="/auth/login">${escapeHtml(t(lang, 'common.back'))}</a>
        </form>`}
      </div>

      <div class="card">
        <h2>${escapeHtml(lang === 'ta' ? 'உங்கள் கோயிலை உரிமைகோர / சேர்க்க' : 'Claim or register your organisation')}</h2>
        <p style="font-size:0.92rem;color:var(--ink-muted);">${escapeHtml(lang === 'ta'
          ? 'எழுத்துப்பூர்வ அனுமதி, அதிகாரப்பூர்வ மின்னஞ்சல் அல்லது தொலைபேசி அழைப்பின் மூலம் நிர்வாகி உறுதிப்படுத்துவார்.'
          : 'Submit a claim with written permission, callback verification, or official email. Nothing goes live as verified until an admin confirms authority.')}</p>
        <a class="btn btn-secondary" href="/auth/claim">${escapeHtml(lang === 'ta' ? 'உரிமைகோரல் படிவம்' : 'Open claim form')}</a>
      </div>
    </div>
  `;
}

export function renderClaimPage({ lang, csrfToken, orgs = [], error = '', message = '' }) {
  return `
    <h1>${escapeHtml(lang === 'ta' ? 'கோயில் / விழாக்குழு உரிமைகோரல்' : 'Organiser claim & consent form')}</h1>
    <p class="page-lead">${escapeHtml(lang === 'ta'
      ? 'உங்கள் அமைப்பின் அனுமதிப் பதிவு உருவாக்கப்பட்டு, மதிப்பாய்வாளர் உறுதிப்படுத்திய பின்னரே வெளியிடப்படும்.'
      : 'We never publish a temple’s schedule without its consent. Verification status and permission date are recorded for every organiser.')}</p>
    ${error ? `<div class="callout callout-bad" style="margin-bottom:1rem;">${escapeHtml(error)}</div>` : ''}
    ${message ? `<div class="callout callout-ok" style="margin-bottom:1rem;">${escapeHtml(message)}</div>` : ''}
    <form method="post" action="/auth/claim" class="card form-stack">
      <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
      <div class="field">
        <label for="org_id">${escapeHtml(lang === 'ta' ? 'ஏற்கனவே உள்ள அமைப்பு (இருப்பின்)' : 'Existing listing (optional)')}</label>
        <select id="org_id" name="org_id">
          <option value="">${escapeHtml(lang === 'ta' ? 'புதிய அமைப்பு' : 'New organisation')}</option>
          ${orgs.map((o) => `<option value="${o.id}">${escapeHtml(pickLoc(o, 'name', lang))}</option>`).join('')}
        </select>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="org_name_en">Organisation name (English) *</label>
          <input id="org_name_en" name="org_name_en" type="text" required>
        </div>
        <div class="field">
          <label for="org_name_ta">நிறுவனத்தின் பெயர் (தமிழ்)</label>
          <input id="org_name_ta" name="org_name_ta" type="text">
        </div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="org_type">Type *</label>
          <select id="org_type" name="org_type">
            <option value="temple">Temple</option>
            <option value="festival_committee">Festival committee</option>
            <option value="trust">Trust</option>
            <option value="church">Church</option>
            <option value="mosque">Mosque</option>
            <option value="gurudwara">Gurudwara</option>
            <option value="community_hall">Community hall</option>
          </select>
        </div>
        <div class="field">
          <label for="area_en">Area *</label>
          <input id="area_en" name="area_en" type="text" required placeholder="Mylapore">
        </div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="requester_name">Your name & role *</label>
          <input id="requester_name" name="requester_name" type="text" required>
        </div>
        <div class="field">
          <label for="requester_email">Official email *</label>
          <input id="requester_email" name="requester_email" type="email" required>
        </div>
      </div>
      <div class="form-row-2">
        <div class="field">
          <label for="requester_phone">Callback phone</label>
          <input id="requester_phone" name="requester_phone" type="text">
        </div>
        <div class="field">
          <label for="verification_method_requested">Preferred verification method</label>
          <select id="verification_method_requested" name="verification_method_requested">
            <option value="written_permission">Written permission letter</option>
            <option value="official_email">Official email domain</option>
            <option value="callback">Verification callback</option>
          </select>
        </div>
      </div>
      <div class="field">
        <label for="evidence_note">Evidence / permission reference</label>
        <textarea id="evidence_note" name="evidence_note" placeholder="Committee letter reference or trust office hours for callback."></textarea>
      </div>
      <label class="checkbox-row">
        <input type="checkbox" name="permission_statement" value="1" required>
        <span>I confirm I am authorised by the committee/trust and give consent to publish schedules here (no donations or payments handled).</span>
      </label>
      <div><button class="btn btn-primary" type="submit">${escapeHtml(lang === 'ta' ? 'உரிமைகோரலைச் சமர்ப்பி' : 'Submit claim for verification')}</button></div>
    </form>
  `;
}

export function renderDashboardPage({ lang, user, org, events = [], unverifiedEvents = [], csrfToken, posterResult = null, message = '', error = '', mfaSetupSecret = '' }) {
  return `
    <div class="btn-row" style="justify-content:space-between;align-items:baseline;">
      <div>
        <h1>${escapeHtml(t(lang, 'nav.dashboard'))}: ${escapeHtml(org ? pickLoc(org, 'name', lang) : user.name)}</h1>
        <p class="page-lead" style="margin-bottom:0.4rem;">
          Signed in as <strong>${escapeHtml(user.name)}</strong> (${escapeHtml(user.role)})
          ${org ? ` · Permission: <strong>${escapeHtml(org.permission_status)}</strong> (${escapeHtml(org.permission_date || '—')})` : ''}
        </p>
      </div>
      <div class="btn-row">
        ${user.role === 'admin' ? `<a class="btn btn-secondary btn-sm" href="/moderation">${escapeHtml(t(lang, 'nav.moderation'))}</a>` : ''}
        <form method="post" action="/auth/logout">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <button class="btn btn-secondary btn-sm" type="submit">${escapeHtml(lang === 'ta' ? 'வெளியேறு' : 'Sign out')}</button>
        </form>
      </div>
    </div>

    ${message ? `<div class="callout callout-ok" style="margin:0.75rem 0;">${escapeHtml(message)}</div>` : ''}
    ${error ? `<div class="callout callout-bad" style="margin:0.75rem 0;">${escapeHtml(error)}</div>` : ''}

    ${!org ? `<div class="callout callout-info" style="margin-top:1rem;">Admin account: visit <a href="/moderation">Moderation queue</a> to review claims, reports, and organiser permissions.</div>` : `
    <div class="tabs-bar" style="margin-top:1rem;">
      <a class="btn btn-primary btn-sm" href="#add-event">+ Add event</a>
      <a class="btn btn-secondary btn-sm" href="#daily-template">Daily pooja template</a>
      <a class="btn btn-secondary btn-sm" href="#bulk-festival">Bulk festival entry</a>
      <a class="btn btn-secondary btn-sm" href="#poster-helper">Poster-to-event helper</a>
      <a class="btn btn-secondary btn-sm" href="#mfa-security">MFA security</a>
      <a class="btn btn-secondary btn-sm" href="/orgs/${escapeHtml(org.slug)}/notice">Print notice board</a>
    </div>

    ${unverifiedEvents.length > 0 ? `
    <section class="card" style="margin-bottom:1.25rem;border-color:var(--unver-border);">
      <h2>Pending community curator submissions (${unverifiedEvents.length})</h2>
      <p style="font-size:0.88rem;color:var(--ink-muted);">Confirming promotes the entry to verified and adds it to public calendar feeds.</p>
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Event</th><th>Time</th><th>Source</th><th>Action</th></tr></thead><tbody>
        ${unverifiedEvents.map((ev) => `<tr>
          <td><strong>${escapeHtml(ev.title_en)}</strong><br>${escapeHtml(ev.title_ta)}</td>
          <td>${escapeHtml(formatIstDate(ev.start_at, 'en'))} ${escapeHtml(formatIstTime(ev.start_at, 'en'))}</td>
          <td>${escapeHtml(ev.source_label)}<br><small>${escapeHtml(ev.publisher_name)}</small></td>
          <td>
            <div class="btn-row">
              <form method="post" action="/dashboard/events/${ev.id}/confirm"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><button class="btn btn-primary btn-sm" type="submit">Confirm</button></form>
              <form method="post" action="/dashboard/events/${ev.id}/remove"><input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}"><button class="btn btn-danger btn-sm" type="submit">Reject</button></form>
            </div>
          </td>
        </tr>`).join('')}
      </tbody></table></div>
    </section>` : ''}

    <section class="card" style="margin-bottom:1.25rem;">
      <h2>Published events (${events.length})</h2>
      <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Title</th><th>Schedule (IST)</th><th>Status / SEQ</th><th>Actions</th></tr></thead><tbody>
        ${events.map((ev) => `<tr>
          <td><a href="/events/${ev.id}"><strong>${escapeHtml(ev.title_en)}</strong></a><br><small>${escapeHtml(ev.title_ta)}</small></td>
          <td>${escapeHtml(formatIstDate(ev.start_at, 'en'))}<br>${escapeHtml(formatIstTime(ev.start_at, 'en'))} – ${escapeHtml(formatIstTime(ev.end_at, 'en'))}${ev.recurrence_rule ? `<br><small>${escapeHtml(ev.recurrence_rule)}</small>` : ''}</td>
          <td><span class="badge ${ev.status === 'cancelled' ? 'badge-cancelled' : ev.status === 'changed' ? 'badge-changed' : 'badge-verified'}">${escapeHtml(ev.status)}</span> SEQ ${ev.sequence_num}</td>
          <td>
            <div class="btn-row">
              <a class="btn btn-secondary btn-sm" href="/dashboard/events/${ev.id}/edit">Edit / Change</a>
              ${ev.status !== 'cancelled' ? `
              <form method="post" action="/dashboard/events/${ev.id}/cancel">
                <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
                <input type="hidden" name="reason_en" value="Cancelled by organiser committee.">
                <button class="btn btn-danger btn-sm" type="submit">Cancel event</button>
              </form>` : ''}
            </div>
          </td>
        </tr>`).join('')}
      </tbody></table></div>
    </section>

    <section class="card" id="add-event" style="margin-bottom:1.25rem;">
      <h2>Add new event</h2>
      <form method="post" action="/dashboard/events" class="form-stack">
        <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
        <div class="form-row-2">
          <div class="field"><label>Title (English) *</label><input name="title_en" type="text" required value="${escapeHtml(posterResult?.draft?.title_en || '')}"></div>
          <div class="field"><label>தலைப்பு (தமிழ்)</label><input name="title_ta" type="text" value="${escapeHtml(posterResult?.draft?.title_ta || '')}"></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label>Category *</label>
            <select name="category">
              ${['daily_pooja', 'special_pooja', 'festival_day', 'procession', 'annadhanam', 'cultural', 'discourse', 'closure', 'other'].map((c) => `<option value="${c}"${posterResult?.draft?.category === c ? ' selected' : ''}>${c.replace(/_/g, ' ')}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Date (IST) *</label><input name="date" type="date" required value="${escapeHtml(posterResult?.draft?.date || '')}"></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label>Start time *</label><input name="start_time" type="time" required value="${escapeHtml(posterResult?.draft?.start_time || '06:30')}"></div>
          <div class="field"><label>End time *</label><input name="end_time" type="time" required value="${escapeHtml(posterResult?.draft?.end_time || '07:30')}"></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label>Venue (English)</label><input name="venue_en" type="text" value="${escapeHtml(posterResult?.draft?.venue_en || '')}"></div>
          <div class="field"><label>இடம் (தமிழ்)</label><input name="venue_ta" type="text" value="${escapeHtml(posterResult?.draft?.venue_ta || '')}"></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label>Recurrence RRULE (optional)</label><input name="recurrence_rule" type="text" placeholder="FREQ=DAILY or FREQ=WEEKLY;BYDAY=FR"></div>
          <div class="field"><label>Exception dates (YYYY-MM-DD, comma separated)</label><input name="recurrence_exceptions" type="text" placeholder="2026-12-28"></div>
        </div>
        <div class="form-row-2">
          <div class="field"><label>Notes (English)</label><textarea name="notes_en">${escapeHtml(posterResult?.draft?.notes_en || '')}</textarea></div>
          <div class="field"><label>குறிப்புகள் (தமிழ்)</label><textarea name="notes_ta">${escapeHtml(posterResult?.draft?.notes_ta || '')}</textarea></div>
        </div>
        <div class="field"><label>Entry / booking info (plain text only — no payment links)</label><input name="entry_info_en" type="text" placeholder="Free entry. No booking required."></div>
        <label class="checkbox-row"><input type="checkbox" name="is_outdoor" value="1"><span>Outdoor event (enables weather note)</span></label>
        <div><button class="btn btn-primary" type="submit">Publish verified event</button></div>
      </form>
    </section>

    <div class="card-grid card-grid-2">
      <section class="card" id="daily-template">
        <h2>Daily pooja schedule template</h2>
        <p style="font-size:0.88rem;color:var(--ink-muted);">Adds standard recurring morning, noon, and evening pooja entries that you can adjust anytime.</p>
        <form method="post" action="/dashboard/templates/daily-pooja" class="form-stack">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <div class="field"><label>Start date</label><input name="start_date" type="date" required></div>
          <button class="btn btn-secondary" type="submit">Apply 3-slot daily pooja template</button>
        </form>
      </section>

      <section class="card" id="bulk-festival">
        <h2>Bulk festival entry</h2>
        <p style="font-size:0.88rem;color:var(--ink-muted);">One line per day: <code>day|YYYY-MM-DD|HH:MM|HH:MM|Title EN|Title TA|category</code></p>
        <form method="post" action="/dashboard/events/bulk" class="form-stack">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <textarea name="bulk_lines" placeholder="1|2026-12-25|07:00|09:00|Day 1 Flag Hoisting|நாள் 1 கொடியேற்றம்|festival_day"></textarea>
          <button class="btn btn-secondary" type="submit">Create bulk festival events</button>
        </form>
      </section>
    </div>

    <section class="card section-gap" id="poster-helper">
      <h2>Poster-to-event helper (confirmation required)</h2>
      <p style="font-size:0.88rem;color:var(--ink-muted);">Paste OCR / notice text or upload a poster image (metadata automatically stripped). Never auto-publishes — results fill the Add Event form above for mandatory organiser confirmation. Optional AI assist is OFF by default.</p>
      <form method="post" action="/dashboard/poster-parse" enctype="multipart/form-data" class="form-stack">
        <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
        <div class="field"><label>Poster / notice text (untrusted OCR input)</label><textarea name="poster_text" placeholder="Pradosham Special Pooja&#10;26/12/2026 5:30 pm to 7:00 pm&#10;Venue: Nandi Mandapam"></textarea></div>
        <div class="field"><label>Optional poster image (PNG/JPEG/WebP, max 2 MB, EXIF stripped)</label><input name="poster_image" type="file" accept="image/png,image/jpeg,image/webp"></div>
        <div><button class="btn btn-secondary" type="submit">Extract draft for review</button></div>
      </form>
      ${posterResult ? `
      <div class="callout callout-warn" style="margin-top:0.85rem;">
        <strong>Draft ready — review the Add Event form above before publishing.</strong>
        <ul style="margin:0.4rem 0 0;">${posterResult.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
        <p style="font-size:0.82rem;margin:0.4rem 0 0;">AI used: ${posterResult.aiUsed ? 'Yes' : 'No (deterministic parser only)'} · Payload preview: <code>${escapeHtml(posterResult.aiPayloadPreview.payload.slice(0, 120))}</code></p>
      </div>` : ''}
    </section>

    <div class="card-grid card-grid-2 section-gap">
      <section class="card" id="mfa-security">
        <h2>Optional MFA (TOTP authenticator)</h2>
        ${user.mfa_enabled ? `<div class="callout callout-ok">MFA is enabled on this account.</div>` : `
        <p style="font-size:0.88rem;color:var(--ink-muted);">Add an extra 6-digit authenticator code step to OTP login.</p>
        ${mfaSetupSecret ? `<p>Secret key (add to authenticator app): <code style="font-weight:700;">${escapeHtml(mfaSetupSecret)}</code></p>` : ''}
        <form method="post" action="/dashboard/mfa/enable">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <button class="btn btn-secondary btn-sm" type="submit">Enable TOTP MFA</button>
        </form>`}
      </section>

      <section class="card" style="border-color:var(--bad-border);">
        <h2>One-click removal on request</h2>
        <p style="font-size:0.88rem;color:var(--ink-muted);">Withdraw consent and immediately hide this organisation and all its schedules from public listings and calendar feeds.</p>
        <form method="post" action="/dashboard/org/remove">
          <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
          <button class="btn btn-danger btn-sm" type="submit">Withdraw consent &amp; remove schedule</button>
        </form>
      </section>
    </div>`}
  `;
}

export function renderEditEventPage({ lang, event, csrfToken }) {
  const startDate = String(event.start_at).slice(0, 10);
  const startTime = String(event.start_at).slice(11, 16);
  const endTime = String(event.end_at).slice(11, 16);
  return `
    <p><a href="/dashboard">← Back to dashboard</a></p>
    <h1>Edit &amp; track change: ${escapeHtml(event.title_en)}</h1>
    <p class="page-lead">Saving creates a visible change note, increments iCalendar SEQUENCE (currently ${event.sequence_num}), and keeps the previous version recorded as superseded.</p>
    <form method="post" action="/dashboard/events/${event.id}/edit" class="card form-stack">
      <input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
      <div class="form-row-2">
        <div class="field"><label>Title (English) *</label><input name="title_en" type="text" required value="${escapeHtml(event.title_en)}"></div>
        <div class="field"><label>தலைப்பு (தமிழ்)</label><input name="title_ta" type="text" value="${escapeHtml(event.title_ta)}"></div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Date (IST) *</label><input name="date" type="date" required value="${escapeHtml(startDate)}"></div>
        <div class="field"><label>Status</label>
          <select name="status">
            <option value="scheduled"${event.status === 'scheduled' ? ' selected' : ''}>Scheduled</option>
            <option value="changed"${event.status === 'changed' ? ' selected' : ''}>Changed</option>
            <option value="cancelled"${event.status === 'cancelled' ? ' selected' : ''}>Cancelled</option>
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Start time *</label><input name="start_time" type="time" required value="${escapeHtml(startTime)}"></div>
        <div class="field"><label>End time *</label><input name="end_time" type="time" required value="${escapeHtml(endTime)}"></div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Venue (English)</label><input name="venue_en" type="text" value="${escapeHtml(event.venue_en)}"></div>
        <div class="field"><label>இடம் (தமிழ்)</label><input name="venue_ta" type="text" value="${escapeHtml(event.venue_ta)}"></div>
      </div>
      <div class="form-row-2">
        <div class="field"><label>Visible change reason (English) *</label><input name="change_reason_en" type="text" required placeholder="e.g. Changed from 6:30 pm to 7:00 pm due to procession"></div>
        <div class="field"><label>மாற்றக் காரணம் (தமிழ்)</label><input name="change_reason_ta" type="text"></div>
      </div>
      <div class="field"><label>Exception dates (YYYY-MM-DD, comma separated)</label><input name="recurrence_exceptions" type="text" value="${escapeHtml(event.recurrence_exceptions || '')}"></div>
      <div><button class="btn btn-primary" type="submit">Save change &amp; update feeds</button></div>
    </form>
  `;
}
