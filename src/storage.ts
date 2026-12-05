// Escenarios y preferencias van en IndexedDB, separados de la base de cartas, para que una actualización
// de la base no los borre (RD-06). Todo está envuelto en try/catch: si el navegador bloquea el almacenamiento
// (ventana privada, datos borrados), la app sigue funcionando sin guardar.
const DB_NAME = 'ygo-assistant';
const STORE = 'kv';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve) => {
      const q = db.transaction(STORE).objectStore(STORE).get(key);
      q.onsuccess = () => resolve(q.result as T | undefined);
      q.onerror = () => resolve(undefined);
    });
  } catch {
    return undefined;
  }
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* sin almacenamiento: seguimos en memoria */
  }
}

/** Pide almacenamiento persistente para reducir el riesgo de que iOS borre los datos (spec, sección 7). */
export function requestPersistence(): void {
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* no soportado */
  }
}
