'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';

import { MONTHS, STATUS, STATUS_ORDER, todayIso, type DeterminationStatus } from '@pomokat/shared';
import { Chips, DictationTextarea, Field, Toggle } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { deleteRecord, saveGraft, saveVariety } from '../../../../actions';

type V = { id: string; name: string; synonyms: string | null; ripening_month: number | null; is_custom: number };
type G = {
  id: string;
  variety_id: string | null;
  working_name: string | null;
  graft_year: number | null;
  crown_section: string | null;
  status: DeterminationStatus;
  determined_at: string | null;
  determined_by: string | null;
  determination_notes: string | null;
  is_main: number;
};

export function GraftForm({ treeId, graft, varieties, userName, editable }: { treeId: string; graft: G | null; varieties: V[]; userName: string; editable: boolean }) {
  const router = useRouter();
  const [g, setG] = useState<Omit<G, 'id'>>(
    graft ?? { variety_id: null, working_name: null, graft_year: null, crown_section: null, status: 'unbestimmt', determined_at: null, determined_by: null, determination_notes: null, is_main: 0 },
  );
  const [q, setQ] = useState('');
  const [newName, setNewName] = useState('');
  const [newMonth, setNewMonth] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof G>(k: K, v: G[K]) => setG({ ...g, [k]: v });
  const chosen = varieties.find((v) => v.id === g.variety_id);
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return varieties.slice(0, 12);
    return varieties.filter((v) => v.name.toLowerCase().includes(s) || v.synonyms?.toLowerCase().includes(s)).slice(0, 20);
  }, [q, varieties]);

  function setStatus(s: DeterminationStatus) {
    setG({ ...g, status: s, determined_by: s !== 'unbestimmt' && !g.determined_by ? userName : g.determined_by, determined_at: s !== 'unbestimmt' && !g.determined_at ? todayIso() : g.determined_at });
  }

  function save() {
    start(async () => {
      let varietyId = g.variety_id;
      if (newName.trim()) {
        const v = await saveVariety(null, { name: newName.trim(), ripening_month: newMonth });
        if (!v.ok || !v.id) return setError(v.error ?? 'Sorte konnte nicht angelegt werden');
        varietyId = v.id;
      }
      const r = await saveGraft(graft?.id ?? null, treeId, {
        variety_id: varietyId,
        working_name: g.working_name?.trim() || null,
        graft_year: g.graft_year,
        crown_section: g.crown_section?.trim() || null,
        status: g.status,
        determined_at: g.determined_at || null,
        determined_by: g.determined_by?.trim() || null,
        determination_notes: g.determination_notes?.trim() || null,
        ...(graft ? { is_main: g.is_main } : g.is_main ? { is_main: 1 } : {}),
      });
      if (!r.ok) return setError(r.error ?? 'Fehler');
      router.push(`/app/trees/${treeId}`);
      router.refresh();
    });
  }

  if (!editable) {
    return (
      <div className="card">
        <p>
          Status: <b>{STATUS[g.status].label}</b>
          {g.determined_by ? ` · ${g.determined_by}` : ''}
        </p>
        {g.determination_notes ? <p style={{ whiteSpace: 'pre-wrap' }}>{g.determination_notes}</p> : null}
      </div>
    );
  }

  return (
    <div className="stack-lg">
      {error ? <div className="alert err">{error}</div> : null}
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Sorte</h2>
        {chosen ? (
          <div className="row-between">
            <span className="bold">{chosen.name}</span>
            <button type="button" className="btn ghost compact" onClick={() => set('variety_id', null)}>
              <Icon name="close" size={20} /> Entfernen
            </button>
          </div>
        ) : (
          <>
            <input className="input" type="search" placeholder="Sorte suchen …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Sorte suchen" />
            <div className="chips">
              {hits.map((v) => (
                <button key={v.id} type="button" className="chip" onClick={() => set('variety_id', v.id)}>
                  {v.name}
                  {v.is_custom ? ' ★' : ''}
                </button>
              ))}
            </div>
            <details>
              <summary>Neue Sorte anlegen</summary>
              <div className="stack">
                <input className="input" placeholder="Name der Sorte" value={newName} onChange={(e) => setNewName(e.target.value)} />
                <select className="input" value={newMonth ?? ''} onChange={(e) => setNewMonth(e.target.value ? Number(e.target.value) : null)} aria-label="Pflückreife">
                  <option value="">Pflückreife (Monat) unbekannt</option>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </details>
          </>
        )}
        <Field label="Arbeitsname" hint="Für noch unbestimmte Sorten, z. B. „Roter vom Bach“.">
          <input className="input" value={g.working_name ?? ''} onChange={(e) => set('working_name', e.target.value)} />
        </Field>
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Bestimmung</h2>
        <Chips options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS[s].label }))} value={g.status} onChange={(v) => v && setStatus(v)} />
        <div className="grid-2">
          <Field label="Datum">
            <input type="date" className="input" value={g.determined_at?.slice(0, 10) ?? ''} onChange={(e) => set('determined_at', e.target.value || null)} />
          </Field>
          <Field label="Bestimmer/in">
            <input className="input" value={g.determined_by ?? ''} onChange={(e) => set('determined_by', e.target.value)} />
          </Field>
        </div>
        <Field label="Begründung / Merkmale">
          <DictationTextarea value={g.determination_notes ?? ''} onChange={(v) => set('determination_notes', v)} placeholder="Kelchgrube, Stiel, Geschmack, Vergleichssorten …" />
        </Field>
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>Am Baum</h2>
        <Toggle label="Hauptsorte" checked={g.is_main === 1} onChange={(v) => set('is_main', v ? 1 : 0)} />
        <div className="grid-2">
          <Field label="Kronenbereich">
            <input className="input" value={g.crown_section ?? ''} onChange={(e) => set('crown_section', e.target.value)} placeholder="z. B. Südast" />
          </Field>
          <Field label="Veredelungsjahr">
            <input className="input" inputMode="numeric" value={g.graft_year ?? ''} onChange={(e) => set('graft_year', e.target.value ? Number(e.target.value) || null : null)} />
          </Field>
        </div>
      </div>
      <div className="row-between">
        {graft ? (
          <button
            type="button"
            className="btn danger"
            disabled={pending}
            onClick={() => {
              if (!window.confirm('Sorte vom Baum entfernen?')) return;
              start(async () => {
                await deleteRecord('grafts', graft.id);
                router.push(`/app/trees/${treeId}`);
                router.refresh();
              });
            }}>
            <Icon name="delete-outline" /> Entfernen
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
