// Historial de consultas (RF-44).
import { describe, expect, it } from 'vitest';
import { autoName, emptyHistory, isSavedEntry, pushRecent, RECENT_MAX, removeEntry, renameEntry, sameScenario, saveAs, updateEntry } from '../src/core/history.ts';
import { newScenario } from '../src/core/scenario.ts';

const s = newScenario('chain');

describe('historial', () => {
  it('guarda solo las últimas 10, y repetir una consulta la sube sin duplicarla', () => {
    let h = emptyHistory();
    for (let i = 0; i < 12; i++) h = pushRecent(h, `q${i}`, s, i);
    expect(h.recent).toHaveLength(RECENT_MAX);
    expect(h.recent[0].id).toBe('q11');
    h = pushRecent(h, 'q5', s, 100);
    expect(h.recent[0]).toMatchObject({ id: 'q5', savedAt: 100 });
    expect(h.recent.filter((e) => e.id === 'q5')).toHaveLength(1);
  });

  it('guardar con nombre la saca de las recientes; una guardada no vuelve a las recientes', () => {
    let h = pushRecent(emptyHistory(), 'a', s, 1);
    h = saveAs(h, 'a', '  Mi cadena  ', s, 2);
    expect(h.recent).toEqual([]);
    expect(h.saved[0]).toMatchObject({ id: 'a', name: 'Mi cadena' });
    expect(isSavedEntry(h, 'a')).toBe(true);
    expect(pushRecent(h, 'a', s, 3)).toBe(h);
  });

  it('actualizar, renombrar y borrar', () => {
    const q = { ...s, question: '¿Cómo resuelve?' };
    let h = saveAs(emptyHistory(), 'a', 'Uno', s, 1);
    h = updateEntry(h, 'a', q, 5);
    expect(h.saved[0]).toMatchObject({ savedAt: 5, scenario: { question: '¿Cómo resuelve?' } });
    h = renameEntry(h, 'a', 'Dos');
    expect(h.saved[0].name).toBe('Dos');
    expect(renameEntry(h, 'a', '   ').saved[0].name).toBe('Dos'); // un nombre vacío no borra el anterior
    expect(removeEntry(h, 'a').saved).toEqual([]);
  });

  it('nombre automático: la pregunta, o las cartas en orden', () => {
    expect(autoName({ ...s, question: '¿Es válida?' }, new Map())).toBe('¿Es válida?');
    const names = new Map([
      [1, { name: 'A' }],
      [2, { name: 'B' }],
    ]);
    const chain = { ...s, links: [{ passcode: 1 }, { passcode: 2 }] } as unknown as typeof s;
    expect(autoName(chain, names)).toBe('A → B');
  });

  it('detecta cambios para preguntar antes de guardar', () => {
    expect(sameScenario(s, { ...s })).toBe(true);
    expect(sameScenario(s, { ...s, used: 'x' })).toBe(false);
  });
});
