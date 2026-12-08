'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { ROOTSTOCKS, SELF_PICK_LABEL, SELF_PICK_TREE_OPTIONS, STEM_FORMS, type PublicVisibility, type StemForm, type VisibilityOverride } from '@pomokat/shared';
import { Chips, DictationTextarea, Field, VisibilityEditor } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { deleteTree, updateRecord } from '../../../actions';

type T = {
  id: string;
  label: string | null;
  meadow_id: string | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  rootstock: string | null;
  sponsorship: string | null;
  notes: string | null;
  self_pick: number | null;
  visibility: VisibilityOverride;
};

export function TreeEditForm({ tree, meadows, isOwner, parentVisibility, meadowSelfPick }: { tree: T; meadows: { value: string; label: string }[]; isOwner: boolean; parentVisibility: PublicVisibility; meadowSelfPick: number }) {
  const router = useRouter();
  const [t, setT] = useState(tree);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof T>(k: K, v: T[K]) => setT({ ...t, [k]: v });
  const year = new Date().getFullYear();
  const pick = t.self_pick == null ? 'inherit' : t.self_pick ? 'yes' : 'no';

  function save() {
    start(async () => {
      const fields: Record<string, unknown> = {
        label: t.label?.trim() || null,
        meadow_id: t.meadow_id,
        planting_year: t.planting_year,
        stem_form: t.stem_form,
        rootstock: t.rootstock?.trim() || null,
        sponsorship: t.sponsorship?.trim() || null,
        notes: t.notes?.trim() || null,
        self_pick: t.self_pick,
      };
      if (isOwner) fields.visibility = t.visibility;
      const r = await updateRecord('trees', t.id, fields);
      if (!r.ok) return setError(r.error ?? 'Fehler');
      router.push(`/app/trees/${t.id}`);
      router.refresh();
    });
  }

  return (
    <div className="stack-lg">
      {error ? <div className="alert err">{error}</div> : null}
      <Field label="Baumnummer / Bezeichnung" hint="Wird auf der Karte im Marker angezeigt (max. 4 Zeichen sichtbar)." htmlFor="label">
        <input id="label" className="input" value={t.label ?? ''} onChange={(e) => set('label', e.target.value)} placeholder="z. B. 12" />
      </Field>
      <Field label="Fläche">
        {meadows.length ? <Chips options={meadows} value={t.meadow_id} onChange={(v) => set('meadow_id', v)} allowDeselect /> : <span className="muted">Noch keine Flächen angelegt.</span>}
      </Field>
      <Field label="Pflanzjahr" hint="Bei Altbäumen geschätzt – lieber ungefähr als gar nicht." htmlFor="py">
        <input id="py" className="input" style={{ maxWidth: 200 }} inputMode="numeric" value={t.planting_year ?? ''} onChange={(e) => set('planting_year', e.target.value ? Number(e.target.value) || null : null)} placeholder="unbekannt" />
        <Chips options={[year, year - 1, year - 5, year - 10].map((y) => ({ value: y, label: String(y) }))} value={t.planting_year} onChange={(v) => set('planting_year', v)} allowDeselect />
      </Field>
      <Field label="Stammform">
        <Chips options={STEM_FORMS.map((s) => ({ value: s.value, label: s.label }))} value={t.stem_form} onChange={(v) => set('stem_form', v)} allowDeselect />
      </Field>
      <Field label="Unterlage">
        <Chips options={ROOTSTOCKS.map((r) => ({ value: r, label: r }))} value={t.rootstock} onChange={(v) => set('rootstock', v)} allowDeselect />
        <input className="input" value={t.rootstock ?? ''} onChange={(e) => set('rootstock', e.target.value)} placeholder="oder frei eingeben" />
      </Field>
      <Field label="Patenschaft" hint="Name der Patin / des Paten – kann öffentlich angezeigt werden." htmlFor="sp">
        <input id="sp" className="input" value={t.sponsorship ?? ''} onChange={(e) => set('sponsorship', e.target.value)} placeholder="z. B. Familie Müller seit 2024" />
      </Field>
      <Field label="Notizen (intern)">
        <DictationTextarea value={t.notes ?? ''} onChange={(v) => set('notes', v)} placeholder="Zustand, Besonderheiten …" />
      </Field>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>{SELF_PICK_LABEL}</h2>
        <Chips options={SELF_PICK_TREE_OPTIONS} value={pick} onChange={(v) => set('self_pick', v === 'yes' ? 1 : v === 'no' ? 0 : null)} />
        <span className="hint">„Wie Fläche“: {meadowSelfPick ? 'auf dieser Fläche erlaubt' : 'auf dieser Fläche nicht erlaubt'}.</span>
      </div>
      <div className="card">
        <h2>Öffentliche Infoseite (QR-Plakette)</h2>
        {isOwner ? (
          <VisibilityEditor value={t.visibility} parent={parentVisibility} onChange={(v) => set('visibility', v)} inheritLabel="Einstellungen der Fläche übernehmen" />
        ) : (
          <p className="muted">Die Sichtbarkeit kann nur der Eigentümer ändern.</p>
        )}
      </div>
      <div className="row-between">
        {isOwner ? (
          <button
            type="button"
            className="btn danger"
            disabled={pending}
            onClick={() => {
              if (!window.confirm('Baum löschen? Er wird mit allen Sorten, Einträgen und Fotos entfernt.')) return;
              start(async () => {
                const r = await deleteTree(t.id);
                if (!r.ok) return setError(r.error ?? 'Fehler');
                router.push('/app/trees');
                router.refresh();
              });
            }}>
            <Icon name="delete-outline" /> Baum löschen
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn big" onClick={save} disabled={pending}>
          <Icon name="content-save" /> Speichern
        </button>
      </div>
    </div>
  );
}
