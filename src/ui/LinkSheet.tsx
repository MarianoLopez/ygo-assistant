// Hoja de una carta de la cadena (RF-37): todo lo editable de un link con selectores visuales.
import { confirmed, effectOf, warningsOf } from '../core/scenario.ts';
import { mentionsColumn } from '../core/wizard.ts';
import { CATEGORY_LABEL, type CardData, type CardRef, type Category, type ChainLink, type Scenario } from '../core/types.ts';
import { CardArt } from './CardArt.tsx';
import { LevelBadge } from './icons.tsx';
import { Assumed, ControllerPicker, CostPicker, EffectPicker, RefRow, TargetPicker, ZonePicker } from './pickers.tsx';

interface Props {
  s: Scenario;
  link: ChainLink;
  index: number;
  card: CardData;
  cards: Map<number, CardData>;
  onChange: (patch: Partial<ChainLink>) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
  onClose: () => void;
  /** Sumar cartas al costo o al objetivo con la cámara o el buscador (RF-42). */
  onScan: (role: 'cost' | 'target') => void;
}

/** Cabecera común de las hojas: imagen, nombre, tipo y nivel/rank/link (RF-46). */
export function CardHead({ card, tag, onClose }: { card: CardData; tag?: string; onClose: () => void }) {
  return (
    <header className="sheet-head">
      <CardArt card={card} size="sm" />
      <div className="sheet-title">
        {tag ? <span className="cl-tag">{tag}</span> : null}
        <h2>{card.name}</h2>
        <small>{[card.type, card.race, card.attribute].filter(Boolean).join(' · ')}</small>
        <LevelBadge card={card} />
      </div>
      <button className="primary" onClick={onClose}>
        Listo
      </button>
    </header>
  );
}

export function LinkSheet({ s, link, index, card, cards, onChange, onMove, onDelete, onClose, onScan }: Props) {
  const eff = effectOf(card, link);
  const warnings = warningsOf(s, cards).filter((w) => w.linkId === link.id);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Chain Link ${index + 1}`} onClick={(e) => e.stopPropagation()}>
        <CardHead card={card} tag={`Chain Link ${index + 1}`} onClose={onClose} />

        {warnings.map((w) => (
          <p key={w.text} className="hint alert">
            {w.text}
          </p>
        ))}

        <section className="sec">
          <h3>
            Controla
            <Assumed show={link.controller.assumed} />
          </h3>
          <ControllerPicker link={link} onChange={onChange} />
        </section>

        <section className="sec">
          <h3>
            Efecto
            <Assumed show={link.effect.assumed && link.effect.v !== null} />
          </h3>
          <EffectPicker card={card} link={link} onPick={(ord) => onChange({ effect: confirmed<number | 'unknown'>(ord) })} />
          <details className="fulltext">
            <summary>Corregir la inferencia de este efecto</summary>
            <label className="field">
              <span className="label">Categoría</span>
              <select
                value={link.override?.category ?? ''}
                onChange={(e) => onChange({ override: { ...link.override, category: (e.target.value || undefined) as Category | undefined } })}
              >
                <option value="">{eff ? `${CATEGORY_LABEL[eff.category]} (inferida)` : 'según el efecto elegido'}</option>
                {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="label">¿Apunta (target)?</span>
              <select
                value={link.override?.usesTarget === undefined ? '' : link.override.usesTarget ? 'yes' : 'no'}
                onChange={(e) => onChange({ override: { ...link.override, usesTarget: e.target.value === '' ? undefined : e.target.value === 'yes' } })}
              >
                <option value="">{eff ? (eff.usesTarget ? 'Sí (inferido)' : 'No (inferido)') : 'según el efecto elegido'}</option>
                <option value="yes">Sí</option>
                <option value="no">No</option>
              </select>
            </label>
          </details>
        </section>

        <section className="sec">
          <h3>
            Se activó desde
            <Assumed show={(link.zone.assumed && !!link.zone.v) || (link.wasSet.assumed && link.wasSet.v !== null)} />
          </h3>
          <ZonePicker card={card} link={link} onPick={onChange} />
        </section>

        <section className="sec">
          <h3>Objetivo</h3>
          <TargetPicker s={s} link={link} cards={cards} onPick={(t) => onChange({ target: t })} onScan={() => onScan('target')} />
        </section>

        <section className="sec">
          <h3>Costo pagado</h3>
          <CostPicker s={s} card={card} link={link} cards={cards} onChange={onChange} onScan={() => onScan('cost')} />
        </section>

        {(mentionsColumn(card) || link.column) && (
          <section className="sec">
            <h3>Columna</h3>
            <input type="text" aria-label="Columna" value={link.column} placeholder="Ej.: la misma columna que mi Trap Set" onChange={(e) => onChange({ column: e.target.value })} />
          </section>
        )}

        <details className="fulltext">
          <summary>Texto completo de la carta</summary>
          <pre>{card.desc}</pre>
        </details>

        <div className="actions">
          <button onClick={() => onMove(-1)} disabled={index === 0}>
            ↑ Antes
          </button>
          <button onClick={() => onMove(1)} disabled={index === s.links.length - 1}>
            ↓ Después
          </button>
          <button className="danger" onClick={onDelete}>
            Quitar de la cadena
          </button>
        </div>
      </div>
    </div>
  );
}

/** Modo Carta: detalle de una carta sin cadena. */
export function CardSheet({ card, onRemove, onClose }: { card: CardData; onRemove: () => void; onClose: () => void }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={card.name} onClick={(e) => e.stopPropagation()}>
        <CardHead card={card} onClose={onClose} />
        <pre className="cardtext">{card.desc}</pre>
        <div className="actions">
          <button className="danger" onClick={onRemove}>
            Quitar
          </button>
        </div>
      </div>
    </div>
  );
}

/** Carta de contexto (RF-43): de quién es y dónde está; no es un chain link. */
export function ContextSheet({
  r,
  card,
  onChange,
  onRemove,
  onClose,
}: {
  r: CardRef;
  card: CardData;
  onChange: (p: Partial<CardRef>) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Contexto: ${card.name}`} onClick={(e) => e.stopPropagation()}>
        <CardHead card={card} tag="Contexto" onClose={onClose} />
        <p className="hint">No es parte de la cadena: va al prompt en «Otras cartas relevantes», con su texto completo.</p>
        <RefRow r={r} role="context" card={card} onChange={onChange} onRemove={onRemove} startOpen />
        <details className="fulltext">
          <summary>Texto completo de la carta</summary>
          <pre>{card.desc}</pre>
        </details>
      </div>
    </div>
  );
}
