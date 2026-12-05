import { useState } from 'react';
import type { CardIndexEntry } from '../core/types.ts';

// Carta visual. La imagen sale del caché local del servidor (/card-img, RD-05: se descarga una vez y se guarda).
// Si falta la grande se usa la chica (en GitHub Pages solo se publican las chicas); si no hay ninguna, se dibuja
// un marco de carta con CSS según su tipo.

type Size = 'sm' | 'md' | 'lg';

/** Familia de marco para el CSS: effect, normal, fusion, synchro, xyz, link, ritual, spell, trap, token. */
export function frameOf(card: Pick<CardIndexEntry, 'type' | 'frameType'>): string {
  const f = (card.frameType ?? '').toLowerCase();
  if (f) return f.replace(/_pendulum$/, '') + (f.endsWith('_pendulum') ? ' pendulum' : '');
  if (/Spell/i.test(card.type)) return 'spell';
  if (/Trap/i.test(card.type)) return 'trap';
  return 'effect';
}

export function imgUrl(passcode: number, size: 'small' | 'full' = 'small'): string {
  return `${import.meta.env.BASE_URL}card-img/${size}/${passcode}.jpg`;
}

interface Props {
  card: CardIndexEntry;
  size?: Size;
  className?: string;
}

export function CardArt({ card, size = 'md', className = '' }: Props) {
  // 0: tamaño pedido · 1: la chica en lugar de la grande · 2: sin imagen (marco CSS)
  const [stage, setStage] = useState(0);
  const wantFull = size === 'lg' && stage === 0;
  const failed = stage === 2;
  const typeLine = [card.race, card.attribute].filter(Boolean).join(' · ') || card.type;
  return (
    <div className={`cardart ${size} frame-${frameOf(card)} ${className}`} aria-hidden="true">
      {!failed ? (
        <img
          src={imgUrl(card.passcode, wantFull ? 'full' : 'small')}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setStage((s) => (s === 0 && size === 'lg' ? 1 : 2))}
        />
      ) : (
        <div className="cardart-fallback">
          <span className="cf-name">{card.name}</span>
          <span className="cf-art" />
          <span className="cf-type">{typeLine}</span>
        </div>
      )}
    </div>
  );
}
