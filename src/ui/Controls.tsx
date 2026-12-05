import { confirmed, setTurn } from '../core/scenario.ts';
import {
  BATTLE_STEP_LABEL,
  PHASE_LABEL,
  WHO_LABEL,
  type BattleStep,
  type CardData,
  type Phase,
  type Scenario,
  type Who,
} from '../core/types.ts';

interface SegProps<T extends string> {
  label: string;
  value: T | null;
  assumed?: boolean;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}

export function Seg<T extends string>({ label, value, assumed, options, onChange }: SegProps<T>) {
  return (
    <div className="field">
      <span className="label">
        {label}
        {assumed && value ? <em className="assumed"> (supuesto)</em> : null}
      </span>
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

interface DuelProps {
  s: Scenario;
  onChange: (next: Scenario) => void;
}

/** Turno y fase (RF-10) y step de Battle Phase (RF-11). Vienen precargados (RF-27). */
export function DuelState({ s, onChange }: DuelProps) {
  return (
    <section className="card-block" aria-label="Estado del duelo">
      <Seg<Who>
        label="Turno de"
        value={s.turn.v}
        assumed={s.turn.assumed}
        options={[
          { value: 'me', label: 'Yo' },
          { value: 'opp', label: 'Oponente' },
        ]}
        onChange={(who) => onChange(setTurn(s, who))}
      />
      <label className="field">
        <span className="label">N.º de turno (opcional)</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={s.turnNumber ?? ''}
          placeholder="Ej.: 1"
          onChange={(e) => onChange({ ...s, turnNumber: e.target.value === '' ? null : Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
        />
      </label>
      <Seg<Phase>
        label="Fase"
        value={s.phase.v}
        assumed={s.phase.assumed}
        options={(Object.keys(PHASE_LABEL) as Phase[]).map((p) => ({ value: p, label: PHASE_LABEL[p].replace(' Phase', '') }))}
        onChange={(p) => onChange({ ...s, phase: confirmed(p), battleStep: p === 'battle' ? s.battleStep : null })}
      />
      {s.phase.v === 'battle' && (
        <Seg<BattleStep>
          label="Step"
          value={s.battleStep}
          options={(Object.keys(BATTLE_STEP_LABEL) as BattleStep[]).map((b) => ({ value: b, label: BATTLE_STEP_LABEL[b].replace(' Step', '') }))}
          onChange={(b) => onChange({ ...s, battleStep: b })}
        />
      )}
    </section>
  );
}

/** Efectos ya usados (RF-12) y otras cartas relevantes (RF-13, RF-28), en texto libre. */
export function Extras({ s, onChange }: DuelProps) {
  return (
    <section className="card-block" aria-label="Otros datos">
      <label className="field">
        <span className="label">Efectos ya usados este turno</span>
        <input
          type="text"
          value={s.used}
          placeholder="Ej.: Ash Blossom, Aluber"
          onChange={(e) => onChange({ ...s, used: e.target.value })}
        />
      </label>
      <label className="field">
        <span className="label">Otras cartas relevantes</span>
        <input
          type="text"
          value={s.others}
          placeholder="Cartas boca arriba que puedan afectar la jugada (campo, GY, mano, desterradas)"
          onChange={(e) => onChange({ ...s, others: e.target.value })}
        />
      </label>
    </section>
  );
}

interface QuestionProps {
  s: Scenario;
  cards: Map<number, CardData>;
  onChange: (q: string) => void;
}

/** Las sugeridas se suman a la pregunta (o se quitan si ya estaban), para combinar «¿Es válida?» y «¿Cómo resuelve?». */
export function toggleQuestion(current: string, q: string): string {
  if (current.includes(q)) return current.replace(q, '').replace(/\s{2,}/g, ' ').trim();
  return current.trim() ? `${current.trim()} ${q}` : q;
}

/** Pregunta libre o sugerida (RF-30). */
export function QuestionBox({ s, cards, onChange }: QuestionProps) {
  const order = s.mode === 'chain' ? s.links.map((l) => l.passcode) : s.cards;
  const names = [...new Set(order)].map((p) => cards.get(p)?.name).filter((n): n is string => !!n).slice(0, 4);
  const suggested = [
    ...(s.mode === 'chain' ? ['¿Es válida la cadena?', '¿Cómo resuelve?'] : []),
    ...names.map((n) => `¿Qué pasa con el efecto de ${n}?`),
  ];
  return (
    <section className="card-block" aria-label="Pregunta">
      <label className="field">
        <span className="label">Pregunta</span>
        <textarea rows={2} value={s.question} placeholder="Escribí tu pregunta o elegí una sugerida" onChange={(e) => onChange(e.target.value)} />
      </label>
      {suggested.length > 0 && (
        <div className="chips">
          {suggested.map((q) => (
            <button key={q} className="chip" aria-pressed={s.question.includes(q)} onClick={() => onChange(toggleQuestion(s.question, q))}>
              {q}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export { WHO_LABEL };
