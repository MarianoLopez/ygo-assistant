// Tipos compartidos entre los scripts de base, el generador de prompt y la UI.
// Este archivo NO debe importar nada del DOM ni de React (RP-05).

export type Who = 'me' | 'opp';
export type Phase = 'draw' | 'standby' | 'main1' | 'battle' | 'main2' | 'end';
export type BattleStep = 'start' | 'battle' | 'damage' | 'end';
/**
 * Zonas y lugares. `field` es «campo» sin más detalle; las zonas específicas se usan cuando el usuario las elige
 * (selector con iconos, RF-41). `banished_fd` y `extra_fu`: desterrada boca abajo y Extra Deck boca arriba.
 */
export type Zone =
  | 'hand'
  | 'field'
  | 'gy'
  | 'banished'
  | 'deck'
  | 'extra'
  | 'monster_zone'
  | 'spell_zone'
  | 'field_zone'
  | 'pendulum_zone'
  | 'xyz_material'
  | 'banished_fd'
  | 'extra_fu';

/** Un valor cargado por el usuario o supuesto por la app (RF-14). `v: null` = "no especificado". */
export interface Val<T> {
  v: T | null;
  assumed: boolean;
}

export type Category =
  | 'activation' // activación de Spell/Trap
  | 'ignition'
  | 'trigger_optional'
  | 'trigger_mandatory'
  | 'quick'
  | 'unclassified'; // RD-12: si no se puede inferir, queda "sin clasificar"

export type EffectSection = 'main' | 'pendulum' | 'monster' | 'materials' | 'note';

export interface CardEffect {
  ord: number;
  text: string;
  category: Category;
  spellSpeed: 1 | 2 | 3 | null;
  usesTarget: boolean;
  cost: string | null;
  /** 'soft' | 'hard' | 'hard+once_that_turn' | null */
  oncePerTurn: string | null;
  origin: 'auto' | 'manual';
  section: EffectSection;
}

export interface CardIndexEntry {
  passcode: number;
  name: string;
  type: string;
  attribute: string | null;
  race: string | null;
  frameType: string | null;
}

export interface CardData extends CardIndexEntry {
  atk: number | null;
  def: number | null;
  level: number | null;
  linkVal: number | null;
  scale: number | null;
  archetype: string | null;
  desc: string;
  effects: CardEffect[];
}

/**
 * Una carta que no es un chain link pero participa: costo, objetivo o contexto (RF-42, RF-43).
 * `from` es dónde estaba; `to`, adónde fue (por ejemplo, un costo enviado del Extra Deck al GY).
 * En el contexto `to` no se usa: `from` es dónde está.
 */
export interface CardRef {
  id: string;
  passcode: number;
  controller: Val<Who>;
  from: Val<Zone>;
  to: Val<Zone>;
}

/** Un objetivo: la carta de otro link o una carta suelta. */
export type TargetPick = { kind: 'link'; linkId: string } | { kind: 'card'; ref: CardRef };

export type Target =
  | { kind: 'none' } // el usuario confirma que el efecto no apunta
  | { kind: 'some'; picks: TargetPick[]; text: string }; // una o más cartas y/o texto libre

export interface ChainLink {
  id: string;
  passcode: number;
  controller: Val<Who>;
  /** `ord` del efecto elegido, o 'unknown' si el usuario marcó "no sé" (RF-29). */
  effect: Val<number | 'unknown'>;
  zone: Val<Zone>;
  wasSet: Val<boolean>;
  /** Costo en texto libre (ej. «pagué 1000 LP»). */
  cost: string;
  /** Cartas usadas como costo, con su movimiento (RF-42). */
  costCards: CardRef[];
  target: Target | null;
  column: string;
  /** Corrección manual de la inferencia (RD-11), solo para este escenario. */
  override?: { category?: Category; usesTarget?: boolean };
}

