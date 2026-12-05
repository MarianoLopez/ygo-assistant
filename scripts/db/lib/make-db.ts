import initSqlJs from 'sql.js';
import type { Concept } from '../../../src/core/types.ts';
import type { ApiPayload } from './api.ts';
import { splitEffects } from './effects.ts';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema.ts';

/** Corrección manual de efectos de una carta (RS-04). Reemplaza TODOS los efectos automáticos de esa carta. */
export interface ManualEffect {
  text: string;
  category: string;
  spellSpeed?: number | null;
  usesTarget?: boolean;
  cost?: string | null;
  oncePerTurn?: string | null;
  section?: string;
}
export type ManualEffects = Record<string, ManualEffect[] | string>;

export interface MakeDbInput {
  payload: ApiPayload;
  concepts: Concept[];
  manual: ManualEffects;
  meta: { dbVersion: string; source: 'api' | 'fixture'; apiLastUpdate?: string };
}

export async function makeDatabase({ payload, concepts, manual, meta }: MakeDbInput): Promise<{ bytes: Uint8Array; cards: number; manualApplied: number }> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(SCHEMA_SQL);
  db.run('BEGIN');

  const insCard = db.prepare('INSERT OR REPLACE INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const insPass = db.prepare('INSERT OR IGNORE INTO card_passcodes VALUES (?,?)');
  const insEff = db.prepare('INSERT INTO card_effects VALUES (?,?,?,?,?,?,?,?,?,?)');
  const n = <T>(v: T | undefined | null) => (v === undefined ? null : v);

  let cards = 0;
  let manualApplied = 0;
  for (const c of payload.data) {
    if (!c.id || !c.name || !c.type) continue; // sin passcode/nombre/tipo no sirve para identificar
    insCard.run([c.id, c.name, c.type, n(c.frameType), n(c.race), n(c.attribute), n(c.atk), n(c.def), n(c.level), n(c.linkval), n(c.scale), n(c.archetype), c.desc ?? '']);
    insPass.run([c.id, c.id]);
    for (const img of c.card_images ?? []) insPass.run([img.id, c.id]);
    cards++;

    const fix = manual[String(c.id)];
    if (Array.isArray(fix)) {
      manualApplied++; // RS-04: las correcciones se aplican DESPUÉS de la generación automática
      fix.forEach((e, i) =>
        insEff.run([c.id, i + 1, e.text, e.category, n(e.spellSpeed), e.usesTarget ? 1 : 0, n(e.cost), n(e.oncePerTurn), 'manual', e.section ?? 'main']),
      );
    } else {
      for (const e of splitEffects(c.desc ?? '', { type: c.type, race: c.race ?? null, frameType: c.frameType ?? null })) {
        insEff.run([c.id, e.ord, e.text, e.category, e.spellSpeed, e.usesTarget ? 1 : 0, e.cost, e.oncePerTurn, e.origin, e.section]);
      }
    }
  }
  insCard.free();
  insPass.free();
  insEff.free();

  const insConcept = db.prepare('INSERT INTO concepts VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  for (const k of concepts) insConcept.run([k.id, k.titulo, k.activacion, k.fuente, k.url, k.fecha, k.licencia, k.estado, k.version, k.orden, k.cuerpo]);
  insConcept.free();

  const metaRows: [string, string][] = [
    ['db_version', meta.dbVersion],
    ['source', meta.source],
    ['built_at', new Date().toISOString()],
    ['card_count', String(cards)],
    ['schema_version', String(SCHEMA_VERSION)],
    ['format', 'tcg'],
    ['api_last_update', meta.apiLastUpdate ?? ''],
  ];
  const insMeta = db.prepare('INSERT INTO meta VALUES (?,?)');
  for (const r of metaRows) insMeta.run(r);
  insMeta.free();

  db.run('COMMIT');
  const bytes = db.export();
  db.close();
  return { bytes, cards, manualApplied };
}
