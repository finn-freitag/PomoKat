'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { MONTHS, MONTHS_SHORT } from '@pomokat/shared';
import { Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import type { VarietyItem } from '@/lib/data/queries';
import { saveVariety } from '../actions';

type Draft = { id: string | null; name: string; synonyms: string; ripening_month: number | null; eating_ripeness: string; taste: string; usage: string };
const empty: Draft = { id: null, name: '', synonyms: '', ripening_month: null, eating_ripeness: '', taste: '', usage: '' };

export function VarietyCatalog({ varieties, userId }: { varieties: VarietyItem[]; userId: string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const s = q.trim().toLowerCase();
  const shown = varieties.filter((v) => !s || v.name.toLowerCase().includes(s) || v.synonyms?.toLowerCase().includes(s));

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
        <button className="btn" onClick={() => setEdit({ ...empty })}>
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
          </div>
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
      <input className="input" type="search" placeholder="Sorte suchen …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Sorte suchen" />
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Sorte</th>
              <th>Pflückreife</th>
              <th>Genussreife</th>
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
                  {v.synonyms ? <div className="tiny muted">{v.synonyms}</div> : null}
                  {v.is_custom && v.owner_id !== userId ? <div className="tiny muted">von {v.owner_name}</div> : null}
                </td>
                <td>{v.ripening_month ? MONTHS_SHORT[v.ripening_month - 1] : '–'}</td>
                <td>{v.eating_ripeness ?? '–'}</td>
                <td className="small">{[v.taste, v.usage].filter(Boolean).join(' · ') || '–'}</td>
                <td className="num">{v.tree_count}</td>
                <td>
                  {v.is_custom && v.owner_id === userId ? (
                    <button
                      className="btn ghost compact"
                      onClick={() =>
                        setEdit({ id: v.id, name: v.name, synonyms: v.synonyms ?? '', ripening_month: v.ripening_month, eating_ripeness: v.eating_ripeness ?? '', taste: v.taste ?? '', usage: v.usage ?? '' })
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
