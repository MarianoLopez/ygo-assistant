import { readFile } from 'node:fs/promises';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import type { ApiPayload } from '../scripts/db/lib/api.ts';
import { loadConcepts } from '../scripts/db/lib/concepts.ts';
import { makeDatabase } from '../scripts/db/lib/make-db.ts';
import { validateBytes } from '../scripts/db/lib/validate-db.ts';
import { openCardsDb } from '../src/db/cardsDb.ts';
import { ALUBER, FALLEN_VIRTUOUS, ROOT } from './helpers.ts';

async function build(mutate?: (p: ApiPayload) => void, manual = {}) {
  const payload = JSON.parse(await readFile(path.join(ROOT, 'data/fixtures/cardinfo.fixture.json'), 'utf8')) as ApiPayload;
  mutate?.(payload);
  const concepts = await loadConcepts(path.join(ROOT, 'rules'));
  return makeDatabase({ payload, concepts, manual, meta: { dbVersion: 'fixture', source: 'fixture' } });
}

describe('db:build (RS-01) y db:validate (RS-03)', () => {
  it('genera una base válida desde el fixture, con alias de passcode, efectos y rulings', async () => {
    const { bytes, cards } = await build();
    expect(cards).toBe(6);
    expect(await validateBytes(bytes)).toEqual([]);
    const db = openCardsDb(await initSqlJs(), bytes);
    expect(db.byPasscode.get(36996508)?.name).toBe('Dark Magician'); // arte alternativo
    expect(db.getCard(ALUBER)?.effects.length).toBe(2);
    expect(db.concepts.length).toBe(13);
    expect(db.meta).toMatchObject({ source: 'fixture', card_count: '6', format: 'tcg' });
  });

  it('falla si falta una carta de la sección 6', async () => {
    const { bytes } = await build((p) => {
      p.data = p.data.filter((c) => c.name !== 'Infinite Impermanence');
    });
    expect(await validateBytes(bytes)).toContain('falta la carta de la spec "Infinite Impermanence"');
  });

  it('falla si cae la cantidad de cartas respecto de la base anterior', async () => {
    const { bytes } = await build();
    expect((await validateBytes(bytes, { previousCount: 1000 })).join()).toMatch(/cayó de 1000 a 6/);
  });

  it('falla si una carta queda sin texto', async () => {
    const { bytes } = await build((p) => {
      p.data[4].desc = '';
    });
    expect((await validateBytes(bytes)).join()).toMatch(/campos obligatorios vacíos/);
  });

  it('falla con un mínimo de cartas mayor al disponible (como pasaría con una descarga cortada de la API)', async () => {
    const { bytes } = await build();
    expect((await validateBytes(bytes, { minCards: 10000 })).join()).toMatch(/solo hay 6 cartas/);
  });

  it('RS-04: las correcciones manuales se aplican después de la generación y reemplazan los efectos automáticos', async () => {
    const { bytes, manualApplied } = await build(undefined, {
      [String(FALLEN_VIRTUOUS)]: [{ text: 'Efecto corregido', category: 'activation', spellSpeed: 2, usesTarget: true, cost: 'Send 1 monster' }],
    });
    expect(manualApplied).toBe(1);
    const db = openCardsDb(await initSqlJs(), bytes);
    const eff = db.getCard(FALLEN_VIRTUOUS)!.effects;
    expect(eff).toHaveLength(1);
    expect(eff[0]).toMatchObject({ origin: 'manual', text: 'Efecto corregido', usesTarget: true });
    // Las demás cartas siguen con efectos automáticos
    expect(db.getCard(ALUBER)!.effects[0].origin).toBe('auto');
  });
});
