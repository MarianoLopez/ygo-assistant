// Historial de consultas (RF-44): las guardadas con nombre y las últimas 10. Se abren bloqueadas.
import { autoName, RECENT_MAX, type History, type HistoryEntry } from '../core/history.ts';
import type { CardIndexEntry } from '../core/types.ts';
import { CardArt } from './CardArt.tsx';
import { Icon } from './icons.tsx';

interface Props {
  history: History;
  currentId: string;
  byPasscode: Map<number, CardIndexEntry>;
  onOpen: (e: HistoryEntry) => void;
  onSave: (e: HistoryEntry) => void;
  onRename: (e: HistoryEntry) => void;
  onDelete: (e: HistoryEntry) => void;
  onClose: () => void;
}

const when = (ms: number) => new Date(ms).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function Row({ e, saved, p }: { e: HistoryEntry; saved: boolean; p: Props }) {
  const s = e.scenario;
  const list = (s.mode === 'chain' ? s.links.map((l) => l.passcode) : s.cards).slice(0, 4);
  const count = s.mode === 'chain' ? `${s.links.length} link(s)` : `${s.cards.length} carta(s)`;
  return (
    <li className={`hist-row ${e.id === p.currentId ? 'current' : ''}`}>
      <button className="hist-open" onClick={() => p.onOpen(e)} aria-label={`Abrir ${e.name ?? autoName(s, p.byPasscode)}`}>
        <span className="hist-thumbs">
          {list.map((pc, i) => {
            const c = p.byPasscode.get(pc);
            return c ? <CardArt key={`${pc}${i}`} card={c} size="sm" /> : null;
          })}
        </span>
        <span className="hist-text">
          <b>{e.name ?? autoName(s, p.byPasscode)}</b>
          <small>
            {saved ? <Icon name="lock" /> : null} {when(e.savedAt)} · {s.mode === 'chain' ? 'Cadena' : 'Carta'} · {count}
          </small>
        </span>
      </button>
      <span className="hist-actions">
        {saved ? (
          <button className="ghost" onClick={() => p.onRename(e)}>
            Renombrar
          </button>
        ) : (
          <button className="ghost" onClick={() => p.onSave(e)}>
            Guardar…
          </button>
        )}
        <button className="ghost danger" onClick={() => p.onDelete(e)} aria-label="Borrar">
          <Icon name="trash" />
        </button>
      </span>
    </li>
  );
}

export function HistorySheet(p: Props) {
  const { history } = p;
  return (
    <div className="sheet-backdrop" onClick={p.onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Historial" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <div className="sheet-title">
            <h2>Historial</h2>
            <small>Se abren bloqueadas; para cambiarlas, «Desbloquear».</small>
          </div>
          <button className="primary" onClick={p.onClose}>
            Listo
          </button>
        </header>

        <section className="sec">
          <h3>Guardadas</h3>
          {history.saved.length ? (
            <ul className="hist">
              {history.saved.map((e) => (
                <Row key={e.id} e={e} saved p={p} />
              ))}
            </ul>
          ) : (
            <p className="hint">Todavía no guardaste ninguna. En la pantalla del prompt, «Guardar consulta…».</p>
          )}
        </section>

        <section className="sec">
          <h3>Últimas {RECENT_MAX}</h3>
          {history.recent.length ? (
            <ul className="hist">
              {history.recent.map((e) => (
                <Row key={e.id} e={e} saved={false} p={p} />
              ))}
            </ul>
          ) : (
            <p className="hint">Cada vez que copiás un prompt, la consulta queda acá.</p>
          )}
        </section>
      </div>
    </div>
  );
}
