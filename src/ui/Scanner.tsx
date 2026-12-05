import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { findPasscode, looksLikePasscode, prepare, search } from '../core/search.ts';
import type { CardIndexEntry } from '../core/types.ts';
import { CardArt } from './CardArt.tsx';
import { PasscodeVote } from '../core/passcodeVote.ts';
import { BestFrame, drawPreview, getWorkers, guideRegion, readShot } from '../ocr/passcodeOcr.ts';

interface Props {
  index: CardIndexEntry[];
  byPasscode: Map<number, CardIndexEntry>;
  recents: number[];
  /** Se llama cuando el usuario confirma una carta (RF-04). La cámara NO se cierra (RF-35). */
  onPick: (card: CardIndexEntry) => void;
  /** Mensaje corto tras agregar, ej. "Agregada como Chain Link 2". */
  lastAdded: string;
  /** Para que la mesa pueda enfocar el buscador (lugar vacío «+ Chain Link N»). */
  searchRef?: RefObject<HTMLInputElement | null>;
  /** Abre la cámara desde afuera (cambia el número = abrir). */
  openSignal?: number;
  /** Cierra la cámara desde afuera (al terminar de elegir cartas para costo, objetivo o contexto). */
  closeSignal?: number;
  /** Modo «elegir carta para…» (costo, objetivo o contexto, RF-42/43): texto del cartel y botón Listo. */
  picking?: { label: string; count: number } | null;
  onPickDone?: () => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const kind = (c: CardIndexEntry) => [c.type, c.attribute].filter(Boolean).join(' · ');

export function Scanner({ index, byPasscode, recents, onPick, lastAdded, searchRef, openSignal, closeSignal, picking, onPickDone }: Props) {
  const searchable = useMemo(() => prepare(index), [index]);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [status, setStatus] = useState('');
  const [read, setRead] = useState('');
  const [candidate, setCandidate] = useState<CardIndexEntry | null>(null);
  // Linterna: solo si la cámara la ofrece (en iPhone, Safari no la expone; ahí ayuda acercar una lámpara).
  const [torch, setTorch] = useState<{ on: boolean; set: (on: boolean) => void } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);
  pausedRef.current = !!candidate;
  // Acumula lecturas entre pasadas; se vacía al confirmar o descartar una carta.
  const voteRef = useRef<PasscodeVote<CardIndexEntry> | null>(null);
  const resolveCandidate = () => {
    voteRef.current?.reset();
    setCandidate(null);
  };

  // ---- Sugerencias (RF-06, RF-07): desde 2 caracteres; con el campo vacío y enfocado, las recientes (RF-05).
  const suggestions = useMemo<CardIndexEntry[]>(() => {
    if (looksLikePasscode(query)) {
      const hit = findPasscode(query, byPasscode);
      return hit ? [hit] : [];
    }
    if (query.trim().length >= 2) return search(searchable, query, 8, recents);
    if (focused && !query) return recents.map((p) => byPasscode.get(p)).filter((c): c is CardIndexEntry => !!c).slice(0, 6);
    return [];
  }, [query, focused, searchable, byPasscode, recents]);

  useEffect(() => {
    if (openSignal) setCameraOn(true);
  }, [openSignal]);
  useEffect(() => {
    if (closeSignal) setCameraOn(false);
  }, [closeSignal]);

  const pick = (card: CardIndexEntry) => {
    onPick(card);
    setQuery('');
    searchRef?.current?.blur(); // cerrar el teclado y las sugerencias para ver la mesa
  };