export interface Scenario {
  mode: 'card' | 'chain';
  turn: Val<Who>;
  phase: Val<Phase>;
  battleStep: BattleStep | null;
  /** Número de turno (1 = el primero del duelo); `null` = no especificado. */
  turnNumber: number | null;
  /** Efectos ya usados este turno, en texto libre (RF-12). */
  used: string;
  /** Otras cartas relevantes en campo, GY, mano o desterradas, en texto libre (RF-13, RF-28). */
  others: string;
  /** Cartas de contexto: no son links pero importan (dónde están y de quién), RF-43. */
  context: CardRef[];
  /** Modo Carta: passcodes en orden de carga. */
  cards: number[];
  /** Modo Cadena: el número de chain link es la posición + 1 (RF-26). */
  links: ChainLink[];
  question: string;
}

export type ConceptState = 'borrador' | 'revisado';

export interface Concept {
  id: string;
  titulo: string;
  activacion: string;
  fuente: string;
  url: string;
  fecha: string;
  licencia: string;
  estado: ConceptState;
  version: string;
  orden: number;
  cuerpo: string;
}

export interface PromptOptions {
  includeDrafts: boolean;
  disabledConcepts: string[];
}

export const WHO_LABEL: Record<Who, string> = { me: 'yo', opp: 'oponente' };

export const PHASE_LABEL: Record<Phase, string> = {
  draw: 'Draw Phase',
  standby: 'Standby Phase',
  main1: 'Main Phase 1',
  battle: 'Battle Phase',
  main2: 'Main Phase 2',
  end: 'End Phase',
};

export const BATTLE_STEP_LABEL: Record<BattleStep, string> = {
  start: 'Start Step',
  battle: 'Battle Step',
  damage: 'Damage Step',
  end: 'End Step',
};

export const ZONE_LABEL: Record<Zone, string> = {
  hand: 'mano',
  field: 'campo',
  gy: 'GY',
  banished: 'zona de destierro',
  deck: 'Deck',
  extra: 'Extra Deck',
  monster_zone: 'Monster Zone',
  spell_zone: 'Spell & Trap Zone',
  field_zone: 'Field Zone',
  pendulum_zone: 'Pendulum Zone',
  xyz_material: 'material de Xyz',
  banished_fd: 'zona de destierro (boca abajo)',
  extra_fu: 'Extra Deck (boca arriba)',
};

/** Nombres cortos para los iconos de la UI (en español, como el resto de la interfaz). */
export const ZONE_SHORT: Record<Zone, string> = {
  hand: 'Mano',
  field: 'Campo',
  gy: 'Cementerio',
  banished: 'Desterrada',
  deck: 'Deck',
  extra: 'Extra Deck',
  monster_zone: 'Zona de Monstruos',
  spell_zone: 'Zona de Magias y Trampas',
  field_zone: 'Zona de Campo',
  pendulum_zone: 'Zona de Péndulo',
  xyz_material: 'Material Xyz',
  banished_fd: 'Desterrada boca abajo',
  extra_fu: 'Extra Deck boca arriba',
};

/** Zonas que son parte del campo (para decidir si se pregunta Set y columna). */
export const ON_FIELD: ReadonlySet<Zone> = new Set<Zone>(['field', 'monster_zone', 'spell_zone', 'field_zone', 'pendulum_zone', 'xyz_material']);

export const CATEGORY_LABEL: Record<Category, string> = {
  activation: 'Activación de Spell/Trap',
  ignition: 'Ignition Effect',
  trigger_optional: 'Trigger Effect opcional',
  trigger_mandatory: 'Trigger Effect obligatorio',
  quick: 'Quick Effect',
  unclassified: 'sin clasificar',
};

export const isSpellTrap = (c: { type: string }) => /Spell Card|Trap Card/i.test(c.type);
export const isMonster = (c: { type: string }) => /Monster/i.test(c.type);

/** Efectos que se pueden elegir al armar un link (se excluyen materiales y notas). */
export const pickableEffects = (c: CardData) =>
  c.effects.filter((e) => e.section !== 'materials' && e.section !== 'note');
