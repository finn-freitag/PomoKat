'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import {
  CARE_STATES,
  CROWN_FORMS,
  rootstocksFor,
  SELF_PICK_LABEL,
  SELF_PICK_TREE_OPTIONS,
  SPECIES,
  STEM_FORMS,
  TREE_STATUSES,
  VITALITY,
  type CareState,
  type CrownForm,
  type Damages,
  type HabitatFeature,
  type PublicVisibility,
  type Species,
  type StemForm,
  type TreeStatus,
  type VisibilityOverride,
} from '@pomokat/shared';
import { DamageEditor, HabitatEditor, MeasureInputs } from '@/components/treeCondition';
import { Chips, DictationTextarea, Field, VisibilityEditor } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { changedFields } from '@/lib/diff';
import { deleteTree, updateRecord } from '../../../actions';

type T = {
  id: string;
  label: string | null;
  meadow_id: string | null;
  planting_year: number | null;
  stem_form: StemForm | null;
  crown_form: CrownForm | null;
  rootstock: string | null;
  sponsorship: string | null;
  notes: string | null;
  self_pick: number | null;
  visibility: VisibilityOverride;
  species: Species;
  tree_status: TreeStatus;
  status_date: string | null;
  vitality: number | null;
  care_state: CareState | null;
  trunk_circumference_cm: number | null;
  trunk_height_cm: number | null;
  tree_height_m: number | null;
  crown_diameter_m: number | null;
  measured_at: string | null;
  planting_year_estimated: number;
  damages: Damages | null;
  habitat: HabitatFeature[] | null;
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
        crown_form: t.crown_form,
        rootstock: t.rootstock?.trim() || null,
        sponsorship: t.sponsorship?.trim() || null,
        notes: t.notes?.trim() || null,
        self_pick: t.self_pick,
        species: t.species,
        tree_status: t.tree_status,
        status_date: t.tree_status === 'lebend' ? null : t.status_date || null,
        vitality: t.vitality,
        care_state: t.care_state,
        trunk_circumference_cm: t.trunk_circumference_cm,
        trunk_height_cm: t.trunk_height_cm,
        tree_height_m: t.tree_height_m,
        crown_diameter_m: t.crown_diameter_m,
        measured_at: t.measured_at || null,
        planting_year_estimated: t.planting_year != null && t.planting_year_estimated ? 1 : 0,
        damages: t.damages && Object.keys(t.damages).length ? t.damages : null,
        habitat: t.habitat?.length ? t.habitat : null,
      };
      if (isOwner) fields.visibility = t.visibility;
      const diff = changedFields(tree, fields);
      const r = Object.keys(diff).length ? await updateRecord('trees', t.id, diff) : { ok: true as const, error: undefined };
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
      <Field label="Obstart" hint="Wird beim Zuordnen einer Sorte anderer Art automatisch angepasst.">
        <Chips options={SPECIES.map((sp) => ({ value: sp.value, label: sp.label }))} value={t.species} onChange={(v) => v && set('species', v)} />
      </Field>
      <Field label="Fläche">
        {meadows.length ? <Chips options={meadows} value={t.meadow_id} onChange={(v) => set('meadow_id', v)} allowDeselect /> : <span className="muted">Noch keine Flächen angelegt.</span>}
      </Field>
      <Field label="Pflanzjahr" hint="Bei Altbäumen geschätzt – lieber ungefähr als gar nicht." htmlFor="py">
        <input id="py" className="input" style={{ maxWidth: 200 }} inputMode="numeric" value={t.planting_year ?? ''} onChange={(e) => set('planting_year', e.target.value ? Number(e.target.value) || null : null)} placeholder="unbekannt" />
        <Chips options={[year, year - 1, year - 5, year - 10].map((y) => ({ value: y, label: String(y) }))} value={t.planting_year} onChange={(v) => set('planting_year', v)} allowDeselect />
        <label className="check">
          <input type="checkbox" checked={!!t.planting_year_estimated} onChange={(e) => set('planting_year_estimated', e.target.checked ? 1 : 0)} />
          <span>Pflanzjahr geschätzt (z. B. aus dem Stammumfang)</span>
        </label>
      </Field>
      <Field label="Stammform" hint={STEM_FORMS.find((s) => s.value === t.stem_form)?.hint || 'Stammhöhe bis zum ersten Leitast'}>
        <Chips
          options={STEM_FORMS.filter((s) => !s.legacy || s.value === t.stem_form).map((s) => ({ value: s.value, label: s.label }))}
          value={t.stem_form}
          onChange={(v) => set('stem_form', v)}
          allowDeselect
        />
      </Field>
      <Field label="Kronenform" hint={CROWN_FORMS.find((c) => c.value === t.crown_form)?.hint || 'optional – Erziehungsform der Krone'}>
        <Chips options={CROWN_FORMS.map((c) => ({ value: c.value, label: c.label }))} value={t.crown_form} onChange={(v) => set('crown_form', v)} allowDeselect />
      </Field>
      <Field label="Unterlage">
        <Chips options={rootstocksFor(t.species).map((r) => ({ value: r, label: r }))} value={t.rootstock} onChange={(v) => set('rootstock', v)} allowDeselect />
        <input className="input" value={t.rootstock ?? ''} onChange={(e) => set('rootstock', e.target.value)} placeholder="oder frei eingeben" />
      </Field>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Zustand</h2>
        <Field label="Status" hint={TREE_STATUSES.find((x) => x.value === t.tree_status)?.hint || 'Abgegangene Bäume bleiben mit ihrer Historie erhalten statt gelöscht zu werden.'}>
          <Chips options={TREE_STATUSES.map((x) => ({ value: x.value, label: x.label }))} value={t.tree_status} onChange={(v) => v && setT({ ...t, tree_status: v, status_date: v === 'lebend' ? null : (t.status_date ?? new Date().toISOString().slice(0, 10)) })} />
        </Field>
        {t.tree_status !== 'lebend' ? (
          <Field label="Seit / Datum des Abgangs" htmlFor="sd">
            <input id="sd" type="date" className="input" style={{ maxWidth: 220 }} value={t.status_date ?? ''} onChange={(e) => set('status_date', e.target.value || null)} />
          </Field>
        ) : null}
        <Field label="Vitalität" hint={VITALITY.find((x) => x.value === t.vitality)?.hint || 'vereinfacht nach Roloff'}>
          <Chips options={VITALITY.map((x) => ({ value: x.value, label: `${x.value} · ${x.label}` }))} value={t.vitality} onChange={(v) => set('vitality', v)} allowDeselect />
        </Field>
        <Field label="Pflegezustand" hint={CARE_STATES.find((x) => x.value === t.care_state)?.hint}>
          <Chips options={CARE_STATES.map((x) => ({ value: x.value, label: x.label }))} value={t.care_state} onChange={(v) => set('care_state', v)} allowDeselect />
        </Field>
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Maße (Baumkataster)</h2>
        <MeasureInputs value={t} onChange={(patch) => setT({ ...t, ...patch })} />
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Schäden & Krankheiten</h2>
        <DamageEditor value={t.damages} onChange={(v) => set('damages', v)} />
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Habitatmerkmale</h2>
        <HabitatEditor value={t.habitat} onChange={(v) => set('habitat', v)} />
      </div>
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
              if (!window.confirm('Baum endgültig löschen? Er wird mit allen Sorten, Einträgen und Fotos entfernt.\n\nTipp: Abgestorbene oder gefällte Bäume besser unter „Zustand“ als abgegangen markieren – dann bleibt die Historie erhalten.')) return;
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
