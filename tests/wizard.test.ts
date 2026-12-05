import { describe, expect, it } from 'vitest';
import { addCard, addLink, confirmed, newScenario, updateLink } from '../src/core/scenario.ts';
import { nextStep, wizardSteps } from '../src/core/wizard.ts';
import { ALUBER, FALLEN_VIRTUOUS, IMPERM, cardMap, loadFixtureDb } from './helpers.ts';

async function scanned() {
  const db = await loadFixtureDb();
  const cards = cardMap(db, [ALUBER, IMPERM, FALLEN_VIRTUOUS]);
  let s = newScenario('chain');
  s = addLink(s, cards.get(ALUBER)!, 'L1');
  s = addLink(s, cards.get(IMPERM)!, 'L2');
  s = addLink(s, cards.get(FALLEN_VIRTUOUS)!, 'L3');
  return { s, cards };
}

describe('asistente «Armar prompt» (RF-39)', () => {
  it('recién escaneada la cadena de Aluber: pregunta controladores, efecto y zona de cada link, columna de Impermanence y el estado', async () => {
    const { s, cards } = await scanned();
    expect(wizardSteps(s, cards).map((x) => x.key)).toEqual([
      'controllers',
      'effect:L1',
      'zone:L1',
      'effect:L2', // único efecto: supuesto, se confirma
      'zone:L2', // Trap: ¿Set o desde la mano?
      'target:L2', // Impermanence apunta
      'column:L2', // su texto menciona la columna
      'effect:L3',
      'zone:L3',
      'duel',
      'extras',
      'question',
    ]);
  });

  it('el objetivo y el costo aparecen cuando se elige el efecto que los usa; la columna se va si no estaba Set', async () => {
    const { s: s0, cards } = await scanned();
    let s = updateLink(s0, 'L3', { effect: confirmed<number | 'unknown'>(2) });
    const keys = () => wizardSteps(s, cards).map((x) => x.key).filter((k) => k.endsWith(':L3') || k.endsWith(':L2'));
    expect(keys()).toContain('target:L3');
    expect(keys()).toContain('cost:L3');
    s = updateLink(s, 'L2', { zone: confirmed('hand'), wasSet: confirmed(false) });
    expect(keys()).not.toContain('column:L2');
    expect(keys()).not.toContain('zone:L2');
    s = updateLink(s, 'L3', { target: { kind: 'some', picks: [{ kind: 'link', linkId: 'L1' }], text: '' }, cost: 'Envié un Fusion' });
    expect(keys()).not.toContain('target:L3');
    expect(keys()).not.toContain('cost:L3');
  });

  it('nextStep salta lo visto; al terminar devuelve null', async () => {
    const { s, cards } = await scanned();
    const steps = wizardSteps(s, cards);
    expect(nextStep(steps, new Set())?.key).toBe('controllers');
    expect(nextStep(steps, new Set(['controllers', 'effect:L1']))?.key).toBe('zone:L1');
    expect(nextStep(steps, new Set(steps.map((x) => x.key)))).toBeNull();
  });

  it('Modo Carta: solo estado, extras y pregunta', async () => {
    const { cards } = await scanned();
    const s = addCard(newScenario('card'), ALUBER);
    expect(wizardSteps(s, cards).map((x) => x.key)).toEqual(['duel', 'extras', 'question']);
  });
});
