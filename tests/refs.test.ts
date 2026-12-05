// Costo y objetivo con varias cartas, contexto, arrastrar para reordenar y migración (RF-26, RF-42, RF-43).
import { describe, expect, it } from 'vitest';
import { buildPrompt } from '../src/core/prompt.ts';
import { migrateScenario, moveLinkTo, newRef, pendingOf, removeLink, updateLink } from '../src/core/scenario.ts';
import { wizardSteps } from '../src/core/wizard.ts';
import type { Scenario } from '../src/core/types.ts';
import { ALUBER, FALLEN_VIRTUOUS, IMPERM, aluberChain, cardMap } from './helpers.ts';

const DARK_MAGICIAN = 46986414;
const BLUE_EYES = 89631139;
const OPTS = { includeDrafts: true, disabledConcepts: [] };

describe('arrastrar para reordenar (RF-26)', () => {
  it('moveLinkTo lleva el link a la posición pedida y recalcula los controladores supuestos', async () => {
    const { s } = await aluberChain('principal');
    const moved = moveLinkTo(s, 'L3', 0);
    expect(moved.links.map((l) => l.id)).toEqual(['L3', 'L1', 'L2']);
    expect(moveLinkTo(s, 'L1', 99).links.map((l) => l.id)).toEqual(['L2', 'L3', 'L1']);
    expect(moveLinkTo(s, 'L2', 1)).toBe(s); // mismo lugar: sin cambios
  });
});

describe('cartas sueltas: valores probables (RF-14, RF-36)', () => {
  it('costo: del texto «from your Extra Deck to the GY» sale Extra Deck → GY, todo supuesto', () => {
    const fusion = { passcode: 1, frameType: 'fusion' };
    const link = { controller: { v: 'me' as const, assumed: false } } as Parameters<typeof newRef>[2];
    const r = newRef('cost', fusion, link, 'Send 1 monster that mentions "Fallen of Albaz" from your Extra Deck to the GY', 'r1');
    expect(r).toMatchObject({ controller: { v: 'me', assumed: true }, from: { v: 'extra', assumed: true }, to: { v: 'gy', assumed: true } });
  });

  it('objetivo: «your opponent controls» supone que la controla el oponente', () => {
    const link = { controller: { v: 'me' as const, assumed: false } } as Parameters<typeof newRef>[2];
    const r = newRef('target', { passcode: 2, frameType: 'effect' }, link, 'You can target 1 Effect Monster your opponent controls; negate', 'r2');
    expect(r).toMatchObject({ controller: { v: 'opp', assumed: true }, from: { v: 'field', assumed: true }, to: { v: null } });
  });

  it('contexto: no supone nada', () => {
    const r = newRef('context', { passcode: 3, frameType: 'normal' }, null, '', 'r3');
    expect(r.controller.v).toBeNull();
    expect(r.from.v).toBeNull();
  });
});

