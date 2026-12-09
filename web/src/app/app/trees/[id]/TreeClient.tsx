'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { backdatedYieldDate, BONITUR, formatDate, formatHarvest, HARVEST_UNITS, harvestToKg, harvestUnitDef, LOG_TYPES, todayIso, type HarvestUnit, type LogType } from '@pomokat/shared';
import { DictationTextarea, Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { changedFields } from '@/lib/diff';
import { addLog, deleteRecord, updateRecord } from '../../actions';

/** Erfassung mit 2 Klicks: Maßnahme wählen = gespeichert, danach rückgängig möglich. */
export function QuickLog({ treeId }: { treeId: string }) {
  const router = useRouter();
  const [last, setLast] = useState<{ id: string; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [pending, start] = useTransition();
  const quick = LOG_TYPES.filter((l) => l.quick);
  const other = LOG_TYPES.filter((l) => !l.quick && l.value !== 'ertrag');

  function log(type: LogType, label: string) {
    start(async () => {
      const r = await addLog(treeId, { type, date: todayIso() });
      if (!r.ok || !r.id) return setError(r.error ?? 'Fehler');
      setError(null);
      setLast({ id: r.id, label });
      router.refresh();
    });
  }

  return (
    <div className="stack">
      <div className="quick">
        {(more ? [...quick, ...other] : quick).map((l) => (
          <button key={l.value} type="button" onClick={() => log(l.value, l.label)} disabled={pending}>
            <Icon name={l.icon} /> {l.short}
          </button>
        ))}
        <button type="button" onClick={() => setMore(!more)}>
          <Icon name={more ? 'chevron-left' : 'plus'} /> {more ? 'Weniger' : 'Weitere'}
        </button>
      </div>
      {last ? (
        <div className="alert ok row-between" role="status">
          <span>
            {last.label} heute gespeichert.
          </span>
          <button
            type="button"
            className="btn secondary compact"
            onClick={() =>
              start(async () => {
                await deleteRecord('logs', last.id);
                setLast(null);
                router.refresh();
              })
            }>
            <Icon name="undo" size={20} /> Rückgängig
          </button>
        </div>
      ) : null}
      {error ? <div className="alert err">{error}</div> : null}
    </div>
  );
}

/** Ertrag: Bonitur 0–5 (ein Klick) und optional kg, auch für Vorjahre. */
export function YieldEntry({ treeId, grafts }: { treeId: string; grafts: { id: string; name: string }[] }) {
  const router = useRouter();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [custom, setCustom] = useState(false);
  const [customYear, setCustomYear] = useState('');
  const [kg, setKg] = useState('');
  const [unit, setUnit] = useState<HarvestUnit>('kg');
  const [graft, setGraft] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const presets = [thisYear, thisYear - 1, thisYear - 2, thisYear - 3];

  function save(bonitur: number | null) {
    if (custom) {
      const y = Number(customYear);
      if (!Number.isInteger(y) || y < 1900 || y > thisYear) return setMsg(`Bitte ein Jahr zwischen 1900 und ${thisYear} eintragen.`);
    }
    const amount = kg ? Number(kg.replace(',', '.')) : null;
    if (amount != null && (!Number.isFinite(amount) || amount < 0)) return setMsg('Ungültige Mengenangabe');
    if (bonitur == null && amount == null) return setMsg('Bitte Bonitur wählen oder eine Erntemenge eintragen.');
    const y = custom ? Number(customYear) : year;
    start(async () => {
      const date = y === thisYear ? todayIso() : backdatedYieldDate(y);
      const r = await addLog(treeId, { type: 'ertrag', date, bonitur, kg: harvestToKg(amount, unit), amount, unit: amount != null ? unit : null, graft_id: graft });
      setMsg(r.ok ? `Ertrag ${y} gespeichert.` : (r.error ?? 'Fehler'));
      if (r.ok) {
        setKg('');
        router.refresh();
      }
    });
  }

  return (
    <div className="card stack">
      <div className="row-between">
        <h3 style={{ margin: 0 }}>Ernte / Behang</h3>
        <div className="chips">
          {presets.map((y) => (
            <button
              key={y}
              type="button"
              className="chip"
              aria-pressed={!custom && year === y}
              onClick={() => {
                setCustom(false);
                setYear(y);
              }}>
              {y}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={custom} onClick={() => setCustom(true)}>
            Anderes Jahr …
          </button>
        </div>
      </div>
      {custom ? (
        <div className="row">
          <label className="label" htmlFor="yield-year">
            Jahr
          </label>
          <input
            id="yield-year"
            className="input"
            style={{ maxWidth: 140 }}
            type="number"
            inputMode="numeric"
            min={1900}
            max={thisYear}
            placeholder={String(thisYear - 4)}
            value={customYear}
            onChange={(e) => setCustomYear(e.target.value)}
            autoFocus
          />
          <span className="hint">Bonitur oder kg danach wie gewohnt eintragen.</span>
        </div>
      ) : null}
      <div className="bonitur">
        {BONITUR.map((b) => (
          <button key={b.value} type="button" disabled={pending} onClick={() => save(b.value)} aria-label={`Bonitur ${b.value}: ${b.label}`}>
            <b>{b.value}</b>
            <span>{b.label}</span>
          </button>
        ))}
      </div>
      <div className="row">
        <input className="input" style={{ maxWidth: 180 }} inputMode="decimal" placeholder="Menge (optional)" value={kg} onChange={(e) => setKg(e.target.value)} aria-label="Erntemenge" />
        <select className="input" style={{ maxWidth: 170 }} value={unit} onChange={(e) => setUnit(e.target.value as HarvestUnit)} aria-label="Einheit">
          {HARVEST_UNITS.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
        {grafts.length > 1 ? (
          <select className="input" style={{ maxWidth: 260 }} value={graft ?? ''} onChange={(e) => setGraft(e.target.value || null)} aria-label="Sorte">
            <option value="">ganzer Baum</option>
            {grafts.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        ) : null}
        <button type="button" className="btn secondary" disabled={pending || !kg} onClick={() => save(null)}>
          Nur Menge speichern
        </button>
      </div>
      {kg && unit !== 'kg' ? <span className="hint">{harvestUnitDef(unit).hint} – für die Auswertung ≈ {formatHarvest({ kg: harvestToKg(Number(kg.replace(',', '.')) || 0, unit) })}</span> : null}
      <p className="hint" style={{ margin: 0 }}>
        Ein Klick auf die Bonitur speichert (mit eingetragener Menge). Mengen in Kisten, Säcken, Zentnern oder Litern Saft werden für die Auswertung in kg umgerechnet. Vorjahre über die Jahresauswahl nachtragen – ältere über „Anderes Jahr“.
      </p>
      {msg ? <div className="alert info">{msg}</div> : null}
    </div>
  );
}

type L = { id: string; type: LogType; label: string; icon: string; date: string; bonitur: number | null; kg: number | null; amount: number | null; unit: string | null; duration_min: number | null; notes: string | null; author: string | null; user_name: string | null; graft_id: string | null };

/** Verlauf: Klick auf einen Eintrag öffnet die Bearbeitung. */
export function LogHistory({ logs, grafts, editable }: { logs: L[]; grafts: { id: string; name: string }[]; editable: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!logs.length) return <p className="muted">Noch keine Einträge.</p>;
  return (
    <ul className="list">
      {logs.map((l) =>
        open === l.id ? (
          <li key={l.id}>
            <LogEditor log={l} grafts={grafts} onClose={() => setOpen(null)} />
          </li>
        ) : (
          <li key={l.id}>
            <button type="button" className="list-item" style={{ width: '100%', textAlign: 'left', font: 'inherit', cursor: editable ? 'pointer' : 'default' }} onClick={() => editable && setOpen(l.id)}>
              <Icon name={l.icon} color="var(--primary)" />
              <span style={{ flex: 1 }}>
                <span className="bold" style={{ display: 'block' }}>
                  {l.label}
                  {l.bonitur != null ? ` · Bonitur ${l.bonitur}` : ''}
                  {l.kg != null || l.amount != null ? ` · ${formatHarvest(l)}` : ''}
                  {l.duration_min ? ` · ${Math.round(l.duration_min)} min` : ''}
                </span>
                <span className="muted small">
                  {formatDate(l.date)}
                  {l.user_name ? ` · ${l.user_name}` : ''}
                  {l.author && l.author !== l.user_name ? ` · ${l.author}` : ''}
                  {l.notes ? ` · ${l.notes}` : ''}
                </span>
              </span>
              {editable ? <Icon name="pencil" size={20} color="var(--muted)" /> : null}
            </button>
          </li>
        ),
      )}
    </ul>
  );
}

function LogEditor({ log, grafts, onClose }: { log: L; grafts: { id: string; name: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [l, setL] = useState(log);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
  return (
    <div className="card stack">
      {error ? <div className="alert err">{error}</div> : null}
      <Field label="Maßnahme">
        <select className="input" value={l.type} onChange={(e) => setL({ ...l, type: e.target.value as LogType })}>
          {LOG_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid-3">
        <Field label="Datum">
          <input type="date" className="input" value={l.date.slice(0, 10)} onChange={(e) => setL({ ...l, date: e.target.value })} />
        </Field>
        {l.type === 'ertrag' ? (
          <>
            <Field label="Bonitur (0–5)">
              <input className="input" inputMode="numeric" value={l.bonitur ?? ''} onChange={(e) => setL({ ...l, bonitur: num(e.target.value) })} />
            </Field>
            <Field label="Menge">
              <input
                className="input"
                inputMode="decimal"
                value={(l.unit ? l.amount : l.kg) ?? ''}
                onChange={(e) => {
                  const v = num(e.target.value);
                  setL(l.unit ? { ...l, amount: v, kg: harvestToKg(v, l.unit) } : { ...l, kg: v, amount: null });
                }}
              />
            </Field>
            <Field label="Einheit">
              <select
                className="input"
                value={l.unit ?? 'kg'}
                onChange={(e) => {
                  const u = e.target.value;
                  const amount = l.unit ? l.amount : l.kg;
                  setL(u === 'kg' ? { ...l, unit: null, amount: null, kg: amount } : { ...l, unit: u, amount, kg: harvestToKg(amount, u) });
                }}>
                {HARVEST_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <Field label="Dauer (Minuten)">
            <input className="input" inputMode="numeric" value={l.duration_min ?? ''} onChange={(e) => setL({ ...l, duration_min: num(e.target.value) })} />
          </Field>
        )}
      </div>
      {grafts.length ? (
        <Field label="Sorte (optional)">
          <select className="input" value={l.graft_id ?? ''} onChange={(e) => setL({ ...l, graft_id: e.target.value || null })}>
            <option value="">ganzer Baum</option>
            {grafts.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="Beteiligte (Freitext)">
        <input className="input" value={l.author ?? ''} onChange={(e) => setL({ ...l, author: e.target.value })} />
      </Field>
      <Field label="Notizen">
        <DictationTextarea value={l.notes ?? ''} onChange={(v) => setL({ ...l, notes: v })} rows={2} />
      </Field>
      <div className="row-between">
        <button
          type="button"
          className="btn danger"
          disabled={pending}
          onClick={() => {
            if (!window.confirm('Eintrag löschen?')) return;
            start(async () => {
              const r = await deleteRecord('logs', l.id);
              if (!r.ok) return setError(r.error ?? 'Fehler');
              onClose();
              router.refresh();
            });
          }}>
          <Icon name="delete-outline" /> Löschen
        </button>
        <div className="row">
          <button type="button" className="btn ghost" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const isYield = l.type === 'ertrag';
                // Typwechsel: Bonitur/kg gibt es nur bei „Ertrag“, eine Dauer nur bei anderen Maßnahmen
                const fields = {
                  type: l.type,
                  date: l.date,
                  bonitur: isYield ? l.bonitur : null,
                  kg: isYield ? l.kg : null,
                  amount: isYield && l.unit ? l.amount : null,
                  unit: isYield && l.unit ? l.unit : null,
                  duration_min: isYield ? null : l.duration_min,
                  notes: l.notes?.trim() || null,
                  author: l.author?.trim() || null,
                  graft_id: l.graft_id,
                };
                const diff = changedFields(log, fields);
                const r = Object.keys(diff).length ? await updateRecord('logs', l.id, diff) : { ok: true as const, error: undefined };
                if (!r.ok) return setError(r.error ?? 'Fehler');
                onClose();
                router.refresh();
              })
            }>
            <Icon name="content-save" /> Speichern
          </button>
        </div>
      </div>
    </div>
  );
}
