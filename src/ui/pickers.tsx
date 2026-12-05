// Selectores visuales compartidos por la hoja de cada carta (LinkSheet) y el asistente (Wizard).
// Todo valor que el usuario toca queda confirmado (assumed: false); lo supuesto se marca «(supuesto)» (RF-14).
import { useState } from 'react';
import { addTargetRef, confirmed, effectOf, removeTargetRef, targetPicks, toggleTargetLink, uid, updateRef, updateTargetRef } from '../core/scenario.ts';
import {
  CATEGORY_LABEL,
  WHO_LABEL,
  ZONE_SHORT,
  pickableEffects,
  type CardData,
  type CardIndexEntry,
  type CardRef,
  type ChainLink,
  type Scenario,
  type Target,
  type Who,
  type Zone,
} from '../core/types.ts';
import { CardArt } from './CardArt.tsx';
import { Icon, type IconName } from './icons.tsx';

type Patch = (p: Partial<ChainLink>) => void;

export const Assumed = ({ show }: { show: boolean }) => (show ? <em className="assumed"> (supuesto)</em> : null);

/** Botones de una sola elección, grandes para usar con el pulgar. */
export function Choices<T extends string>({
  value,
  options,
  onPick,
  label,
}: {
  value: T | null;
  options: { value: T; label: string; hint?: string }[];
  onPick: (v: T) => void;
  label: string;
}) {
  return (
    <div className="choices" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} className="choice" aria-pressed={value === o.value} onClick={() => onPick(o.value)}>
          <span>{o.label}</span>
          {o.hint ? <small>{o.hint}</small> : null}
        </button>
      ))}
    </div>
  );
}

export function ControllerPicker({ link, onChange }: { link: ChainLink; onChange: Patch }) {
  return (
    <Choices<Who>
      label="Controla"
      value={link.controller.v}
      options={[
        { value: 'me', label: 'Yo' },
        { value: 'opp', label: 'Oponente' },
      ]}
      onPick={(w) => onChange({ controller: confirmed(w) })}
    />
  );
}

/** Efectos de la carta como tarjetas tocables, más «No sé cuál» (RF-29). */
export function EffectPicker({ card, link, onPick }: { card: CardData; link: ChainLink; onPick: (ord: number | 'unknown') => void }) {
  const effects = pickableEffects(card);
  return (
    <div className="effects" role="radiogroup" aria-label="Efecto">
      {effects.map((e, i) => (
        <button key={e.ord} role="radio" aria-checked={link.effect.v === e.ord} className="effect" onClick={() => onPick(e.ord)}>
          <span className="effect-head">
            <b>Efecto {i + 1}</b>
            <span className={`cat cat-${e.category}`}>
              {CATEGORY_LABEL[e.category]}
              {e.category !== 'unclassified' ? (e.origin === 'manual' ? ' · manual' : ' · inferida') : ''}
            </span>
            {link.effect.v === e.ord && link.effect.assumed ? <em className="assumed">supuesto</em> : null}
          </span>
          <span className="effect-text">{e.text}</span>
        </button>
      ))}
      <button role="radio" aria-checked={link.effect.v === 'unknown'} className="effect unknown" onClick={() => onPick('unknown')}>
        <span className="effect-head">
          <b>No sé cuál</b>
        </span>
        <span className="effect-text">Sigo con el texto completo de la carta</span>
      </button>
    </div>
  );
}

// ---------- Zonas con iconos (RF-41) ----------

type ZoneOpt = 'set' | 'faceup' | Zone;
interface Tile<T extends string> {
  value: T;
  label: string;
  icon: IconName;
}

