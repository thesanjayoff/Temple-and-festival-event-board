import { CONFIG } from '../config.js';
import { applySecurityHeaders } from './security.js';

export function parseCookies(cookieHeader) {
  const out = Object.create(null);
  if (!cookieHeader) return out;
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function formatCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path || '/'}`);
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(opts.maxAge)}`);
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  parts.push(`SameSite=${opts.sameSite || 'Lax'}`);
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

export function readRawBody(req, maxBytes = CONFIG.maxUploadBytes + 65536) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

export async function parseBody(req) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD') return { fields: {}, files: {} };
  const ctype = String(req.headers['content-type'] || '');
  const raw = await readRawBody(req);

  if (ctype.includes('application/x-www-form-urlencoded')) {
    const params = new URLSearchParams(raw.toString('utf8'));
    const fields = {};
    for (const [k, v] of params.entries()) {
      if (Object.prototype.hasOwnProperty.call(fields, k)) {
        fields[k] = Array.isArray(fields[k]) ? [...fields[k], v] : [fields[k], v];
      } else {
        fields[k] = v;
      }
    }
    return { fields, files: {} };
  }

  if (ctype.includes('application/json')) {
    try {
      const parsed = JSON.parse(raw.toString('utf8') || '{}');
      return { fields: parsed && typeof parsed === 'object' ? parsed : {}, files: {} };
    } catch {
      return { fields: {}, files: {} };
    }
  }

  if (ctype.includes('multipart/form-data')) {
    const m = ctype.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
    if (!m) return { fields: {}, files: {} };
    const boundary = `--${m[1] || m[2]}`;
    return parseMultipart(raw, boundary);
  }

  return { fields: {}, files: {} };
}

function parseMultipart(buffer, boundaryStr) {
  const fields = {};
  const files = {};
  const boundaryBuf = Buffer.from(boundaryStr, 'latin1');
  let pos = buffer.indexOf(boundaryBuf);
  if (pos === -1) return { fields, files };

  while (pos !== -1) {
    pos += boundaryBuf.length;
    if (buffer[pos] === 0x2d && buffer[pos + 1] === 0x2d) break; // closing --
    if (buffer[pos] === 0x0d && buffer[pos + 1] === 0x0a) pos += 2;

    const next = buffer.indexOf(boundaryBuf, pos);
    if (next === -1) break;

    let part = buffer.subarray(pos, next);
    if (part.length >= 2 && part[part.length - 2] === 0x0d && part[part.length - 1] === 0x0a) {
      part = part.subarray(0, part.length - 2);
    }

    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd === -1) {
      pos = next;
      continue;
    }

    const headerText = part.subarray(0, headerEnd).toString('utf8');
    const bodyBuf = part.subarray(headerEnd + 4);
    const nameMatch = headerText.match(/name="([^"]+)"/);
    const filenameMatch = headerText.match(/filename="([^"]*)"/);
    const typeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);

    if (nameMatch) {
      const name = nameMatch[1];
      if (filenameMatch && filenameMatch[1]) {
        files[name] = {
          filename: filenameMatch[1].slice(0, 120),
          contentType: (typeMatch ? typeMatch[1].trim() : 'application/octet-stream'),
          buffer: bodyBuf,
        };
      } else {
        fields[name] = bodyBuf.toString('utf8');
      }
    }
    pos = next;
  }

  return { fields, files };
}

export function sendHtml(res, status, html, extraHeaders = {}) {
  applySecurityHeaders(res, extraHeaders);
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': extraHeaders['Cache-Control'] || 'no-cache',
    ...extraHeaders,
  });
  res.end(html);
}

export function sendJson(res, status, data, extraHeaders = {}) {
  applySecurityHeaders(res, extraHeaders);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': extraHeaders['Cache-Control'] || 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

export function sendText(res, status, text, contentType = 'text/plain; charset=utf-8', extraHeaders = {}) {
  applySecurityHeaders(res, extraHeaders);
  res.writeHead(status, {
    'Content-Type': contentType,
    ...extraHeaders,
  });
  res.end(text);
}

export function redirect(res, location, setCookies = []) {
  applySecurityHeaders(res);
  const headers = { Location: location };
  if (setCookies.length > 0) headers['Set-Cookie'] = setCookies;
  res.writeHead(303, headers);
  res.end();
}

export function createRouter() {
  const routes = [];
  function add(method, pattern, handler) {
    const paramNames = [];
    const regexStr = pattern
      .replace(/\/+$/, '')
      .replace(/:([a-zA-Z0-9_]+)/g, (_, name) => {
        paramNames.push(name);
        return '([^/]+)';
      });
    const regex = new RegExp(`^${regexStr || ''}/?$`);
    routes.push({ method: method.toUpperCase(), regex, paramNames, handler });
  }
  return {
    get: (p, h) => add('GET', p, h),
    post: (p, h) => add('POST', p, h),
    match(method, pathname) {
      const m = method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase();
      for (const route of routes) {
        if (route.method !== m) continue;
        const match = pathname.match(route.regex);
        if (match) {
          const params = {};
          route.paramNames.forEach((name, idx) => {
            try {
              params[name] = decodeURIComponent(match[idx + 1]);
            } catch {
              params[name] = match[idx + 1];
            }
          });
          return { handler: route.handler, params };
        }
      }
      return null;
    },
  };
}
