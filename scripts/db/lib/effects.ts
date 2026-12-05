// Separa el texto (`desc`) de una carta en efectos usando la puntuación PSCT (RD-10):
//   [Condición] : [Costo / objetivo] ; [Efecto]
// Todo lo que se infiere aquí es una HEURÍSTICA: la app lo marca "(inferida)" (RD-12)
// y el repositorio permite correcciones manuales (data/manual-effects.json, RS-04).
import type { Category, CardEffect, EffectSection } from '../../../src/core/types.ts';

export interface CardMeta {
  type: string; // ej. "Effect Monster", "Spell Card"
  race: string | null; // ej. "Quick-Play", "Counter", "Fairy"
  frameType?: string | null;
}

/** Índice del primer `ch` fuera de comillas dobles (los nombres de carta pueden llevar ':' o ';'). */
export function indexOutsideQuotes(text: string, ch: string, from = 0): number {
  let inQuotes = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ch && !inQuotes) return i;
  }
  return -1;
}

const COST_VERB = /^(?:you can\s+)?(send|discard|tribute|banish|pay|detach|remove|reveal|shuffle|return|release)\b/i;
const LIMIT_LINE = /^\s*(?:\(\d+\)\s*)?You can only (?:use|activate)\b/i;
const HARD = /You can only (?:use|activate)\b[^.]*?\bper turn/i;

interface RawUnit {
  /** Texto que se muestra (puede incluir el encabezado de una viñeta). */
  display: string;
  /** Texto sobre el que se infiere (sin encabezado). */
  body: string;
  section: EffectSection;
  bullet: boolean;
}

function limitOf(text: string): string | null {
  if (HARD.test(text)) return /only once that turn/i.test(text) ? 'hard+once_that_turn' : 'hard';
  if (/^\s*(?:\(\d+\)\s*)?Once per turn\b/i.test(text)) return 'soft';
  return null;
}

