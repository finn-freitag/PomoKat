'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { MEADOW_COLORS, SELF_PICK_LABEL, type PublicVisibility, type VisibilityOverride } from '@pomokat/shared';
import { DictationTextarea, Field, Toggle, VisibilityEditor } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { deleteRecord, setMeadowPublicInfo, updateRecord } from '../../../actions';

type M = { id: string; name: string; color: string; owner_info: string | null; notes: string | null; self_pick: number; visibility: VisibilityOverride; public_info: string | null; short_id: string | null };

export function MeadowEditForm({ meadow, isNew, isOwner, accountVisibility }: { meadow: M; isNew: boolean; isOwner: boolean; accountVisibility: PublicVisibility }) {
  const router = useRouter();
  const [m, setM] = useState(meadow);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof M>(k: K, v: M[K]) => setM({ ...m, [k]: v });

  function save() {
    start(async () => {
      const fields: Record<string, unknown> = {
        name: m.name.trim() || 'Wiese',
        color: m.color,
        owner_info: m.owner_info?.trim() || null,
        notes: m.notes?.trim() || null,
        self_pick: m.self_pick,
      };
      if (isOwner) fields.visibility = m.visibility;
      const r = await updateRecord('meadows', m.id, fields);
      if (!r.ok) return setError(r.error ?? 'Fehler');
      if ((m.public_info ?? '') !== (meadow.public_info ?? '')) {
        const p = await setMeadowPublicInfo(m.id, m.public_info ?? '');
        if (!p.ok) return setError(p.error ?? 'Fehler');
      }
      router.push(`/app/meadows/${m.id}`);
      router.refresh();
    });
  }

  function remove() {
    if (!window.confirm('Fläche löschen? Die Bäume bleiben erhalten und verlieren nur die Zuordnung.')) return;
    start(async () => {
      const r = await deleteRecord('meadows', m.id);
      if (!r.ok) return setError(r.error ?? 'Fehler');
      router.push('/app/meadows');
      router.refresh();
    });
  }

  return (
    <div className="stack-lg">
      {error ? <div className="alert err">{error}</div> : null}
      <Field label="Name" htmlFor="name">
        <input id="name" className="input" value={m.name} onChange={(e) => set('name', e.target.value)} autoFocus={isNew} placeholder="z. B. Obstwiese am Mühlbach" />
      </Field>
      <div className="field">
        <span className="label">Farbe auf der Karte</span>
        <div className="row">
          {MEADOW_COLORS.map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => set('color', c)}
              aria-label={`Farbe ${c}`}
              aria-pressed={m.color === c}
              style={{ width: 52, height: 52, borderRadius: 26, background: c, border: m.color === c ? '4px solid var(--text)' : '1.5px solid var(--text)', cursor: 'pointer' }}>
              {m.color === c ? <Icon name="check-bold" /> : null}
            </button>
          ))}
        </div>
      </div>
      <Field label="Eigentümer / Pächter / Adresse" hint="Privat – wird niemals öffentlich angezeigt." htmlFor="owner">
        <input id="owner" className="input" value={m.owner_info ?? ''} onChange={(e) => set('owner_info', e.target.value)} placeholder="optional" />
      </Field>
      <Field label="Notizen" hint="Privat – nur für dich und Personen mit Freigabe." htmlFor="notes">
        <DictationTextarea id="notes" value={m.notes ?? ''} onChange={(v) => set('notes', v)} placeholder="Zufahrt, Schlüssel, Besonderheiten …" />
      </Field>
      <div className="card">
        <h2>Selbstpflücken</h2>
        <Toggle label={SELF_PICK_LABEL} checked={m.self_pick === 1} onChange={(v) => set('self_pick', v ? 1 : 0)} hint="Gilt für alle Bäume dieser Fläche; einzelne Bäume können abweichen." />
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Öffentliche Wiesenseite</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Jede Fläche hat eine öffentliche Seite {m.short_id ? <a href={`/w/${m.short_id}`} target="_blank" rel="noopener" className="mono">/w/{m.short_id}</a> : null} mit Karte, Sorten, Reifekalender und allen öffentlichen
          Bäumen – ideal für eine Wiesen-Plakette am Eingang. Sie erscheint, sobald die Fläche unten öffentlich sichtbar ist.
        </p>
        <Field label="Öffentlicher Text" hint="Erscheint auf der Wiesenseite, z. B. Geschichte, Verein, Pflegetermine, Ansprechpartner. Die Notizen oben bleiben privat." htmlFor="public_info">
          <DictationTextarea id="public_info" value={m.public_info ?? ''} onChange={(v) => set('public_info', v)} placeholder="z. B. Diese Wiese pflegt der Obst- und Gartenbauverein seit 1985. Mitmachen? Pflegetermine jeden ersten Samstag im Monat." />
        </Field>
      </div>
      <div className="card">
        <h2>Öffentliche Sichtbarkeit</h2>
        {isOwner ? (
          <VisibilityEditor value={m.visibility} parent={accountVisibility} onChange={(v) => set('visibility', v)} inheritLabel="Einstellungen des Kontos übernehmen" />
        ) : (
          <p className="muted">Die Sichtbarkeit kann nur der Eigentümer ändern.</p>
        )}
      </div>
      <div className="row-between">
        {isOwner && !isNew ? (
          <button className="btn danger" type="button" onClick={remove} disabled={pending}>
            <Icon name="delete-outline" /> Fläche löschen
          </button>
        ) : (
          <span />
        )}
        <button className="btn big" type="button" onClick={save} disabled={pending}>
          <Icon name="content-save" /> Speichern
        </button>
      </div>
    </div>
  );
}
