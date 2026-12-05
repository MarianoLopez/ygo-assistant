// Generador del prompt. Sigue la plantilla de la spec, sección 5 (texto plano, secciones fijas).
// Módulo PURO: mismo escenario => mismo prompt (RP-01). No lee fecha, azar ni DOM.
// "yo" y "oponente" se usan siempre igual (RP-04); "(supuesto)" marca lo que la app completó sola (RF-14).
import { selectConcepts, type ConceptSelection } from './concepts.ts';
import { effectOf, targetPicks, usesTarget } from './scenario.ts';
import {
  BATTLE_STEP_LABEL,
  CATEGORY_LABEL,
  PHASE_LABEL,
  WHO_LABEL,
  ZONE_LABEL,
  isSpellTrap,
  type CardData,
  type CardRef,
  type ChainLink,
  type Concept,
  type PromptOptions,
  type Scenario,
  type Val,
} from './types.ts';

export interface PromptResult {
  text: string;
  selection: ConceptSelection;
}

const NONE = 'no especificado';

/** Valor con su marca: "(supuesto)" si la app lo completó sola (RF-14). */
function shown<T>(val: Val<T>, label: (v: T) => string): string {
  if (val.v === null) return NONE;
  return val.assumed ? `${label(val.v)} (supuesto)` : label(val.v);
}

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ');

/** Una carta suelta (costo, objetivo o contexto) con quién la controla y por dónde pasó. */
function refText(cards: Map<number, CardData>, r: CardRef, mode: 'move' | 'where'): string {
  const name = cards.get(r.passcode)?.name ?? `carta ${r.passcode}`;
  const who = `controla: ${shown(r.controller, (w) => WHO_LABEL[w])}`;
  const from = shown(r.from, (z) => ZONE_LABEL[z]);
  if (mode === 'where') return `${name} (${who}, zona: ${from})`;
  return r.to.v === null ? `${name} (${who}, desde: ${from})` : `${name} (${who}, ${from} → ${shown(r.to, (z) => ZONE_LABEL[z])})`;
}

/** Objetivo con carta, controlador y zona (spec: "Objetivo: {carta, controlador, zona}"). Puede haber varios. */
function targetOf(s: Scenario, cards: Map<number, CardData>, link: ChainLink, card: CardData | undefined): string {
  const t = link.target;
  if (t?.kind === 'none') return 'ninguno (confirmado por mí)';
  if (t?.kind === 'some' && (t.picks.length || t.text.trim())) {
    const parts = t.picks.map((p) => {
      if (p.kind === 'card') return refText(cards, p.ref, 'where');
      const i = s.links.findIndex((l) => l.id === p.linkId);
      if (i < 0) return NONE;
      const tl = s.links[i];
      const name = cards.get(tl.passcode)?.name ?? '?';
      return `${name} (carta del chain link ${i + 1}), controla: ${shown(tl.controller, (w) => WHO_LABEL[w])}, zona: ${shown(tl.zone, (z) => ZONE_LABEL[z])}`;
    });
    if (t.text.trim()) parts.push(t.text.trim());
    return parts.join('; ');
  }
  if (usesTarget(card, link) === false) return `no usa target (${link.override?.usesTarget === false ? 'corregido a mano' : 'inferido'})`;
  return NONE;
}

