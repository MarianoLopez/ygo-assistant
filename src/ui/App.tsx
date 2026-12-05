import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UpdateBanner } from './UpdateBanner.tsx';
import { autoName, findEntry, isSavedEntry, pushRecent, removeEntry, renameEntry, saveAs, sameScenario, updateEntry, type HistoryEntry } from '../core/history.ts';
import {
  addCard,
  addLink,
  addTargetRef,
  effectOf,
  migrateScenario,
  moveLink,
  moveLinkTo,
  newRef,
  newScenario,
  removeCard,
  removeLink,
  targetPicks,
  uid,
  updateLink,
  updateRef,
} from '../core/scenario.ts';
import { PHASE_LABEL, type CardData, type CardIndexEntry, type ChainLink, type PromptOptions, type Scenario } from '../core/types.ts';
import type { CardsDb } from '../db/cardsDb.ts';
import { loadHistory, storeHistory } from '../history.ts';
import { kvGet, kvSet, requestPersistence } from '../storage.ts';
import { CardGrid, ChainBoard, ContextShelf } from './ChainBoard.tsx';
import { DuelState, Extras } from './Controls.tsx';
import { HistorySheet } from './HistorySheet.tsx';
import { Icon } from './icons.tsx';
import { CardSheet, ContextSheet, LinkSheet } from './LinkSheet.tsx';
import { Scanner } from './Scanner.tsx';
import { Wizard } from './Wizard.tsx';
import { useCardsDb } from './useCardsDb.ts';

interface Saved {
  v: 1;
  scenario: Scenario;
  prefs: PromptOptions;
  recents: number[];
  /** Id de la consulta en el historial (RF-44) y si está bloqueada o en edición. */
  entryId?: string;
  locked?: boolean;
  base?: Scenario | null;
}

const DEFAULT_PREFS: PromptOptions = { includeDrafts: false, disabledConcepts: [] };
const isSaved = (x: unknown): x is Saved => !!x && typeof x === 'object' && (x as Saved).v === 1 && Array.isArray((x as Saved).scenario?.links);

type PickRole = 'cost' | 'target' | 'context';
interface Picking {
  role: PickRole;
  linkId?: string;
  /** Adónde volver al tocar «Listo». */
  back: 'sheet' | 'wizard' | null;
  count: number;
}

export function App() {
  return (
    <>
      <UpdateBanner />
      <Loader />
    </>
  );
}

function Loader() {
  const state = useCardsDb();
  if (state.status === 'loading') return <main className="app"><p className="loading">Cargando la base de cartas…</p></main>;
  if (state.status === 'error') {
    return (
      <main className="app">
        <h1 className="brand">YGO Asistente</h1>
        <p className="hint warn" role="alert">{state.message}</p>
      </main>
    );
  }
  return <Main db={state.db} />;
}

