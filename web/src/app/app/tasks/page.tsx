import Link from 'next/link';

import { taskCounts } from '@pomokat/shared';
import { TaskPanel } from '@/components/TaskPanel';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { listTasks } from '@/lib/data/queries';

export const metadata = { title: 'Pflegeplanung' };

/** Übersicht aller geplanten Maßnahmen: überfällig, anstehend (14 Tage), geplant – optional mit erledigten. */
export default async function TasksPage(props: PageProps<'/app/tasks'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const showDone = sp.done === '1';
  const tasks = await listTasks(user.id, { includeDone: showDone });
  const c = taskCounts(tasks);
  return (
    <div className="container page stack-lg">
      <div>
        <h1>Pflegeplanung</h1>
        <p className="muted">
          Geplante Maßnahmen für einzelne Bäume oder ganze Flächen. Planen lässt sich auf der Seite eines Baums bzw. einer Fläche; „Erledigt“ macht daraus einen normalen Eintrag im Verlauf.
        </p>
      </div>
      <div className="grid-3">
        <div className="card">
          <div className="stat-num" style={{ color: c.overdue ? 'var(--accent)' : undefined }}>{c.overdue}</div>
          <div className="muted">überfällig</div>
        </div>
        <div className="card">
          <div className="stat-num">{c.due}</div>
          <div className="muted">anstehend (14 Tage)</div>
        </div>
        <div className="card">
          <div className="stat-num">{c.planned}</div>
          <div className="muted">später geplant</div>
        </div>
      </div>
      <div className="chips">
        <Link className={`chip ${showDone ? '' : 'on'}`} href="/app/tasks">
          Offen
        </Link>
        <Link className={`chip ${showDone ? 'on' : ''}`} href="/app/tasks?done=1">
          Mit erledigten
        </Link>
      </div>
      <TaskPanel tasks={tasks.map((k) => ({ ...k, editable: canEdit(k.role) }))} canAdd={false} showTarget title={showDone ? 'Alle Maßnahmen' : 'Offene Maßnahmen'} emptyText="Keine geplanten Maßnahmen. Plane sie auf der Seite eines Baums oder einer Fläche." />
    </div>
  );
}