/** Oraciones de una línea, cortando en ". " fuera de comillas y paréntesis. */
export function splitSentences(line: string): string[] {
  const out: string[] = [];
  let inQuotes = false;
  let depth = 0;
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (!inQuotes && c === '(') depth++;
    else if (!inQuotes && c === ')') {
      depth = Math.max(0, depth - 1);
      // Fin de una nota entera entre paréntesis: "(This card is always treated as ….) Siguiente".
      if (depth === 0 && line[i - 1] === '.' && /^\s+[A-Z(]/.test(line.slice(i + 1, i + 3))) {
        out.push(line.slice(start, i + 1).trim());
        start = i + 1;
      }
    } else if (c === '.' && !inQuotes && depth === 0 && /^\s+[A-Z(]/.test(line.slice(i + 1, i + 3))) {
      out.push(line.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  const rest = line.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/**
 * La API a veces trae varios efectos en un mismo párrafo (ej. Aluber en la base real).
 * Dentro de una línea, una oración abre un efecto nuevo solo si trae su propia puntuación PSCT
 * (':' o ';' fuera de comillas), es una línea de límite o es una nota entre paréntesis.
 * Las demás oraciones (restricciones, cláusulas como "If you control no cards, you can activate
 * this card from your hand.") se pegan a la anterior.
 */
function splitParagraph(line: string): string[] {
  const parts: string[] = [];
  for (const s of splitSentences(line)) {
    const opens = indexOutsideQuotes(s, ':') >= 0 || indexOutsideQuotes(s, ';') >= 0
      || LIMIT_LINE.test(s) || /^\(.*\)$/.test(s);
    const prevIsNote = parts.length > 0 && /^\(.*\)$/.test(parts[parts.length - 1]);
    if (!parts.length || opens || prevIsNote) parts.push(s);
    else parts[parts.length - 1] += ` ${s}`;
  }
  return parts;
}

/** Parte el desc en unidades: una por línea (o por efecto dentro de un párrafo), y una por cada viñeta ●. */
function toUnits(desc: string): RawUnit[] {
  const lines = desc.replace(/\r\n?/g, '\n').split('\n');
  const units: RawUnit[] = [];
  let section: EffectSection = 'main';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^-{5,}$/.test(line)) continue; // separador de Péndulo
    const header = /^\[\s*(Pendulum Effect|Monster Effect)\s*\]$/i.exec(line);
    if (header) {
      section = /pendulum/i.test(header[1]) ? 'pendulum' : 'monster';
      continue;
    }
    if (line.includes('●')) {
      const [head, ...bullets] = line.split('●').map((s) => s.trim());
      if (head && !bullets.length) {
        units.push({ display: head, body: head, section, bullet: false });
        continue;
      }
      if (head) {
        // El encabezado ("Activate 1 of these effects;") es contexto de cada viñeta.
        for (const b of bullets) units.push({ display: `${head} ● ${b}`, body: b, section, bullet: true });
      } else {
        for (const b of bullets) units.push({ display: `● ${b}`, body: b, section, bullet: true });
      }
      continue;
    }
    for (const part of splitParagraph(line)) units.push({ display: part, body: part, section, bullet: false });
  }
  // Las viñetas pueden venir en líneas propias tras un encabezado: "Activate 1 of these effects;\n● A\n● B".
  // Ese caso queda como unidades separadas; el encabezado suelto se reintegra aquí.
  const merged: RawUnit[] = [];
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const next = units[i + 1];
    if (!u.bullet && next && next.display.startsWith('●') && /[;:]$/.test(u.display.trim())) {
      let j = i + 1;
      while (j < units.length && units[j].display.startsWith('●')) {
        merged.push({ display: `${u.display} ${units[j].display}`, body: units[j].body, section: units[j].section, bullet: true });
        j++;
      }
      i = j - 1;
    } else if (u.display.startsWith('●') && merged.length && !/[;:]$/.test(merged[merged.length - 1].display.trim())) {
      // Viñetas sueltas tras un efecto completo (ej. Ash Blossom): detallan ese mismo efecto, no son efectos nuevos.
      merged[merged.length - 1].display += `\n${u.display}`;
    } else merged.push(u);
  }
  return merged;
}

function segmentBeforeSemicolon(body: string): string {
  const colon = indexOutsideQuotes(body, ':');
  const afterColon = colon >= 0 ? body.slice(colon + 1) : body;
  const semi = indexOutsideQuotes(afterColon, ';');
  return semi >= 0 ? afterColon.slice(0, semi) : '';
}

function inferCost(body: string): string | null {
  const colon = indexOutsideQuotes(body, ':');
  const cond = colon >= 0 ? body.slice(0, colon).trim() : '';
  // "You can Tribute 1 monster: ..." — el costo va antes de los dos puntos.
  if (cond && COST_VERB.test(cond)) return cond;
  let pre = segmentBeforeSemicolon(body).trim();
  if (!pre) return null;
  pre = pre.split(/,?\s*(?:then,?\s*)?(?:and\s+)?(?:you can\s+)?\btarget\b/i)[0].trim();
  pre = pre.replace(/[,;]$/, '').trim();
  return pre && COST_VERB.test(pre) ? pre : null;
}

export function splitEffects(desc: string, meta: CardMeta): CardEffect[] {
  if (!desc || /Normal Monster/i.test(meta.type)) return []; // texto de ambientación, sin efectos
  const spellTrap = /Spell Card|Trap Card/i.test(meta.type);
  const race = meta.race ?? '';
  const activatable = spellTrap && /^(Normal|Quick-Play|Ritual|Equip|Counter)$/i.test(race || 'Normal');
  const isTrap = /Trap Card/i.test(meta.type);

  const units = toUnits(desc);
  const out: Omit<CardEffect, 'ord'>[] = [];
  const standaloneLimits: string[] = [];
  let activationTaken = false;
  let sawFirstLine = false;

  for (const u of units) {
    const body = u.body;
    const firstLine = !sawFirstLine;
    sawFirstLine = true;

    if (LIMIT_LINE.test(body) && !u.bullet) {
      // "You can only use 1 "X" effect per turn..." — vale para todos los efectos de la carta.
      standaloneLimits.push(body);
      continue;
    }
    if (/^\(.*\)$/.test(body)) {
      out.push(base(u, 'unclassified', null, 'note'));
      continue;
    }
    const colon = indexOutsideQuotes(body, ':');
    const semi = indexOutsideQuotes(body, ';');
    const hasPunct = colon >= 0 || semi >= 0;
    const cond = colon >= 0 ? body.slice(0, colon).trim() : '';
    const isQuick = /\(Quick Effect\)/i.test(body);

    // Línea de materiales (Extra Deck): "2 Effect Monsters", "1 Tuner + 1+ non-Tuner monsters"…
    if (firstLine && !spellTrap && /^(?:\d|Ritual)/.test(body) && !hasPunct && /Monster|Tuner/i.test(body)
      && /fusion|synchro|xyz|link/i.test(meta.frameType ?? '')) {
      out.push(base(u, 'unclassified', null, 'materials'));
      continue;
    }

    let category: Category = 'unclassified';
    let spellSpeed: 1 | 2 | 3 | null = null;

    if (activatable && (u.bullet || !activationTaken)) {
      // Normal/Quick-Play/Counter/etc.: lo que describe la carta es su activación (aunque no tenga ':' ni ';').
      category = 'activation';
      spellSpeed = isTrap ? (/Counter/i.test(race) ? 3 : 2) : /Quick-Play/i.test(race) ? 2 : 1;
      activationTaken = true;
    } else if (hasPunct) {
      if (isQuick) {
        category = 'quick';
        spellSpeed = 2;
      } else if (/^(?:\(\d+\)\s*)?(If|When)\b/i.test(cond) || /^During\b/i.test(cond)) {
        category = /\byou can\b/i.test(body) ? 'trigger_optional' : 'trigger_mandatory';
        spellSpeed = 1;
      } else {
        category = 'ignition';
        spellSpeed = 1;
      }
      if (spellTrap && !isQuick) spellSpeed = isTrap ? 2 : 1;
    }

    const usesTarget = hasPunct ? /\btarget\b/i.test(segmentBeforeSemicolon(body)) : false;
    const cost = hasPunct ? inferCost(body) : null;
    out.push({
      text: u.display,
      category,
      spellSpeed,
      usesTarget,
      cost,
      oncePerTurn: limitOf(body),
      origin: 'auto',
      section: u.section,
    });
  }

  // Los límites sueltos aplican a todos los efectos que no traen uno propio.
  if (standaloneLimits.length) {
    const lim = limitOf(standaloneLimits.join(' '));
    for (const e of out) if (e.section !== 'note' && e.section !== 'materials' && e.category !== 'unclassified' && !e.oncePerTurn) e.oncePerTurn = lim;
  }
  return out.map((e, i) => ({ ...e, ord: i + 1 }));
}

function base(u: RawUnit, category: Category, spellSpeed: 1 | 2 | 3 | null, section: EffectSection): Omit<CardEffect, 'ord'> {
  return { text: u.display, category, spellSpeed, usesTarget: false, cost: null, oncePerTurn: limitOf(u.body), origin: 'auto', section };
}
