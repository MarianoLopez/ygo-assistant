// Asistente «Armar prompt» (RF-39): pregunta link por link lo que falta o lo que la app supuso, y termina en la
// pantalla de la cadena armada con el botón Copiar. Cada paso se puede saltar; nada bloquea (RF-25).
import { useEffect, useMemo, useState } from 'react';
import { confirmed, effectOf, setTurn, updateLink } from '../core/scenario.ts';
import { nextStep, wizardSteps, type WizardStep } from '../core/wizard.ts';
import { WHO_LABEL, type CardData, type ChainLink, type Concept, type PromptOptions, type Scenario } from '../core/types.ts';
import { CardArt } from './CardArt.tsx';
import { DuelState, Extras, QuestionBox } from './Controls.tsx';
import { Choices, CostPicker, EffectPicker, TargetPicker, ZonePicker } from './pickers.tsx';
import { PromptPanel } from './PromptPanel.tsx';

interface Props {
  s: Scenario;
  cards: Map<number, CardData>;
  concepts: Concept[];
  prefs: PromptOptions;
  onPrefs: (p: PromptOptions) => void;
  onChange: (fn: (s: Scenario) => Scenario) => void;
  onClose: () => void;
  /** Sumar cartas al costo o al objetivo con la cámara o el buscador; el asistente queda oculto mientras tanto. */
  onScan: (role: 'cost' | 'target', linkId: string) => void;
  /** Oculto (sin perder el paso) mientras se escanea una carta para el costo o el objetivo. */
  hidden?: boolean;
  /** Consulta bloqueada (RF-44): se abre directo en el prompt. */
  startAtEnd?: boolean;
  /** Se copió el prompt: se suma a las últimas consultas. */
  onCopied: () => void;
  /** Guardar la consulta con nombre; `null` si ya está guardada. */
  onSave: (() => void) | null;
}

const TITLES: Record<WizardStep['kind'], string> = {
  controllers: '¿Quién activó cada carta?',
  effect: '¿Qué efecto se activó?',
  zone: '¿Desde dónde se activó?',
  target: '¿A qué carta apunta?',
  cost: '¿Qué costo pagaste?',
  column: '¿En qué columna estaba?',
  duel: '¿En qué momento del duelo?',
  extras: '¿Algo más que importe?',
  question: '¿Qué querés saber?',
};

