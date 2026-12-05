// Búsqueda por nombre y lectura de passcode. Portado de search.js de la prueba de escaneo (ygo-scan-test),
// sin cambiar el comportamiento medido allí. Sin dependencias del DOM.
import type { CardIndexEntry } from './types.ts';

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function trigrams(text: string): Set<string> {
  const s = ` ${text} `;
  const set = new Set<string>();
  for (let i = 0; i < s.length - 2; i++) set.add(s.slice(i, i + 3));
  return set;
}

export interface SearchableCard extends CardIndexEntry {
  norm: string;
  compact: string;
  grams: Set<string>;
}

export function prepare(cards: CardIndexEntry[]): SearchableCard[] {
  return cards.map((c) => {
    const norm = normalize(c.name);
    return { ...c, norm, compact: norm.replace(/ /g, ''), grams: trigrams(norm) };
  });
}

/**
 * 1) Todas las palabras presentes, en cualquier orden (RF-01, RF-06); 2) si no hay, parecido por trigramas (RO-02).
 * `recent` (passcodes, más reciente primero) desempata a favor de lo usado hace poco (RF-05).
 */
export function search(cards: SearchableCard[], query: string, limit = 12, recent: number[] = []): SearchableCard[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const recency = (c: SearchableCard) => {
    const i = recent.indexOf(c.passcode);
    return i < 0 ? Infinity : i;
  };
  const match = (text: string) => {
    const words = text.split(' ');
    const compact = text.replace(/ /g, '');
    return cards.filter((c) => words.every((w) => c.norm.includes(w)) || c.compact.includes(compact));
  };
  let exact = match(q);
  // El escaneo suele sumar el atributo al nombre: si no hay resultados, se quita del final.
  const trimmed = q.replace(/( (dark|light|earth|water|fire|wind|divine|spell|trap))+$/, '');
  if (!exact.length && trimmed !== q) exact = match(trimmed);
  if (exact.length) {
    const rank = (c: SearchableCard) => (c.norm === q || c.norm === trimmed ? 0 : c.norm.startsWith(q) ? 1 : 2);
    return exact.sort((a, b) => rank(a) - rank(b) || recency(a) - recency(b) || a.name.length - b.name.length).slice(0, limit);
  }
  const grams = trigrams(q);
  return cards
    .map((c): [number, SearchableCard] => {
      let common = 0;
      for (const g of grams) if (c.grams.has(g)) common++;
      return [(2 * common) / (grams.size + c.grams.size), c];
    })
    .filter(([score]) => score >= 0.4)
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([, c]) => c);
}

/** Busca 8 dígitos seguidos que correspondan a una carta real (passcode de cualquier arte). */
export function findPasscode<T>(text: string, byPasscode: Map<number, T>): T | null {
  const digits = text.replace(/\D/g, '');
  for (let i = 0; i + 8 <= digits.length; i++) {
    const card = byPasscode.get(Number(digits.slice(i, i + 8)));
    if (card) return card;
  }
  return null;
}

/** ¿El texto parece un passcode escrito o escaneado (solo dígitos y espacios)? */
export const looksLikePasscode = (value: string) => /^[\d\s]+$/.test(value) && value.replace(/\D/g, '').length >= 8;
