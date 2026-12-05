// Operaciones puras sobre el escenario: valores probables (RF-36), reordenar (RF-26), pendientes (RF-38) y avisos (RF-25).
// Nada de React ni de DOM: se reutiliza en la futura llamada directa al LLM (RP-05).
import {
  pickableEffects,
  type CardData,
  type CardEffect,
  type CardRef,
  type ChainLink,
  type Scenario,
  type Target,
  type TargetPick,
  type Val,
  type Who,
  type Zone,
} from './types.ts';

export const assumed = <T>(v: T | null): Val<T> => ({ v, assumed: true });
export const confirmed = <T>(v: T | null): Val<T> => ({ v, assumed: false });
export const other = (w: Who): Who => (w === 'me' ? 'opp' : 'me');

export function newScenario(mode: Scenario['mode'] = 'chain'): Scenario {
  return {
    mode,
    turn: assumed<Who>('me'), // RF-27: precargado (mi turno, Main 1)
    phase: assumed('main1'),
    battleStep: null,
    turnNumber: null,
    used: '',
    others: '',
    context: [],
    cards: [],
    links: [],
    question: '',
  };
}

let seq = 0;
export function uid(): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `l${(seq++).toString(36)}${rnd}`;
}

/** Controlador probable: alterna, y el link 1 es del jugador del turno (RF-36). */
export function assumedController(s: Scenario, index: number): Who {
  const turn = s.turn.v ?? 'me';
  return index % 2 === 0 ? turn : other(turn);
}

/** Efecto probable: solo si la carta tiene exactamente uno activable (RF-36). */
export function assumedEffect(card: CardData): Val<number | 'unknown'> {
  const activable = pickableEffects(card).filter((e) => e.category !== 'unclassified');
  return activable.length === 1 ? assumed<number | 'unknown'>(activable[0].ord) : { v: null, assumed: false };
}

/** Valores probables para un link nuevo. NUNCA completa objetivo ni costo (RF-36). */
export function defaultLink(s: Scenario, card: CardData, id: string = uid()): ChainLink {
  const index = s.links.length;
  const trap = /Trap Card/i.test(card.type);
  const spell = /Spell Card/i.test(card.type);
  return {
    id,
    passcode: card.passcode,
    controller: assumed(assumedController(s, index)),
    effect: assumedEffect(card),
    zone: assumed(spell ? 'hand' : 'field'), // monstruo en campo, Spell desde la mano, Trap colocada en el campo
    wasSet: trap ? assumed(true) : spell ? assumed(false) : { v: null, assumed: false },
    cost: '',
    costCards: [],
    target: null,
    column: '',
  };
}

/**
 * Pone al día un escenario guardado con una versión anterior (IndexedDB o historial): objetivo único → lista,
 * costo sin cartas, sin contexto. Así nada guardado se pierde al actualizar la app.
 */
export function migrateScenario(raw: Scenario): Scenario {
  const base = newScenario(raw.mode ?? 'chain');
  const links = (raw.links ?? []).map((l) => {
    const old = l.target as unknown as { kind: string; linkId?: string; text?: string } | null;
    let target: Target | null = (l.target ?? null) as Target | null;
    if (old?.kind === 'link') target = { kind: 'some', picks: [{ kind: 'link', linkId: old.linkId! }], text: '' };
    else if (old?.kind === 'text') target = { kind: 'some', picks: [], text: old.text ?? '' };
    return { ...l, costCards: l.costCards ?? [], target };
  });
  return { ...base, ...raw, context: raw.context ?? [], links };
}

/** Los controladores supuestos se recalculan al reordenar, borrar o cambiar de turno. */
function reassume(s: Scenario): Scenario {
  return { ...s, links: s.links.map((l, i) => (l.controller.assumed ? { ...l, controller: assumed(assumedController(s, i)) } : l)) };
}

export const addLink = (s: Scenario, card: CardData, id?: string): Scenario => ({ ...s, links: [...s.links, defaultLink(s, card, id)] });

export const addCard = (s: Scenario, passcode: number): Scenario => (s.cards.includes(passcode) ? s : { ...s, cards: [...s.cards, passcode] });
export const removeCard = (s: Scenario, passcode: number): Scenario => ({ ...s, cards: s.cards.filter((p) => p !== passcode) });

export const updateLink = (s: Scenario, id: string, patch: Partial<ChainLink>): Scenario => ({
  ...s,
  links: s.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
});

export function moveLink(s: Scenario, id: string, dir: -1 | 1): Scenario {
  const i = s.links.findIndex((l) => l.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= s.links.length) return s;
  const links = [...s.links];
  [links[i], links[j]] = [links[j], links[i]];
  return reassume({ ...s, links });
}

/** Mueve un link a otra posición (arrastrar y soltar, RF-26). */
export function moveLinkTo(s: Scenario, id: string, to: number): Scenario {
  const i = s.links.findIndex((l) => l.id === id);
  const j = Math.max(0, Math.min(s.links.length - 1, to));
  if (i < 0 || i === j) return s;
  const links = [...s.links];
  const [moved] = links.splice(i, 1);
  links.splice(j, 0, moved);
  return reassume({ ...s, links });
}