function chainLink(s: Scenario, cards: Map<number, CardData>, link: ChainLink, index: number): string[] {
  const card = cards.get(link.passcode);
  const eff = effectOf(card, link);
  const name = card?.name ?? `carta ${link.passcode} (fuera de la base)`;

  const set = card && isSpellTrap(card) ? shown(link.wasSet, (b) => (b ? 'sí' : 'no')) : 'no aplica';
  // La columna importa si el texto la menciona y la carta pudo estar Set; activada desde la mano (no Set), no aplica.
  const column = link.column.trim() || (card && /\bcolumn\b/i.test(card.desc) && link.wasSet.v !== false ? NONE : 'no aplica');

  let used: string;
  let category = 'no especificada';
  if (link.effect.v === 'unknown') used = 'no sé cuál (ver el texto completo en Cartas)';
  else if (!eff) used = NONE;
  else {
    used = `«${oneLine(eff.text)}»${link.effect.assumed ? ' (supuesto)' : ''}`;
    const cat = link.override?.category ?? eff.category;
    const how = link.override?.category ? 'corregida a mano' : eff.origin === 'manual' ? 'corrección manual del repositorio' : 'inferida';
    const speed = !link.override?.category && eff.spellSpeed ? `, Spell Speed ${eff.spellSpeed} (${eff.origin === 'manual' ? 'manual' : 'inferido'})` : '';
    category = cat === 'unclassified' ? CATEGORY_LABEL[cat] : `${CATEGORY_LABEL[cat]} (${how})${speed}`;
  }

  const paid = [...link.costCards.map((r) => refText(cards, r, 'move')), ...(link.cost.trim() ? [link.cost.trim()] : [])];
  const cost = paid.length
    ? paid.join('; ')
    : eff?.cost
      ? `${NONE} (el texto de la carta indica un costo: «${eff.cost}»)`
      : eff
        ? 'sin costo (inferido)'
        : NONE;

  return [
    `## Chain Link ${index + 1}: ${name} · controla: ${shown(link.controller, (w) => WHO_LABEL[w])}`,
    `Activada desde: ${shown(link.zone, (z) => ZONE_LABEL[z])} · Estaba Set: ${set} · Columna: ${column}`,
    `Efecto usado: ${used} · Categoría: ${category}`,
    `Costo pagado: ${cost} · Objetivo: ${targetOf(s, cards, link, card)}`,
  ];
}

/** Metadata y texto completo, una vez cada carta (RP-02). */
function cardBlock(c: CardData, appearsIn: string | null, sameAsLink: number | null): string[] {
  const parts = [`Passcode: ${c.passcode}`, `Tipo: ${c.type}`];
  if (c.attribute) parts.push(`Atributo: ${c.attribute}`);
  if (c.race) parts.push(`Race: ${c.race}`);
  if (c.frameType === 'link') {
    if (c.linkVal !== null) parts.push(`Link-${c.linkVal}`);
    parts.push(`ATK ${c.atk ?? '?'}`);
  } else if (!isSpellTrap(c)) {
    if (c.level !== null) parts.push(`${c.frameType === 'xyz' ? 'Rank' : 'Level'} ${c.level}`);
    if (c.scale !== null) parts.push(`Pendulum Scale ${c.scale}`);
    parts.push(`ATK ${c.atk ?? '?'} / DEF ${c.def ?? '?'}`);
  }
  const lines = [`## ${c.name}`, parts.join(' · ')];
  if (appearsIn) lines.push(`Aparece en: ${appearsIn}`);
  // Si el efecto usado ya es el texto completo (cartas de un solo efecto), no se repite: ya está en la cadena.
  if (sameAsLink !== null) lines.push(`Texto: igual al efecto usado en Chain Link ${sameAsLink}`);
  else lines.push('Texto:', c.desc);
  return lines;
}

const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

/**
 * Primer chain link (1-based) cuyo efecto usado, tal como figura en la cadena, es el texto completo de la carta.
 * Solo entonces se omite el texto en «# Cartas»: así el prompt sigue teniendo el texto completo una vez (RP-02).
 */
function linkWithWholeText(s: Scenario, c: CardData): number | null {
  if (s.mode !== 'chain') return null;
  const i = s.links.findIndex((l) => {
    if (l.passcode !== c.passcode || l.effect.v === null || l.effect.v === 'unknown') return false;
    const eff = c.effects.find((e) => e.ord === l.effect.v);
    return !!eff && norm(eff.text) === norm(c.desc);
  });
  return i < 0 ? null : i + 1;
}

/** «Aparece en: …» de una carta. Solo como link conserva el formato de siempre («chain link 1 y 3»). */
function appearsIn(s: Scenario, p: number): string | null {
  const asLink = s.mode === 'chain' ? s.links.flatMap((l, i) => (l.passcode === p ? [i + 1] : [])) : [];
  const roles: string[] = [];
  if (s.mode === 'chain') {
    s.links.forEach((l, i) => {
      if (l.costCards.some((r) => r.passcode === p)) roles.push(`costo del chain link ${i + 1}`);
      if (targetPicks(l).some((t) => t.kind === 'card' && t.ref.passcode === p)) roles.push(`objetivo del chain link ${i + 1}`);
    });
  }
  if (s.context.some((r) => r.passcode === p)) roles.push('otras cartas relevantes');
  const parts = [...(asLink.length ? [`chain link ${asLink.join(' y ')}`] : []), ...roles];
  return parts.length ? parts.join(' · ') : null;
}

