// Cliente mínimo de la API v7 de YGOPRODeck. Solo cartas TCG (RD-07).
// Límite de la API: 20 requests/seg, bloqueo de 1 hora al excederlo (RD-02).
// Por eso se baja TODO en una sola request y se guarda en data/.cache.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const API_BASE = 'https://db.ygoprodeck.com/api/v7';
export const CARDS_URL = `${API_BASE}/cardinfo.php?format=tcg`;
export const VERSION_URL = `${API_BASE}/checkDBVer.php`;

export interface ApiCard {
  id: number;
  name: string;
  type: string;
  frameType?: string;
  desc: string;
  race?: string;
  attribute?: string;
  atk?: number;
  def?: number;
  level?: number;
  linkval?: number;
  scale?: number;
  archetype?: string;
  card_images?: { id: number }[];
}
export interface ApiPayload {
  data: ApiCard[];
}
export interface DbVersion {
  database_version: string;
  last_update?: string;
}

async function getJson<T>(url: string, tries = 3): Promise<T> {
  let lastError: unknown;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'ygo-assistant (proyecto personal, sin fines comerciales)' } });
      if (res.status === 429) throw new Error('HTTP 429: la API limitó las requests; esperá antes de reintentar (puede bloquear 1 hora).');
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
      return (await res.json()) as T;
    } catch (e) {
      lastError = e;
      if (e instanceof Error && e.message.startsWith('HTTP 429')) break; // no insistir contra el límite
      if (i < tries) await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
  throw new Error(`No se pudo consultar la API de YGOPRODeck: ${(lastError as Error)?.message ?? lastError}`);
}

export async function fetchDbVersion(): Promise<DbVersion> {
  const raw = await getJson<DbVersion | DbVersion[]>(VERSION_URL);
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (!v?.database_version) throw new Error('checkDBVer.php no devolvió database_version');
  return v;
}

export async function fetchAllCards(cacheFile: string, useCache: boolean): Promise<ApiPayload> {
  if (useCache) {
    try {
      return JSON.parse(await readFile(cacheFile, 'utf8')) as ApiPayload;
    } catch {
      console.log('Sin caché local; se descarga de la API.');
    }
  }
  console.log('Descargando todas las cartas TCG (una sola request)…');
  const payload = await getJson<ApiPayload>(CARDS_URL);
  await mkdir(path.dirname(cacheFile), { recursive: true });
  await writeFile(cacheFile, JSON.stringify(payload));
  return payload;
}
