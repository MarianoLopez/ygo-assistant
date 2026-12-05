// Mesa visual (RF-40): la cadena como cartas en zigzag unidas por cadenas, con el número de link a la vista.
// Cada carta muestra quién la controla, desde dónde se activó (icono, RF-45), sus cartas de costo y objetivo en
// miniatura (RF-42) y sus pendientes; al lado, nombre, valores supuestos y avisos (RF-38).
// Mantener apretada una carta y arrastrarla cambia su lugar en la cadena (RF-26).
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { effectOf, effectPosition, pendingOf, targetPicks, usesTarget, warningsOf } from '../core/scenario.ts';
import { ON_FIELD, WHO_LABEL, ZONE_SHORT, isSpellTrap, pickableEffects, type CardData, type CardRef, type ChainLink, type Scenario } from '../core/types.ts';
import { CardArt } from './CardArt.tsx';
import { Icon, type IconName } from './icons.tsx';
import { moveLabel, refIcon } from './pickers.tsx';

interface Props {
  s: Scenario;
  cards: Map<number, CardData>;
  onEdit: (id: string) => void;
  onAdd: () => void;
  /** Soltar una carta arrastrada en otra posición. */
  onMoveTo: (id: string, to: number) => void;
  /** Consulta bloqueada: no se arrastra. */
  locked?: boolean;
}

// Geometría en unidades de ancho del contenedor (100 = ancho total), para que escale igual en cualquier pantalla.
const CW = 40; // ancho de carta
const CH = (CW * 86) / 59; // alto (proporción real de una carta)
const ROW = 50; // separación vertical entre links (deja lugar al texto del costado)
const PAD = 3;
const cardX = (i: number) => (i % 2 === 0 ? 5 : 55);
const cardY = (i: number) => PAD + i * ROW;
const MAX_MINIS = 3; // por tipo; el resto se ve en la hoja de la carta

const q = (assumed: boolean) => (assumed ? '?' : '');

/** Icono de desde dónde se activó: Set o boca arriba para Spell/Trap en el campo; si no, la zona. */
export function linkIcon(card: CardData, l: ChainLink): IconName | null {
  if (!l.zone.v) return null;
  if (isSpellTrap(card) && ON_FIELD.has(l.zone.v) && l.wasSet.v !== null) return l.wasSet.v ? 'set' : 'faceup';
  return l.zone.v;
}

function linkIconLabel(card: CardData, l: ChainLink): string {
  const ic = linkIcon(card, l);
  if (ic === 'set') return 'Set';
  if (ic === 'faceup') return 'boca arriba';
  return l.zone.v ? ZONE_SHORT[l.zone.v] : '';
}

interface Mini {
  key: string;
  card: CardData;
  icon: IconName;
  kind: 'cost' | 'target';
  label: string;
  num?: number;
}

function minisOf(s: Scenario, cards: Map<number, CardData>, l: ChainLink): { list: Mini[]; hidden: number } {
  const costs: Mini[] = l.costCards.flatMap((r: CardRef) => {
    const c = cards.get(r.passcode);
    return c ? [{ key: r.id, card: c, icon: refIcon(r, 'cost'), kind: 'cost' as const, label: `costo: ${c.name} (${moveLabel(r, 'cost')})` }] : [];
  });
  const targets: Mini[] = targetPicks(l).flatMap((p) => {
    if (p.kind === 'card') {
      const c = cards.get(p.ref.passcode);
      return c ? [{ key: p.ref.id, card: c, icon: 'target' as const, kind: 'target' as const, label: `objetivo: ${c.name}` }] : [];
    }
    const i = s.links.findIndex((x) => x.id === p.linkId);
    const c = i >= 0 ? cards.get(s.links[i].passcode) : undefined;
    return c ? [{ key: p.linkId, card: c, icon: 'target' as const, kind: 'target' as const, label: `objetivo: ${c.name} (link ${i + 1})`, num: i + 1 }] : [];
  });
  const list = [...targets.slice(0, MAX_MINIS), ...costs.slice(0, MAX_MINIS)];
  return { list, hidden: Math.max(0, targets.length - MAX_MINIS) + Math.max(0, costs.length - MAX_MINIS) };
}

