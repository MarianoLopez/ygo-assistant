// Lectura de la base de cartas con SQLite WASM (sql.js). Funciona igual en el navegador y en Node (tests).
import type { Database, SqlJsStatic } from 'sql.js';
import type { CardData, CardEffect, CardIndexEntry, Category, Concept, EffectSection } from '../core/types.ts';

export interface CardsDb {
  /** Todas las cartas, livianas, para buscar en memoria. */
  index: CardIndexEntry[];
  /** passcode de cualquier arte -> carta. */
  byPasscode: Map<number, CardIndexEntry>;
  meta: Record<string, string>;
  concepts: Concept[];
  getCard(passcode: number): CardData | null;
}

function rows<T>(db: Database, sql: string, params: (string | number)[] = []): T[] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const out: T[] = [];
    while (stmt.step()) out.push(stmt.getAsObject() as T);
    return out;
  } finally {
    stmt.free();
  }
}

interface CardRow {
  passcode: number;
  name: string;
  type: string;
  frame_type: string | null;
  race: string | null;
  attribute: string | null;
  atk: number | null;
  def: number | null;
  level: number | null;
  link_val: number | null;
  scale: number | null;
  archetype: string | null;
  desc: string;
}

export function openCardsDb(SQL: SqlJsStatic, bytes: Uint8Array): CardsDb {
  const db = new SQL.Database(bytes);
  const toIndex = (r: CardRow): CardIndexEntry => ({
    passcode: r.passcode,
    name: r.name,
    type: r.type,
    attribute: r.attribute,
    race: r.race,
    frameType: r.frame_type,
  });
  const index = rows<CardRow>(db, 'SELECT passcode, name, type, frame_type, race, attribute FROM cards ORDER BY name').map(toIndex);
  const byMain = new Map(index.map((c) => [c.passcode, c]));
  const byPasscode = new Map<number, CardIndexEntry>();
  for (const r of rows<{ passcode: number; card: number }>(db, 'SELECT passcode, card FROM card_passcodes')) {
    const c = byMain.get(r.card);
    if (c) byPasscode.set(r.passcode, c);
  }
  for (const c of index) byPasscode.set(c.passcode, c);

  const meta = Object.fromEntries(rows<{ key: string; value: string }>(db, 'SELECT key, value FROM meta').map((r) => [r.key, r.value]));
  const concepts = rows<Concept>(db, 'SELECT id, titulo, activacion, fuente, url, fecha, estado, licencia, version, orden, cuerpo FROM concepts ORDER BY orden, id');

  const cache = new Map<number, CardData>();
  return {
    index,
    byPasscode,
    meta,
    concepts,
    getCard(passcode) {
      const hit = cache.get(passcode);
      if (hit) return hit;
      const r = rows<CardRow>(db, 'SELECT * FROM cards WHERE passcode = ?', [passcode])[0];
      if (!r) return null;
      const effects: CardEffect[] = rows<{
        ord: number; text: string; category: string; spell_speed: number | null; uses_target: number;
        cost: string | null; once_per_turn: string | null; origin: string; section: string;
      }>(db, 'SELECT ord, text, category, spell_speed, uses_target, cost, once_per_turn, origin, section FROM card_effects WHERE card = ? ORDER BY ord', [passcode]).map((e) => ({
        ord: e.ord,
        text: e.text,
        category: e.category as Category,
        spellSpeed: e.spell_speed as 1 | 2 | 3 | null,
        usesTarget: !!e.uses_target,
        cost: e.cost,
        oncePerTurn: e.once_per_turn,
        origin: e.origin as 'auto' | 'manual',
        section: e.section as EffectSection,
      }));
      const card: CardData = {
        ...toIndex(r),
        atk: r.atk,
        def: r.def,
        level: r.level,
        linkVal: r.link_val,
        scale: r.scale,
        archetype: r.archetype,
        desc: r.desc,
        effects,
      };
      cache.set(passcode, card);
      return card;
    },
  };
}
