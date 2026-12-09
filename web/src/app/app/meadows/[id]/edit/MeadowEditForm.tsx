'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { formatDate, MEADOW_COLORS, parseGermanDate, SELF_PICK_LABEL, type PublicVisibility, type VisibilityOverride } from '@pomokat/shared';
import { DictationTextarea, Field, Toggle, VisibilityEditor } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { changedFields } from '@/lib/diff';
import { deleteRecord, setMeadowPublicInfo, updateRecord } from '../../../actions';

type M = {
  id: string;
  name: string;
  color: string;
  owner_info: string | null;
  notes: string | null;
  self_pick: number;
  visibility: VisibilityOverride;
  public_info: string | null;
  short_id: string | null;
  parcel: string | null;
  funding_program: string | null;
  contract_number: string | null;
  managed_since: string | null;
};

/** „Bewirtschaftung seit“: Jahr (2015) oder Datum (TT.MM.JJJJ) → gespeicherter Wert; undefined = ungültig. */
function parseSince(s: string): string | null | undefined {
  const t = s.trim();
  if (!t) return null;
  if (/^\d{4}$/.test(t)) return t;
  return parseGermanDate(t) ?? undefined;
}

export function MeadowEditForm({ meadow, isNew, isOwner, accountVisibility }: { meadow: M; isNew: boolean; isOwner: boolean; accountVisibility: PublicVisibility }) {
  const router = useRouter();
  const [m, setM] = useState(meadow);
  const [since, setSince] = useState(meadow.managed_since ? (meadow.managed_since.length >= 10 ? formatDate(meadow.managed_since) : meadow.managed_since) : '');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof M>(k: K, v: M[K]) => setM({ ...m, [k]: v });

  function save() {
    const managedSince = parseSince(since);
    if (managedSince === undefined) return setError('„Bewirtschaftung seit“: bitte ein Jahr (z. B. 2015) oder ein Datum (TT.MM.JJJJ) eintragen.');
    start(async () => {
      const fields: Record<string, unknown> = {
        name: m.name.trim() || 'Fläche',
        color: m.color,
        owner_info: m.owner_info?.trim() || null,
        notes: m.notes?.trim() || null,
        self_pick: m.self_pick,
        parcel: m.parcel?.trim() || null,
        funding_program: m.funding_program?.trim() || null,
        contract_number: m.contract_number?.trim() || null,
        managed_since: managedSince,
      };
      if (isOwner) fields.visibility = m.visibility;
      const diff = changedFields(meadow, fields);
      const r = Object.keys(diff).length ? await updateRecord('meadows', m.id, diff) : { ok: true as const, error: undefined };
      if (!r.ok) return setError(r.error ?? 'Fehler');
      if (isOwner && (m.public_info ?? '') !== (meadow.public_info ?? '')) {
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
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Förder- und Flächenangaben</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Privat – erscheinen nie öffentlich, aber im Maßnahmennachweis der Fläche (Förderanträge, Verwendungsnachweis).
        </p>
        <div className="grid-2">
          <Field label="Gemarkung / Flur / Flurstück" htmlFor="parcel">
            <input id="parcel" className="input" value={m.parcel ?? ''} onChange={(e) => set('parcel', e.target.value)} placeholder="z. B. Gemarkung Musterdorf, Flur 3, Flst. 112/4" />
          </Field>
          <Field label="Bewirtschaftung seit" hint="Jahr oder Datum" htmlFor="since">
            <input id="since" className="input" value={since} onChange={(e) => setSince(e.target.value)} placeholder="z. B. 2015" />
          </Field>
          <Field label="Förderprogramm" htmlFor="funding">
            <input id="funding" className="input" value={m.funding_program ?? ''} onChange={(e) => set('funding_program', e.target.value)} placeholder="z. B. VNP, FAKT, Vertragsnaturschutz, Baumschnitt-Förderung" />
          </Field>
          <Field label="Vertrags- / Antragsnummer" htmlFor="contract">
            <input id="contract" className="input" value={m.contract_number ?? ''} onChange={(e) => set('contract_number', e.target.value)} />
          </Field>
        </div>
      </div>
      <div className="card">
        <h2>Selbstpflücken</h2>
        <Toggle label={SELF_PICK_LABEL} checked={m.self_pick === 1} onChange={(v) => set('self_pick', v ? 1 : 0)} hint="Gilt für alle Bäume dieser Fläche; einzelne Bäume können abweichen." />
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Öffentliche Flächenseite</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Jede Fläche hat eine öffentliche Seite {m.short_id ? <a href={`/w/${m.short_id}`} target="_blank" rel="noopener" className="mono">/w/{m.short_id}</a> : null} mit Karte, Sorten, Reifekalender und allen öffentlichen
          Bäumen – ideal für eine Flächen-Plakette am Eingang. Sie erscheint, sobald die Fläche unten öffentlich sichtbar ist.
        </p>
        {isOwner ? (
          <Field label="Öffentlicher Text" hint="Erscheint auf der Flächenseite, z. B. Geschichte, Verein, Pflegetermine, Ansprechpartner. Die Notizen oben bleiben privat." htmlFor="public_info">
            <DictationTextarea id="public_info" value={m.public_info ?? ''} onChange={(v) => set('public_info', v)} placeholder="z. B. Diese Fläche pflegt der Obst- und Gartenbauverein seit 1985. Mitmachen? Pflegetermine jeden ersten Samstag im Monat." />
          </Field>
        ) : (
          <p className="small muted">Den öffentlichen Text kann nur die Eigentümerin bzw. der Eigentümer der Fläche ändern.</p>
        )}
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
