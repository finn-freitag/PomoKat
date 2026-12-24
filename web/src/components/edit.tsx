'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  LISTED_LABEL,
  POSITION_OPTIONS,
  resolveVisibility,
  VISIBILITY_FLAGS,
  VISIBILITY_LABELS,
  type PositionVisibility,
  type PublicVisibility,
  type VisibilityOverride,
} from '@pomokat/shared';
import { Icon } from './Icon';

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; disabled?: boolean }) {
  return (
    <label className="check" style={disabled ? { opacity: 0.6 } : undefined}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
      <span>
        {label}
        {hint ? <span className="hint">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Chips<T extends string | number>({ options, value, onChange, allowDeselect, accent }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T | null) => void; allowDeselect?: boolean; accent?: boolean }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          className={`chip ${accent ? 'accent' : ''}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(value === o.value && allowDeselect ? null : o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

type SpeechRec = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> & { length: number } }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

/** Textfeld mit Diktierfunktion (Web Speech API, wenn der Browser sie anbietet). */
export function DictationTextarea({ value, onChange, placeholder, id, rows = 4 }: { value: string; onChange: (v: string) => void; placeholder?: string; id?: string; rows?: number }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef<SpeechRec | null>(null);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    // Fähigkeit des Browsers erst nach dem Mount bekannt
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);
  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = 'de-DE';
    r.continuous = true;
    r.interimResults = false;
    const base = valueRef.current;
    r.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      onChange((base ? base.trimEnd() + ' ' : '') + text.trim());
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  }
  return (
    <div style={{ position: 'relative' }}>
      <textarea className="input" id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={{ paddingRight: supported ? 64 : undefined }} />
      {supported ? (
        <button
          type="button"
          className={`btn ${listening ? 'btn-accent' : 'secondary'} compact`}
          style={{ position: 'absolute', right: 8, top: 8 }}
          onClick={toggle}
          title={listening ? 'Diktat beenden' : 'Diktieren (Spracherkennung des Browsers – Audio kann je nach Browser an dessen Anbieter übertragen werden)'}
          aria-pressed={listening}>
          <Icon name="microphone" size={20} />
          <span className="sr-only">{listening ? 'Diktat beenden' : 'Diktieren'}</span>
        </button>
      ) : null}
    </div>
  );
}

/**
 * Sichtbarkeits-Editor für Konto, Fläche oder Baum.
 * `parent` ist die geerbte Einstellung; `inheritLabel` = null blendet den Erben-Schalter aus (Konto-Ebene).
 */
export function VisibilityEditor({
  value,
  parent,
  onChange,
  inheritLabel,
  disabled,
}: {
  value: VisibilityOverride;
  parent: PublicVisibility;
  onChange: (v: VisibilityOverride) => void;
  inheritLabel: string | null;
  disabled?: boolean;
}) {
  const inherit = inheritLabel != null && value == null;
  const eff = resolveVisibility(parent, value);
  const set = (patch: Partial<PublicVisibility>) => onChange({ ...eff, ...patch });
  return (
    <div className="stack">
      {inheritLabel != null ? <Toggle label={inheritLabel} checked={inherit} disabled={disabled} onChange={(v) => onChange(v ? null : { ...eff })} /> : null}
      <Toggle label={LISTED_LABEL} checked={eff.listed} disabled={disabled || inherit} onChange={(v) => set({ listed: v })} hint={inherit ? 'geerbt' : 'Hauptschalter – ohne ihn ist nichts öffentlich.'} />
      <div style={{ opacity: eff.listed ? 1 : 0.55 }} className="stack">
        <div className="field">
          <span className="label">Position öffentlich</span>
          <div className="chips">
            {POSITION_OPTIONS.map((o) => (
              <button type="button" key={o.value} className="chip" aria-pressed={eff.position === o.value} disabled={disabled || inherit} onClick={() => set({ position: o.value as PositionVisibility })} title={o.hint}>
                {o.label}
              </button>
            ))}
          </div>
          <span className="hint">{POSITION_OPTIONS.find((o) => o.value === eff.position)?.hint}. „Ungefähr“ schützt vor Vandalismus und Erntediebstahl.</span>
        </div>
        {VISIBILITY_FLAGS.map((k) => (
          <Toggle key={k} label={VISIBILITY_LABELS[k]} checked={eff[k]} disabled={disabled || inherit} onChange={(v) => set({ [k]: v })} />
        ))}
        <p className="hint" style={{ margin: 0 }}>
          Pflegenotizen, Eigentümer-/Adressangaben und Anmeldedaten sind nie öffentlich.
        </p>
      </div>
    </div>
  );
}
