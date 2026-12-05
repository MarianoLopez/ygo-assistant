// Llena la caché local de imágenes chicas (data/.cache/images/small) con TODAS las cartas de la base, para que el
// build estático (GitHub Pages) las publique sin enlazar a YGOPRODeck (RD-05). Se puede cortar y retomar: salta
// las que ya están. Uso:
//   npm run images:fetch                     # todas las que falten
//   npm run images:fetch -- --minutes 20     # corta a los 20 minutos (en CI, la caché sigue en la próxima corrida)
//   npm run images:fetch -- --limit 50       # solo 50 (para probar)
// Va despacio a propósito (pocas descargas a la vez) para no cargar el servidor de imágenes.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { DEFAULT_CACHE, downloadImage } from './cardImagesPlugin.ts';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : NaN;
};
const minutes = arg('minutes');
const limit = arg('limit');
const CONCURRENCY = 4;
const DB = path.resolve('public/cards.sqlite');

if (!existsSync(DB)) {
  console.error(`No está ${DB}. Corré antes "npm run db:build".`);
  process.exit(1);
}
const SQL = await initSqlJs();
const db = new SQL.Database(await readFile(DB));
const all = (db.exec('SELECT passcode FROM cards ORDER BY passcode')[0]?.values ?? []).map((r) => String(r[0]));
const missing = all.filter((p) => !existsSync(path.join(DEFAULT_CACHE, 'small', `${p}.jpg`)));
const todo = Number.isFinite(limit) ? missing.slice(0, limit) : missing;
const deadline = Number.isFinite(minutes) ? Date.now() + minutes * 60_000 : Infinity;
console.log(`Imágenes: ${all.length - missing.length}/${all.length} en caché; se bajan ${todo.length}.`);

let done = 0;
let failed = 0;
let next = 0;
async function worker() {
  while (next < todo.length && Date.now() < deadline) {
    const p = todo[next++];
    try {
      if (!(await downloadImage(DEFAULT_CACHE, 'small', p))) failed++;
    } catch {
      failed++;
    }
    if (++done % 250 === 0) console.log(`  ${done}/${todo.length}…`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log(`Listo: ${done - failed} bajadas, ${failed} sin imagen o con error${Date.now() >= deadline ? ' (cortado por tiempo; seguí en la próxima corrida)' : ''}.`);
