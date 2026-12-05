// Carga los rulings: un archivo .md por concepto en rules/ (RDOC-02, RC-05).
// Formato: frontmatter `clave: valor` entre '---', y debajo el cuerpo en español con términos en inglés.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Concept } from '../../../src/core/types.ts';

const REQUIRED = ['id', 'titulo', 'activacion', 'fuente', 'fecha', 'licencia', 'estado', 'version', 'orden'] as const;

export function parseConceptFile(file: string, raw: string): Concept {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) throw new Error(`${file}: falta el frontmatter ('---' ... '---')`);
  const meta: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const i = line.indexOf(':');
    if (i < 0) throw new Error(`${file}: línea de frontmatter inválida: "${line}"`);
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  for (const k of REQUIRED) if (!meta[k]) throw new Error(`${file}: falta el campo "${k}"`);
  if (meta.estado !== 'borrador' && meta.estado !== 'revisado') throw new Error(`${file}: estado debe ser borrador o revisado`);
  const orden = Number(meta.orden);
  if (!Number.isFinite(orden)) throw new Error(`${file}: orden debe ser un número`);
  // Los comentarios HTML son notas para quien edita; no deben llegar al prompt.
  const cuerpo = m[2].replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!cuerpo) throw new Error(`${file}: el cuerpo está vacío`);
  return {
    id: meta.id,
    titulo: meta.titulo,
    activacion: meta.activacion,
    fuente: meta.fuente,
    url: meta.url ?? '',
    fecha: meta.fecha,
    licencia: meta.licencia,
    estado: meta.estado,
    version: meta.version,
    orden,
    cuerpo,
  };
}

export async function loadConcepts(dir: string): Promise<Concept[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md').sort();
  const out: Concept[] = [];
  for (const f of files) out.push(parseConceptFile(f, await readFile(path.join(dir, f), 'utf8')));
  const ids = new Set<string>();
  for (const c of out) {
    if (ids.has(c.id)) throw new Error(`id de concepto repetido: ${c.id}`);
    ids.add(c.id);
  }
  return out.sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id));
}
