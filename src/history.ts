// Guardado del historial de consultas en localStorage (RF-44), aparte de la base de cartas (RD-06).
// Si el navegador bloquea el almacenamiento, el historial vive solo mientras la app esté abierta.
import { emptyHistory, isHistory, type History } from './core/history.ts';
import { migrateScenario } from './core/scenario.ts';

const KEY = 'ygo-assistant:history';

export function loadHistory(): History {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown;
    if (!isHistory(raw)) return emptyHistory();
    const fix = (e: History['saved'][number]) => ({ ...e, scenario: migrateScenario(e.scenario) });
    return { v: 1, saved: raw.saved.map(fix), recent: raw.recent.map(fix) };
  } catch {
    return emptyHistory();
  }
}

export function storeHistory(h: History): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    /* sin espacio o bloqueado: seguimos en memoria */
  }
}
