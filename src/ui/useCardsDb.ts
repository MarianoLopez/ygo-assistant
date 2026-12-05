import { useEffect, useState } from 'react';
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { openCardsDb, type CardsDb } from '../db/cardsDb.ts';

export type DbState = { status: 'loading' } | { status: 'ready'; db: CardsDb } | { status: 'error'; message: string };

/** Carga cards.sqlite (generada por `npm run db:build`) y la abre con SQLite WASM. */
export function useCardsDb(): DbState {
  const [state, setState] = useState<DbState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [SQL, res] = await Promise.all([
          initSqlJs({ locateFile: () => wasmUrl }),
          fetch(`${import.meta.env.BASE_URL}cards.sqlite`, { cache: 'no-cache' }),
        ]);
        if (!res.ok) throw new Error(`No se encontró cards.sqlite (HTTP ${res.status}). Corré "npm run db:build".`);
        const db = openCardsDb(SQL, new Uint8Array(await res.arrayBuffer()));
        if (!cancelled) setState({ status: 'ready', db });
      } catch (e) {
        if (!cancelled) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