export function removeLink(s: Scenario, id: string): Scenario {
  const links = s.links
    .filter((l) => l.id !== id)
    .map((l) => {
      // Si el link borrado era objetivo de otro, se saca de la lista; si no queda nada, el objetivo vuelve a pendiente.
      if (l.target?.kind !== 'some' || !l.target.picks.some((p) => p.kind === 'link' && p.linkId === id)) return l;
      const picks = l.target.picks.filter((p) => !(p.kind === 'link' && p.linkId === id));
      return { ...l, target: picks.length || l.target.text.trim() ? { ...l.target, picks } : null };
    });
  return reassume({ ...s, links });
}

// ---------- Costo, objetivo y contexto (RF-42, RF-43) ----------

/** Objetivos elegidos (vacío si no hay o si se confirmó que no apunta). */
export const targetPicks = (l: ChainLink): TargetPick[] => (l.target?.kind === 'some' ? l.target.picks : []);

/** ¿Falta el objetivo? (ni cartas, ni texto, ni «no apunta»). */
export const noTargetYet = (l: ChainLink): boolean =>
  !l.target || (l.target.kind === 'some' && !l.target.picks.length && !l.target.text.trim());

/** Agrega o saca la carta de un link como objetivo. */
export function toggleTargetLink(l: ChainLink, linkId: string): Target | null {
  const picks = targetPicks(l);
  const has = picks.some((p) => p.kind === 'link' && p.linkId === linkId);
  const next = has ? picks.filter((p) => !(p.kind === 'link' && p.linkId === linkId)) : [...picks, { kind: 'link' as const, linkId }];
  const text = l.target?.kind === 'some' ? l.target.text : '';
  return next.length || text.trim() ? { kind: 'some', picks: next, text } : null;
}

export function addTargetRef(l: ChainLink, ref: CardRef): Target {
  const text = l.target?.kind === 'some' ? l.target.text : '';
  return { kind: 'some', picks: [...targetPicks(l), { kind: 'card', ref }], text };
}

export function removeTargetRef(l: ChainLink, refId: string): Target | null {
  const picks = targetPicks(l).filter((p) => !(p.kind === 'card' && p.ref.id === refId));
  const text = l.target?.kind === 'some' ? l.target.text : '';
  return picks.length || text.trim() ? { kind: 'some', picks, text } : null;
}

export function updateTargetRef(l: ChainLink, refId: string, patch: Partial<CardRef>): Target | null {
  if (l.target?.kind !== 'some') return l.target;
  return { ...l.target, picks: l.target.picks.map((p) => (p.kind === 'card' && p.ref.id === refId ? { kind: 'card', ref: { ...p.ref, ...patch } } : p)) };
}

export const updateRef = (refs: CardRef[], id: string, patch: Partial<CardRef>): CardRef[] => refs.map((r) => (r.id === id ? { ...r, ...patch } : r));

const EXTRA_FRAMES = /^(fusion|synchro|xyz|link)/;

