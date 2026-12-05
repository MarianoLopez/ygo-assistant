// Inyección determinista de conceptos (spec, sección 4): cada concepto se agrega solo si su regla `activacion` se cumple.
import {
  isMonster,
  isSpellTrap,
  pickableEffects,
  type CardData,
  type Category,
  type Concept,
  type PromptOptions,
  type Scenario,
} from './types.ts';

export interface Facts {
  links: number;
  triggers: number;
  monster: boolean;
  spelltrap: boolean;
  activatedEffect: boolean;
  triggerOptional: boolean;
  usedEffects: boolean;
  damageStep: boolean;
  text: string; // texto de todas las cartas, en minúsculas
  /** Texto de los efectos usados en la cadena, en minúsculas (el texto entero de la carta si el link no tiene efecto elegido). */
  usedText: string;
  /** Algún link es un Trigger Effect opcional redactado con «When» (el que puede perder el timing). */
  triggerWhen: boolean;
  /** Algún link pagó un costo (cartas o texto) o su efecto elegido indica uno; fuera de la cadena, algún efecto de las cartas lo indica. */
  cost: boolean;
}

/** Categoría efectiva de un link: corrección manual > efecto elegido > ninguna. */
export function linkCategory(card: CardData | undefined, link: Scenario['links'][number]): Category | null {
  if (link.override?.category) return link.override.category;
  if (!card || link.effect.v === null || link.effect.v === 'unknown') return null;
  return card.effects.find((e) => e.ord === link.effect.v)?.category ?? null;
}

/** Texto del efecto elegido en un link; sin efecto elegido, el texto entero de la carta. */
function linkText(card: CardData | undefined, link: Scenario['links'][number]): string {
  if (!card) return '';
  return (chosenEffect(card, link)?.text ?? card.desc).toLowerCase();
}

function chosenEffect(card: CardData | undefined, link: Scenario['links'][number]) {
  return card && typeof link.effect.v === 'number' ? card.effects.find((x) => x.ord === link.effect.v) : undefined;
}

export function collectFacts(s: Scenario, cards: Map<number, CardData>): Facts {
  const involved = (s.mode === 'chain' ? s.links.map((l) => l.passcode) : s.cards)
    .map((p) => cards.get(p))
    .filter((c): c is CardData => !!c);
  const chain = s.mode === 'chain';
  const cats = chain ? s.links.map((l) => linkCategory(cards.get(l.passcode), l)) : [];
  const isTrigger = (c: Category | null) => c === 'trigger_optional' || c === 'trigger_mandatory';
  return {
    links: chain ? s.links.length : 0,
    triggers: cats.filter(isTrigger).length,
    monster: involved.some(isMonster),
    spelltrap: involved.some(isSpellTrap),
    activatedEffect: chain ? s.links.length > 0 : involved.some((c) => pickableEffects(c).some((e) => e.category !== 'unclassified')),
    triggerOptional: cats.includes('trigger_optional'),
    usedEffects: s.used.trim().length > 0,
    damageStep: s.phase.v === 'battle' && s.battleStep === 'damage',
    text: involved.map((c) => c.desc.toLowerCase()).join('\n'),
    usedText: chain ? s.links.map((l) => linkText(cards.get(l.passcode), l)).join('\n') : involved.map((c) => c.desc.toLowerCase()).join('\n'),
    triggerWhen: chain && s.links.some((l, i) => cats[i] === 'trigger_optional' && /\bwhen\b/.test(linkText(cards.get(l.passcode), l))),
    cost: chain
      ? s.links.some((l) => l.costCards.length > 0 || l.cost.trim() !== '' || !!chosenEffect(cards.get(l.passcode), l)?.cost)
      : involved.some((c) => pickableEffects(c).some((e) => !!e.cost)),
  };
}

/** Evalúa `activacion`: condiciones separadas por `|`; alcanza con que se cumpla una. */
export function matches(rule: string, f: Facts): boolean {
  return rule.split('|').some((raw) => {
    const t = raw.trim();
    if (!t) return false;
    if (t === 'always') return true;
    if (t === 'monster') return f.monster;
    if (t === 'spelltrap') return f.spelltrap;
    if (t === 'activated_effect') return f.activatedEffect;
    if (t === 'trigger_optional') return f.triggerOptional;
    if (t === 'trigger_when') return f.triggerWhen;
    if (t === 'cost') return f.cost;
    if (t === 'used_effects') return f.usedEffects;
    if (t === 'phase=damage_step') return f.damageStep;
    if (t.startsWith('used_text:')) return f.usedText.includes(t.slice(10).trim().toLowerCase());
    if (t.startsWith('text:')) return f.text.includes(t.slice(5).trim().toLowerCase());
    const num = /^(links|triggers)>=(\d+)$/.exec(t);
    if (num) return (num[1] === 'links' ? f.links : f.triggers) >= Number(num[2]);
    throw new Error(`Regla de activación desconocida: "${t}"`);
  });
}

export interface ConceptSelection {
  /** Conceptos que se inyectan en el prompt, en orden. */
  injected: Concept[];
  /** Se activaron por la regla pero son borrador y "incluir borradores" está apagado (RC-06). */
  omittedDrafts: Concept[];
  /** Se activaron por la regla pero el usuario los desactivó (RC-03). */
  disabled: Concept[];
  /** Todos los que activó la regla, antes de filtrar. */
  triggered: Concept[];
}

export function selectConcepts(s: Scenario, cards: Map<number, CardData>, concepts: Concept[], opts: PromptOptions): ConceptSelection {
  const facts = collectFacts(s, cards);
  const ordered = [...concepts].sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id));
  const triggered = ordered.filter((c) => matches(c.activacion, facts));
  const injected: Concept[] = [];
  const omittedDrafts: Concept[] = [];
  const disabled: Concept[] = [];
  for (const c of triggered) {
    if (opts.disabledConcepts.includes(c.id)) disabled.push(c);
    else if (c.estado === 'borrador' && !opts.includeDrafts) omittedDrafts.push(c);
    else injected.push(c);
  }
  return { injected, omittedDrafts, disabled, triggered };
}
