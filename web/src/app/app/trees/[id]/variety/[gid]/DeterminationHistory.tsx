'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';

import {
  currentDetermination,
  DETERMINATION_METHODS,
  determinationMethodLabel,
  formatDate,
  matchesSearch,
  STATUS,
  STATUS_ORDER,
  todayIso,
  type DeterminationStatus,
} from '@pomokat/shared';
import { Chips, DictationTextarea, Field } from '@/components/edit';
import { StatusBadge } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { deleteDetermination, saveDetermination } from '../../../../actions';

export type DetEntry = {
  id: string;
  date: string;
  determined_by: string | null;
  status: DeterminationStatus;
  variety_id: string | null;
  variety_name: string | null;
  method: string | null;
  sample_count: number | null;
  notes: string | null;
  user_name: string | null;
  created_at: string;
};

type V = { id: string; name: string; synonyms: string | null };

type Draft = Omit<DetEntry, 'id' | 'variety_name' | 'user_name' | 'created_at'>;

const empty = (userName: string): Draft => ({ date: todayIso(), determined_by: userName, status: 'verdacht', variety_id: null, method: 'vor_ort', sample_count: null, notes: null });

/**
 * Bestimmungshistorie einer Sorte am Baum. Der aktuelle Stand (Status oben am
 * Baum) ergibt sich aus der jüngsten Bestimmung mit Ergebnis.
 */
export function DeterminationHistory({ graftId, entries, varieties, userName, editable, currentVarietyId }: { graftId: string; entries: DetEntry[]; varieties: V[]; userName: string; editable: boolean; currentVarietyId: string | null }) {
  const router = useRouter();
  const [edit, setEdit] = useState<{ id: string | null; d: Draft } | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const current = currentDetermination(entries);
  const hits = useMemo(() => (q.trim() ? varieties.filter((v) => matchesSearch(q, v.name, v.synonyms)).slice(0, 12) : []), [q, varieties]);
  const vname = (id: string | null) => varieties.find((v) => v.id === id)?.name ?? null;

  function save() {
    if (!edit) return;
    start(async () => {
      const r = await saveDetermination(edit.id, graftId, edit.d);
      if (!r.ok) return setError(r.error ?? 'Speichern fehlgeschlagen');
      setEdit(null);
      setError(null);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (!window.confirm('Diese Bestimmung aus der Historie löschen?')) return;
    start(async () => {
      const r = await deleteDetermination(id, graftId);
      if (!r.ok) setError(r.error ?? 'Löschen fehlgeschlagen');
      router.refresh();
    });
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => edit && setEdit({ ...edit, d: { ...edit.d, [k]: v } });

  return (
    <section className="card stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>Bestimmung</h2>
        {editable && !edit ? (
          <button type="button" className="btn secondary compact" onClick={() => setEdit({ id: null, d: { ...empty(userName), variety_id: currentVarietyId } })}>
            <Icon name="plus" size={20} /> Bestimmung hinzufügen
          </button>
        ) : null}
      </div>
      {error ? <div className="alert err">{error}</div> : null}
      <p className="hint" style={{ margin: 0 }}>
        Mehrere Bestimmungen nacheinander (Vorbestimmung, Belegfrüchte, Bestätigung …). Maßgeblich ist die jüngste mit Ergebnis; Schritte wie „Belegfrüchte gesendet“ mit Status „Unbestimmt“ ändern den Stand nicht.
      </p>
      {edit ? (
        <div className="card soft stack">
          <Chips options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS[s].label }))} value={edit.d.status} onChange={(v) => v && set('status', v)} />
          <div className="grid-2">
            <Field label="Datum">
              <input type="date" className="input" value={edit.d.date.slice(0, 10)} onChange={(e) => set('date', e.target.value || todayIso())} />
            </Field>
            <Field label="Bestimmer/in">
              <input className="input" value={edit.d.determined_by ?? ''} onChange={(e) => set('determined_by', e.target.value)} />
            </Field>
            <Field label="Methode">
              <select className="input" value={edit.d.method ?? ''} onChange={(e) => set('method', e.target.value || null)}>
                <option value="">–</option>
                {DETERMINATION_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Belegfrüchte (Anzahl)">
              <input className="input" inputMode="numeric" value={edit.d.sample_count ?? ''} onChange={(e) => set('sample_count', e.target.value ? Math.max(0, Math.round(Number(e.target.value))) || null : null)} />
            </Field>
          </div>
          <Field label="Ergebnis (Sorte)" hint="Leer lassen, wenn keine Sorte genannt wurde. Eine genannte Sorte wird beim Speichern als Sorte am Baum übernommen.">
            {edit.d.variety_id ? (
              <div className="row">
                <b>{vname(edit.d.variety_id) ?? 'Sorte'}</b>
                <button type="button" className="btn ghost compact" onClick={() => set('variety_id', null)}>
                  <Icon name="close" size={20} /> Entfernen
                </button>
              </div>
            ) : (
              <>
                <input className="input" type="search" placeholder="Sorte suchen …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Sorte suchen" />
                {hits.length ? (
                  <div className="chips">
                    {hits.map((v) => (
                      <button key={v.id} type="button" className="chip" onClick={() => (set('variety_id', v.id), setQ(''))}>
                        {v.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </Field>
          <Field label="Begründung / Notiz">
            <DictationTextarea value={edit.d.notes ?? ''} onChange={(v) => set('notes', v)} placeholder="Merkmale, Vergleichssorten, z. B. „Belegfrüchte an X gesendet“ …" rows={3} />
          </Field>
          <div className="row-between">
            <button type="button" className="btn ghost" onClick={() => setEdit(null)} disabled={pending}>
              Abbrechen
            </button>
            <button type="button" className="btn" onClick={save} disabled={pending}>
              <Icon name="content-save" /> Bestimmung speichern
            </button>
          </div>
        </div>
      ) : null}
      {entries.length ? (
        <ol className="det-list">
          {entries.map((d) => (
            <li key={d.id} className={current?.id === d.id ? 'current' : undefined}>
              <div className="row-between">
                <span className="row" style={{ gap: 8 }}>
                  <StatusBadge status={d.status} />
                  <b>{formatDate(d.date)}</b>
                  {d.determined_by ? <span>· {d.determined_by}</span> : null}
                  {current?.id === d.id ? <span className="hint">(maßgeblich)</span> : null}
                </span>
                {editable ? (
                  <span className="row" style={{ gap: 4 }}>
                    <button
                      type="button"
                      className="btn ghost compact"
                      aria-label="Bestimmung bearbeiten"
                      onClick={() => setEdit({ id: d.id, d: { date: d.date, determined_by: d.determined_by, status: d.status, variety_id: d.variety_id, method: d.method, sample_count: d.sample_count, notes: d.notes } })}>
                      <Icon name="pencil" size={20} />
                    </button>
                    <button type="button" className="btn ghost compact" aria-label="Bestimmung löschen" onClick={() => remove(d.id)} disabled={pending}>
                      <Icon name="delete-outline" size={20} />
                    </button>
                  </span>
                ) : null}
              </div>
              <div className="hint">
                {[d.variety_name ? `Ergebnis: ${d.variety_name}` : null, d.method ? determinationMethodLabel(d.method) : null, d.sample_count ? `${d.sample_count} Belegfrüchte` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {d.notes ? <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0' }}>{d.notes}</p> : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          Noch keine Bestimmung erfasst.
        </p>
      )}
    </section>
  );
}
