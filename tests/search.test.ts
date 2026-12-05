import { describe, expect, it } from 'vitest';
import { findPasscode, looksLikePasscode, normalize, prepare, search } from '../src/core/search.ts';
import { loadFixtureDb } from './helpers.ts';

describe('búsqueda por nombre (RF-01, RF-06, RO-02)', async () => {
  const db = await loadFixtureDb();
  const cards = prepare(db.index);
  const names = (q: string) => search(cards, q).map((c) => c.name);

  it('"jest alub" encuentra a Aluber (palabras en cualquier parte y orden)', () => {
    expect(names('jest alub')).toEqual(['Aluber the Jester of Despia']);
  });
  it('ignora mayúsculas, acentos y signos', () => {
    expect(names('THE FALLEN & the virtuous')).toEqual(['The Fallen & The Virtuous']);
    expect(names('ásh blossóm')).toEqual(['Ash Blossom & Joyous Spring']);
  });
  it('desde 2 caracteres; con 1 no sugiere', () => {
    expect(names('a').length).toBe(0);
    expect(names('dark')).toEqual(['Dark Magician']);
  });
  it('tolera errores leves de lectura por trigramas', () => {
    expect(names('Aluber the Jestar of Despia')).toContain('Aluber the Jester of Despia');
  });
  it('quita el atributo que el escaneo suma al final del nombre', () => {
    expect(names('Dark Magician DARK')).toEqual(['Dark Magician']);
  });
  it('lo usado recientemente aparece primero cuando hay empate (RF-05)', () => {
    // "sp" aparece en "Despia" y en "Spring", ninguno empieza con "sp": empatan.
    expect(names('sp')).toEqual(['Aluber the Jester of Despia', 'Ash Blossom & Joyous Spring']);
    const ash = cards.find((c) => c.name.startsWith('Ash'))!.passcode;
    expect(search(cards, 'sp', 12, [ash]).map((c) => c.name)).toEqual(['Ash Blossom & Joyous Spring', 'Aluber the Jester of Despia']);
  });
});

describe('passcode', async () => {
  const db = await loadFixtureDb();
  it('lo encuentra aunque el OCR sume ruido, y también por arte alternativo', () => {
    expect(findPasscode('x 6296 2630 \n 1', db.byPasscode)?.name).toBe('Aluber the Jester of Despia');
    expect(findPasscode('36996508', db.byPasscode)?.name).toBe('Dark Magician'); // arte alternativo
  });
  it('un número de 8 dígitos que no es carta no devuelve nada', () => {
    expect(findPasscode('12345678', db.byPasscode)).toBeNull();
  });
  it('looksLikePasscode distingue dígitos de nombres', () => {
    expect(looksLikePasscode('62962630')).toBe(true);
    expect(looksLikePasscode('6296 2630')).toBe(true);
    expect(looksLikePasscode('Aluber')).toBe(false);
    expect(looksLikePasscode('1234')).toBe(false);
  });
  it('normalize', () => {
    expect(normalize('  Ñandú & Co.  ')).toBe('nandu co');
  });
});
