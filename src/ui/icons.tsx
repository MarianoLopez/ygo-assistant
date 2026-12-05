// Iconos propios (trazo fino, color del texto), para zonas y movimientos de cartas (RF-41, RF-45).
// Dibujados para esta app: no copian los de ningún juego.
import type { ReactNode } from 'react';
import type { CardData, Zone } from '../core/types.ts';

/** Zonas más los estados de una Spell/Trap en el campo (boca abajo / boca arriba). */
export type IconName = Zone | 'set' | 'faceup' | 'target' | 'cost' | 'lock' | 'unlock' | 'history' | 'camera' | 'search' | 'trash' | 'drag';

const grid = (hi: 'top' | 'bottom' | 'none') => (
  <>
    {[0, 1, 2].map((i) => (
      <rect key={`t${i}`} x={3.5 + i * 6} y={5} width={5} height={6} rx={0.8} className={hi === 'top' ? 'fill' : undefined} />
    ))}
    {[0, 1, 2].map((i) => (
      <rect key={`b${i}`} x={3.5 + i * 6} y={13} width={5} height={6} rx={0.8} className={hi === 'bottom' ? 'fill' : undefined} />
    ))}
  </>
);
const stack = (
  <>
    <path d="M3 13.5l9 4.5 9-4.5" />
    <path d="M3 10.5l9 4.5 9-4.5L12 6z" />
  </>
);

const PATHS: Record<IconName, ReactNode> = {
  hand: (
    <>
      <rect x="8.5" y="4" width="7" height="11" rx="1" transform="rotate(-28 12 19)" />
      <rect x="8.5" y="4" width="7" height="11" rx="1" transform="rotate(28 12 19)" />
      <rect x="8.5" y="3.5" width="7" height="11" rx="1" className="fill" />
      <path d="M7 16.5c1.2 2.8 8.8 2.8 10 0" />
    </>
  ),
  gy: (
    <>
      <path d="M6.5 20V10a5.5 5.5 0 0 1 11 0v10" />
      <path d="M4 20h16M12 9v6M9.5 11.5h5" />
    </>
  ),
  banished: (
    <>
      <rect x="4" y="7" width="9" height="13" rx="1" />
      <path d="M11 13l8-8M14 5h5v5" />
    </>
  ),
  banished_fd: (
    <>
      <rect x="4" y="7" width="9" height="13" rx="1" className="fill" />
      <path d="M11 13l8-8M14 5h5v5" />
    </>
  ),
  deck: (
    <>
      {stack}
      <path d="M3 16.5l9 4.5 9-4.5" />
    </>
  ),
  extra: (
    <>
      {stack}
      <text x="12" y="22.5" textAnchor="middle">EX</text>
    </>
  ),
  extra_fu: (
    <>
      <path d="M3 13.5l9 4.5 9-4.5" />
      <path d="M3 10.5l9 4.5 9-4.5L12 6z" className="fill" />
      <text x="12" y="22.5" textAnchor="middle">EX</text>
    </>
  ),
  field: grid('none'),
  monster_zone: grid('top'),
  spell_zone: grid('bottom'),
  field_zone: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M3 17l5.5-6.5 4 4.5 2.5-2.5 6 5" />
      <circle cx="16.5" cy="9" r="1.6" />
    </>
  ),
  pendulum_zone: (
    <>
      <path d="M6.5 6l3.5 5-3.5 5-3.5-5zM17.5 6l3.5 5-3.5 5-3.5-5z" />
      <path d="M3 20h18" />
    </>
  ),
  xyz_material: (
    <>
      <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)" />
      <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(30 12 12)" />
      <circle cx="12" cy="12" r="2" className="fill" />
    </>
  ),
  set: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
      <path d="M5 9l9-5.5M5 14.5L19 6M5 20l14-8.5M10 20.5l9-5.5" />
    </>
  ),
  faceup: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
      <rect x="7.5" y="6.5" width="9" height="7" rx="0.5" />
      <path d="M7.5 16.5h9" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.2" className="fill" />
      <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
    </>
  ),
  cost: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.8 8.8c-.6-1-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2.1 0 3 5.8 1.6 5.8 4.6 0 1.4-1.3 2.3-3 2.3-1.3 0-2.4-.5-3-1.5M12 5.5v13" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7" />
    </>
  ),
  history: (
    <>
      <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />
      <path d="M12 8v4.5l3 2" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </>
  ),
  trash: <path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 10.5v6M13.5 10.5v6" />,
  drag: <path d="M8 6h.01M8 12h.01M8 18h.01M16 6h.01M16 12h.01M16 18h.01" />,
};

export function Icon({ name, className = '', title }: { name: IconName; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`icon-svg ${className}`} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} aria-label={title}>
      {PATHS[name]}
    </svg>
  );
}

/** Nivel, Rank o Link de un monstruo, con estrellas (RF-46). `null` para Spell/Trap. */
export function LevelBadge({ card }: { card: CardData }) {
  if (!/Monster/i.test(card.type)) return null;
  const frame = card.frameType ?? '';
  const scale = card.scale !== null ? <span className="lv-scale">Escala {card.scale}</span> : null;
  if (/^link/.test(frame)) {
    return (
      <span className="level link" aria-label={`Link ${card.linkVal ?? '?'}`}>
        <b>LINK-{card.linkVal ?? '?'}</b>
        {card.atk !== null ? <span className="lv-stats">ATK {card.atk}</span> : null}
      </span>
    );
  }
  if (card.level === null) return null;
  const rank = /^xyz/.test(frame);
  return (
    <span className={`level ${rank ? 'rank' : ''}`} aria-label={`${rank ? 'Rank' : 'Level'} ${card.level}`}>
      <span className="stars" aria-hidden="true">
        {'★'.repeat(Math.min(13, card.level))}
      </span>
      <b>
        {rank ? 'Rank' : 'Level'} {card.level}
      </b>
      {scale}
      <span className="lv-stats">
        ATK {card.atk ?? '?'} / DEF {card.def ?? '?'}
      </span>
    </span>
  );
}
