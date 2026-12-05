// db:validate — falla (código 1) si la cantidad de cartas cae, faltan campos o no están las cartas de la sección 6 (RS-03).
//
//   npm run db:validate                       # valida public/cards.sqlite
//   npm run db:validate -- ruta/otra.sqlite
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBytes } from './lib/validate-db.ts';
import { DEFAULT_OUT } from './build.ts';

async function main() {
  const file = path.resolve(process.argv[2] ?? DEFAULT_OUT);
  const problems = await validateBytes(await readFile(file));
  if (problems.length) {
    console.error(`${path.basename(file)} NO es válida:`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`${path.basename(file)}: OK`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