function targetLabel(s: Scenario, cards: Map<number, CardData>, l: ChainLink): string | null {
  const t = l.target;
  if (t?.kind === 'none') return 'sin objetivo';
  if (t?.kind !== 'some') return null;
  const names = t.picks.map((p) => {
    if (p.kind === 'card') return cards.get(p.ref.passcode)?.name ?? '?';
    const i = s.links.findIndex((x) => x.id === p.linkId);
    return i >= 0 ? `link ${i + 1}` : '?';
  });
  if (t.text.trim()) names.push(t.text.trim());
  return names.length ? `→ ${names.join(', ')}` : null;
}

interface Drag {
  id: string;
  from: number;
  over: number;
  dx: number;
  dy: number;
}

/** Arrastre con el dedo: se activa tras mantener apretado (así un deslizamiento normal sigue scrolleando). */
function useChainDrag(n: number, boardRef: React.RefObject<HTMLDivElement | null>, onMoveTo: Props['onMoveTo'], disabled: boolean) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const press = useRef<{ id: string; index: number; x: number; y: number; timer: ReturnType<typeof setTimeout> | undefined; mouse: boolean } | null>(null);
  const suppressClick = useRef(false);

  const set = (d: Drag | null) => {
    dragRef.current = d;
    setDrag(d);
  };

  useEffect(() => {
    // Mientras se arrastra, el dedo no scrollea la página (iOS necesita un listener no pasivo).
    const block = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    const move = (e: PointerEvent) => {
      const p = press.current;
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!dragRef.current) {
        if (p.mouse && Math.hypot(dx, dy) > 6) start();
        else if (!p.mouse && Math.hypot(dx, dy) > 10) cancel(); // se movió antes de tiempo: es un scroll
        return;
      }
      const row = ((boardRef.current?.clientWidth ?? 360) * ROW) / 100;
      const over = Math.max(0, Math.min(n - 1, Math.round(p.index + dy / row)));
      set({ ...dragRef.current, dx, dy, over });
    };
    const up = () => {
      const d = dragRef.current;
      if (d) {
        // El click que el navegador manda justo al soltar no abre la hoja; uno posterior sí.
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 80);
        if (d.over !== d.from) onMoveTo(d.id, d.over);
      }
      cancel();
    };
    window.addEventListener('touchmove', block, { passive: false });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('touchmove', block);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  });

  function start() {
    const p = press.current;
    if (!p) return;
    clearTimeout(p.timer);
    navigator.vibrate?.(15);
    set({ id: p.id, from: p.index, over: p.index, dx: 0, dy: 0 });
  }
  function cancel() {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
    set(null);
  }

  const onPointerDown = (id: string, index: number) => (e: ReactPointerEvent) => {
    if (disabled || n < 2 || e.button > 0) return;
    const mouse = e.pointerType === 'mouse';
    press.current = { id, index, x: e.clientX, y: e.clientY, mouse, timer: mouse ? undefined : setTimeout(start, 280) };
  };
  /** Tras soltar un arrastre, el click que sigue no abre la hoja. */
  const takeClick = () => {
    const s = suppressClick.current;
    suppressClick.current = false;
    return !s;
  };
  return { drag, onPointerDown, takeClick };
}