/** Grilla de iconos de una sola elección (como el selector de zonas de un simulador, pero con nuestros iconos). */
export function IconGrid<T extends string>({ value, options, onPick, label }: { value: T | null; options: Tile<T>[]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="icon-grid" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} className="icon-tile" aria-pressed={value === o.value} onClick={() => onPick(o.value)} aria-label={o.label}>
          <Icon name={o.icon} />
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

const tile = (z: Zone): Tile<Zone> => ({ value: z, label: ZONE_SHORT[z], icon: z });

/** Fuera del campo y en el campo, en el orden en que se muestran. */
const OFF_FIELD: Zone[] = ['hand', 'gy', 'banished', 'banished_fd', 'deck', 'extra', 'extra_fu'];
const IN_FIELD: Zone[] = ['field', 'monster_zone', 'spell_zone', 'field_zone', 'pendulum_zone', 'xyz_material'];

function zoneOptions(card: CardData): { main: Tile<ZoneOpt>[]; more: Tile<ZoneOpt>[] } {
  const st = /Spell Card|Trap Card/i.test(card.type);
  if (st) {
    const set: Tile<ZoneOpt> = { value: 'set', label: 'Set (boca abajo)', icon: 'set' };
    const up: Tile<ZoneOpt> = { value: 'faceup', label: 'Boca arriba', icon: 'faceup' };
    const hand = tile('hand');
    const main = /Trap Card/i.test(card.type) ? [set, hand, up, tile('gy')] : [hand, set, up, tile('gy')];
    return { main, more: [tile('banished'), tile('field_zone'), tile('pendulum_zone'), tile('deck')] };
  }
  return {
    main: [tile('field'), tile('hand'), tile('gy'), tile('banished')],
    more: [tile('extra_fu'), tile('pendulum_zone'), tile('xyz_material'), tile('deck'), tile('extra'), tile('banished_fd')],
  };
}

function currentZoneOpt(card: CardData, link: ChainLink): ZoneOpt | null {
  const z = link.zone.v;
  if (!z) return null;
  if (/Spell Card|Trap Card/i.test(card.type) && (z === 'field' || z === 'spell_zone')) return link.wasSet.v ? 'set' : link.wasSet.v === false ? 'faceup' : null;
  return z;
}

/** Desde dónde se activó y, si es Spell/Trap, si estaba Set (RF-22), en un solo toque. */
export function ZonePicker({ card, link, onPick }: { card: CardData; link: ChainLink; onPick: (p: Partial<ChainLink>) => void }) {
  const { main, more } = zoneOptions(card);
  const cur = currentZoneOpt(card, link);
  const [open, setOpen] = useState(() => !!cur && more.some((o) => o.value === cur));
  const st = /Spell Card|Trap Card/i.test(card.type);
  const pick = (o: ZoneOpt) => {
    if (o === 'set') onPick({ zone: confirmed<Zone>('field'), wasSet: confirmed(true) });
    else if (o === 'faceup') onPick({ zone: confirmed<Zone>('field'), wasSet: confirmed(false) });
    else onPick({ zone: confirmed<Zone>(o), ...(st ? { wasSet: confirmed(false) } : {}) });
  };
  return (
    <>
      <IconGrid<ZoneOpt> label="Se activó desde" value={cur} options={open ? [...main, ...more] : main} onPick={pick} />
      {!open && (
        <button className="linkish" onClick={() => setOpen(true)}>
          Otra zona…
        </button>
      )}
    </>
  );
}

// ---------- Cartas sueltas: costo, objetivo y contexto (RF-42, RF-43) ----------

/** Resumen corto del movimiento, para la fila y la mesa: «Extra Deck → Cementerio». */
export function moveLabel(r: CardRef, role: 'cost' | 'target' | 'context'): string {
  const from = r.from.v ? ZONE_SHORT[r.from.v] : '¿dónde?';
  if (role === 'cost' && r.to.v) return `${from} → ${ZONE_SHORT[r.to.v]}`;
  return from;
}

/** Icono que resume una carta suelta en la mesa: adónde fue (costo) o dónde está. */
export const refIcon = (r: CardRef, role: 'cost' | 'target' | 'context'): IconName => (role === 'cost' && r.to.v ? r.to.v : (r.from.v ?? (role === 'target' ? 'target' : 'cost')));

/** Fila de una carta suelta: se toca para abrir su editor (de quién es, dónde estaba y, si es costo, adónde fue). */
export function RefRow({
  r,
  role,
  card,
  onChange,
  onRemove,
  startOpen = false,
}: {
  r: CardRef;
  role: 'cost' | 'target' | 'context';
  card: CardIndexEntry | undefined;
  onChange: (p: Partial<CardRef>) => void;
  onRemove: () => void;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const anyAssumed = r.controller.assumed || r.from.assumed || r.to.assumed;
  return (
    <div className={`ref-row ${open ? 'open' : ''}`}>
      <button className="ref-head" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${card?.name ?? r.passcode}: editar`}>
        {card ? <CardArt card={card} size="sm" /> : null}
        <span className="ref-text">
          <b>{card?.name ?? `Carta ${r.passcode}`}</b>
          <small>
            <Icon name={refIcon(r, role)} /> {r.controller.v ? WHO_LABEL[r.controller.v] : '¿de quién?'} · {moveLabel(r, role)}
            {anyAssumed ? <em className="assumed"> (supuesto)</em> : null}
          </small>
        </span>
        <span className="chev" aria-hidden="true">
          {open ? '▴' : '▾'}
        </span>
      </button>
      {open && (
        <div className="ref-edit">
          <Choices<Who>
            label="De quién es"
            value={r.controller.v}
            options={[
              { value: 'me', label: 'Mía' },
              { value: 'opp', label: 'Del oponente' },
            ]}
            onPick={(w) => onChange({ controller: confirmed(w) })}
          />
          <p className="mini-label">{role === 'context' ? 'Está en' : 'Estaba en'}</p>
          <IconGrid<Zone> label={role === 'context' ? 'Está en' : 'Estaba en'} value={r.from.v} options={[...OFF_FIELD, ...IN_FIELD].map(tile)} onPick={(z) => onChange({ from: confirmed(z) })} />
          {role === 'cost' && (
            <>
              <p className="mini-label">Fue a</p>
              <IconGrid<Zone>
                label="Fue a"
                value={r.to.v}
                options={(['gy', 'banished', 'banished_fd', 'deck', 'hand', 'extra_fu', 'field'] as Zone[]).map(tile)}
                onPick={(z) => onChange({ to: confirmed(z) })}
              />
            </>
          )}
          <button className="danger small" onClick={onRemove}>
            Quitar
          </button>
        </div>
      )}
    </div>
  );
}

/** Botón para sumar cartas con la cámara o el buscador (RF-42): cierra la hoja y vuelve al terminar. */
export function ScanButton({ label, onScan }: { label: string; onScan: () => void }) {
  return (
    <button className="scan-btn" onClick={onScan}>
      <Icon name="camera" />
      <span>{label}</span>
      <small>cámara o buscador</small>
    </button>
  );
}

/** Cartas del contexto que se pueden sumar con un toque (se copian con su zona y controlador). */
function ContextShortcuts({ s, cards, onAdd, label }: { s: Scenario; cards: Map<number, CardData>; onAdd: (r: CardRef) => void; label: string }) {
  if (!s.context.length) return null;
  return (
    <>
      <p className="mini-label">{label}</p>
      <div className="target-cards">
        {s.context.map((r) => {
          const c = cards.get(r.passcode);
          if (!c) return null;
          return (
            <button key={r.id} className="target-card" onClick={() => onAdd({ ...r, id: uid(), to: { v: null, assumed: false } })} aria-label={`Sumar ${c.name} (contexto)`}>
              <CardArt card={c} size="sm" />
              <span className="tc-plus">+</span>
              <small>{c.name}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** Objetivo: una o más cartas (de otros links, del contexto o escaneadas), «no apunta» o texto libre (RF-23). */
export function TargetPicker({
  s,
  link,
  cards,
  onPick,
  onScan,
}: {
  s: Scenario;
  link: ChainLink;
  cards: Map<number, CardData>;
  onPick: (t: Target | null, done: boolean) => void;
  onScan?: () => void;
}) {
  const t = link.target;
  const picks = targetPicks(link);
  const [writing, setWriting] = useState(t?.kind === 'some' && !!t.text);
  const text = t?.kind === 'some' ? t.text : '';
  return (
    <div className="targets">
      <div className="target-cards" role="group" aria-label="Objetivo">
        {s.links.map((l, i) => {
          if (l.id === link.id) return null;
          const c = cards.get(l.passcode);
          if (!c) return null;
          const on = picks.some((p) => p.kind === 'link' && p.linkId === l.id);
          return (
            <button key={l.id} aria-pressed={on} className="target-card" onClick={() => onPick(toggleTargetLink(link, l.id), false)} aria-label={`Objetivo: ${c.name} (link ${i + 1})`}>
              <CardArt card={c} size="sm" />
              <span className="tc-num">{i + 1}</span>
              <small>{c.name}</small>
            </button>
          );
        })}
      </div>
      <ContextShortcuts s={s} cards={cards} label="Del contexto" onAdd={(r) => onPick(addTargetRef(link, r), false)} />
      {picks.map((p) =>
        p.kind === 'card' ? (
          <RefRow
            key={p.ref.id}
            r={p.ref}
            role="target"
            card={cards.get(p.ref.passcode)}
            onChange={(patch) => onPick(updateTargetRef(link, p.ref.id, patch), false)}
            onRemove={() => onPick(removeTargetRef(link, p.ref.id), false)}
          />
        ) : null,
      )}
      {onScan && <ScanButton label="Sumar otra carta como objetivo" onScan={onScan} />}
      <div className="choices">
        <button className="choice" aria-pressed={t?.kind === 'none'} onClick={() => onPick({ kind: 'none' }, true)}>
          <span>No apunta</span>
        </button>
        <button className="choice" aria-pressed={writing} onClick={() => setWriting(true)}>
          <span>Escribirlo…</span>
          <small>si no está en la base</small>
        </button>
      </div>
      {writing && (
        <input
          type="text"
          autoFocus
          aria-label="Objetivo (texto)"
          value={text}
          placeholder="Ej.: un token del oponente"
          onChange={(e) => onPick({ kind: 'some', picks, text: e.target.value }, false)}
        />
      )}
    </div>
  );
}

/** Costo: cartas (con su movimiento) y/o texto. El texto de la carta se ofrece, pero solo se carga si se toca (RF-36). */
export function CostPicker({
  s,
  card,
  link,
  cards,
  onChange,
  onDone,
  onScan,
}: {
  s: Scenario;
  card: CardData;
  link: ChainLink;
  cards: Map<number, CardData>;
  onChange: Patch;
  onDone?: () => void;
  onScan?: () => void;
}) {
  const eff = effectOf(card, link);
  return (
    <div className="cost">
      {link.costCards.map((r) => (
        <RefRow
          key={r.id}
          r={r}
          role="cost"
          card={cards.get(r.passcode)}
          onChange={(patch) => onChange({ costCards: updateRef(link.costCards, r.id, patch) })}
          onRemove={() => onChange({ costCards: link.costCards.filter((x) => x.id !== r.id) })}
        />
      ))}
      {onScan && <ScanButton label={link.costCards.length ? 'Sumar otra carta al costo' : 'Agregar la carta del costo'} onScan={onScan} />}
      <ContextShortcuts s={s} cards={cards} label="Del contexto" onAdd={(r) => onChange({ costCards: [...link.costCards, r] })} />
      {eff?.cost && (
        <button
          className="choice"
          aria-pressed={link.cost === eff.cost}
          onClick={() => {
            onChange({ cost: eff.cost! });
            onDone?.();
          }}
        >
          <span>Pagué el costo del texto</span>
          <small>{eff.cost}</small>
        </button>
      )}
      <input type="text" aria-label="Costo pagado" value={link.cost} placeholder={eff?.cost ? 'O escribí lo que pagaste (ej. 1000 LP)' : 'Si corresponde'} onChange={(e) => onChange({ cost: e.target.value })} />
    </div>
  );
}
