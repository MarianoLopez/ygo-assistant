// Historial de consultas (RF-44): las últimas 10 se guardan solas y aparte las que el usuario guarda con nombre.
// Módulo puro (RP-05): la hora y los ids los pasa quien llama. El guardado en el navegador está en src/history.ts.
import type { CardData, Scenario } from './types.ts';

export interface HistoryEntry {
  id: string;
  /** Nombre que puso el usuario; `null` en las recientes sin guardar. */
  name: string | null;
  /** Milisegundos desde 1970 de la última vez que se guardó. */
  savedAt: number;
  scenario: Scenario;
}

export interface History {
  v: 1;
  saved: HistoryEntry[];
  recent: HistoryEntry[];
}

export const RECENT_MAX = 10;
export const emptyHistory = (): History => ({ v: 1, saved: [], recent: [] });

export const isHistory = (x: unknown): x is History =>
  !!x && typeof x === 'object' && (x as History).v === 1 && Array.isArray((x as History).saved) && Array.isArray((x as History).recent);

export const findEntry = (h: History, id: string): HistoryEntry | undefined => h.saved.find((e) => e.id === id) ?? h.recent.find((e) => e.id === id);
export const isSavedEntry = (h: History, id: string | null): boolean => !!id && h.saved.some((e) => e.id === id);

/**
 * Suma una consulta a las recientes (o la sube si ya estaba, con el mismo id). Una consulta guardada con nombre
 * no se repite entre las recientes. Se queda con las últimas RECENT_MAX.
 */
export function pushRecent(h: History, id: string, scenario: Scenario, now: number): History {
  if (isSavedEntry(h, id)) return h;
  const recent = [{ id, name: null, savedAt: now, scenario }, ...h.recent.filter((e) => e.id !== id)].slice(0, RECENT_MAX);
  return { ...h, recent };
}

/** Guarda con nombre: sale de las recientes (si estaba) y entra primera en las guardadas. */
export function saveAs(h: History, id: string, name: string, scenario: Scenario, now: number): History {
  const entry: HistoryEntry = { id, name: name.trim() || 'Sin nombre', savedAt: now, scenario };
  return { v: 1, saved: [entry, ...h.saved.filter((e) => e.id !== id)], recent: h.recent.filter((e) => e.id !== id) };
}

/** Reemplaza el escenario de una consulta (después de desbloquearla y confirmar los cambios). */
export function updateEntry(h: History, id: string, scenario: Scenario, now: number): History {
  const up = (e: HistoryEntry) => (e.id === id ? { ...e, scenario, savedAt: now } : e);
  return { ...h, saved: h.saved.map(up), recent: h.recent.map(up) };
}

export function renameEntry(h: History, id: string, name: string): History {
  return { ...h, saved: h.saved.map((e) => (e.id === id ? { ...e, name: name.trim() || e.name } : e)) };
}

export function removeEntry(h: History, id: string): History {
  return { ...h, saved: h.saved.filter((e) => e.id !== id), recent: h.recent.filter((e) => e.id !== id) };
}

/** Nombre automático: la pregunta, o las cartas de la cadena en orden. */
export function autoName(s: Scenario, names: Map<number, Pick<CardData, 'name'>>): string {
  if (s.question.trim()) return s.question.trim().slice(0, 60);
  const list = (s.mode === 'chain' ? s.links.map((l) => l.passcode) : s.cards).map((p) => names.get(p)?.name ?? String(p));
  if (!list.length) return 'Consulta vacía';
  const joined = list.join(s.mode === 'chain' ? ' → ' : ', ');
  return joined.length > 60 ? `${joined.slice(0, 57)}…` : joined;
}

/** ¿Cambió el escenario? (para preguntar antes de guardar o salir). */
export const sameScenario = (a: Scenario, b: Scenario): boolean => JSON.stringify(a) === JSON.stringify(b);