export function buildPrompt(s: Scenario, cards: Map<number, CardData>, concepts: Concept[], opts: PromptOptions): PromptResult {
  const selection = selectConcepts(s, cards, concepts, opts);
  const out: string[] = [];

  out.push(
    '# Rol',
    'Sos juez de Yu-Gi-Oh! TCG. Respondé en español, con nombres y texto de cartas en inglés.',
    '',
    '# Instrucciones',
    '- Usá solo el estado, las cartas y los rulings de abajo; si tu conocimiento los contradice, avisalo.',
    '- Si falta un dato que cambia la respuesta, preguntalo antes de concluir.',
    '- Los datos marcados (supuesto) no fueron confirmados; si cambian la respuesta, preguntalo.',
    '- Respondé: 1) conclusión, 2) resolución link por link, 3) regla aplicada, 4) nivel de certeza.',
    '',
  );

  // ---- Estado del duelo ----
  const phase = s.phase.v === null ? NONE : shown(s.phase, (p) => PHASE_LABEL[p]);
  const step = s.phase.v === 'battle' ? (s.battleStep ? BATTLE_STEP_LABEL[s.battleStep] : NONE) : 'no aplica';
  out.push(
    '# Estado del duelo',
    `Turno: ${s.turnNumber ?? 'número no especificado'} de ${shown(s.turn, (w) => WHO_LABEL[w])} · Fase: ${phase} · Step: ${step}`,
    `Efectos ya usados este turno: ${s.used.trim() || NONE}`,
    `Otras cartas relevantes: ${[...s.context.map((r) => refText(cards, r, 'where')), ...(s.others.trim() ? [s.others.trim()] : [])].join('; ') || NONE}`,
    '',
  );

  // ---- Cadena (se omite en modo Carta, RP-03) ----
  if (s.mode === 'chain') {
    out.push('# Cadena (se resuelve del último link al primero)');
    if (!s.links.length) out.push('(sin chain links)');
    s.links.forEach((l, i) => out.push(...chainLink(s, cards, l, i)));
    out.push('');
  }

  // ---- Cartas ----
  out.push('# Cartas (metadata y texto completo, una vez cada una)');
  const order = s.mode === 'chain' ? s.links.map((l) => l.passcode) : s.cards;
  // Después de las de la cadena, las de costo, objetivo y contexto (RF-42, RF-43), también con su texto completo.
  const refs = [
    ...(s.mode === 'chain' ? s.links.flatMap((l) => [...l.costCards, ...targetPicks(l).flatMap((p) => (p.kind === 'card' ? [p.ref] : []))]) : []),
    ...s.context,
  ];
  const unique = [...new Set([...order, ...refs.map((r) => r.passcode)])];
  if (!unique.length) out.push('(ninguna cargada)');
  for (const p of unique) {
    const c = cards.get(p);
    if (!c) {
      out.push(`## Carta ${p}`, 'No está en la base de cartas.');
      continue;
    }
    out.push(...cardBlock(c, appearsIn(s, p), linkWithWholeText(s, c)));
  }
  out.push('');

  // ---- Rulings aplicables (RC-02: una sola vez cada concepto; RC-06: borradores solo si se pide) ----
  out.push('# Rulings aplicables');
  if (!selection.injected.length) out.push('(ninguno)');
  for (const c of selection.injected) {
    out.push(`## ${c.titulo}${c.estado === 'borrador' ? ' [borrador, sin revisar]' : ''}`, c.cuerpo, '');
  }
  if (selection.injected.length) out.pop(); // sin línea en blanco doble antes de "# Pregunta"
  out.push('', '# Pregunta', s.question.trim() || 'no especificada');

  return { text: out.join('\n'), selection };
}
