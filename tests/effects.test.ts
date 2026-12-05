import { describe, expect, it } from 'vitest';
import { indexOutsideQuotes, splitEffects, splitSentences } from '../scripts/db/lib/effects.ts';

describe('splitEffects (PSCT)', () => {
  it('Aluber: dos Triggers opcionales con límite estricto "only once that turn"; el segundo apunta', () => {
    const desc =
      'If this card is Normal or Special Summoned: You can add 1 "Branded" Spell/Trap from your Deck to your hand.\n' +
      'If a face-up Fusion Monster you control is destroyed by battle, or leaves the field because of an opponent\'s card effect, while this card is in your GY: You can target 1 Effect Monster your opponent controls; Special Summon this card, and if you do, negate the targeted monster\'s effects until the end of this turn.\n' +
      'You can only use 1 "Aluber the Jester of Despia" effect per turn, and only once that turn.';
    const e = splitEffects(desc, { type: 'Effect Monster', race: 'Fairy', frameType: 'effect' });
    expect(e).toHaveLength(2); // la línea de límite no es un efecto: se aplica a los dos
    expect(e.map((x) => x.category)).toEqual(['trigger_optional', 'trigger_optional']);
    expect(e.map((x) => x.spellSpeed)).toEqual([1, 1]);
    expect(e.map((x) => x.usesTarget)).toEqual([false, true]);
    expect(e.map((x) => x.oncePerTurn)).toEqual(['hard+once_that_turn', 'hard+once_that_turn']);
  });

  it('Aluber en un solo párrafo (formato real de la API): igual separa dos efectos y el límite', () => {
    const desc =
      'If this card is Normal or Special Summoned: You can add 1 "Branded" Spell/Trap from your Deck to your hand. ' +
      'If a face-up Fusion Monster you control is destroyed by battle, or leaves the field because of an opponent\'s card effect, while this card is in your GY: You can target 1 Effect Monster your opponent controls; Special Summon this card, and if you do, negate the targeted monster\'s effects until the end of this turn. ' +
      'You can only use 1 "Aluber the Jester of Despia" effect per turn, and only once that turn.';
    const e = splitEffects(desc, { type: 'Effect Monster', race: 'Fairy', frameType: 'effect' });
    expect(e).toHaveLength(2);
    expect(e.map((x) => x.category)).toEqual(['trigger_optional', 'trigger_optional']);
    expect(e.map((x) => x.usesTarget)).toEqual([false, true]);
    expect(e.map((x) => x.oncePerTurn)).toEqual(['hard+once_that_turn', 'hard+once_that_turn']);
  });

  it('en un párrafo, las oraciones sin ":" ni ";" se pegan al efecto anterior', () => {
    const e = splitEffects(
      'Target 1 face-up monster your opponent controls; negate its effects (until the end of this turn). If you control no cards, you can activate this card from your hand.',
      { type: 'Trap Card', race: 'Normal' },
    );
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ category: 'activation', spellSpeed: 2, usesTarget: true });
    const s = splitEffects(
      'Fusion Summon 1 Fusion Monster from your Extra Deck, using 2 monsters from your hand as material. You cannot Special Summon from the Extra Deck the turn you activate this card. You can only activate 1 "X" per turn.',
      { type: 'Spell Card', race: 'Normal' },
    );
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ category: 'activation', spellSpeed: 1, oncePerTurn: 'hard' });
  });

  it('splitSentences no corta dentro de comillas ni paréntesis', () => {
    expect(splitSentences('Banish 1 "D.D. Warrior". (This is a note. Still note.) Draw 1 card.')).toEqual([
      'Banish 1 "D.D. Warrior".',
      '(This is a note. Still note.)',
      'Draw 1 card.',
    ]);
  });

  it('Normal Trap: la activación es el efecto, apunta, Spell Speed 2; la cláusula de la mano queda sin clasificar', () => {
    const e = splitEffects(
      'Target 1 face-up monster your opponent controls; negate its effects (until the end of this turn).\nYou can activate this card from your hand if you control no cards.',
      { type: 'Trap Card', race: 'Normal' },
    );
    expect(e[0]).toMatchObject({ category: 'activation', spellSpeed: 2, usesTarget: true });
    expect(e[1]).toMatchObject({ category: 'unclassified', spellSpeed: null });
  });

  it('Quick-Play con viñetas: cada viñeta es una activación de Spell Speed 2 y la nota entre paréntesis no es efecto elegible', () => {
    const e = splitEffects(
      '(This card is always treated as a "X" card.)\nActivate 1 of these effects;\n● Send 1 monster from your Extra Deck to the GY, then target 1 face-up card on the field; destroy it.\n● Target 1 monster in either GY; Special Summon it.',
      { type: 'Spell Card', race: 'Quick-Play' },
    );
    expect(e.map((x) => x.section)).toEqual(['note', 'main', 'main']);
    expect(e.slice(1).map((x) => [x.category, x.spellSpeed, x.usesTarget])).toEqual([
      ['activation', 2, true],
      ['activation', 2, true],
    ]);
    expect(e[1].cost).toBe('Send 1 monster from your Extra Deck to the GY');
  });

  it('Quick Effect con viñetas sueltas: las viñetas pertenecen al mismo efecto (Ash Blossom)', () => {
    const e = splitEffects(
      'When a card or effect is activated that includes any of these effects (Quick Effect): You can discard this card; negate that effect.\n● Add a card from the Deck to the hand.\n● Special Summon from the Deck.\nYou can only use this effect of "Ash Blossom & Joyous Spring" once per turn.',
      { type: 'Effect Monster', race: 'Zombie', frameType: 'effect' },
    );
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ category: 'quick', spellSpeed: 2, oncePerTurn: 'hard', cost: 'You can discard this card' });
    expect(e[0].text).toContain('● Special Summon from the Deck.');
  });

  it('un Normal Monster no tiene efectos; un "Once per turn:" es límite suave; sin ":" ni ";" queda sin clasificar', () => {
    expect(splitEffects('Just flavor text.', { type: 'Normal Monster', race: 'Dragon' })).toEqual([]);
    const e = splitEffects('Once per turn: You can draw 1 card.\nCannot be destroyed by battle.', { type: 'Effect Monster', race: 'Machine', frameType: 'effect' });
    expect(e[0]).toMatchObject({ category: 'ignition', oncePerTurn: 'soft' });
    expect(e[1]).toMatchObject({ category: 'unclassified', usesTarget: false });
  });

  it('los nombres de carta entre comillas con ":" no se toman como puntuación PSCT', () => {
    const text = 'Detach 1 material from a "Number 39: Utopia" you control: Target 1 monster; destroy it.';
    expect(indexOutsideQuotes(text, ':')).toBe(text.indexOf('control:') + 'control'.length);
    const [e] = splitEffects(text, { type: 'Effect Monster', race: 'Warrior', frameType: 'effect' });
    expect(e.usesTarget).toBe(true);
  });

  it('Péndulo: separa el efecto de Péndulo del de monstruo', () => {
    const e = splitEffects(
      '[ Pendulum Effect ]\nOnce per turn: You can destroy this card.\n----------------------------------------\n[ Monster Effect ]\nIf this card is Summoned: You can draw 1 card.',
      { type: 'Pendulum Effect Monster', race: 'Dragon', frameType: 'effect_pendulum' },
    );
    expect(e.map((x) => x.section)).toEqual(['pendulum', 'monster']);
  });

  it('línea de materiales de un Extra Deck no es un efecto elegible', () => {
    const e = splitEffects('2 Effect Monsters\nIf this card is Link Summoned: You can draw 1 card.', { type: 'Link Monster', race: 'Cyberse', frameType: 'link' });
    expect(e[0].section).toBe('materials');
    expect(e[1].category).toBe('trigger_optional');
  });
});
