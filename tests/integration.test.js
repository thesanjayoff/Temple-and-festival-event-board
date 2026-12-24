import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, closeDb } from '../src/db/database.js';
import { seedDemoData } from '../src/db/seed.js';
import { createAppServer } from '../src/server.js';
import { validateIcalendar } from '../src/lib/ical.js';

async function withServer(fn) {
  const db = openDatabase(':memory:');
  seedDemoData(db, { force: true });
  const server = createAppServer(db);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    await fn(base, db);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
  }
}

test('integration: SSR pages, Tamil switch, iCal feed validation, PDF, SVG share card, JSON API, embed, and robots.txt', async () => {
  await withServer(async (base) => {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.ok(homeHtml.includes('Koyil Kalam'));
    assert.ok(homeHtml.includes('Do not pay through links in forwarded messages'));
    assert.ok(homeHtml.includes('Panchangam reference'));
    assert.ok(home.headers.get('content-security-policy').includes("script-src 'self'"));

    const homeTa = await fetch(`${base}/?lang=ta`);
    assert.equal(homeTa.status, 200);
    assert.ok((await homeTa.text()).includes('கோயில் காலம்'));

    const search = await fetch(`${base}/?q=mayilai`);
    assert.equal(search.status, 200);
    assert.ok((await search.text()).includes('Sri Vairava Perumal'));

    const fest = await fetch(`${base}/festivals/chithirai-brahmotsavam-demo`);
    assert.equal(fest.status, 200);
    assert.ok((await fest.text()).includes('Day 10'));

    const icsResp = await fetch(`${base}/feeds/org/sri-vairava-perumal-mylapore.ics`);
    assert.equal(icsResp.status, 200);
    const icsText = await icsResp.text();
    assert.equal(validateIcalendar(icsText).valid, true);

    const festIcs = await fetch(`${base}/feeds/festival/chithirai-brahmotsavam-demo.ics`);
    assert.equal(festIcs.status, 200);
    assert.equal(validateIcalendar(await festIcs.text()).valid, true);

    // Unverified curator event hidden from default org feed
    const naIcs = await (await fetch(`${base}/feeds/org/arulmigu-neela-amman-adyar.ics`)).text();
    assert.equal(naIcs.includes('Bharatanatyam'), false);
    const naIcsOptIn = await (await fetch(`${base}/feeds/org/arulmigu-neela-amman-adyar.ics?include_unverified=1`)).text();
    assert.equal(naIcsOptIn.includes('Bharatanatyam'), true);

    const svgResp = await fetch(`${base}/share/event/3.svg`);
    assert.equal(svgResp.status, 200);
    assert.ok((await svgResp.text()).includes('Last updated'));

    const pdfResp = await fetch(`${base}/orgs/sri-vairava-perumal-mylapore/notice.pdf`);
    assert.equal(pdfResp.status, 200);
    assert.equal(pdfResp.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await pdfResp.arrayBuffer());
    assert.ok(pdfBuf.subarray(0, 8).toString('ascii').startsWith('%PDF-1.4'));

    const jsonResp = await fetch(`${base}/api/v1/events.json`);
    assert.equal(jsonResp.status, 200);
    const data = await jsonResp.json();
    assert.ok(Array.isArray(data.events) && data.events.length > 0);

    const embedResp = await fetch(`${base}/embed/sri-vairava-perumal-mylapore`);
    assert.equal(embedResp.status, 200);
    assert.ok(embedResp.headers.get('content-security-policy').includes('frame-ancestors *'));

    const robots = await (await fetch(`${base}/robots.txt`)).text();
    assert.ok(robots.includes('Disallow: /feeds/personal/'));

    const evalResp = await fetch(`${base}/evaluation`);
    assert.equal(evalResp.status, 200);
    assert.ok((await evalResp.text()).includes('100%'));
  });
});

test('integration: revoked personal secret feed returns 404 with noindex', async () => {
  await withServer(async (base, db) => {
    const res = await fetch(`${base}/following`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-robots-tag').includes('noindex'));

    const badFeed = await fetch(`${base}/feeds/personal/nonexistent-token.ics`);
    assert.equal(badFeed.status, 404);
    assert.ok(badFeed.headers.get('x-robots-tag').includes('noindex'));

    const loginPage = await fetch(`${base}/auth/login`);
    assert.equal(loginPage.status, 200);
    assert.ok(loginPage.headers.get('x-robots-tag').includes('noindex'));
    assert.ok(db.prepare('SELECT COUNT(*) AS c FROM users').get().c >= 3);
  });
});
