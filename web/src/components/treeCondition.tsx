'use client';

import { useState } from 'react';

import {
  DAMAGE_GRADES,
  DAMAGE_TYPES,
  HABITAT_FEATURES,
  MEASURE_FIELDS,
  MEASURE_LIMITS,
  type Damages,
  type DamageType,
  type HabitatFeature,
  type MeasureField,
} from '@pomokat/shared';

/** Zahl aus einer Eingabe (Dezimalkomma erlaubt); leer → null, ungültig → undefined. */
export function parseNumberInput(s: string): number | null | undefined {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

const fmt = (v: number | null) => (v == null ? '' : String(v).replace('.', ','));

function MeasureInput({ field, value, onChange }: { field: MeasureField; value: number | null; onChange: (v: number | null) => void }) {
  const l = MEASURE_LIMITS[field];
  const [text, setText] = useState(fmt(value));
  const n = parseNumberInput(text);
  const invalid = n === undefined || (n != null && (n < l.min || n > l.max));
  return (
    <div className="field">
      <label htmlFor={`m-${field}`}>
        {l.label} ({l.unit})
      </label>
      <input
        id={`m-${field}`}
        className="input"
        inputMode="decimal"
        value={text}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const v = parseNumberInput(e.target.value);
          if (v !== undefined && (v == null || (v >= l.min && v <= l.max))) onChange(v);
        }}
        placeholder="–"
      />
      <span className="hint" style={invalid ? { color: 'var(--danger, #b00020)' } : undefined}>
        {invalid ? `Bitte ${l.min}–${l.max} ${l.unit}` : l.hint || `${l.min}–${l.max} ${l.unit}`}
      </span>
    </div>
  );
}

type MeasureValue = Record<MeasureField, number | null> & { measured_at: string | null };

export function MeasureInputs({ value, onChange }: { value: MeasureValue; onChange: (patch: Partial<MeasureValue>) => void }) {
  return (
    <div className="stack">
      <div className="grid-2" style={{ gap: 12 }}>
        {MEASURE_FIELDS.map((f) => (
          <MeasureInput key={f} field={f} value={value[f]} onChange={(v) => onChange({ [f]: v, ...(value.measured_at ? {} : { measured_at: new Date().toISOString().slice(0, 10) }) })} />
        ))}
      </div>
      <div className="field">
        <label htmlFor="m-date">Gemessen am</label>
        <input id="m-date" type="date" className="input" style={{ maxWidth: 220 }} value={value.measured_at ?? ''} onChange={(e) => onChange({ measured_at: e.target.value || null })} />
      </div>
    </div>
  );
}

/** Schäden: Mehrfachauswahl, je ausgewähltem Schaden ein Schweregrad (Mistel: Befallsgrad). */
export function DamageEditor({ value, onChange }: { value: Damages | null; onChange: (v: Damages | null) => void }) {
  const d = value ?? {};
  const set = (k: DamageType, grade: number | null) => {
    const next: Damages = { ...d };
    if (grade == null) delete next[k];
    else next[k] = grade;
    onChange(Object.keys(next).length ? next : null);
  };
  const selected = DAMAGE_TYPES.filter((t) => d[t.value] != null);
  return (
    <div className="stack">
      <div className="chips" role="group" aria-label="Schäden">
        {DAMAGE_TYPES.map((t) => (
          <button type="button" key={t.value} className="chip" aria-pressed={d[t.value] != null} title={t.hint} onClick={() => set(t.value, d[t.value] != null ? null : 1)}>
            {t.label}
          </button>
        ))}
      </div>
      {selected.map((t) => (
        <div key={t.value} className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="bold" style={{ minWidth: 160 }}>
              {t.label} – {t.gradeLabel ?? 'Schweregrad'}:
            </span>
            <div className="chips">
              {DAMAGE_GRADES.map((g) => (
                <button type="button" key={g.value} className="chip accent" aria-pressed={d[t.value] === g.value} onClick={() => set(t.value, g.value)}>
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          {t.hint ? <span className="hint">{t.hint}</span> : null}
          {t.notice ? <div className="alert warn">{t.notice}</div> : null}
        </div>
      ))}
      <span className="hint">Aktueller Befund des Baums. Für den Verlauf zusätzlich einen Eintrag „Befund“ anlegen.</span>
    </div>
  );
}

export function HabitatEditor({ value, onChange }: { value: HabitatFeature[] | null; onChange: (v: HabitatFeature[] | null) => void }) {
  const set = new Set(value ?? []);
  const toggle = (h: HabitatFeature) => {
    if (set.has(h)) set.delete(h);
    else set.add(h);
    const next = HABITAT_FEATURES.map((f) => f.value).filter((v) => set.has(v));
    onChange(next.length ? next : null);
  };
  return (
    <div className="chips" role="group" aria-label="Habitatmerkmale">
      {HABITAT_FEATURES.map((f) => (
        <button type="button" key={f.value} className="chip" aria-pressed={set.has(f.value)} title={f.hint} onClick={() => toggle(f.value)}>
          {f.label}
        </button>
      ))}
    </div>
  );
}