export function Wizard({ s, cards, concepts, prefs, onPrefs, onChange, onClose, onScan, hidden = false, startAtEnd = false, onCopied, onSave }: Props) {
  const steps = useMemo(() => wizardSteps(s, cards), [s, cards]);
  const [trail, setTrail] = useState<WizardStep[]>(() => (startAtEnd ? steps : []));
  const [pos, setPos] = useState(() => (startAtEnd ? steps.length : 0));
  const seen = useMemo(() => new Set(trail.map((t) => t.key)), [trail]);
  // El paso a la vista queda fijo hasta «Siguiente»: si al elegir un objetivo o sumar una carta de costo el paso
  // deja de faltar, no hay que saltar solo al próximo (el usuario puede querer sumar más cartas).
  const fresh = nextStep(steps, seen);
  const [held, setHeld] = useState<WizardStep | null>(null);
  const current = pos < trail.length ? trail[pos] : (held ?? fresh);
  useEffect(() => {
    if (pos >= trail.length && !held && fresh) setHeld(fresh);
  }, [pos, trail.length, held, fresh]);
  const remaining = steps.filter((st) => !seen.has(st.key)).length;
  const heldDone = !!held && pos >= trail.length && !steps.some((st) => st.key === held.key); // ya resuelto, pero a la vista
  const total = trail.length + remaining + (heldDone ? 1 : 0);

  const advance = () => {
    if (!current) return;
    if (pos >= trail.length) setTrail((t) => [...t, current]);
    setPos((p) => p + 1);
    setHeld(null);
  };
  const back = () => {
    setPos((p) => Math.max(0, p - 1));
    setHeld(null);
  };
  const finish = () => {
    // «Ver prompt»: lo que falta queda como «no especificado» o «(supuesto)».
    const rest = steps.filter((st) => !seen.has(st.key));
    setTrail([...trail, ...rest]);
    setPos(trail.length + rest.length);
    setHeld(null);
  };

  const link = current?.linkId ? s.links.find((l) => l.id === current.linkId) : undefined;
  const card = link ? cards.get(link.passcode) : undefined;
  const patch = (p: Partial<ChainLink>) => link && onChange((x) => updateLink(x, link.id, p));
  const patchAndGo = (p: Partial<ChainLink>) => {
    patch(p);
    advance();
  };

  // «Siguiente» confirma lo supuesto que el usuario vio y no cambió (deja de ser «(supuesto)»).
  const confirmAndGo = () => {
    if (!current) return;
    if (current.kind === 'controllers') {
      onChange((x) => ({ ...x, links: x.links.map((l) => (l.controller.v ? { ...l, controller: confirmed(l.controller.v) } : l)) }));
    } else if (current.kind === 'effect' && link?.effect.v !== null && link?.effect.assumed) {
      patch({ effect: confirmed(link.effect.v) });
    } else if (current.kind === 'zone' && link) {
      patch({
        ...(link.zone.v ? { zone: confirmed(link.zone.v) } : {}),
        ...(link.wasSet.v !== null ? { wasSet: confirmed(link.wasSet.v) } : {}),
      });
    } else if (current.kind === 'duel') {
      onChange((x) => ({ ...(x.turn.v ? setTurn(x, x.turn.v) : x), phase: x.phase.v ? confirmed(x.phase.v) : x.phase }));
    }
    advance();
  };

  if (!current) {
    return (
      <div className="wizard" role="dialog" aria-modal="true" aria-label="Prompt listo" hidden={hidden}>
        <header className="wiz-head">
          {startAtEnd ? (
            <span />
          ) : (
            <button className="ghost" onClick={back} aria-label="Volver al paso anterior">
              ‹ Atrás
            </button>
          )}
          <span className="wiz-title">Cadena armada</span>
          <button className="ghost" onClick={onClose}>
            {startAtEnd ? 'Volver' : 'Editar cadena'}
          </button>
        </header>
        <div className="wiz-body">
          {s.mode === 'chain' && <Resolution s={s} cards={cards} />}
          <PromptPanel s={s} cards={cards} concepts={concepts} prefs={prefs} onPrefs={onPrefs} onCopied={onCopied} />
          {onSave && (
            <button className="save-btn" onClick={onSave}>
              Guardar consulta…
            </button>
          )}
        </div>
      </div>
    );
  }

  const linkTitle = link && card ? `Chain Link ${(current.linkIndex ?? 0) + 1} · ${card.name}` : null;

  return (
    <div className="wizard" role="dialog" aria-modal="true" aria-label="Armar prompt" hidden={hidden}>
      <header className="wiz-head">
        <button className="ghost" onClick={pos === 0 ? onClose : back} aria-label={pos === 0 ? 'Cerrar' : 'Volver al paso anterior'}>
          {pos === 0 ? '✕' : '‹ Atrás'}
        </button>
        <span className="wiz-progress" aria-label={`Paso ${pos + 1} de ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <i key={i} className={i < pos ? 'done' : i === pos ? 'now' : ''} />
          ))}
        </span>
        <button className="ghost" onClick={finish}>
          Ver prompt
        </button>
      </header>

      <div className="wiz-body">
        {link && card && (
          <div className="wiz-card">
            <CardArt card={card} size="lg" />
            <span className="cl-num big">{(current.linkIndex ?? 0) + 1}</span>
          </div>
        )}
        {linkTitle && <p className="wiz-link">{linkTitle}</p>}
        <h2 className="wiz-q">{TITLES[current.kind]}</h2>
        {link && ((current.kind === 'effect' && link.effect.assumed && link.effect.v !== null) || (current.kind === 'zone' && (link.zone.assumed || link.wasSet.assumed))) && (
          <p className="hint center">Lo marcado es lo que supuso la app. Tocá una opción para confirmarla o cambiarla.</p>
        )}

        {current.kind === 'controllers' && (
          <ul className="who-list">
            {s.links.map((l, i) => {
              const c = cards.get(l.passcode);
              if (!c) return null;
              return (
                <li key={l.id}>
                  <CardArt card={c} size="sm" />
                  <span className="who-name">
                    <b>{i + 1}</b> {c.name}
                    {l.controller.assumed ? <em className="assumed"> (supuesto: {l.controller.v ? WHO_LABEL[l.controller.v] : '?'})</em> : null}
                  </span>
                  <Choices
                    label={`Controla ${c.name}`}
                    value={l.controller.v}
                    options={[
                      { value: 'me', label: 'Yo' },
                      { value: 'opp', label: 'Oponente' },
                    ]}
                    onPick={(w) => onChange((x) => updateLink(x, l.id, { controller: confirmed(w) }))}
                  />
                </li>
              );
            })}
          </ul>
        )}

        {current.kind === 'effect' && link && card && (
          <EffectPicker card={card} link={link} onPick={(ord) => patchAndGo({ effect: confirmed<number | 'unknown'>(ord) })} />
        )}

        {current.kind === 'zone' && link && card && <ZonePicker card={card} link={link} onPick={patchAndGo} />}

        {current.kind === 'target' && link && (
          <>
            {card && effectOf(card, link) && <p className="wiz-effect">«{effectOf(card, link)!.text}»</p>}
            <TargetPicker
              s={s}
              link={link}
              cards={cards}
              onPick={(t, done) => {
                patch({ target: t });
                if (done) advance();
              }}
              onScan={() => onScan('target', link.id)}
            />
          </>
        )}

        {current.kind === 'cost' && link && card && (
          <>
            {effectOf(card, link)?.cost && <p className="wiz-effect">«{effectOf(card, link)!.cost}»</p>}
            <CostPicker s={s} card={card} link={link} cards={cards} onChange={patch} onDone={advance} onScan={() => onScan('cost', link.id)} />
          </>
        )}

        {current.kind === 'column' && link && (
          <>
            <p className="hint">El texto de la carta depende de la columna. Si estaba Set, decí en cuál (por ejemplo, la misma que un monstruo o una Spell/Trap).</p>
            <input type="text" autoFocus aria-label="Columna" value={link.column} placeholder="Ej.: la columna de mi monstruo central" onChange={(e) => patch({ column: e.target.value })} />
          </>
        )}

        {current.kind === 'duel' && <DuelState s={s} onChange={(next) => onChange(() => next)} />}
        {current.kind === 'extras' && <Extras s={s} onChange={(next) => onChange(() => next)} />}
        {current.kind === 'question' && <QuestionBox s={s} cards={cards} onChange={(question) => onChange((x) => ({ ...x, question }))} />}
      </div>

      <footer className="wiz-foot">
        <button onClick={advance}>Saltar</button>
        <button className="primary big" onClick={confirmAndGo}>
          {current.kind === 'question' ? 'Ver prompt' : 'Siguiente'}
        </button>
      </footer>
    </div>
  );
}

/** La cadena en orden de resolución: del último link al primero. */
function Resolution({ s, cards }: { s: Scenario; cards: Map<number, CardData> }) {
  const order = s.links.map((l, i) => ({ l, i })).reverse();
  return (
    <section className="resolve" aria-label="Orden de resolución">
      <h2 className="resolve-title">Resolve</h2>
      <p className="hint">Se resuelve del último link al primero.</p>
      <ol className="resolve-row">
        {order.map(({ l, i }) => {
          const c = cards.get(l.passcode);
          if (!c) return null;
          return (
            <li key={l.id} className={l.controller.v === 'opp' ? 'opp' : 'me'}>
              <div className="rr-card">
                <CardArt card={c} size="sm" />
                <span className="cl-num">{i + 1}</span>
              </div>
              <small>{c.name}</small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
