import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPrompt } from '../src/core/prompt.ts';
import { blockingPendingCount, confirmed, newScenario, addCard, addLink, pendingOf, updateLink, warningsOf } from '../src/core/scenario.ts';
import { ALUBER, FALLEN_VIRTUOUS, IMPERM, ROOT, aluberChain, cardMap, loadFixtureDb } from './helpers.ts';

const WITH_DRAFTS = { includeDrafts: true, disabledConcepts: [] as string[] };
const NO_DRAFTS = { includeDrafts: false, disabledConcepts: [] as string[] };

/** Compara con tests/golden/<name>.txt. Si no existe, lo crea (para revisarlo a mano antes de confiar en él). */
function golden(name: string, actual: string) {
  const file = path.join(ROOT, 'tests/golden', `${name}.txt`);
  if (!existsSync(file) || process.env.UPDATE_GOLDEN) {
    writeFileSync(file, actual, 'utf8');
    return;
  }
  expect(actual).toBe(readFileSync(file, 'utf8'));
}

describe('Sección 6 — cadena de Aluber, caso principal (link 3 apunta a Aluber)', () => {
  it('el link 3 queda pendiente de objetivo hasta que se carga (acepta: "la app pide el objetivo del link 3")', async () => {
    const db = await loadFixtureDb();
    const cards = cardMap(db, [ALUBER, IMPERM, FALLEN_VIRTUOUS]);
    let s = newScenario('chain');
    s = addLink(s, cards.get(ALUBER)!, 'L1');
    s = addLink(s, cards.get(IMPERM)!, 'L2');
    s = addLink(s, cards.get(FALLEN_VIRTUOUS)!, 'L3');
    // Recién escaneada: Aluber y The Fallen tienen 2 efectos => efecto sin elegir; Impermanence tiene 1 => supuesto.
    expect(pendingOf(cards.get(ALUBER), s.links[0]).map((p) => p.key)).toEqual(['effect']);
    expect(s.links[1].effect).toEqual({ v: 1, assumed: true });
    expect(pendingOf(cards.get(FALLEN_VIRTUOUS), s.links[2]).map((p) => p.key)).toEqual(['effect']);
    // Con el efecto elegido (el que destruye) pide el objetivo y el costo:
    const L3 = { ...s.links[2], effect: { v: 2, assumed: false } };
    expect(pendingOf(cards.get(FALLEN_VIRTUOUS), L3).map((p) => p.key)).toEqual(['target', 'cost']);
    expect(blockingPendingCount(s, cards)).toBeGreaterThan(0);
  });

  it('valores probables: controlador alternado desde el jugador del turno, y zona según el tipo (RF-36)', async () => {
    const db = await loadFixtureDb();
    const cards = cardMap(db, [ALUBER, IMPERM, FALLEN_VIRTUOUS]);
    let s = newScenario('chain');
    s = addLink(s, cards.get(ALUBER)!, 'L1');
    s = addLink(s, cards.get(IMPERM)!, 'L2');
    s = addLink(s, cards.get(FALLEN_VIRTUOUS)!, 'L3');
    expect(s.links.map((l) => l.controller.v)).toEqual(['me', 'opp', 'me']);
    expect(s.links.every((l) => l.controller.assumed)).toBe(true);
    expect(s.links.map((l) => l.zone.v)).toEqual(['field', 'field', 'hand']);
    expect(s.links[1].wasSet).toEqual({ v: true, assumed: true }); // Trap colocada
    expect(s.links.every((l) => l.target === null && l.cost === '')).toBe(true); // nunca completa objetivo ni costo
  });

  it('el prompt contiene todo lo necesario y marca lo supuesto', async () => {
    const { s, cards, db } = await aluberChain('principal');
    const { text } = buildPrompt(s, cards, db.concepts, WITH_DRAFTS);

    for (const c of cards.values()) {
      expect(text).toContain(c.name);
      for (const line of c.desc.split('\n')) expect(text).toContain(line); // texto completo, RP-02
    }
    expect(text).toMatch(/## Chain Link 1: Aluber the Jester of Despia · controla: yo \(supuesto\)[\s\S]*## Chain Link 2: Infinite Impermanence · controla: oponente \(supuesto\)[\s\S]*## Chain Link 3: The Fallen & The Virtuous · controla: yo \(supuesto\)/);
    expect(text).toContain('Turno: 1 de yo (supuesto) · Fase: Main Phase 1 (supuesto) · Step: no aplica');
    expect(text).toContain('Efectos ya usados este turno: no especificado');
    expect(text).toContain('Otras cartas relevantes: no especificado');
    // Link 3 apunta a Aluber (el link 1); Impermanence apunta a Aluber también.
    const link3 = text.slice(text.indexOf('## Chain Link 3:'), text.indexOf('# Cartas'));
    expect(link3).toContain('Objetivo: Aluber the Jester of Despia (carta del chain link 1), controla: yo (supuesto), zona: campo');
    expect(link3).toContain('Costo pagado: Envié del Extra Deck al GY');
    const link2 = text.slice(text.indexOf('## Chain Link 2:'), text.indexOf('## Chain Link 3:'));
    expect(link2).toContain('Objetivo: Aluber the Jester of Despia (carta del chain link 1)');
    expect(link2).toContain('Estaba Set: sí (supuesto)');
    expect(link2).toContain('Columna: no especificado');
    expect(text).toContain('¿Cómo resuelve la cadena?');
    // Nada de "yo/oponente" mezclado con otros nombres (RP-04)
    expect(text).not.toMatch(/\b(jugador 1|jugador 2|rival|enemigo)\b/i);
  });

  it('inyecta los conceptos que corresponden a esta cadena, una sola vez cada uno (RC-02)', async () => {
    const { s, cards, db } = await aluberChain('principal');
    const { selection, text } = buildPrompt(s, cards, db.concepts, WITH_DRAFTS);
    expect(selection.injected.map((c) => c.id)).toEqual([
      'cadenas-lifo', // 3 links
      'carta-fuera-del-campo', // 3 links
      'spell-speed', // 3 links
      'tipos-efecto-monstruo', // participa Aluber
      'spell-trap-subtipos', // participan Impermanence y The Fallen
      'psct', // The Fallen paga un costo
      'psct-conjunciones', // los efectos usados dicen "then"
      'target', // los efectos usados (Impermanence y The Fallen) dicen "target"
      'negar-vs-destruir', // los efectos usados dicen "negate" y "destroy"
      'once-per-turn', // el texto tiene "per turn"
    ]);
    // Aluber es un «If ... you can»: no puede perder el timing, así que when-vs-if no entra.
    expect(selection.injected.map((c) => c.id)).not.toContain('when-vs-if');
    expect(selection.injected.map((c) => c.id)).not.toContain('segoc'); // un solo trigger
    expect(selection.injected.map((c) => c.id)).not.toContain('damage-step');
    for (const c of selection.injected) expect(text.split(`\n## ${c.titulo}`).length).toBe(2);
    expect(text).toContain('[borrador, sin revisar]');
  });

  it('sin "incluir borradores" entran solo los revisados (RC-06) y se informa cuáles borradores se omitieron', async () => {
    const { s, cards, db } = await aluberChain('principal');
    const { selection, text } = buildPrompt(s, cards, db.concepts, NO_DRAFTS);
    expect(selection.injected.map((c) => c.id)).toEqual(['cadenas-lifo', 'spell-speed', 'psct', 'psct-conjunciones', 'target']);
    expect(selection.omittedDrafts.length).toBe(5);
    expect(text).toContain('## PSCT: puntuación y costos\n');
    expect(text).not.toContain('borrador');
  });

  it('RC-03: el usuario puede desactivar un concepto', async () => {
    const { s, cards, db } = await aluberChain('principal');
    const { selection } = buildPrompt(s, cards, db.concepts, { includeDrafts: true, disabledConcepts: ['target'] });
    expect(selection.injected.map((c) => c.id)).not.toContain('target');
    expect(selection.disabled.map((c) => c.id)).toEqual(['target']);
  });

  it('RP-01: el mismo escenario genera siempre el mismo prompt', async () => {
    const a = await aluberChain('principal');
    const b = await aluberChain('principal');
    expect(buildPrompt(a.s, a.cards, a.db.concepts, WITH_DRAFTS).text).toBe(buildPrompt(b.s, b.cards, b.db.concepts, WITH_DRAFTS).text);
  });

  it('prompt completo (golden, con borradores)', async () => {
    const { s, cards, db } = await aluberChain('principal');
    golden('aluber-principal', buildPrompt(s, cards, db.concepts, WITH_DRAFTS).text);
  });

  it('avisos: el link 2 de Spell Speed 2 y el 3 (Quick-Play) son coherentes; el link 1 no avisa', async () => {
    const { s, cards } = await aluberChain('principal');
    expect(warningsOf(s, cards)).toEqual([]);
  });
});

describe('Sección 6 — variante (link 3 apunta a Impermanence)', () => {
  it('el link 3 apunta al link 2 y el prompt lo dice', async () => {
    const { s, cards, db } = await aluberChain('variante');
    const { text } = buildPrompt(s, cards, db.concepts, WITH_DRAFTS);
    const link3 = text.slice(text.indexOf('## Chain Link 3:'), text.indexOf('# Cartas'));
    expect(link3).toContain('Objetivo: Infinite Impermanence (carta del chain link 2)');
    expect(link3).not.toContain('Aluber the Jester of Despia (carta del chain link 1)');
  });

  it('el concepto de cadenas explica que la carta destruida igual resuelve su link (la variante lo necesita)', async () => {
    const { s, cards, db } = await aluberChain('variante');
    const { text } = buildPrompt(s, cards, db.concepts, WITH_DRAFTS);
    expect(text).toMatch(/sigue resolviendo su link aunque deje el campo/);
    expect(text).toMatch(/columna/);
  });

  it('prompt completo (golden, con borradores)', async () => {
    const { s, cards, db } = await aluberChain('variante');
    golden('aluber-variante', buildPrompt(s, cards, db.concepts, WITH_DRAFTS).text);
  });
});

describe('Plantilla de la spec (sección 5)', () => {
  const headings = (t: string) => t.split('\n').filter((l) => /^# /.test(l));
  it('modo Cadena: Rol, Instrucciones, Estado del duelo, Cadena, Cartas, Rulings aplicables, Pregunta (en ese orden)', async () => {
    const { s, cards, db } = await aluberChain('principal');
    expect(headings(buildPrompt(s, cards, db.concepts, WITH_DRAFTS).text)).toEqual([
      '# Rol',
      '# Instrucciones',
      '# Estado del duelo',
      '# Cadena (se resuelve del último link al primero)',
      '# Cartas (metadata y texto completo, una vez cada una)',
      '# Rulings aplicables',
      '# Pregunta',
    ]);
  });
  it('modo Carta: la misma plantilla sin la sección de cadena (RP-03)', async () => {
    const db = await loadFixtureDb();
    const s = addCard(newScenario('card'), ALUBER);
    expect(headings(buildPrompt(s, cardMap(db, [ALUBER]), db.concepts, WITH_DRAFTS).text)).toEqual([
      '# Rol', '# Instrucciones', '# Estado del duelo', '# Cartas (metadata y texto completo, una vez cada una)', '# Rulings aplicables', '# Pregunta',
    ]);
  });
  it('cada carta aparece una sola vez aunque esté en varios links', async () => {
    const db = await loadFixtureDb();
    const cards = cardMap(db, [ALUBER]);
    let s = addLink(newScenario('chain'), cards.get(ALUBER)!, 'A');
    s = addLink(s, cards.get(ALUBER)!, 'B');
    const text = buildPrompt(s, cards, db.concepts, NO_DRAFTS).text;
    expect(text.split('## Aluber the Jester of Despia\n').length).toBe(2);
    expect(text).toContain('Aparece en: chain link 1 y 2');
  });
});

describe('Modo Carta', () => {
  it('RP-03: omite la sección de cadena y no cuenta links', async () => {
    const db = await loadFixtureDb();
    const cards = cardMap(db, [ALUBER]);
    let s = newScenario('card');
    s = addCard(s, ALUBER);
    s = { ...s, question: '¿Otro Aluber puede activar su efecto este turno?' };
    const { text, selection } = buildPrompt(s, cards, db.concepts, WITH_DRAFTS);
    expect(text).not.toContain('# Cadena');
    expect(text).not.toContain('Chain Link');
    expect(text).toContain('## Aluber the Jester of Despia');
    expect(text).toContain('¿Otro Aluber puede activar su efecto este turno?');
    expect(selection.injected.map((c) => c.id)).not.toContain('cadenas-lifo');
    expect(selection.injected.map((c) => c.id)).toContain('once-per-turn');
  });

  it('una pregunta vacía figura como "no especificada"', async () => {
    const db = await loadFixtureDb();
    const s = addCard(newScenario('card'), ALUBER);
    expect(buildPrompt(s, cardMap(db, [ALUBER]), db.concepts, NO_DRAFTS).text).toContain('# Pregunta\nno especificada');
  });
});

describe('columna (RF-24)', () => {
  it('Impermanence activada desde la mano (no Set): la columna no aplica', async () => {
    const { s, cards, db } = await aluberChain('principal');
    const hand = updateLink(s, 'L2', { zone: confirmed('hand'), wasSet: confirmed(false) });
    const { text } = buildPrompt(hand, cards, db.concepts, NO_DRAFTS);
    expect(text).toContain('Activada desde: mano · Estaba Set: no · Columna: no aplica');
    const { text: set } = buildPrompt(s, cards, db.concepts, NO_DRAFTS);
    expect(set).toContain('Estaba Set: sí (supuesto) · Columna: no especificado');
  });
});
