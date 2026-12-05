// Acumula lecturas del OCR entre cuadros para reconocer un passcode aunque ninguna lectura sola sea perfecta.
// Lógica pura (RP-05): sin DOM ni tiempo; el escáner le pasa el texto de cada lectura.
//
// Estrategia:
//  1. Coincidencia exacta de 8 dígitos seguidos (como findPasscode).
//  2. Consenso: con las ventanas de 8 dígitos de las últimas lecturas que se parecen (≤ 4 dígitos distintos),
//     se arma el dígito más votado por posición y se busca esa cadena.
//  3. Tolerancia de 1 dígito: si una ventana está a 1 dígito de UNA sola carta en dos lecturas recientes, o el
//     consenso de varias lecturas lo está, se ofrece esa.
// El resultado siempre pasa por la confirmación del usuario (RF-04), así que un error cuesta un toque en «No».

export interface PasscodeMatch<T> {
  card: T;
  /** exact: 8 dígitos leídos tal cual · consensus: armado entre lecturas · fuzzy: a 1 dígito de una sola carta. */
  how: 'exact' | 'consensus' | 'fuzzy';
}

/** Todas las ventanas de 8 dígitos seguidos del texto (ignora espacios y otros signos). */
export function digitWindows(text: string): string[] {
  const digits = text.replace(/\D/g, '');
  const out: string[] = [];
  for (let i = 0; i + 8 <= digits.length; i++) out.push(digits.slice(i, i + 8));
  return out;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

/** Carta única a exactamente 1 dígito de distancia; null si no hay ninguna o hay más de una. */
export function uniqueNeighbor<T>(w: string, byPasscode: Map<number, T>): T | null {
  let found: T | null = null;
  let key = -1;
  for (let i = 0; i < 8; i++) {
    for (let d = 0; d <= 9; d++) {
      const c = String(d);
      if (c === w[i]) continue;
      const n = Number(w.slice(0, i) + c + w.slice(i + 1));
      const card = byPasscode.get(n);
      if (card === undefined) continue;
      if (found !== null && n !== key) return null; // ambiguo
      found = card;
      key = n;
    }
  }
  return found;
}

function consensus(group: string[]): string {
  let out = '';
  for (let i = 0; i < 8; i++) {
    const count = new Map<string, number>();
    for (const w of group) count.set(w[i], (count.get(w[i]) ?? 0) + 1);
    let best = '';
    let n = 0;
    for (const [c, k] of count) if (k > n) [best, n] = [c, k];
    out += best;
  }
  return out;
}

export class PasscodeVote<T> {
  private history: string[][] = [];
  /** Carta a 1 dígito que dio cada lectura reciente (o null). Una sola coincidencia así no alcanza. */
  private fuzzyHits: (T | null)[] = [];

  constructor(
    private readonly byPasscode: Map<number, T>,
    /** Cuántas lecturas recientes se recuerdan. */
    private readonly depth = 6,
  ) {}

  /** Olvida las lecturas anteriores (al confirmar o descartar una carta, o al cambiar de carta). */
  reset(): void {
    this.history = [];
    this.fuzzyHits = [];
  }

  /** Suma una lectura y devuelve la carta si ya alcanza. */
  add(text: string): PasscodeMatch<T> | null {
    const windows = digitWindows(text);
    for (const w of windows) {
      const card = this.byPasscode.get(Number(w));
      if (card !== undefined) return { card, how: 'exact' };
    }
    if (windows.length) {
      this.history.push(windows);
      if (this.history.length > this.depth) this.history.shift();
    }
    const recent = this.history.flat();
    for (const w of windows) {
      // Lecturas con 2 errores distintos cada una difieren hasta en 4 dígitos entre sí: se juntan hasta 4,
      // pero ese consenso solo vale si da EXACTO una carta. Con lecturas más parecidas (≤ 2) se acepta
      // además el consenso a 1 dígito de una sola carta.
      const wide = recent.filter((r) => hamming(r, w) <= 4);
      if (wide.length >= 3) {
        const card = this.byPasscode.get(Number(consensus(wide)));
        if (card !== undefined) return { card, how: 'consensus' };
      }
      const close = recent.filter((r) => hamming(r, w) <= 2);
      if (close.length >= 3) {
        const m = consensus(close);
        const card = this.byPasscode.get(Number(m));
        if (card !== undefined) return { card, how: 'consensus' };
        const near = uniqueNeighbor(m, this.byPasscode);
        if (near !== null) return { card: near, how: 'fuzzy' };
      }
    }
    // Una lectura con una ventana a 1 dígito de una sola carta. Si varias ventanas de la misma lectura
    // apuntan a cartas distintas, es ambiguo y no se ofrece nada. (Medido en cuadros reales: el OCR suele
    // errar un dígito y sumar ruido alrededor, ej. "6296263915".)
    const near = new Set<T>();
    for (const w of windows) {
      const c = uniqueNeighbor(w, this.byPasscode);
      if (c !== null) near.add(c);
    }
    const hit = near.size === 1 ? [...near][0] : null;
    if (windows.length) {
      this.fuzzyHits.push(hit);
      if (this.fuzzyHits.length > this.depth) this.fuzzyHits.shift();
    }
    // Se ofrece cuando la misma carta salió a 1 dígito en DOS lecturas recientes: en la medición, una sola
    // lectura así a veces apuntaba a otra carta (2 dígitos mal que caen cerca de otro passcode).
    if (hit !== null && this.fuzzyHits.filter((c) => c === hit).length >= 2) return { card: hit, how: 'fuzzy' };
    return null;
  }
}
