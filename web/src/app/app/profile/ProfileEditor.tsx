'use client';

import { useState, useTransition } from 'react';

import { PROFILE_TILES, type ProfileSettings, type ProfileTile } from '@pomokat/shared';
import { Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { saveProfileAction } from './actions';

const meta = (t: ProfileTile['type']) => PROFILE_TILES.find((x) => x.type === t)!;

export function ProfileEditor({ initial }: { initial: ProfileSettings }) {
  const [p, setP] = useState(initial);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const setTile = (i: number, patch: Partial<ProfileTile>) => setP({ ...p, tiles: p.tiles.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  function move(from: number, to: number) {
    if (to < 0 || to >= p.tiles.length || from === to) return;
    const tiles = [...p.tiles];
    const [x] = tiles.splice(from, 1);
    tiles.splice(to, 0, x);
    setP({ ...p, tiles });
  }

  return (
    <div className="stack-lg">
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Wer darf das Profil sehen?</h2>
        <label className="check">
          <input type="radio" name="mode" checked={p.mode === 'public'} onChange={() => setP({ ...p, mode: 'public' })} />
          <span>
            Öffentlich
            <span className="hint">Alle sehen die öffentlichen Kacheln. Ist nichts öffentlich, erscheint ein neutrales Minimalprofil.</span>
          </span>
        </label>
        <label className="check">
          <input type="radio" name="mode" checked={p.mode === 'hidden'} onChange={() => setP({ ...p, mode: 'hidden' })} />
          <span>
            Komplett privat
            <span className="hint">Für Fremde existiert die Seite nicht (404). Personen mit Freigabe sehen sie weiterhin.</span>
          </span>
        </label>
      </div>
      <Field label="Über mich" hint="Für die Kachel „Über mich“. Kein Markdown, Zeilenumbrüche bleiben erhalten.">
        <textarea className="input" rows={4} maxLength={4000} value={p.about} onChange={(e) => setP({ ...p, about: e.target.value })} placeholder="z. B. Streuobstverein Musterdorf e. V. – wir pflegen 12 Streuobstflächen mit über 300 Hochstämmen." />
      </Field>
      <div className="stack">
        <h2 style={{ margin: 0 }}>Kacheln</h2>
        {p.tiles.map((t, i) => {
          const m = meta(t.type);
          return (
            <div
              key={t.type}
              className={`tile-config ${drag === i ? 'dragging' : ''} ${over === i && drag !== i ? 'over' : ''}`}
              draggable
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(i);
              }}
              onDragEnd={() => {
                setDrag(null);
                setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag != null) move(drag, i);
                setDrag(null);
                setOver(null);
              }}>
              <Icon name="drag-vertical" color="var(--muted)" />
              <Icon name={m.icon} color="var(--primary)" />
              <span style={{ flex: 1, opacity: t.enabled ? 1 : 0.55 }}>
                <b>{m.label}</b>
                <span className="muted small" style={{ display: 'block' }}>
                  {m.hint}
                </span>
              </span>
              <label className="check" style={{ minHeight: 40 }}>
                <input type="checkbox" checked={t.enabled} onChange={(e) => setTile(i, { enabled: e.target.checked })} />
                <span className="small">Anzeigen</span>
              </label>
              <button type="button" className={`chip ${t.public ? 'on' : ''}`} aria-pressed={t.public} disabled={!t.enabled} onClick={() => setTile(i, { public: !t.public })} title="Öffentlich oder privat">
                <Icon name={t.public ? 'earth' : 'lock-outline'} size={18} /> {t.public ? 'Öffentlich' : 'Privat'}
              </button>
              <span className="row" style={{ gap: 2 }}>
                <button type="button" className="btn ghost compact" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`${m.label} nach oben`}>
                  <Icon name="arrow-up" size={20} />
                </button>
                <button type="button" className="btn ghost compact" onClick={() => move(i, i + 1)} disabled={i === p.tiles.length - 1} aria-label={`${m.label} nach unten`}>
                  <Icon name="arrow-down" size={20} />
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <div className="row">
        <button
          className="btn big"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await saveProfileAction(p);
              setMsg('Profil gespeichert.');
            })
          }>
          <Icon name="content-save" /> Speichern
        </button>
        {msg ? <span className="hint">{msg}</span> : null}
      </div>
    </div>
  );
}
