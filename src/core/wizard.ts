// Asistente «Armar prompt» (RF-39): decide qué preguntarle al usuario y en qué orden, link por link.
// Solo pregunta lo que falta o lo que la app supuso (RF-14, RF-36). Todo paso se puede saltar (RF-25).
// Módulo puro (RP-05): la lista se recalcula con el escenario actual, así un efecto elegido en el paso
// anterior agrega o quita el paso del objetivo.
import { effectOf, noTargetYet, usesTarget } from './scenario.ts';
import { pickableEffects, type CardData, type Scenario } from './types.ts';

export type StepKind = 'controllers' | 'effect' | 'zone' | 'target' | 'cost' | 'column' | 'duel' | 'extras' | 'question';

export interface WizardStep {
  /** Clave estable: `effect:<linkId>`, `duel`, etc. */
  key: string;
  kind: StepKind;
  linkId?: string;
  /** Índice del link (0 = Chain Link 1), para los pasos de un link. */
  linkIndex?: number;
}

/** ¿El texto de la carta depende de una columna? (igual criterio que el prompt). */
export const mentionsColumn = (card: CardData) => /\bcolumn\b/i.test(card.desc);

export function wizardSteps(s: Scenario, cards: Map<number, CardData>): WizardStep[] {
  const steps: WizardStep[] = [];
  if (s.mode === 'chain') {
    if (s.links.some((l) => l.controller.assumed || l.controller.v === null)) steps.push({ key: 'controllers', kind: 'controllers' });
    s.links.forEach((l, i) => {
      const card = cards.get(l.passcode);
      if (!card) return;
      const at = (kind: StepKind) => steps.push({ key: `${kind}:${l.id}`, kind, linkId: l.id, linkIndex: i });
      // Efecto: si falta o si la app lo supuso (una sola opción), para confirmarlo.
      if (pickableEffects(card).length && (l.effect.v === null || l.effect.assumed)) at('effect');
      // Desde dónde (y si estaba Set): lo supuesto se confirma.
      const stUnsure = /Spell Card|Trap Card/i.test(card.type) && (l.wasSet.assumed || l.wasSet.v === null);
      if (l.zone.assumed || l.zone.v === null || stUnsure) at('zone');
      // Objetivo: solo si el efecto elegido apunta (si no se sabe el efecto, no se pregunta).
      if (usesTarget(card, l) === true && noTargetYet(l)) at('target');
      // Costo: si el texto indica uno y no se cargó. La app nunca lo completa sola (RF-36).
      if (effectOf(card, l)?.cost && !l.cost.trim() && !l.costCards.length) at('cost');
      // Columna: si el texto la menciona y no se descartó que estuviera Set.
      if (mentionsColumn(card) && !l.column.trim() && l.wasSet.v !== false) at('column');
    });
  }
  steps.push({ key: 'duel', kind: 'duel' }, { key: 'extras', kind: 'extras' }, { key: 'question', kind: 'question' });
  return steps;
}

/** Primer paso todavía no visto. `null` = no queda nada por preguntar: se muestra el prompt. */
export function nextStep(steps: WizardStep[], seen: ReadonlySet<string>): WizardStep | null {
  return steps.find((st) => !seen.has(st.key)) ?? null;
}
