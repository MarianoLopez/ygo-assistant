import initSqlJs from 'sql.js';

/** Cartas de la sección 6 de la spec (RS-03): si faltan, la base no se publica. */
export const REQUIRED_CARDS: { name: string; minEffects: number }[] = [
  { name: 'Aluber the Jester of Despia', minEffects: 2 },
  { name: 'Infinite Impermanence', minEffects: 1 },
  { name: 'The Fallen & The Virtuous', minEffects: 1 },
];

const CATEGORIES = ['activation', 'ignition', 'trigger_optional', 'trigger_mandatory', 'quick', 'unclassified'];
export const MIN_CARDS = { api: 10000, fixture: 3 } as const;

export interface ValidateOptions {
  minCards?: number;
  /** Cantidad de cartas de la base anterior: no puede caer más de 2 %. */
  previousCount?: number | null;
}

export async function validateBytes(bytes: Uint8Array, opts: ValidateOptions = {}): Promise<string[]> {
  const SQL = await initSqlJs();
  const db = new SQL.Database(bytes);
  const problems: string[] = [];
  const scalar = (sql: string, params: (string | number)[] = []): number | string | null => {
    const r = db.exec(sql, params);
    return (r[0]?.values[0]?.[0] as number | string | null) ?? null;
  };
  try {
    const tables = (db.exec("SELECT name FROM sqlite_master WHERE type='table'")[0]?.values ?? []).map((r) => String(r[0]));
    for (const t of ['cards', 'card_passcodes', 'card_effects', 'concepts', 'meta']) if (!tables.includes(t)) problems.push(`falta la tabla ${t}`);
    if (problems.length) return problems;

    const source = String(scalar("SELECT value FROM meta WHERE key='source'") ?? 'api') as 'api' | 'fixture';
    const count = Number(scalar('SELECT COUNT(*) FROM cards'));
    const min = opts.minCards ?? MIN_CARDS[source] ?? MIN_CARDS.api;
    if (count < min) problems.push(`solo hay ${count} cartas (mínimo ${min} para source=${source})`);
    if (opts.previousCount && count < opts.previousCount * 0.98) {
      problems.push(`la cantidad de cartas cayó de ${opts.previousCount} a ${count} (más de 2 %)`);
    }

    const bad = Number(scalar("SELECT COUNT(*) FROM cards WHERE passcode IS NULL OR passcode<=0 OR TRIM(COALESCE(name,''))='' OR TRIM(COALESCE(type,''))='' OR TRIM(COALESCE(desc,''))=''"));
    if (bad) problems.push(`${bad} cartas con campos obligatorios vacíos (passcode, name, type o desc)`);

    for (const req of REQUIRED_CARDS) {
      const pass = scalar('SELECT passcode FROM cards WHERE name = ?', [req.name]);
      if (pass === null) {
        problems.push(`falta la carta de la spec "${req.name}"`);
        continue;
      }
      const eff = Number(scalar("SELECT COUNT(*) FROM card_effects WHERE card = ? AND section NOT IN ('note','materials')", [pass]));
      if (eff < req.minEffects) problems.push(`"${req.name}" tiene ${eff} efectos (se esperaban al menos ${req.minEffects})`);
    }

    const badCat = Number(scalar(`SELECT COUNT(*) FROM card_effects WHERE category NOT IN (${CATEGORIES.map(() => '?').join(',')})`, CATEGORIES));
    if (badCat) problems.push(`${badCat} efectos con categoría inválida`);
    if (Number(scalar('SELECT COUNT(*) FROM concepts')) === 0) problems.push('la tabla concepts está vacía');
    for (const k of ['db_version', 'built_at', 'card_count']) if (scalar('SELECT value FROM meta WHERE key=?', [k]) === null) problems.push(`falta meta.${k}`);
    return problems;
  } finally {
    db.close();
  }
}

export async function readMeta(bytes: Uint8Array): Promise<Record<string, string>> {
  const SQL = await initSqlJs();
  const db = new SQL.Database(bytes);
  try {
    const rows = db.exec('SELECT key, value FROM meta')[0]?.values ?? [];
    return Object.fromEntries(rows.map((r) => [String(r[0]), String(r[1])]));
  } catch {
    return {};
  } finally {
    db.close();
  }
}
