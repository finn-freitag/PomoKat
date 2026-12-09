import { notFound } from 'next/navigation';

import { isGoneStatus, isUuid } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getMeadow, listTrees } from '@/lib/data/queries';
import { BatchForm } from './BatchForm';

export const metadata = { title: 'Sammel-Einsatz' };

export default async function Page(props: PageProps<'/app/meadows/[id]/batch'>) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const m = await getMeadow(user.id, id);
  if (!m || !canEdit(m.role)) notFound();
  // Abgegangene Bäume nicht für Sammel-Einsätze anbieten
  const trees = (await listTrees(user.id, { meadowId: id })).filter((t) => !isGoneStatus(t.tree_status));
  return (
    <div className="container page" style={{ maxWidth: 860 }}>
      <h1>Sammel-Einsatz · {m.name}</h1>
      <p className="muted">Eine Maßnahme für mehrere Bäume auf einmal erfassen – ideal für Vereinseinsätze. Die Stunden werden gleichmäßig auf die Bäume verteilt.</p>
      <BatchForm meadowId={id} userName={user.display_name} trees={trees.map((t) => ({ id: t.id, label: t.label, varieties: t.varieties, worst_status: t.worst_status }))} />
    </div>
  );
}
