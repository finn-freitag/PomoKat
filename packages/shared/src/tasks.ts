import { toIsoDate } from './date';

/**
 * Pflegeplanung: geplante Maßnahmen mit Fälligkeitsdatum. „Anstehend“ =
 * fällig in den nächsten DUE_SOON_DAYS Tagen, „überfällig“ = Datum verstrichen.
 */

export const DUE_SOON_DAYS = 14;

export type TaskState = 'done' | 'overdue' | 'due' | 'planned';

export const TASK_STATE_LABELS: Record<TaskState, string> = {
  done: 'Erledigt',
  overdue: 'Überfällig',
  due: 'Anstehend',
  planned: 'Geplant',
};

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return toIsoDate(new Date(y, m - 1, d + days));
}

export function taskState(t: { due: string; done_at: string | null }, today: string = toIsoDate(new Date())): TaskState {
  if (t.done_at) return 'done';
  const due = t.due.slice(0, 10);
  if (due < today) return 'overdue';
  if (due <= addDays(today, DUE_SOON_DAYS)) return 'due';
  return 'planned';
}

/** Offene zuerst (überfällig, anstehend, geplant – jeweils nach Datum), erledigte zuletzt (neueste zuerst). */
export function sortTasks<T extends { due: string; done_at: string | null }>(list: readonly T[], today?: string): T[] {
  const order: Record<TaskState, number> = { overdue: 0, due: 1, planned: 2, done: 3 };
  return [...list].sort((a, b) => {
    const sa = taskState(a, today), sb = taskState(b, today);
    if (sa !== sb) return order[sa] - order[sb];
    if (sa === 'done') return (b.done_at ?? '').localeCompare(a.done_at ?? '');
    return a.due.localeCompare(b.due);
  });
}

/** Zähler für Übersichten. */
export function taskCounts(list: readonly { due: string; done_at: string | null }[], today?: string) {
  const c = { overdue: 0, due: 0, planned: 0, done: 0 };
  for (const t of list) c[taskState(t, today)]++;
  return c;
}
