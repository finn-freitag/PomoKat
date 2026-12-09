'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { formatDate, LOG_TYPES, logTypeDef, sortTasks, TASK_STATE_LABELS, taskState, todayIso, type LogType } from '@pomokat/shared';
import { Field } from './edit';
import { Icon } from './Icon';
import { completeTask, deleteRecord, saveTask } from '@/app/app/actions';

export type TaskRow = {
  id: string;
  tree_id: string | null;
  meadow_id: string | null;
  type: LogType;
  due: string;
  notes: string | null;
  done_at: string | null;
  tree_label?: string | null;
  tree_short_id?: string | null;
  meadow_name?: string | null;
  editable: boolean;
};

/**
 * Geplante Maßnahmen (Pflegeplanung): Liste mit Status „überfällig /
 * anstehend / geplant“, Anlegen und Erledigen. Erledigen legt normale
 * Einträge an (bei Flächen-Aufgaben einen je lebendem Baum).
 */
export function TaskPanel({ tasks, treeId, meadowId, canAdd, showTarget, title = 'Geplante Maßnahmen', emptyText = 'Keine geplanten Maßnahmen.' }: { tasks: TaskRow[]; treeId?: string; meadowId?: string; canAdd: boolean; showTarget?: boolean; title?: string; emptyText?: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ type: LogType; due: string; notes: string }>({ type: 'erhaltungsschnitt', due: todayIso(), notes: '' });
  const [done, setDone] = useState<{ id: string; date: string; hours: string; notes: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const today = todayIso();
  const list = sortTasks(tasks, today);

  function add() {
    start(async () => {
      const r = await saveTask(null, { tree_id: treeId ?? null, meadow_id: meadowId ?? null, type: draft.type, due: draft.due, notes: draft.notes });
      if (!r.ok) return setError(r.error ?? 'Speichern fehlgeschlagen');
      setAdding(false);
      setDraft({ ...draft, notes: '' });
      setError(null);
      router.refresh();
    });
  }

  function finish() {
    if (!done) return;
    const hours = done.hours.trim() ? Number(done.hours.replace(',', '.')) : null;
    if (hours != null && (!Number.isFinite(hours) || hours < 0)) return setError('Ungültige Stundenangabe');
    start(async () => {
      const r = await completeTask(done.id, { date: done.date, hours, notes: done.notes });
      if (!r.ok) return setError(r.error ?? 'Fehler');
      setDone(null);
      setError(null);
      router.refresh();
    });
  }

  return (
    <section className="card stack">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>{title}</h2>
        {canAdd && !adding ? (
          <button type="button" className="btn secondary compact" onClick={() => setAdding(true)}>
            <Icon name="plus" size={20} /> Planen
          </button>
        ) : null}
      </div>
      {error ? <div className="alert err">{error}</div> : null}
      {adding ? (
        <div className="card soft stack">
          <div className="grid-2">
            <Field label="Maßnahme">
              <select className="input" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as LogType })}>
                {LOG_TYPES.filter((t) => t.value !== 'abgang').map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Fällig am">
              <input type="date" className="input" value={draft.due} onChange={(e) => setDraft({ ...draft, due: e.target.value || today })} />
            </Field>
          </div>
          <Field label="Notiz (optional)" hint={meadowId ? 'Gilt für alle lebenden Bäume der Fläche – beim Erledigen entsteht je Baum ein Eintrag.' : undefined}>
            <input className="input" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder="z. B. Leitäste einkürzen, Bindung lösen" />
          </Field>
          <div className="row-between">
            <button type="button" className="btn ghost" onClick={() => setAdding(false)}>
              Abbrechen
            </button>
            <button type="button" className="btn" onClick={add} disabled={pending}>
              <Icon name="content-save" /> Speichern
            </button>
          </div>
        </div>
      ) : null}
      {list.length ? (
        <ul className="list">
          {list.map((t) => {
            const st = taskState(t, today);
            const def = logTypeDef(t.type);
            return (
              <li key={t.id}>
                <div className="list-item" style={{ alignItems: 'flex-start' }}>
                  <Icon name={def.icon} color="var(--primary)" />
                  <span style={{ flex: 1 }}>
                    <span className="bold" style={{ display: 'block' }}>
                      {def.label} <span className={`badge task-${st}`}>{TASK_STATE_LABELS[st]}</span>
                    </span>
                    <span className="muted small">
                      {st === 'done' ? `erledigt am ${formatDate(t.done_at)}` : `fällig ${formatDate(t.due)}`}
                      {showTarget ? (
                        <>
                          {' · '}
                          {t.tree_id ? (
                            <Link href={`/app/trees/${t.tree_id}`}>Baum {t.tree_label ?? t.tree_short_id}</Link>
                          ) : t.meadow_id ? (
                            <Link href={`/app/meadows/${t.meadow_id}`}>ganze Fläche</Link>
                          ) : null}
                          {t.meadow_name ? ` · ${t.meadow_name}` : ''}
                        </>
                      ) : t.meadow_id && !meadowId ? (
                        ' · ganze Fläche'
                      ) : t.tree_id && meadowId ? (
                        <>
                          {' · '}
                          <Link href={`/app/trees/${t.tree_id}`}>Baum {t.tree_label ?? t.tree_short_id}</Link>
                        </>
                      ) : null}
                      {t.notes ? ` · ${t.notes}` : ''}
                    </span>
                    {done?.id === t.id ? (
                      <span className="stack" style={{ marginTop: 8 }}>
                        <span className="grid-2">
                          <Field label="Erledigt am">
                            <input type="date" className="input" value={done.date} onChange={(e) => setDone({ ...done, date: e.target.value || today })} />
                          </Field>
                          <Field label="Stunden (optional)" hint={t.meadow_id ? 'werden auf die Bäume verteilt' : undefined}>
                            <input className="input" inputMode="decimal" value={done.hours} onChange={(e) => setDone({ ...done, hours: e.target.value })} />
                          </Field>
                        </span>
                        <Field label="Notiz">
                          <input className="input" value={done.notes} onChange={(e) => setDone({ ...done, notes: e.target.value })} />
                        </Field>
                        <span className="row">
                          <button type="button" className="btn ghost compact" onClick={() => setDone(null)}>
                            Abbrechen
                          </button>
                          <button type="button" className="btn compact" onClick={finish} disabled={pending}>
                            <Icon name="check" size={20} /> Als Eintrag speichern
                          </button>
                        </span>
                      </span>
                    ) : null}
                  </span>
                  {t.editable && st !== 'done' && done?.id !== t.id ? (
                    <span className="row" style={{ gap: 4 }}>
                      <button type="button" className="btn secondary compact" onClick={() => setDone({ id: t.id, date: today, hours: '', notes: t.notes ?? '' })}>
                        <Icon name="check" size={20} /> Erledigt
                      </button>
                      <button
                        type="button"
                        className="btn ghost compact"
                        aria-label="Geplante Maßnahme löschen"
                        disabled={pending}
                        onClick={() => {
                          if (!window.confirm('Geplante Maßnahme löschen?')) return;
                          start(async () => {
                            await deleteRecord('tasks', t.id);
                            router.refresh();
                          });
                        }}>
                        <Icon name="delete-outline" size={20} />
                      </button>
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          {emptyText}
        </p>
      )}
    </section>
  );
}
