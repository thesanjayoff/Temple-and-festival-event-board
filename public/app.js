/* Minimal progressive-enhancement script for Koyil Kalam.
 * Zero trackers, zero third-party requests, tiny footprint for low-end phones. */
(function () {
  'use strict';

  // Offline status indicator
  function updateOnlineState() {
    document.documentElement.classList.toggle('is-offline', !navigator.onLine);
  }
  window.addEventListener('online', updateOnlineState);
  window.addEventListener('offline', updateOnlineState);
  updateOnlineState();

  // Register Service Worker for installable PWA & offline schedule shell
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }

  // Install prompt support (Android/Chromium)
  var deferredPrompt = null;
  var installBtn = document.querySelector('[data-install-pwa]');
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.hidden = false;
  });
  if (installBtn) {
    installBtn.addEventListener('click', function () {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () {
        deferredPrompt = null;
        installBtn.hidden = true;
      });
    });
  }

  // Copy-to-clipboard buttons (share card text, secret feed URL, embed code)
  document.querySelectorAll('[data-copy-target]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-copy-target');
      var target = document.getElementById(id);
      if (!target) return;
      var text = target.value !== undefined ? target.value : target.textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          var prev = btn.textContent;
          btn.textContent = btn.getAttribute('data-copied-label') || 'Copied';
          setTimeout(function () { btn.textContent = prev; }, 1800);
        }).catch(function () {
          fallbackCopy(text);
        });
      } else {
        fallbackCopy(text);
      }
    });
  });

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta);
  }

  // Print buttons for bilingual notice boards
  document.querySelectorAll('[data-print-page]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      window.print();
    });
  });

  // Nearby geolocation trigger (explicit user click only — never auto-requested!)
  document.querySelectorAll('[data-locate-nearby]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!navigator.geolocation) return;
      btn.disabled = true;
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          var url = new URL(window.location.href);
          url.searchParams.set('lat', pos.coords.latitude.toFixed(4));
          url.searchParams.set('lng', pos.coords.longitude.toFixed(4));
          window.location.href = url.toString();
        },
        function () {
          btn.disabled = false;
        },
        { timeout: 8000, maximumAge: 60000 }
      );
    });
  });
})();
