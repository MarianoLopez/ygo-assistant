// db:update — compara la versión de la base local con checkDBVer.php y regenera solo si cambió (RS-02).
//
//   npm run db:update              # regenera solo si hay versión nueva
//   npm run db:update -- --force   # regenera igual
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchDbVersion } from './lib/api.ts';
import { readMeta } from './lib/validate-db.ts';
import { buildDatabase, parseArgs } from './build.ts';

async function main() {
  const { force, ...opts } = parseArgs(process.argv.slice(2));
  const remote = await fetchDbVersion();
  let local: string | undefined;
  try {
    local = (await readMeta(await readFile(opts.out))).db_version;
  } catch {
    /* no hay base local */
  }
  console.log(`Versión local: ${local ?? '(no hay base)'} · versión de la API: ${remote.database_version}`);
  if (!force && local === remote.database_version) {
    console.log('La base ya está al día. Usá --force para regenerarla igual.');
    return;
  }
  // Se baja de la API de nuevo: la caché local sería de la versión vieja.
  await buildDatabase({ ...opts, useCache: false, dbVersion: remote });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
