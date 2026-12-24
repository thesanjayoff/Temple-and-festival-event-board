import { APP_NAME, APP_NAME_TA, CONFIG } from '../config.js';
import { t, normalizeLang } from '../lib/i18n.js';
import { escapeHtml } from '../lib/sanitize.js';

export function renderLayout({
  title = '',
  lang = 'en',
  currentPath = '/',
  queryString = '',
  content = '',
  user = null,
  noindex = false,
  showDemoBanner = CONFIG.demoMode,
  jsonLd = null,
  extraHead = '',
}) {
  const safeLang = normalizeLang(lang);
  const otherLang = safeLang === 'ta' ? 'en' : 'ta';
  const appTitle = safeLang === 'ta' ? APP_NAME_TA : APP_NAME;
  const appSub = safeLang === 'ta' ? APP_NAME : APP_NAME_TA;
  const fullTitle = title ? `${title} — ${appTitle}` : `${appTitle} (${appSub})`;

  const switchParams = new URLSearchParams(queryString || '');
  switchParams.set('lang', otherLang);
  const switchHref = `${currentPath}?${switchParams.toString()}`;

  const navItems = [
    { href: '/', label: t(safeLang, 'nav.today'), match: (p) => p === '/' || p === '/today' },
    { href: '/week', label: t(safeLang, 'nav.week'), match: (p) => p.startsWith('/week') },
    { href: '/festivals', label: t(safeLang, 'nav.festivals'), match: (p) => p.startsWith('/festivals') },
    { href: '/orgs', label: t(safeLang, 'nav.organisations'), match: (p) => p.startsWith('/orgs') },
    { href: '/map', label: t(safeLang, 'nav.map'), match: (p) => p.startsWith('/map') },
    { href: '/nearby', label: t(safeLang, 'nav.nearby'), match: (p) => p.startsWith('/nearby') },
    { href: '/following', label: t(safeLang, 'nav.following'), match: (p) => p.startsWith('/following') },
    { href: '/submit', label: t(safeLang, 'nav.submit'), match: (p) => p.startsWith('/submit') },
    { href: '/dashboard', label: t(safeLang, 'nav.dashboard'), match: (p) => p.startsWith('/dashboard') || p.startsWith('/auth') },
  ];
  if (user && user.role === 'admin' && !user.revoked) {
    navItems.push({ href: '/moderation', label: t(safeLang, 'nav.moderation'), match: (p) => p.startsWith('/moderation') });
  }

  return `<!DOCTYPE html>
<html lang="${safeLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="theme-color" content="#6b1d1d">
  <meta name="description" content="${escapeHtml(safeLang === 'ta' ? CONFIG.appTaglineTa : CONFIG.appTagline)}">
  ${noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/styles.css">
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
  ${extraHead}
</head>
<body>
  <a class="skip-link" href="#main-content">${escapeHtml(t(safeLang, 'common.skipToContent'))}</a>

  ${showDemoBanner ? `
  <div class="demo-ribbon" role="note">
    <div class="container">${escapeHtml(t(safeLang, 'common.fictionalBanner'))}</div>
  </div>` : ''}

  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <svg class="brand-mark" viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
          <rect width="64" height="64" rx="12" fill="#6b1d1d"/>
          <path d="M26 11h12l-2 6H28l-2-6z" fill="#f3e5c8"/>
          <circle cx="32" cy="8.5" r="2.2" fill="#f3e5c8"/>
          <path d="M23 19h18l2 9H21l2-9z" fill="#f3e5c8"/>
          <path d="M18 30h28l3 10H15l3-10z" fill="#f3e5c8"/>
          <path d="M13 42h38v11H13V42z" fill="#f3e5c8"/>
          <path d="M27 53v-7a5 5 0 0 1 10 0v7H27z" fill="#6b1d1d"/>
        </svg>
        <span class="brand-titles">
          <span class="brand-name">${escapeHtml(appTitle)}</span>
          <span class="brand-sub">${escapeHtml(appSub)}</span>
        </span>
      </a>
      <div class="header-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-install-pwa hidden>${escapeHtml(t(safeLang, 'common.installApp'))}</button>
        <a class="lang-btn" href="${escapeHtml(switchHref)}" hreflang="${otherLang}" aria-label="${escapeHtml(t(safeLang, 'common.switchLangLabel'))}">${escapeHtml(t(safeLang, 'common.switchLang'))}</a>
      </div>
    </div>
  </header>

  <nav class="primary-nav" aria-label="Main navigation">
    <div class="container">
      <ul class="nav-list">
        ${navItems.map((item) => `
        <li><a class="nav-link" href="${escapeHtml(item.href)}"${item.match(currentPath) ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a></li>`).join('')}
      </ul>
    </div>
  </nav>

  <div class="container">
    <div class="safety-banner" role="region" aria-label="${escapeHtml(t(safeLang, 'common.safetyTitle'))}">
      <strong>${escapeHtml(t(safeLang, 'common.safetyTitle'))}:</strong> ${escapeHtml(t(safeLang, 'common.safetyText'))}
    </div>
    <div class="offline-banner" role="status" aria-live="polite">${escapeHtml(t(safeLang, 'common.offlineNote'))}</div>
  </div>

  <main id="main-content" class="container">
    ${content}
  </main>

  <footer class="site-footer no-print">
    <div class="container">
      <div class="footer-links">
        <a href="/privacy">${escapeHtml(t(safeLang, 'footer.privacyLink'))}</a>
        <a href="/guidelines">${escapeHtml(t(safeLang, 'footer.guidelinesLink'))}</a>
        <a href="/feeds/validator">${escapeHtml(t(safeLang, 'footer.validatorLink'))}</a>
        <a href="/evaluation">${escapeHtml(t(safeLang, 'footer.pilotLink'))}</a>
        <a href="/api/v1/events.json">${escapeHtml(t(safeLang, 'feeds.jsonFeed'))}</a>
      </div>
      <p class="footer-note">${escapeHtml(t(safeLang, 'footer.noTrackers'))}</p>
      <p class="footer-note">${escapeHtml(t(safeLang, 'common.noMoneyNote'))}</p>
    </div>
  </footer>

  <script src="/app.js" defer></script>
</body>
</html>`;
}