function Main({ db }: { db: CardsDb }) {
  const [scenario, setScenario] = useState<Scenario>(() => newScenario('chain'));
  const [prefs, setPrefs] = useState<PromptOptions>(DEFAULT_PREFS);
  const [recents, setRecents] = useState<number[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [entryId, setEntryId] = useState<string>(() => uid());
  const [locked, setLocked] = useState(false);
  const [base, setBase] = useState<Scenario | null>(null);
  const [history, setHistory] = useState(loadHistory);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contextId, setContextId] = useState<string | null>(null);
  const [openPasscode, setOpenPasscode] = useState<number | null>(null);
  const [duelOpen, setDuelOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [openSignal, setOpenSignal] = useState(0);
  const [closeSignal, setCloseSignal] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const [lastAdded, setLastAdded] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = useCallback((msg: string) => {
    setLastAdded(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setLastAdded(''), 3000);
  }, []);

  // RF-34: el escenario en curso se conserva al salir de la app, hasta tocar "Nuevo".
  useEffect(() => {
    requestPersistence();
    kvGet<unknown>('state').then((saved) => {
      if (isSaved(saved)) {
        setScenario(migrateScenario(saved.scenario));
        setPrefs({ ...DEFAULT_PREFS, ...saved.prefs });
        setRecents(saved.recents ?? []);
        if (saved.entryId) setEntryId(saved.entryId);
        setLocked(!!saved.locked);
        setBase(saved.base ? migrateScenario(saved.base) : null);
      }
      setHydrated(true);
    });
  }, []);
  useEffect(() => {
    if (hydrated) void kvSet('state', { v: 1, scenario, prefs, recents, entryId, locked, base } satisfies Saved);
  }, [hydrated, scenario, prefs, recents, entryId, locked, base]);
  useEffect(() => storeHistory(history), [history]);

  // Una consulta bloqueada no se edita (RF-44): todo cambio pasa por acá.
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const change = useCallback(
    (fn: (s: Scenario) => Scenario) => {
      if (lockedRef.current) flash('Consulta bloqueada · tocá «Desbloquear» para editarla');
      else setScenario(fn);
    },
    [flash],
  );

  // Cartas completas (texto y efectos) de todo lo que está en el escenario, incluidas costo, objetivo y contexto.
  const passcodes = useMemo(() => {
    const set = new Set<number>([...scenario.links.map((l) => l.passcode), ...scenario.cards, ...scenario.context.map((r) => r.passcode)]);
    for (const l of scenario.links) {
      l.costCards.forEach((r) => set.add(r.passcode));
      targetPicks(l).forEach((p) => p.kind === 'card' && set.add(p.ref.passcode));
    }
    return [...set].sort((a, b) => a - b).join(',');
  }, [scenario]);
  const cards = useMemo(() => {
    const m = new Map<number, CardData>();
    for (const p of passcodes ? passcodes.split(',').map(Number) : []) {
      const c = db.getCard(p);
      if (c) m.set(p, c);
    }
    return m;
  }, [db, passcodes]);

  const onPick = useCallback(
    (entry: CardIndexEntry) => {
      if (lockedRef.current) {
        flash('Consulta bloqueada · tocá «Desbloquear» para editarla');
        return;
      }
      const card = db.getCard(entry.passcode);
      if (!card) return;
      setRecents((r) => [card.passcode, ...r.filter((p) => p !== card.passcode)].slice(0, 20));
      if (picking) {
        // Modo «elegir carta para…»: costo, objetivo o contexto (RF-42, RF-43).
        const { role, linkId } = picking;
        setScenario((s) => {
          const link = linkId ? s.links.find((l) => l.id === linkId) : undefined;
          if (role !== 'context' && !link) return s;
          const linkCard = link ? (cards.get(link.passcode) ?? db.getCard(link.passcode) ?? undefined) : undefined;
          const eff = link ? effectOf(linkCard, link) : null;
          // Sin efecto elegido, se infiere del texto completo (lo inferido queda «(supuesto)»).
          const text = role === 'cost' ? (eff?.cost ?? eff?.text ?? linkCard?.desc ?? '') : (eff?.text ?? linkCard?.desc ?? '');
          const ref = newRef(role, card, link ?? null, text);
          if (role === 'context') return { ...s, context: [...s.context, ref] };
          if (role === 'cost') return updateLink(s, link!.id, { costCards: [...link!.costCards, ref] });
          return updateLink(s, link!.id, { target: addTargetRef(link!, ref) });
        });
        setPicking((p) => (p ? { ...p, count: p.count + 1 } : p));
        const n = linkId ? scenario.links.findIndex((l) => l.id === linkId) + 1 : 0;
        flash(role === 'context' ? `${card.name} → contexto` : `${card.name} → ${role === 'cost' ? 'costo' : 'objetivo'} de Chain Link ${n}`);
        return;
      }
      setScenario((s) => (s.mode === 'chain' ? addLink(s, card) : addCard(s, card.passcode)));
      flash(scenario.mode === 'chain' ? `${card.name} → Chain Link ${scenario.links.length + 1}` : `${card.name} agregada`);
    },
    [db, cards, picking, scenario.mode, scenario.links, flash],
  );

  const startPicking = (role: PickRole, linkId: string | undefined, back: Picking['back']) => {
    if (lockedRef.current) return flash('Consulta bloqueada · tocá «Desbloquear» para editarla');
    setPicking({ role, linkId, back, count: 0 });
    if (back === 'sheet') setEditingId(null);
    setOpenSignal((x) => x + 1);
  };
  const pickDone = () => {
    if (picking?.back === 'sheet' && picking.linkId) setEditingId(picking.linkId);
    setPicking(null);
    setCloseSignal((x) => x + 1);
  };

  // ---------- Historial (RF-44) ----------
  const entry = findEntry(history, entryId);
  const entryName = entry ? (entry.name ?? `Reciente: ${autoName(entry.scenario, cards)}`) : '';
  const dirty = !!base && !sameScenario(base, scenario);

  /** Antes de dejar una consulta en edición con cambios, pregunta si se guardan. Siempre deja seguir. */
  const guardLeave = () => {
    if (dirty && window.confirm(`Hay cambios sin guardar en «${entryName}». ¿Guardarlos?\n\nAceptar los guarda; Cancelar los descarta.`)) {
      setHistory((h) => updateEntry(h, entryId, scenario, Date.now()));
    }
  };
  const recordRecent = () => {
    if (base) return; // en edición: solo se guarda si el usuario lo confirma
    setHistory((h) => pushRecent(h, entryId, scenario, Date.now()));
  };
  const saveNamed = () => {
    const name = window.prompt('Nombre de la consulta', entry?.name ?? autoName(scenario, cards));
    if (name === null) return;
    setHistory((h) => saveAs(h, entryId, name, scenario, Date.now()));
    setBase(null);
    setLocked(true);
    flash(`Guardada como «${name.trim() || 'Sin nombre'}» · bloqueada`);
  };
  const openEntry = (e: HistoryEntry) => {
    guardLeave();
    setScenario(migrateScenario(e.scenario));
    setEntryId(e.id);
    setLocked(true);
    setBase(null);
    setEditingId(null);
    setHistoryOpen(false);
    setPicking(null);
  };
  const unlock = () => {
    setLocked(false);
    setBase(scenario);
  };
  const saveChanges = () => {
    if (!window.confirm(`¿Guardar los cambios en «${entryName}»? Reemplaza la versión guardada.`)) return;
    setHistory((h) => updateEntry(h, entryId, scenario, Date.now()));
    setBase(null);
    setLocked(true);
  };
  const discard = () => {
    if (base) setScenario(base);
    setBase(null);
    setLocked(true);
  };

  const setMode = (mode: Scenario['mode']) => change((s) => ({ ...s, mode }));
  const reset = () => {
    const fresh = !locked && !base;
    if (fresh && !window.confirm('¿Empezar un escenario nuevo? Se borran las cartas y los links cargados (si copiaste el prompt, la consulta queda en el historial).')) return;
    guardLeave();
    setScenario((s) => ({ ...newScenario(s.mode) }));
    setEntryId(uid());
    setLocked(false);
    setBase(null);
    setEditingId(null);
    setPicking(null);
  };

  const editingIndex = scenario.links.findIndex((l) => l.id === editingId);
  const editing: ChainLink | undefined = scenario.links[editingIndex];
  const openCard = openPasscode !== null ? cards.get(openPasscode) : undefined;
  const ctxRef = scenario.context.find((r) => r.id === contextId);
  const empty = scenario.mode === 'chain' ? scenario.links.length === 0 : scenario.cards.length === 0;
  const fixture = db.meta.source === 'fixture';
  const focusSearch = () => searchRef.current?.focus();
  const duelLabel = `${scenario.turn.v === 'opp' ? 'Turno del oponente' : 'Mi turno'} · ${scenario.phase.v ? PHASE_LABEL[scenario.phase.v].replace(' Phase', '') : '?'}`;
  const duelAssumed = scenario.turn.assumed || scenario.phase.assumed;
  const lockedMsg = () => flash('Consulta bloqueada · tocá «Desbloquear» para editarla');
  const pickLink = picking?.linkId ? scenario.links.findIndex((l) => l.id === picking.linkId) : -1;
  const pickLabel = picking
    ? picking.role === 'context'
      ? 'Agregando cartas de contexto'
      : `${picking.role === 'cost' ? 'Costo' : 'Objetivo'} de Chain Link ${pickLink + 1} · ${cards.get(scenario.links[pickLink]?.passcode)?.name ?? ''}`
    : '';

  return (
    <main className="app">
      <header className="topbar">
        <span className="brand">
          YGO <b>Asistente</b>
        </span>
        <div className="pills" role="tablist" aria-label="Modo">
          <button role="tab" aria-selected={scenario.mode === 'chain'} onClick={() => setMode('chain')}>
            Cadena
          </button>
          <button role="tab" aria-selected={scenario.mode === 'card'} onClick={() => setMode('card')}>
            Carta
          </button>
        </div>
        <span className="top-actions">
          <button className="icon" onClick={() => setHistoryOpen(true)} aria-label="Historial de consultas" title="Historial">
            <Icon name="history" />
          </button>
          <button className="icon" onClick={reset} disabled={!locked && !base && empty && !scenario.question && !scenario.used} aria-label="Nuevo escenario" title="Nuevo">
            ↺
          </button>
        </span>
      </header>

      {entry && (locked || base) && (
        <div className={`lockbar ${locked ? 'locked' : 'editing'}`} role="status">
          <Icon name={locked ? 'lock' : 'unlock'} />
          <span className="lock-text">
            <b>{entryName}</b>
            <small>{locked ? 'Bloqueada: se puede ver y copiar' : dirty ? 'Editando · con cambios sin guardar' : 'Editando'}</small>
          </span>
          {locked ? (
            <button onClick={unlock}>Desbloquear</button>
          ) : (
            <>
              <button className="ghost" onClick={discard}>
                Descartar
              </button>
              <button className="primary" onClick={saveChanges} disabled={!dirty}>
                Guardar
              </button>
            </>
          )}
        </div>
      )}

      <button className="duel-chip" onClick={() => (locked ? lockedMsg() : setDuelOpen(true))} aria-label="Estado del duelo">
        <span className={scenario.turn.v === 'opp' ? 'dot opp' : 'dot me'} />
        {duelLabel}
        {duelAssumed ? <em className="assumed"> (supuesto)</em> : null}
        {scenario.turnNumber ? <span className="muted"> · turno {scenario.turnNumber}</span> : null}
      </button>

      {fixture && (
        <p className="hint warn" role="note">
          Base de PRUEBA ({db.meta.card_count} cartas). Para usar todas las cartas corré <code>npm run db:build</code>.
        </p>
      )}

      <section className="stage" aria-label={scenario.mode === 'chain' ? 'Cadena' : 'Cartas'}>
        {scenario.mode === 'chain' ? (
          <ChainBoard
            s={scenario}
            cards={cards}
            locked={locked}
            onEdit={(id) => (locked ? lockedMsg() : setEditingId(id))}
            onAdd={focusSearch}
            onMoveTo={(id, to) => change((s) => moveLinkTo(s, id, to))}
          />
        ) : (
          <CardGrid s={scenario} cards={cards} onOpen={setOpenPasscode} onAdd={focusSearch} />
        )}
        <ContextShelf s={scenario} cards={cards} locked={locked} onOpen={(id) => (locked ? lockedMsg() : setContextId(id))} onAdd={() => startPicking('context', undefined, null)} />
        <footer className="foot">
          Base {/^\d/.test(db.meta.db_version) ? `v${db.meta.db_version}` : db.meta.db_version} · {db.meta.card_count} cartas TCG · Proyecto sin fines comerciales, no oficial de Konami. Imágenes de cartas: YGOPRODeck.
        </footer>
      </section>

      {!empty && !picking && (
        <button className="cta" onClick={() => setWizardOpen(true)}>
          {locked ? 'Ver prompt' : 'Armar prompt'} <span aria-hidden="true">▸</span>
        </button>
      )}

      <Scanner
        index={db.index}
        byPasscode={db.byPasscode}
        recents={recents}
        onPick={onPick}
        lastAdded={lastAdded}
        searchRef={searchRef}
        openSignal={openSignal}
        closeSignal={closeSignal}
        picking={picking ? { label: pickLabel, count: picking.count } : null}
        onPickDone={pickDone}
      />

      {editing && cards.get(editing.passcode) && (
        <LinkSheet
          s={scenario}
          link={editing}
          index={editingIndex}
          card={cards.get(editing.passcode)!}
          cards={cards}
          onChange={(patch) => change((s) => updateLink(s, editing.id, patch))}
          onMove={(dir) => change((s) => moveLink(s, editing.id, dir))}
          onDelete={() => {
            change((s) => removeLink(s, editing.id));
            setEditingId(null);
          }}
          onClose={() => setEditingId(null)}
          onScan={(role) => startPicking(role, editing.id, 'sheet')}
        />
      )}

      {ctxRef && cards.get(ctxRef.passcode) && (
        <ContextSheet
          r={ctxRef}
          card={cards.get(ctxRef.passcode)!}
          onChange={(patch) => change((s) => ({ ...s, context: updateRef(s.context, ctxRef.id, patch) }))}
          onRemove={() => {
            change((s) => ({ ...s, context: s.context.filter((r) => r.id !== ctxRef.id) }));
            setContextId(null);
          }}
          onClose={() => setContextId(null)}
        />
      )}

      {openCard && (
        <CardSheet
          card={openCard}
          onRemove={() => {
            change((s) => removeCard(s, openCard.passcode));
            setOpenPasscode(null);
          }}
          onClose={() => setOpenPasscode(null)}
        />
      )}

      {duelOpen && (
        <div className="sheet-backdrop" onClick={() => setDuelOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Estado del duelo" onClick={(e) => e.stopPropagation()}>
            <header className="sheet-head">
              <div className="sheet-title">
                <h2>Estado del duelo</h2>
              </div>
              <button className="primary" onClick={() => setDuelOpen(false)}>
                Listo
              </button>
            </header>
            <DuelState s={scenario} onChange={(next) => change(() => next)} />
            <Extras s={scenario} onChange={(next) => change(() => next)} />
          </div>
        </div>
      )}

      {wizardOpen && (
        <Wizard
          key={locked ? 'locked' : 'open'}
          s={scenario}
          cards={cards}
          concepts={db.concepts}
          prefs={prefs}
          onPrefs={setPrefs}
          onChange={change}
          onClose={() => setWizardOpen(false)}
          onScan={(role, linkId) => startPicking(role, linkId, 'wizard')}
          hidden={!!picking}
          startAtEnd={locked}
          onCopied={recordRecent}
          onSave={isSavedEntry(history, entryId) ? null : saveNamed}
        />
      )}

      {historyOpen && (
        <HistorySheet
          history={history}
          currentId={entryId}
          byPasscode={db.byPasscode}
          onOpen={openEntry}
          onSave={(e) => {
            const name = window.prompt('Nombre de la consulta', autoName(e.scenario, db.byPasscode));
            if (name !== null) setHistory((h) => saveAs(h, e.id, name, e.scenario, Date.now()));
          }}
          onRename={(e) => {
            const name = window.prompt('Nuevo nombre', e.name ?? '');
            if (name !== null) setHistory((h) => renameEntry(h, e.id, name));
          }}
          onDelete={(e) => {
            if (e.name && !window.confirm(`¿Borrar «${e.name}» del historial? No se puede deshacer.`)) return;
            setHistory((h) => removeEntry(h, e.id));
            if (e.id === entryId) {
              setLocked(false);
              setBase(null);
              setEntryId(uid());
            }
          }}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </main>
  );
}
