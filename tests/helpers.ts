// Utilidades de los tests: construyen la base desde el fixture, en memoria, con los mismos módulos que db:build.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';
import { openCardsDb, type CardsDb } from '../src/db/cardsDb.ts';
import { loadConcepts } from '../scripts/db/lib/concepts.ts';
import { makeDatabase } from '../scripts/db/lib/make-db.ts';
import type { ApiPayload } from '../scripts/db/lib/api.ts';
import { addLink, newScenario, updateLink } from '../src/core/scenario.ts';
import type { CardData, Scenario } from '../src/core/types.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ALUBER = 62962630;
export const IMPERM = 10045474;
export const FALLEN_VIRTUOUS = 30271097;

let cached: Promise<CardsDb> | null = null;

export function loadFixtureDb(): Promise<CardsDb> {
  cached ??= (async () => {
    const payload = JSON.parse(await readFile(path.join(ROOT, 'data/fixtures/cardinfo.fixture.json'), 'utf8')) as ApiPayload;
    const concepts = await loadConcepts(path.join(ROOT, 'rules'));
    const { bytes } = await makeDatabase({ payload, concepts, manual: {}, meta: { dbVersion: 'fixture', source: 'fixture' } });
    return openCardsDb(await initSqlJs(), bytes);
  })();
  return cached;
}

export function cardMap(db: CardsDb, passcodes: number[]): Map<number, CardData> {
  return new Map(passcodes.map((p) => [p, db.getCard(p)!]));
}

/** La cadena de la sección 6, cargada como lo haría la app: se escanea primero y se edita después. */
export async function aluberChain(variant: 'principal' | 'variante'): Promise<{ s: Scenario; cards: Map<number, CardData>; db: CardsDb }> {
  const db = await loadFixtureDb();
  const cards = cardMap(db, [ALUBER, IMPERM, FALLEN_VIRTUOUS]);
  let s = newScenario('chain');
  s = addLink(s, cards.get(ALUBER)!, 'L1');
  s = addLink(s, cards.get(IMPERM)!, 'L2');
  s = addLink(s, cards.get(FALLEN_VIRTUOUS)!, 'L3');
  // Ediciones del usuario después de escanear:
  s = updateLink(s, 'L3', {
    effect: { v: 2, assumed: false }, // "primer efecto" (la nota entre paréntesis ocupa ord 1)
    target: { kind: 'some', picks: [{ kind: 'link', linkId: variant === 'principal' ? 'L1' : 'L2' }], text: '' },
    cost: 'Envié del Extra Deck al GY un monstruo que menciona "Fallen of Albaz"',
  });
  s = updateLink(s, 'L1', { effect: { v: 1, assumed: false }, zone: { v: 'field', assumed: false } });
  s = updateLink(s, 'L2', { target: { kind: 'some', picks: [{ kind: 'link', linkId: 'L1' }], text: '' } });
  s = { ...s, turnNumber: 1, question: '¿Cómo resuelve la cadena?' }; // la sección 6 es el turno 1, Main Phase 1
  return { s, cards, db };
}