describe('costo y objetivo con varias cartas (RF-42)', () => {
  async function withRefs() {
    const { s: base, db } = await aluberChain('principal');
    const cards = cardMap(db, [ALUBER, IMPERM, FALLEN_VIRTUOUS, DARK_MAGICIAN, BLUE_EYES]);
    const cost = { id: 'c1', passcode: DARK_MAGICIAN, controller: { v: 'me' as const, assumed: false }, from: { v: 'extra' as const, assumed: false }, to: { v: 'gy' as const, assumed: false } };
    const ref = { id: 't1', passcode: BLUE_EYES, controller: { v: 'opp' as const, assumed: true }, from: { v: 'monster_zone' as const, assumed: false }, to: { v: null, assumed: false } };
    let s = updateLink(base, 'L3', {
      cost: '',
      costCards: [cost],
      target: { kind: 'some', picks: [{ kind: 'link', linkId: 'L1' }, { kind: 'card', ref }], text: '' },
    });
    s = { ...s, context: [{ id: 'x1', passcode: BLUE_EYES, controller: { v: 'opp', assumed: false }, from: { v: 'gy', assumed: false }, to: { v: null, assumed: false } }] };
    return { s, cards, db };
  }

  it('el prompt lista cada carta en las líneas de siempre (sin secciones nuevas)', async () => {
    const { s, cards, db } = await withRefs();
    const text = buildPrompt(s, cards, db.concepts, OPTS).text;
    expect(text).toContain('Costo pagado: Dark Magician (controla: yo, Extra Deck → GY)');
    expect(text).toContain(
      'Objetivo: Aluber the Jester of Despia (carta del chain link 1), controla: yo (supuesto), zona: campo; Blue-Eyes White Dragon (controla: oponente (supuesto), zona: Monster Zone)',
    );
    expect(text).toContain('Otras cartas relevantes: Blue-Eyes White Dragon (controla: oponente, zona: GY)');
    // Las cartas sueltas también van con su texto completo (RP-02), una sola vez cada una.
    expect(text.match(/^## Blue-Eyes White Dragon$/gm)).toHaveLength(1);
    expect(text).toContain('Aparece en: costo del chain link 3');
    expect(text).toContain('Aparece en: objetivo del chain link 3 · otras cartas relevantes');
    expect(text.indexOf('# Rulings aplicables')).toBeGreaterThan(text.indexOf('## Dark Magician'));
  });

  it('una carta de costo cuenta como costo cargado; una carta de objetivo, como objetivo elegido', async () => {
    const { s, cards } = await withRefs();
    const L3 = s.links[2];
    expect(pendingOf(cards.get(FALLEN_VIRTUOUS), L3)).toEqual([]);
    expect(wizardSteps(s, cards).map((st) => st.key)).not.toContain('cost:L3');
  });

  it('al borrar un link, sale de los objetivos de los demás; si no queda nada, vuelve a pendiente', async () => {
    const { s } = await withRefs();
    const after = removeLink(s, 'L1');
    const t = after.links.find((l) => l.id === 'L3')!.target;
    expect(t).toMatchObject({ kind: 'some', picks: [{ kind: 'card' }] });
    expect(after.links.find((l) => l.id === 'L2')!.target).toBeNull(); // Imperm apuntaba solo a Aluber
  });
});

describe('migración de escenarios guardados', () => {
  it('pasa el objetivo único al formato de lista y completa lo que falta', () => {
    const old = {
      mode: 'chain',
      links: [
        { id: 'a', passcode: 1, target: { kind: 'link', linkId: 'b' }, cost: '' },
        { id: 'b', passcode: 2, target: { kind: 'text', text: 'un token' }, cost: '' },
      ],
    } as unknown as Scenario;
    const s = migrateScenario(old);
    expect(s.context).toEqual([]);
    expect(s.links[0]).toMatchObject({ costCards: [], target: { kind: 'some', picks: [{ kind: 'link', linkId: 'b' }], text: '' } });
    expect(s.links[1].target).toEqual({ kind: 'some', picks: [], text: 'un token' });
  });
});

describe('sin texto repetido (RP-02)', () => {
  it('si el efecto usado es la carta entera, «# Cartas» no repite el texto', async () => {
    const { s, cards, db } = await aluberChain('principal');
    // En la base real Impermanence es un solo efecto; acá se arma igual a partir del fixture.
    const imp = cards.get(IMPERM)!;
    const single = { ...imp, effects: [{ ...imp.effects[0], ord: 1, text: imp.desc }] };
    const map = new Map(cards).set(IMPERM, single);
    const s2 = updateLink(s, 'L2', { effect: { v: 1, assumed: false } });
    const text = buildPrompt(s2, map, db.concepts, OPTS).text;
    expect(text).toContain('## Infinite Impermanence\nPasscode: 10045474');
    expect(text).toContain('Aparece en: chain link 2\nTexto: igual al efecto usado en Chain Link 2');
    expect(text.split(imp.desc.replace(/\s*\n\s*/g, ' ')).length - 1).toBe(1); // el texto completo, una sola vez
    // Con un efecto parcial (Aluber, The Fallen) el texto completo sigue apareciendo.
    expect(text).toContain(cards.get(ALUBER)!.desc);
  });

  it('con «no sé cuál» o sin efecto elegido, el texto completo se mantiene', async () => {
    const { s, cards, db } = await aluberChain('principal');
    const imp = cards.get(IMPERM)!;
    const map = new Map(cards).set(IMPERM, { ...imp, effects: [{ ...imp.effects[0], ord: 1, text: imp.desc }] });
    const text = buildPrompt(updateLink(s, 'L2', { effect: { v: 'unknown', assumed: false } }), map, db.concepts, OPTS).text;
    expect(text).not.toContain('igual al efecto usado');
  });
});
