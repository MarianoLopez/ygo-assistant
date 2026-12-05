// db:build — genera la base SQLite completa desde la API v7 de YGOPRODeck, sin depender de bases anteriores (RS-01).
//
//   npm run db:build                       # baja todo de la API (una request) y genera public/cards.sqlite
//   npm run db:build -- --use-cache        # reusa data/.cache/cardinfo.tcg.json si existe
//   npm run db:build -- --from-file <json> --source fixture   # sin red (pruebas)
//   npm run db:build -- --out otra/ruta.sqlite
//
// La base se escribe en un archivo temporal, se valida (RS-03) y solo entonces reemplaza al destino.
// Si la validación falla, el destino anterior queda intacto y el proceso termina con código 1.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAllCards, fetchDbVersion, type ApiPayload } from './lib/api.ts';
import { loadConcepts } from './lib/concepts.ts';
import { makeDatabase, type ManualEffects } from './lib/make-db.ts';
import { readMeta, validateBytes } from './lib/validate-db.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DEFAULT_OUT = path.join(ROOT, 'public/cards.sqlite');
const CACHE = path.join(ROOT, 'data/.cache/cardinfo.tcg.json');

export interface BuildOptions {
  out: string;
  fromFile?: string;
  source: 'api' | 'fixture';
  useCache: boolean;
  /** Versión ya consultada (la usa db:update para no pedirla dos veces). */
  dbVersion?: { database_version: string; last_update?: string };
}

export function parseArgs(argv: string[]): BuildOptions & { force: boolean } {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const fromFile = get('--from-file');
  const source = (get('--source') ?? (fromFile ? 'fixture' : 'api')) as 'api' | 'fixture';
  if (source !== 'api' && source !== 'fixture') throw new Error('--source debe ser api o fixture');
  return {
    out: path.resolve(get('--out') ?? DEFAULT_OUT),
    fromFile: fromFile ? path.resolve(fromFile) : undefined,
    source,
    useCache: argv.includes('--use-cache'),
    force: argv.includes('--force'),
  };
}

async function loadManual(): Promise<ManualEffects> {
  try {
    const raw = JSON.parse(await readFile(path.join(ROOT, 'data/manual-effects.json'), 'utf8')) as ManualEffects;
    return Object.fromEntries(Object.entries(raw).filter(([k]) => /^\d+$/.test(k)));
  } catch {
    return {};
  }
}

export async function buildDatabase(opts: BuildOptions): Promise<void> {
  let payload: ApiPayload;
  let dbVersion = opts.dbVersion;
  if (opts.fromFile) {
    payload = JSON.parse(await readFile(opts.fromFile, 'utf8')) as ApiPayload;
    dbVersion ??= { database_version: opts.source === 'fixture' ? 'fixture' : 'archivo-local' };
  } else {
    payload = await fetchAllCards(CACHE, opts.useCache);
    dbVersion ??= await fetchDbVersion();
  }
  if (!Array.isArray(payload?.data)) throw new Error('El JSON de cartas no tiene el formato { data: [...] } de la API v7');

  const concepts = await loadConcepts(path.join(ROOT, 'rules'));
  const manual = await loadManual();
  const { bytes, cards, manualApplied } = await makeDatabase({
    payload,
    concepts,
    manual,
    meta: { dbVersion: dbVersion.database_version, source: opts.source, apiLastUpdate: dbVersion.last_update },
  });

  let previousCount: number | null = null;
  try {
    previousCount = Number((await readMeta(await readFile(opts.out))).card_count) || null;
  } catch {
    /* no hay base previa */
  }
  const problems = await validateBytes(bytes, { previousCount });
  if (problems.length) {
    console.error('La validación falló; NO se publica la base:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exitCode = 1;
    return;
  }

  await mkdir(path.dirname(opts.out), { recursive: true });
  const tmp = `${opts.out}.tmp`;
  await writeFile(tmp, bytes);
  await rm(opts.out, { force: true });
  await rename(tmp, opts.out);
  console.log(`Base generada: ${path.relative(ROOT, opts.out)}`);
  console.log(`  cartas: ${cards} · rulings: ${concepts.length} · correcciones manuales aplicadas: ${manualApplied}`);
  console.log(`  versión: ${dbVersion.database_version} · origen: ${opts.source} · ${(bytes.length / 1048576).toFixed(1)} MB`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { force: _force, ...opts } = parseArgs(process.argv.slice(2));
  buildDatabase(opts).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
