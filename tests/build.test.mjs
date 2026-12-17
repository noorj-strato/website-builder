import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../scripts/build.mjs';
import { decryptJson } from '../src/crypto.js';

const PW = 'correct-horse-battery';
const example = new URL('../data/trips.example.json', import.meta.url);

function setup({ tickets = ['dad-flight.pdf', 'sister-flight.pdf', 'sister-train.png'], bytes } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'trip-'));
  const ticketsDir = join(dir, 'tickets');
  mkdirSync(ticketsDir);
  const raw = bytes ?? Buffer.from('%PDF-fake-ticket-bytes');
  for (const t of tickets) writeFileSync(join(ticketsDir, t), raw);
  const dataPath = join(dir, 'trips.json');
  copyFileSync(example, dataPath);
  return { dir, ticketsDir, dataPath, outPath: join(dir, 'bundle.enc.json'), raw };
}

test('bundle decrypts to itinerary and tickets with correct bytes and mime', async () => {
  const s = setup();
  await build({ ...s, password: PW });
  const out = await decryptJson(JSON.parse(readFileSync(s.outPath, 'utf8')), PW);
  assert.equal(out.itinerary.travellers.length, 3);
  const t = out.tickets['dad-flight.pdf'];
  assert.equal(t.mime, 'application/pdf');
  assert.deepEqual(Buffer.from(t.base64, 'base64'), s.raw);
  assert.equal(out.tickets['sister-train.png'].mime, 'image/png');
});

test('5 MB ticket round trips', async () => {
  const s = setup({ bytes: Buffer.alloc(5 * 1024 * 1024, 7) });
  await build({ ...s, password: PW });
  const out = await decryptJson(JSON.parse(readFileSync(s.outPath, 'utf8')), PW);
  assert.equal(Buffer.from(out.tickets['dad-flight.pdf'].base64, 'base64').length, 5 * 1024 * 1024);
});

test('invalid itinerary rejects listing errors', async () => {
  const s = setup();
  writeFileSync(s.dataPath, JSON.stringify({ travellers: [] }));
  await assert.rejects(build({ ...s, password: PW }), /travellers/);
});

test('missing ticket file rejects naming the file', async () => {
  const s = setup({ tickets: ['dad-flight.pdf', 'sister-flight.pdf'] });
  await assert.rejects(build({ ...s, password: PW }), /sister-train\.png/);
});

test('short password rejects', async () => {
  const s = setup();
  await assert.rejects(build({ ...s, password: 'short' }), /12/);
});

test('output has no plaintext names or ticket bytes', async () => {
  const s = setup();
  await build({ ...s, password: PW });
  const out = readFileSync(s.outPath, 'utf8');
  // strings with spaces/punctuation cannot occur by chance inside base64 ciphertext
  for (const secret of ['Mexico City (MEX)', 'LH 499', 'dad-flight.pdf', 'Terminal 1 arrivals']) assert.ok(!out.includes(secret));
  assert.ok(!out.includes(s.raw.toString('base64')));
});