export function ChainBoard({ s, cards, onEdit, onAdd, onMoveTo, locked = false }: Props) {
  const warnings = warningsOf(s, cards);
  const n = s.links.length;
  const boardRef = useRef<HTMLDivElement>(null);
  const { drag, onPointerDown, takeClick } = useChainDrag(n, boardRef, onMoveTo, locked);
  const slots = locked ? n - 1 : n; // bloqueada: sin lugar para un link nuevo
  const height = cardY(Math.max(0, slots)) + CH + PAD;

  // Posición que se muestra de cada link: mientras se arrastra, los demás se corren para hacerle lugar.
  const order = s.links.map((l) => l.id);
  if (drag) {
    order.splice(drag.from, 1);
    order.splice(drag.over, 0, drag.id);
  }
  const shownAt = (id: string) => order.indexOf(id);

  return (
    <div ref={boardRef} className={`board ${drag ? 'dragging' : ''}`} style={{ height: `${height}cqw` }}>
      <svg className="chains" viewBox={`0 0 100 ${height}`} aria-hidden="true">
        {Array.from({ length: slots }, (_, i) => {
          const x1 = cardX(i) + CW / 2;
          const y1 = cardY(i) + CH / 2;
          const x2 = cardX(i + 1) + CW / 2;
          const y2 = cardY(i + 1) + CH / 2;
          const ghost = i === n - 1;
          return (
            <g key={i} className={ghost ? 'chain ghost' : 'chain'}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="chain-outer" />
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="chain-inner" />
            </g>
          );
        })}
      </svg>

      {s.links.map((l, realIndex) => {
        const card = cards.get(l.passcode);
        if (!card) return null;
        const i = shownAt(l.id);
        const dragging = drag?.id === l.id;
        const eff = effectOf(card, l);
        const pending = pendingOf(card, l);
        const mine = warnings.filter((w) => w.linkId === l.id);
        const left = i % 2 === 0;
        const tgt = usesTarget(card, l) || l.target ? targetLabel(s, cards, l) : null;
        const icon = linkIcon(card, l);
        const { list: minis, hidden } = minisOf(s, cards, l);
        const pos = dragging ? { left: `${cardX(drag.from)}cqw`, top: `${cardY(drag.from)}cqw`, transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.06)` } : { left: `${cardX(i)}cqw`, top: `${cardY(i)}cqw` };
        return (
          <div key={l.id}>
            <button
              className={`slot link-card ${l.controller.v === 'opp' ? 'opp' : 'me'} ${dragging ? 'lifted' : ''}`}
              style={{ ...pos, width: `${CW}cqw` }}
              onPointerDown={onPointerDown(l.id, realIndex)}
              onClick={() => takeClick() && onEdit(l.id)}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={`Editar Chain Link ${realIndex + 1}: ${card.name}`}
            >
              <CardArt card={card} size="md" />
              <span className="who">
                {l.controller.v ? WHO_LABEL[l.controller.v] : '¿quién?'}
                {q(l.controller.assumed)}
              </span>
              {icon && (
                <span className={`zone-badge ${l.zone.assumed || l.wasSet.assumed ? 'assumed-badge' : ''}`} title={`Activada desde: ${linkIconLabel(card, l)}`}>
                  <Icon name={icon} />
                </span>
              )}
              <span className="cl-num">{(drag ? i : realIndex) + 1}</span>
              {minis.length > 0 && (
                <span className="minis">
                  {minis.map((m) => (
                    <span key={`${m.kind}${m.key}`} className={`mini ${m.kind}`} title={m.label}>
                      <CardArt card={m.card} size="sm" />
                      <span className="mini-badge">
                        <Icon name={m.icon} />
                      </span>
                      {m.num ? <span className="mini-num">{m.num}</span> : null}
                    </span>
                  ))}
                  {hidden > 0 && <span className="mini more">+{hidden}</span>}
                </span>
              )}
              {pending.some((p) => p.blocking) || mine.length ? <span className="pin" aria-hidden="true">!</span> : null}
            </button>
            {!dragging && (
              <div className={`caption ${left ? 'right' : 'left'}`} style={{ left: left ? `${cardX(i) + CW + 3}cqw` : '3cqw', top: `${cardY(i) + Math.max(4, CH - ROW + 3)}cqw`, width: `${100 - CW - 14}cqw`, maxHeight: `${ROW - 4}cqw` }}>
                <strong>{card.name}</strong>
                <span className="facts">
                  <span>
                    {icon ? <Icon name={icon} /> : null} {l.zone.v ? linkIconLabel(card, l) : 'zona ?'}
                    {l.zone.assumed || l.wasSet.assumed ? <em className="assumed"> (supuesto)</em> : null}
                  </span>
                  {l.effect.v === 'unknown' ? (
                    <span>efecto: no sé</span>
                  ) : eff ? (
                    <span>
                      efecto {effectPosition(card, eff.ord)}/{pickableEffects(card).length}
                      {l.effect.assumed ? <em className="assumed"> (supuesto)</em> : null}
                    </span>
                  ) : null}
                  {tgt ? (
                    <span>
                      <Icon name="target" /> {tgt}
                    </span>
                  ) : null}
                  {l.costCards.length || l.cost.trim() ? (
                    <span>
                      <Icon name="cost" /> {l.costCards.map((r) => cards.get(r.passcode)?.name ?? '?').concat(l.cost.trim() ? [l.cost.trim()] : []).join(', ')}
                    </span>
                  ) : null}
                </span>
                {(pending.length > 0 || mine.length > 0) && (
                  <span className="flags">
                    {pending.map((p) => (
                      <span key={p.key} className={p.blocking ? 'flag warn' : 'flag'}>
                        {p.label}
                      </span>
                    ))}
                    {mine.map((w) => (
                      <span key={w.text} className="flag alert" title={w.text}>
                        {w.text}
                      </span>
                    ))}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}

      {!locked && (
        <button className="slot ghost-slot" style={{ left: `${cardX(n)}cqw`, top: `${cardY(n)}cqw`, width: `${CW}cqw` }} onClick={onAdd}>
          <span className="plus">+</span>
          <span>Chain Link {n + 1}</span>
          <small>{n === 0 ? 'Escaneá o buscá la primera carta' : n === 1 ? 'Escaneá o buscá la respuesta · mantené apretada una carta para moverla' : 'Escaneá o buscá la respuesta'}</small>
        </button>
      )}
    </div>
  );
}

/** Debajo de la mesa: cartas de contexto (RF-43), con de quién son y dónde están. */
export function ContextShelf({ s, cards, onOpen, onAdd, locked = false }: { s: Scenario; cards: Map<number, CardData>; onOpen: (id: string) => void; onAdd: () => void; locked?: boolean }) {
  if (locked && !s.context.length) return null;
  return (
    <section className="shelf" aria-label="Otras cartas (contexto)">
      <h3 className="shelf-title">
        <span>Otras cartas</span>
        <small>contexto: dónde están y de quién</small>
      </h3>
      <div className="shelf-row">
        {s.context.map((r) => {
          const c = cards.get(r.passcode);
          if (!c) return null;
          return (
            <button key={r.id} className={`shelf-card ${r.controller.v === 'opp' ? 'opp' : r.controller.v === 'me' ? 'me' : ''}`} onClick={() => onOpen(r.id)} aria-label={`Contexto: ${c.name}`}>
              <CardArt card={c} size="md" />
              {r.from.v && (
                <span className={`zone-badge ${r.from.assumed ? 'assumed-badge' : ''}`}>
                  <Icon name={r.from.v} />
                </span>
              )}
              <small>
                {r.controller.v ? WHO_LABEL[r.controller.v] : '¿de quién?'} · {r.from.v ? ZONE_SHORT[r.from.v] : '¿dónde?'}
              </small>
            </button>
          );
        })}
        {!locked && (
          <button className="shelf-card ghost-slot static" onClick={onAdd} aria-label="Agregar carta de contexto">
            <span className="plus">+</span>
            <small>Agregar</small>
          </button>
        )}
      </div>
    </section>
  );
}

/** Modo Carta: las cartas en una grilla, sin cadena. */
export function CardGrid({ s, cards, onOpen, onAdd }: { s: Scenario; cards: Map<number, CardData>; onOpen: (p: number) => void; onAdd: () => void }) {
  return (
    <div className="grid">
      {s.cards.map((p) => {
        const c = cards.get(p);
        if (!c) return null;
        return (
          <button key={p} className="grid-card" onClick={() => onOpen(p)} aria-label={`Ver ${c.name}`}>
            <CardArt card={c} size="md" />
            <small>{c.name}</small>
          </button>
        );
      })}
      <button className="grid-card ghost-slot static" onClick={onAdd}>
        <span className="plus">+</span>
        <small>{s.cards.length ? 'Otra carta' : 'Escaneá o buscá una carta'}</small>
      </button>
    </div>
  );
}
