'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { LOG_TYPES, parseGermanDate, todayIso, type DeterminationStatus, type LogType } from '@pomokat/shared';
import { Chips, DictationTextarea, Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { addLogsBatch } from '../../../actions';

export function BatchForm({ meadowId, trees, userName }: { meadowId: string; userName: string; trees: { id: string; label: string | null; varieties: string | null; worst_status: DeterminationStatus | null }[] }) {
  const router = useRouter();
  const [type, setType] = useState<LogType>('erhaltungsschnitt');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [date, setDate] = useState(todayIso());
  const [hours, setHours] = useState('');
  const [people, setPeople] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const all = trees.length > 0 && selected.size === trees.length;

  function toggle(id: string) {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelected(n);
  }

  function save() {
    const d = parseGermanDate(date);
    if (!d) return setError('Bitte ein gültiges Datum angeben.');
    const h = hours ? Number(hours.replace(',', '.')) : null;
    if (h != null && (!Number.isFinite(h) || h < 0)) return setError('Bitte eine gültige Stundenzahl angeben.');
    start(async () => {
      const r = await addLogsBatch([...selected], { type, date: d, hours: h, notes: notes.trim() || null, author: people.trim() || null });
      if (!r.ok) return setError(r.error ?? 'Fehler');
      router.push(`/app/meadows/${meadowId}`);
      router.refresh();
    });
  }

  return (
    <div className="stack-lg">
      {error ? <div className="alert err">{error}</div> : null}
      <Field label="Maßnahme">
        <Chips options={LOG_TYPES.filter((l) => l.value !== 'ertrag').map((l) => ({ value: l.value, label: l.label }))} value={type} onChange={(v) => v && setType(v)} />
      </Field>
      <div className="grid-2">
        <Field label="Datum" htmlFor="date">
          <input id="date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Stunden gesamt" hint="Summe aller Beteiligten, wird auf die Bäume verteilt." htmlFor="hours">
          <input id="hours" className="input" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="z. B. 4,5" />
        </Field>
      </div>
      <Field label="Weitere Beteiligte" hint={`Du (${userName}) wirst automatisch eingetragen. Weitere Namen kommagetrennt, auch ohne Konto.`} htmlFor="people">
        <input id="people" className="input" value={people} onChange={(e) => setPeople(e.target.value)} placeholder="z. B. Anna, Bernd" />
      </Field>
      <Field label="Notizen" htmlFor="notes">
        <DictationTextarea id="notes" value={notes} onChange={setNotes} rows={3} />
      </Field>
      <div className="stack">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>Bäume ({selected.size} ausgewählt)</h2>
          <button type="button" className="btn secondary compact" onClick={() => setSelected(all ? new Set() : new Set(trees.map((t) => t.id)))}>
            {all ? 'Keine' : 'Alle'} auswählen
          </button>
        </div>
        <ul className="list">
          {trees.map((t) => (
            <li key={t.id}>
              <label className="list-item" style={{ cursor: 'pointer', borderColor: selected.has(t.id) ? 'var(--primary)' : undefined, background: selected.has(t.id) ? 'var(--primary-soft)' : undefined }}>
                <input type="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} style={{ width: 28, height: 28, accentColor: 'var(--primary)' }} />
                <span className={`tree-num ${t.worst_status ?? ''}`}>{t.label ?? '?'}</span>
                <span>{t.varieties ?? 'Sorte noch nicht erfasst'}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <button className="btn big" type="button" onClick={save} disabled={pending || !selected.size}>
        <Icon name="check-bold" /> Für {selected.size} {selected.size === 1 ? 'Baum' : 'Bäume'} speichern
      </button>
    </div>
  );
}
