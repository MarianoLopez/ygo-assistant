import { describe, expect, it } from 'vitest';
import { PasscodeVote, digitWindows, uniqueNeighbor } from '../src/core/passcodeVote.ts';

// Mapa sintético: los passcodes son números de prueba, no datos de cartas.
const db = new Map<number, string>([
  [62962630, 'A'],
  [12345678, 'B'],
  [12345679, 'C'], // vecino de B a 1 dígito: B y C son ambiguos entre sí
]);

describe('PasscodeVote', () => {
  it('ventanas de 8 dígitos ignorando ruido', () => {
    expect(digitWindows('x 6296 2630\n1')).toEqual(['62962630', '29626301']);
    expect(digitWindows('4 5')).toEqual([]);
  });

  it('coincidencia exacta en una sola lectura', () => {
    expect(new PasscodeVote(db).add('6296 2630')).toEqual({ card: 'A', how: 'exact' });
  });

  it('a 1 dígito de una sola carta: se ofrece cuando lo confirman dos lecturas', () => {
    const v = new PasscodeVote(db);
    expect(v.add('62962680')).toBeNull(); // una sola lectura no alcanza
    expect(v.add('62962638')).toEqual({ card: 'A', how: 'fuzzy' });
    expect(uniqueNeighbor('12345670', db)).toBeNull(); // B y C a 1 dígito: ambiguo
  });

  it('acepta una ventana a 1 dígito aunque la lectura traiga ruido alrededor', () => {
    const v = new PasscodeVote(db);
    expect(v.add('4 1 6256263015 2020')).toBeNull(); // lecturas reales del iPhone (9 → 5)
    expect(v.add('3 1 96256263015 2020')).toEqual({ card: 'A', how: 'fuzzy' });
  });

  it('arma el passcode entre lecturas con 2 errores distintos cada una (ninguna sirve sola)', () => {
    const v = new PasscodeVote(db);
    expect(v.add('62952680')).toBeNull();
    expect(v.add('62562631')).toBeNull();
    expect(v.add('68962830')).toEqual({ card: 'A', how: 'consensus' });
  });

  it('si dos ventanas de una lectura apuntan a cartas distintas, no ofrece nada', () => {
    // '12345688' está a 1 dígito solo de B; '62962680' a 1 solo de A: dos cartas posibles.
    expect(new PasscodeVote(db).add('12345688 62962680')).toBeNull();
  });

  it('lecturas parciales (menos de 8 dígitos) no cuentan ni rompen', () => {
    const v = new PasscodeVote(db);
    expect(v.add('4')).toBeNull();
    expect(v.add('45')).toBeNull();
    expect(v.add('62962630')?.card).toBe('A');
  });

  it('reset olvida las lecturas anteriores', () => {
    const v = new PasscodeVote(db);
    v.add('62952680');
    v.add('62562631');
    v.reset();
    expect(v.add('68962830')).toBeNull();
  });
});
