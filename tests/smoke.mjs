import { createRequire } from 'node:module';
import { mkdtempSync, cpSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { build } from '../scripts/build.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const PW = 'correct-horse-battery';

const site = mkdtempSync(join(tmpdir(), 'site-'));
for (const f of ['index.html', 'style.css', 'app.js']) cpSync(join(root, f), join(site, f));
cpSync(join(root, 'src'), join(site, 'src'), { recursive: true });
const tix = join(site, 'tickets-src'); mkdirSync(tix);
for (const t of ['dad-flight.pdf', 'sister-flight.pdf', 'sister-train.png']) writeFileSync(join(tix, t), 'fake ticket');
await build({ dataPath: join(root, 'data/trips.example.json'), ticketsDir: tix, outPath: join(site, 'bundle.enc.json'), password: PW });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = join(site, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  try { res.setHeader('content-type', types[extname(p)] ?? 'text/plain'); res.end(readFileSync(p)); }
  catch { res.statusCode = 404; res.end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.clock.install({ time: new Date('2027-01-15T05:00:00Z') });
  await page.goto(url);

  await page.fill('#password', 'not-the-password');
  await page.click('#unlock button');
  await page.waitForSelector('#error:not(:empty)');
  assert.match(await page.textContent('#error'), /wrong password/i);
  assert.equal(await page.locator('.timeline').count(), 0);

  await page.fill('#password', PW);
  await page.click('#unlock button');
  await page.waitForSelector('.timeline');
  assert.equal(await page.locator('.timeline').count(), 3);
  assert.equal(await page.locator('#unlock').isVisible(), false, 'password form hidden after unlock');
  const strip = await page.textContent('#status-strip');
  assert.match(strip, /Dad: in the air/);
  const lines = await page.locator('#status-strip p').allTextContents();
  assert.match(lines.find((l) => l.startsWith('Sister')), /in the air.*Lands/);
  assert.match(lines.find((l) => l.startsWith('Me')), /not departed yet.*Lands/);
  assert.doesNotMatch(lines.find((l) => l.startsWith('Dad')), /Lands/, 'final leg already says arrives');
  assert.ok(await page.locator('.leg a[href*="flightradar24"]').count() >= 2);
  assert.equal(await page.locator('.leg button.ticket').count(), 3);
  assert.equal(await page.locator('.leg[data-status="in-progress"]').count(), 2);
  assert.ok((await page.textContent('#meetup')).includes('Frankfurt Airport'));

  for (const [name, size] of [['phone', { width: 390, height: 800 }], ['desktop', { width: 1280, height: 800 }]]) {
    await page.setViewportSize(size);
    await page.screenshot({ path: join(tmpdir(), `trip-${name}.png`), fullPage: true });
  }
  console.log('smoke ok; screenshots in', tmpdir());
} finally {
  await browser.close();
  server.close();
}
