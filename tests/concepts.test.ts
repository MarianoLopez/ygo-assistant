import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { collectFacts, matches, selectConcepts, type Facts } from '../src/core/concepts.ts';
import { addLink, newScenario, updateLink } from '../src/core/scenario.ts';
import { loadConcepts, parseConceptFile } from '../scripts/db/lib/concepts.ts';
import { ALUBER, ROOT, cardMap, loadFixtureDb } from './helpers.ts';

const base: Facts = { links: 0, triggers: 0, monster: false, spelltrap: false, activatedEffect: false, triggerOptional: false, usedEffects: false, damageStep: false, text: '', usedText: '', triggerWhen: false, cost: false };

describe('reglas de activación', () => {
  it('links>=N, triggers>=N, text:, phase y "|" (alcanza con una)', () => {
    expect(matches('links>=2', { ...base, links: 2 })).toBe(true);
    expect(matches('links>=2', { ...base, links: 1 })).toBe(false);
    expect(matches('triggers>=2', { ...base, triggers: 2 })).toBe(true);
    expect(matches('text:negate | text:destroy', { ...base, text: 'you may destroy it' })).toBe(true);
    expect(matches('text:negate | text:destroy', { ...base, text: 'draw' })).toBe(false);
    expect(matches('text:per turn | used_effects', { ...base, usedEffects: true })).toBe(true);
    expect(matches('phase=damage_step', { ...base, damageStep: true })).toBe(true);
    expect(matches('always', base)).toBe(true);
  });
  it('used_text: mira solo los efectos usados; trigger_when, el Trigger opcional con «when»', () => {
    expect(matches('used_text:target', { ...base, text: 'target 1 monster', usedText: 'add 1 card' })).toBe(false);
    expect(matches('used_text:target', { ...base, usedText: 'target 1 monster' })).toBe(true);
    expect(matches('trigger_when', { ...base, triggerOptional: true })).toBe(false);
    expect(matches('trigger_when', { ...base, triggerWhen: true })).toBe(true);
  });
  it('cost: se cumple si algún link pagó o indica un costo', () => {
    expect(matches('cost', base)).toBe(false);
    expect(matches('cost', { ...base, cost: true })).toBe(true);
  });
  it('una regla desconocida falla fuerte en vez de ignorarse', () => {
    expect(() => matches('lunes', base)).toThrow(/desconocida/);
  });
});

describe('selección sobre escenarios', async () => {
  const db = await loadFixtureDb();
  it('Damage Step se inyecta solo en Battle Phase / Damage Step', () => {
    const cards = cardMap(db, [ALUBER]);
    let s = addLink(newScenario('chain'), cards.get(ALUBER)!, 'L1');
    const ids = () => selectConcepts(s, cards, db.concepts, { includeDrafts: true, disabledConcepts: [] }).injected.map((c) => c.id);
    expect(ids()).not.toContain('damage-step');
    s = { ...s, phase: { v: 'battle', assumed: false }, battleStep: 'damage' };
    expect(ids()).toContain('damage-step');
    s = { ...s, battleStep: 'battle' };
    expect(ids()).not.toContain('damage-step');
  });
  it('SEGOC: aparece con 2 o más Trigger Effects entre los links', () => {
    const cards = cardMap(db, [ALUBER]);
    let s = newScenario('chain');
    s = addLink(s, cards.get(ALUBER)!, 'L1');
    s = addLink(s, cards.get(ALUBER)!, 'L2');
    s = updateLink(s, 'L1', { effect: { v: 1, assumed: false } });
    expect(collectFacts(s, cards).triggers).toBe(1);
    s = updateLink(s, 'L2', { effect: { v: 2, assumed: false } });
    expect(collectFacts(s, cards).triggers).toBe(2);
    expect(selectConcepts(s, cards, db.concepts, { includeDrafts: true, disabledConcepts: [] }).injected.map((c) => c.id)).toContain('segoc');
  });
  it('used_text: con un efecto elegido no mira los otros efectos de la carta', () => {
    const cards = cardMap(db, [ALUBER]);
    let s = addLink(newScenario('chain'), cards.get(ALUBER)!, 'L1');
    expect(collectFacts(s, cards).usedText).toContain('target'); // sin efecto elegido: carta entera
    s = updateLink(s, 'L1', { effect: { v: 1, assumed: false } });
    expect(collectFacts(s, cards).usedText).not.toContain('target');
    expect(collectFacts(s, cards).triggerWhen).toBe(false); // «If ... you can» no pierde el timing
  });
  it('PSCT: costos entra solo con costo; conjunciones, solo si el efecto usado las tiene', () => {
    const cards = cardMap(db, [ALUBER]);
    let s = addLink(newScenario('chain'), cards.get(ALUBER)!, 'L1');
    s = updateLink(s, 'L1', { effect: { v: 1, assumed: false } }); // «If ... you can add 1 ...»: sin costo ni conjunciones
    const ids = () => selectConcepts(s, cards, db.concepts, { includeDrafts: false, disabledConcepts: [] }).injected.map((c) => c.id);
    expect(collectFacts(s, cards).cost).toBe(false);
    expect(ids()).not.toContain('psct');
    expect(ids()).not.toContain('psct-conjunciones');
    s = updateLink(s, 'L1', { cost: 'pagué 1000 LP' });
    expect(ids()).toContain('psct');
    s = updateLink(s, 'L1', { cost: '', effect: { v: 2, assumed: false } }); // «Special Summon this card, and if you do, ...»
    expect(ids()).toContain('psct-conjunciones');
  });
  it('"límites once per turn" también se activa si el usuario anotó efectos usados', () => {
    const cards = cardMap(db, [ALUBER]);
    const s = { ...addLink(newScenario('chain'), cards.get(ALUBER)!, 'L1'), used: 'Ash Blossom' };
    expect(collectFacts(s, cards).usedEffects).toBe(true);
  });
});

describe('carga de rulings desde rules/*.md', () => {
  it('todos los archivos del repo son válidos y están ordenados; los revisados tienen URL de fuente (RC-01, RC-06)', async () => {
    const concepts = await loadConcepts(path.join(ROOT, 'rules'));
    expect(concepts.length).toBe(13);
    expect(concepts.map((c) => c.orden)).toEqual([...concepts.map((c) => c.orden)].sort((a, b) => a - b));
    const revisados = concepts.filter((c) => c.estado === 'revisado');
    expect(revisados.map((c) => c.id)).toEqual(['cadenas-lifo', 'spell-speed', 'psct', 'psct-conjunciones', 'target', 'segoc', 'when-vs-if']);
    expect(revisados.every((c) => /^https:\/\/(yugipedia\.com|www\.yugioh-card\.com)/.test(c.url ?? ''))).toBe(true);
    expect(concepts.every((c) => c.licencia && c.fuente)).toBe(true); // RC-07
    expect(concepts.every((c) => !c.cuerpo.includes('<!--'))).toBe(true);
  });
  it('rechaza archivos incompletos', () => {
    expect(() => parseConceptFile('x.md', 'sin frontmatter')).toThrow(/frontmatter/);
    expect(() => parseConceptFile('x.md', '---\nid: a\n---\ncuerpo')).toThrow(/falta el campo/);
    const ok = '---\nid: a\ntitulo: A\nactivacion: always\nfuente: f\nfecha: 2026-01-01\nlicencia: l\nestado: oficial\nversion: 1\norden: 1\n---\ncuerpo';
    expect(() => parseConceptFile('x.md', ok)).toThrow(/estado/);
    expect(parseConceptFile('x.md', ok.replace('oficial', 'revisado')).estado).toBe('revisado');
  });
});
