import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_NAME, CONFIG } from './config.js';
import { openDatabase, getDb } from './db/database.js';
import { seedDemoData } from './db/seed.js';
import { createRouter, sendHtml, sendText } from './lib/http.js';
import { applySecurityHeaders, checkRateLimit } from './lib/security.js';
import { buildRequestContext } from './lib/context.js';
import { renderLayout } from './views/layout.js';
import { registerPublicRoutes } from './routes/public.js';
import { registerFeedRoutes } from './routes/feeds.js';
import { registerFollowRoutes } from './routes/follow.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerDashboardRoutes } from './routes/dashboard.js';
import { registerCuratorRoutes } from './routes/curator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_MAP = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
};

export function createAppServer(dbInstance = null) {
  const db = dbInstance || getDb();
  const router = createRouter();
  registerPublicRoutes(router);
  registerFeedRoutes(router);
  registerFollowRoutes(router);
  registerAuthRoutes(router);
  registerDashboardRoutes(router);
  registerCuratorRoutes(router);

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || 'localhost';
      const url = new URL(req.url || '/', `http://${host}`);

      // Serve safe static assets from /public
      if ((req.method === 'GET' || req.method === 'HEAD') && /^\/[a-zA-Z0-9._-]+$/.test(url.pathname)) {
        const ext = path.extname(url.pathname).toLowerCase();
        if (MIME_MAP[ext]) {
          const fullPath = path.resolve(PUBLIC_DIR, `.${url.pathname}`);
          if (fullPath.startsWith(PUBLIC_DIR) && fs.existsSync(fullPath)) {
            applySecurityHeaders(res);
            res.writeHead(200, {
              'Content-Type': MIME_MAP[ext],
              'Cache-Control': ext === '.js' && url.pathname === '/sw.js' ? 'no-cache' : 'public, max-age=3600',
            });
            fs.createReadStream(fullPath).pipe(res);
            return;
          }
        }
      }

      // Rate limit per client IP
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
      const rl = checkRateLimit(`global:${ip}`, CONFIG.rateLimitMax, CONFIG.rateLimitWindowMs);
      if (!rl.allowed) {
        return sendText(res, 429, 'Too many requests. Please try again shortly.');
      }

      const match = router.match(req.method || 'GET', url.pathname);
      if (!match) {
        const ctx = buildRequestContext(req, url, db);
        return sendHtml(res, 404, renderLayout({
          title: 'Page not found',
          lang: ctx.lang,
          content: '<h1>404 — Page not found</h1><p><a href="/">Return to today’s schedule</a></p>',
          noindex: true,
        }));
      }

      const ctx = buildRequestContext(req, url, db);
      await match.handler(req, res, ctx, match.params, url);
    } catch (err) {
      const code = err?.statusCode || 500;
      if (code >= 500) console.error('[server error]', err);
      sendText(res, code, code === 413 ? 'Payload too large' : 'Internal server error');
    }
  });

  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const db = openDatabase(CONFIG.dbPath);
  if (CONFIG.demoMode) {
    seedDemoData(db, { force: false });
  }
  const server = createAppServer(db);
  server.listen(CONFIG.port, CONFIG.host, () => {
    console.log(`${APP_NAME} running at http://${CONFIG.host}:${CONFIG.port} (TZ: ${CONFIG.timezone})`);
  });
}