function zoneFrom(text: string): Zone | null {
  if (/from (your|their|either player's) Extra Deck/i.test(text)) return 'extra';
  if (/discard|from (your|their) hand/i.test(text)) return 'hand';
  if (/detach/i.test(text)) return 'xyz_material';
  if (/from (your|their|either player's) (Main )?Deck/i.test(text)) return 'deck';
  if (/(from|in) (your|their|either) GY|in (your|their|either player's) (GY|Graveyard)/i.test(text)) return 'gy';
  if (/banished/i.test(text)) return 'banished';
  if (/Tribute|you control|on the field|face-up card/i.test(text)) return 'field';
  return null;
}

function zoneTo(text: string): Zone | null {
  if (/banish/i.test(text)) return 'banished';
  if (/shuffle .* into (the|your) Deck|(return|place) .* (to|on the (top|bottom) of) (the|your) Deck/i.test(text)) return 'deck';
  if (/return .* to the hand|add .* to (your|the) hand/i.test(text)) return 'hand';
  if (/discard|detach|Tribute|send .* to the GY|to the GY/i.test(text)) return 'gy';
  return null;
}

/**
 * Carta nueva como costo, objetivo o contexto, con valores probables tomados del texto del efecto, todos
 * marcados como supuestos (RF-14). La carta en sí la eligió el usuario: la app no completa sola el costo
 * ni el objetivo (RF-36), solo propone de quién es y por dónde pasó.
 */
export function newRef(
  role: 'cost' | 'target' | 'context',
  card: Pick<CardData, 'passcode' | 'frameType'>,
  link: ChainLink | null,
  effectText: string,
  id: string = uid(),
): CardRef {
  const who = link?.controller.v ?? null;
  const extraMonster = EXTRA_FRAMES.test(card.frameType ?? '');
  const none = { v: null, assumed: false };
  if (role === 'cost') {
    const from = zoneFrom(effectText) ?? (extraMonster ? 'extra' : null);
    const to = zoneTo(effectText);
    return { id, passcode: card.passcode, controller: who ? assumed(who) : none, from: from ? assumed(from) : none, to: to ? assumed(to) : none };
  }
  if (role === 'target') {
    let controller: Val<Who> = none;
    if (who && /(your )?opponent controls|your opponent's (GY|field)/i.test(effectText)) controller = assumed(other(who));
    else if (who && /you control|in your GY/i.test(effectText)) controller = assumed(who);
    const from = zoneFrom(effectText.replace(/from your Extra Deck[^,;]*/i, '')) ?? 'field';
    return { id, passcode: card.passcode, controller, from: assumed(from === 'extra' ? 'field' : from), to: none };
  }
  return { id, passcode: card.passcode, controller: none, from: none, to: none };
}

export function setTurn(s: Scenario, who: Who): Scenario {
  return reassume({ ...s, turn: confirmed(who) });
}

// ---------- Lectura del efecto elegido ----------

export function effectOf(card: CardData | undefined, link: ChainLink): CardEffect | null {
  if (!card || link.effect.v === null || link.effect.v === 'unknown') return null;
  return card.effects.find((e) => e.ord === link.effect.v) ?? null;
}

/** ¿Apunta? Corrección manual > inferencia. `null` si no se sabe (efecto sin elegir). */
export function usesTarget(card: CardData | undefined, link: ChainLink): boolean | null {
  if (link.override?.usesTarget !== undefined) return link.override.usesTarget;
  return effectOf(card, link)?.usesTarget ?? null;
}

/** Spell Speed del link: el del efecto, o el de la carta si es Spell/Trap y no hay efecto elegido. */
export function linkSpellSpeed(card: CardData | undefined, link: ChainLink): 1 | 2 | 3 | null {
  const e = effectOf(card, link);
  if (e?.spellSpeed) return e.spellSpeed;
  if (!card || (link.effect.v !== null && link.effect.v !== 'unknown')) return null;
  if (/Trap Card/i.test(card.type)) return /Counter/i.test(card.race ?? '') ? 3 : 2;
  if (/Spell Card/i.test(card.type) && /Quick-Play/i.test(card.race ?? '')) return 2;
  if (/Spell Card/i.test(card.type)) return 1;
  return null;
}

/** Posición (1-based) del efecto entre los que se pueden elegir; es el número que ve el usuario. */
export function effectPosition(card: CardData, ord: number): number {
  return pickableEffects(card).findIndex((e) => e.ord === ord) + 1;
}

// ---------- Pendientes y avisos ----------

export interface Pending {
  key: 'effect' | 'target' | 'cost';
  label: string;
  /** Los bloqueantes piden confirmación antes de copiar (RF-23). Nunca impiden copiar. */
  blocking: boolean;
}

export function pendingOf(card: CardData | undefined, link: ChainLink): Pending[] {
  const out: Pending[] = [];
  if (!card) return out;
  if (link.effect.v === null && pickableEffects(card).length) out.push({ key: 'effect', label: 'efecto sin elegir', blocking: true });
  const targets = usesTarget(card, link);
  if (targets && noTargetYet(link)) out.push({ key: 'target', label: 'objetivo sin elegir', blocking: true });
  const eff = effectOf(card, link);
  if (eff?.cost && !link.cost.trim() && !link.costCards.length) out.push({ key: 'cost', label: 'costo sin cargar', blocking: false });
  return out;
}

/** Inconsistencias evidentes (RF-25). Solo avisan; NUNCA bloquean la carga. */
export function warningsOf(s: Scenario, cards: Map<number, CardData>): { linkId: string; text: string }[] {
  const out: { linkId: string; text: string }[] = [];
  s.links.forEach((l, i) => {
    if (i === 0) return;
    const card = cards.get(l.passcode);
    const ss = linkSpellSpeed(card, l);
    if (!ss) return;
    const prev = s.links[i - 1];
    const prevCard = cards.get(prev.passcode);
    const prevSs = linkSpellSpeed(prevCard, prev);
    const isTrigger = (lk: ChainLink, c?: CardData) => /^trigger/.test(lk.override?.category ?? effectOf(c, lk)?.category ?? '');
    const simultaneousTriggers = isTrigger(l, card) && isTrigger(prev, prevCard);
    if (ss === 1 && !simultaneousTriggers) {
      out.push({ linkId: l.id, text: `Chain Link ${i + 1} tiene Spell Speed 1: no puede encadenarse a otra activación (salvo triggers simultáneos).` });
    } else if (prevSs && ss < prevSs) {
      out.push({ linkId: l.id, text: `Chain Link ${i + 1} tiene Spell Speed ${ss}, menor que el del link anterior (${prevSs}).` });
    }
  });
  return out;
}

export function blockingPendingCount(s: Scenario, cards: Map<number, CardData>): number {
  if (s.mode !== 'chain') return 0;
  return s.links.reduce((n, l) => n + pendingOf(cards.get(l.passcode), l).filter((p) => p.blocking).length, 0);
}
