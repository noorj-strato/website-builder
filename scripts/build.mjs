import { readFile, writeFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encryptJson } from '../src/crypto.js';
import { validateItinerary } from '../src/model.js';

const MIME = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

export async function build({ dataPath, ticketsDir, outPath, password }) {
  if (!password || password.length < 12) throw new Error('password must be at least 12 characters');
  const itinerary = JSON.parse(await readFile(dataPath, 'utf8'));
  const errors = validateItinerary(itinerary);
  if (errors.length) throw new Error(`invalid itinerary:\n- ${errors.join('\n- ')}`);

  const tickets = {};
  for (const t of itinerary.travellers) {
    for (const [i, leg] of t.legs.entries()) {
      if (!leg.ticket || tickets[leg.ticket]) continue;
      let bytes;
      try {
        bytes = await readFile(join(ticketsDir, leg.ticket));
      } catch {
        throw new Error(`ticket file "${leg.ticket}" (${t.name} leg ${i + 1}) not found in ${ticketsDir}`);
      }
      tickets[leg.ticket] = {
        mime: MIME[extname(leg.ticket).toLowerCase()] ?? 'application/octet-stream',
        base64: bytes.toString('base64'),
      };
    }
  }
  const bundle = await encryptJson({ itinerary, tickets }, password);
  await writeFile(outPath, JSON.stringify(bundle));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(import.meta.url), '..', '..');
  build({
    dataPath: join(root, 'data', 'trips.json'),
    ticketsDir: join(root, 'tickets'),
    outPath: join(root, 'bundle.enc.json'),
    password: process.env.TRIP_PASSWORD,
  }).then(() => console.log('wrote bundle.enc.json'), (e) => { console.error(e.message); process.exit(1); });
}