  // ---- Cámara: se mantiene abierta entre escaneos (RF-35) ----
  useEffect(() => {
    if (!cameraOn) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    (async () => {
      try {
        setStatus('Preparando cámara y OCR…');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) return;
        const track = stream.getVideoTracks()[0];
        // Zoom 2x si el equipo lo permite, para no acercarse hasta perder el foco (igual que en la prueba).
        const caps = track.getCapabilities?.() as { zoom?: { max: number }; focusMode?: string[] } | undefined;
        if (caps?.zoom && caps.zoom.max >= 2) await track.applyConstraints({ advanced: [{ zoom: 2 } as MediaTrackConstraintSet] }).catch(() => {});
        if (caps?.focusMode?.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        if ((caps as { torch?: boolean } | undefined)?.torch) {
          const set = (on: boolean) =>
            track
              .applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] })
              .then(() => setTorch({ on, set }))
              .catch(() => {});
          setTorch({ on: false, set });
        }
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        // La vista se dibuja en el canvas (no se muestra el <video>): así el recuadro marca lo que se lee (RF-09).
        // En cada cuadro se guarda además la foto más nítida de la zona guía para la próxima lectura.
        const best = new BestFrame();
        const paint = () => {
          if (cancelled) return;
          const canvas = canvasRef.current;
          if (canvas) {
            drawPreview(video, canvas);
            if (guideRef.current && !pausedRef.current) best.sample(video, guideRegion(video, canvas, guideRef.current));
          }
          requestAnimationFrame(paint);
        };
        requestAnimationFrame(paint);
        const workers = await getWorkers();
        if (cancelled) return;
        setStatus('Poné el número de 8 dígitos en el recuadro, con la carta a unos 15 cm. Si se ve borroso, alejala; si está oscuro, buscá más luz o evitá el reflejo.');
        const vote = new PasscodeVote(byPasscode);
        voteRef.current = vote;
        let last: number | null = null;
        let misses = 0;
        while (!cancelled) {
          const shot = pausedRef.current ? null : best.take();
          if (shot) {
            const { found, text } = await readShot(workers, shot, vote, () => !cancelled && !pausedRef.current);
            setRead(text);
            if (found) {
              misses = 0;
              vote.reset();
              // No volver a ofrecer la misma carta mientras siga a la vista; se rearma tras 3 lecturas sin carta.
              if (found.card.passcode !== last) {
                last = found.card.passcode;
                setCandidate(found.card);
              }
            } else if (++misses >= 3) last = null;
          }
          await sleep(shot ? 0 : 60); // sin pausa entre lecturas: la foto ya es la mejor del último ciclo
        }
      } catch (e) {
        if (cancelled) return;
        setStatus(`No se pudo escanear: ${e instanceof Error ? e.message : e}. Usá el buscador de abajo.`); // RF-08
        setCameraOn(false);
      }
    })();
    return () => {
      cancelled = true;
      setTorch(null);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn, byPasscode]);

  return (
    <section className="dock" aria-label="Agregar cartas">
      <div className="cam" hidden={!cameraOn}>
        {/* El video queda debajo del canvas: se sigue reproduciendo (Safari pausa videos ocultos) pero no se ve. */}
        <video ref={videoRef} className="cam-src" playsInline muted autoPlay />
        <canvas ref={canvasRef} className="cam-view" aria-label="Vista de la cámara" />
        <div ref={guideRef} className="guide" aria-hidden="true" />
        {torch && (
          <button className={`torch ${torch.on ? 'on' : ''}`} onClick={() => torch.set(!torch.on)} aria-pressed={torch.on} aria-label="Linterna">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 3h8l-1 6h-6zM9 9h6v12H9z" />
            </svg>
          </button>
        )}
        <div className="cam-status" aria-live="polite">
          {status}
          {read ? <small className="ocr">Leído: {read.slice(0, 40)}</small> : null}
        </div>
        {candidate && (
          <div className="confirm" role="alertdialog" aria-label="Confirmar carta">
            <CardArt card={candidate} size="sm" />
            <div className="confirm-text">
              <strong>{candidate.name}</strong>
              <small>{kind(candidate)}</small>
            </div>
            <button
              className="primary"
              onClick={() => {
                onPick(candidate);
                resolveCandidate();
              }}
            >
              Agregar
            </button>
            <button onClick={resolveCandidate}>No</button>
          </div>
        )}
      </div>

      {picking && (
        <div className="picking" role="status">
          <span>
            <b>{picking.label}</b>
            <small>{picking.count ? `${picking.count} agregada(s) · podés sumar más` : 'Escaneá o buscá la carta'}</small>
          </span>
          <button className="primary" onClick={onPickDone}>
            Listo
          </button>
        </div>
      )}

      {lastAdded ? (
        <div className="added" role="status">
          ✓ {lastAdded}
        </div>
      ) : !cameraOn && status.startsWith('No se pudo') ? (
        <div className="added muted" role="status">
          {status}
        </div>
      ) : null}

      <div className="dockbar">
        <button
          className={`orb ${cameraOn ? 'on' : ''}`}
          onClick={() => setCameraOn((v) => !v)}
          aria-pressed={cameraOn}
          aria-label={cameraOn ? 'Cerrar cámara' : 'Abrir cámara'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {cameraOn ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <>
                <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
                <circle cx="12" cy="13" r="3.6" />
              </>
            )}
          </svg>
        </button>
        <div className="searchwrap">
          {/* Campo de texto estándar: admite "Escanear texto" de la cámara del sistema (RO-01). */}
          <input
            ref={searchRef}
            type="search"
            placeholder="Buscar por nombre o passcode"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Buscar carta"
          />
          {suggestions.length > 0 && (
            <ul className="suggestions" role="listbox">
              {suggestions.map((c) => (
                <li key={c.passcode}>
                  <button role="option" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
                    <CardArt card={c} size="sm" />
                    <span>
                      {c.name}
                      <small>{kind(c)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
