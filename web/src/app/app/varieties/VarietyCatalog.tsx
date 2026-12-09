'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { BLOOM_TIMES, bloomLabel, matchesSearch, matchesSpecies, MONTHS, MONTHS_SHORT, PLOIDY, ploidyLabel, SPECIES, speciesCounts, speciesLabel, type Species, type SpeciesFilter } from '@pomokat/shared';
import { Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import type { VarietyItem } from '@/lib/data/queries';
import { saveVariety } from '../actions';

type Draft = { id: string | null; name: string; synonyms: string; ripening_month: number | null; eating_ripeness: string; taste: string; usage: string; species: Species; notes: string; bloom: string | null; ploidy: number | null };
const empty: Draft = { id: null, name: '', synonyms: '', ripening_month: null, eating_ripeness: '', taste: '', usage: '', species: 'apfel', notes: '', bloom: null, ploidy: null };

export function VarietyCatalog({ varieties, userId }: { varieties: VarietyItem[]; userId: string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [species, setSpecies] = useState<SpeciesFilter>('all');
  const counts = speciesCounts(varieties);
  const shown = varieties.filter((v) => matchesSpecies(v, species) && matchesSearch(q, v.name, v.synonyms, v.notes));

  function save() {
    if (!edit) return;
    start(async () => {
      const r = await saveVariety(edit.id, {
        name: edit.name,
        synonyms: edit.synonyms.trim() || null,
        ripening_month: edit.ripening_month,
        eating_ripeness: edit.eating_ripeness.trim() || null,
        taste: edit.taste.trim() || null,
        usage: edit.usage.trim() || null,
        species: edit.species,
        notes: edit.notes.trim() || null,
        bloom: edit.bloom,
        ploidy: edit.ploidy,
      });
      if (!r.ok) return setError(r.error ?? 'Fehler');
      setEdit(null);
      setError(null);
      router.refresh();
    });
  }

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Sortenkatalog</h1>
        <button className="btn" onClick={() => setEdit({ ...empty, species: species === 'all' ? 'apfel' : species })}>
          <Icon name="plus" /> Eigene Sorte
        </button>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {varieties.filter((v) => !v.is_custom).length} mitgelieferte Sorten, eigene Sorten (★) gelten für dein Konto und sind für alle sichtbar, mit denen du Bäume teilst.
      </p>
      {edit ? (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>{edit.id ? 'Sorte bearbeiten' : 'Neue Sorte'}</h2>
          {error ? <div className="alert err">{error}</div> : null}
          <Field label="Obstart">
            <div className="chips">
              {SPECIES.map((sp) => (
                <button key={sp.value} type="button" className="chip" aria-pressed={edit.species === sp.value} onClick={() => setEdit({ ...edit, species: sp.value })}>
                  {sp.label}
                </button>
              ))}
            </div>
          </Field>
          <div className="grid-2">
            <Field label="Name">
              <input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
            </Field>
            <Field label="Synonyme">
              <input className="input" value={edit.synonyms} onChange={(e) => setEdit({ ...edit, synonyms: e.target.value })} />
            </Field>
            <Field label="Pflückreife">
              <select className="input" value={edit.ripening_month ?? ''} onChange={(e) => setEdit({ ...edit, ripening_month: e.target.value ? Number(e.target.value) : null })}>
                <option value="">unbekannt</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Genussreife">
              <input className="input" value={edit.eating_ripeness} onChange={(e) => setEdit({ ...edit, eating_ripeness: e.target.value })} placeholder="z. B. Nov–Feb" />
            </Field>
            <Field label="Geschmack">
              <input className="input" value={edit.taste} onChange={(e) => setEdit({ ...edit, taste: e.target.value })} />
            </Field>
            <Field label="Verwendung">
              <input className="input" value={edit.usage} onChange={(e) => setEdit({ ...edit, usage: e.target.value })} placeholder="Tafel, Most, Küche …" />
            </Field>
            <Field label="Blütezeit">
              <select className="input" value={edit.bloom ?? ''} onChange={(e) => setEdit({ ...edit, bloom: e.target.value || null })}>
                <option value="">unbekannt</option>
                {BLOOM_TIMES.map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ploidie" hint="Triploide Sorten taugen nicht als Befruchter.">
              <select className="input" value={edit.ploidy ?? ''} onChange={(e) => setEdit({ ...edit, ploidy: e.target.value ? Number(e.target.value) : null })}>
                <option value="">unbekannt</option>
                {PLOIDY.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Notizen" hint="z. B. Herkunft, Inhaltsstoffe, Reife in Kirschwochen">
            <textarea className="input" rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
          </Field>
          <div className="row">
            <button className="btn" onClick={save} disabled={pending || !edit.name.trim()}>
              <Icon name="content-save" /> Speichern
            </button>
            <button className="btn ghost" onClick={() => setEdit(null)}>
              Abbrechen
            </button>
          </div>
        </div>
      ) : null}
      <div className="chips" role="group" aria-label="Obstart">
        <button className="chip" aria-pressed={species === 'all'} onClick={() => setSpecies('all')}>
          Alle ({varieties.length})
        </button>
        {counts.map((c) => (
          <button key={c.species} className="chip" aria-pressed={species === c.species} onClick={() => setSpecies(species === c.species ? 'all' : c.species)}>
            {speciesLabel(c.species)} ({c.count})
          </button>
        ))}
      </div>
      <input className="input" type="search" placeholder="Sorte suchen …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Sorte suchen" />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Sorte</th>
              <th>Pflückreife</th>
              <th>Genussreife</th>
              <th>Blüte</th>
              <th>Geschmack / Verwendung</th>
              <th className="num">Bäume</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((v) => (
              <tr key={v.id}>
                <td>
                  <b>
                    {v.name}
                    {v.is_custom ? ' ★' : ''}
                  </b>
                  {species === 'all' && v.species !== 'apfel' ? <div className="tiny muted">{speciesLabel(v.species)}</div> : null}
                  {v.synonyms ? <div className="tiny muted">{v.synonyms}</div> : null}
                  {v.notes ? <div className="tiny">{v.notes}</div> : null}
                  {v.is_custom && v.owner_id !== userId ? <div className="tiny muted">von {v.owner_name}</div> : null}
                </td>
                <td>{v.ripening_month ? MONTHS_SHORT[v.ripening_month - 1] : '–'}</td>
                <td>{v.eating_ripeness ?? '–'}</td>
                <td className="small">
                  {v.bloom ? bloomLabel(v.bloom) : '–'}
                  {v.ploidy === 3 ? <div className="tiny muted" title="kein Befruchter">{ploidyLabel(3)}</div> : null}
                </td>
                <td className="small">{[v.taste, v.usage].filter(Boolean).join(' · ') || '–'}</td>
                <td className="num">{v.tree_count}</td>
                <td>
                  {v.is_custom && v.owner_id === userId ? (
                    <button
                      className="btn ghost compact"
                      onClick={() =>
                        setEdit({ id: v.id, name: v.name, synonyms: v.synonyms ?? '', ripening_month: v.ripening_month, eating_ripeness: v.eating_ripeness ?? '', taste: v.taste ?? '', usage: v.usage ?? '', species: v.species, notes: v.notes ?? '', bloom: v.bloom, ploidy: v.ploidy })
                      }
                      aria-label={`${v.name} bearbeiten`}>
                      <Icon name="pencil" size={20} />
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
