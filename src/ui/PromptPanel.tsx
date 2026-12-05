import { useMemo, useState } from 'react';
import { buildPrompt } from '../core/prompt.ts';
import { blockingPendingCount } from '../core/scenario.ts';
import type { CardData, Concept, PromptOptions, Scenario } from '../core/types.ts';

interface Props {
  s: Scenario;
  cards: Map<number, CardData>;
  concepts: Concept[];
  prefs: PromptOptions;
  onPrefs: (p: PromptOptions) => void;
  /** Se llama tras copiar (para el historial, RF-44). */
  onCopied?: () => void;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Respaldo para contextos sin API de portapapeles: un textarea oculto y execCommand.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Opciones de reglas (borradores, RC-03), vista previa (RF-32) y botón Copiar (RF-31). */
export function PromptPanel({ s, cards, concepts, prefs, onPrefs, onCopied }: Props) {
  const { text, selection } = useMemo(() => buildPrompt(s, cards, concepts, prefs), [s, cards, concepts, prefs]);
  const [msg, setMsg] = useState('');
  const empty = (s.mode === 'chain' ? s.links.length : s.cards.length) === 0;
  const pending = blockingPendingCount(s, cards);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 2500);
  };

  const copy = async () => {
    if (pending && !window.confirm(`Hay ${pending} dato(s) sin cargar (efecto u objetivo). En el prompt van a figurar como "no especificado". ¿Copiar igual?`)) return;
    const ok = await writeClipboard(text);
    flash(ok ? 'Prompt copiado · quedó en el historial' : 'No se pudo copiar: abrí la vista previa y copiá a mano');
    onCopied?.();
  };

  const toggleConcept = (id: string) =>
    onPrefs({ ...prefs, disabledConcepts: prefs.disabledConcepts.includes(id) ? prefs.disabledConcepts.filter((x) => x !== id) : [...prefs.disabledConcepts, id] });

  return (
    <section className="card-block prompt" aria-label="Prompt">
      <label className="switch">
        <input type="checkbox" checked={prefs.includeDrafts} onChange={(e) => onPrefs({ ...prefs, includeDrafts: e.target.checked })} />
        <span>
          Incluir borradores
          <small>Reglas todavía sin revisar. Sin esto, solo entran las revisadas.</small>
        </span>
      </label>

      {selection.triggered.length > 0 && (
        <details className="fulltext">
          <summary>
            Reglas en este prompt: {selection.injected.length} de {selection.triggered.length}
          </summary>
          <p className="hint">Tildada = entra en el prompt. Destildá una para sacarla.</p>
          <ul className="concepts">
            {selection.triggered.map((c) => {
              const off = prefs.disabledConcepts.includes(c.id);
              // Un borrador con «Incluir borradores» apagado no entra aunque el usuario no lo haya sacado:
              // el check lo muestra destildado y bloqueado, para que el check diga siempre la verdad.
              const blocked = c.estado === 'borrador' && !prefs.includeDrafts;
              const inPrompt = !off && !blocked;
              return (
                <li key={c.id} className={inPrompt ? '' : 'out'}>
                  <label>
                    <input type="checkbox" checked={inPrompt} disabled={blocked} onChange={() => toggleConcept(c.id)} />
                    <span>
                      {c.titulo}
                      {c.estado === 'borrador' ? <em className="tag"> borrador</em> : null}
                      {blocked ? <em className="assumed"> · activá «Incluir borradores» para sumarla</em> : off ? <em className="assumed"> · la sacaste</em> : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {selection.omittedDrafts.length > 0 && (
        <p className="hint">
          {selection.omittedDrafts.length} regla(s) en borrador no se incluyeron. Activá «Incluir borradores» para sumarlas.
        </p>
      )}
      {pending > 0 && <p className="hint warn">Faltan {pending} dato(s) por cargar (efecto u objetivo). Podés copiar igual: figuran como «no especificado».</p>}

      <details className="fulltext">
        <summary>Vista previa · {text.length} caracteres</summary>
        <pre data-testid="preview">{text}</pre>
      </details>

      <div className="actions">
        <button className="primary big" onClick={copy} disabled={empty}>
          Copiar prompt
        </button>
        {typeof navigator.share === 'function' && (
          <button
            onClick={() => {
              onCopied?.();
              navigator.share({ text }).catch(() => {});
            }}
            disabled={empty}
          >
            Compartir
          </button>
        )}
      </div>
      <div className="toast" role="status" aria-live="polite">
        {msg}
      </div>
    </section>
  );
}
