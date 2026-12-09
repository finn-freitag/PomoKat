import { notFound } from 'next/navigation';

import { isUuid, resolveVisibility } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getOwner } from '@/lib/data/public';
import { getTree, listMeadows } from '@/lib/data/queries';
import { TreeEditForm } from './TreeEditForm';

export const metadata = { title: 'Baum bearbeiten' };

export default async function Page(props: PageProps<'/app/trees/[id]/edit'>) {
  const user = await requireUser();
  const { id } = await props.params;
  const sp = await props.searchParams;
  if (!isUuid(id)) notFound();
  const t = await getTree(user.id, id);
  if (!t || !canEdit(t.role)) notFound();
  const meadows = (await listMeadows(user.id)).filter((m) => m.owner_id === t.owner_id && canEdit(m.role));
  const owner = await getOwner(t.owner_id);
  const meadow = meadows.find((m) => m.id === t.meadow_id);
  const parentVis = resolveVisibility(owner?.default_visibility ?? null, meadow?.visibility ?? null);
  return (
    <div className="narrow page" style={{ maxWidth: 760 }}>
      <h1>{sp.isNew ? 'Neuer Baum' : 'Profil bearbeiten'}</h1>
      <TreeEditForm
        isOwner={t.role === 'owner'}
        parentVisibility={parentVis}
        meadowSelfPick={meadow?.self_pick ?? 0}
        meadows={meadows.map((m) => ({ value: m.id, label: m.name }))}
        tree={{
          id: t.id,
          label: t.label,
          meadow_id: t.meadow_id,
          planting_year: t.planting_year,
          stem_form: t.stem_form,
          rootstock: t.rootstock,
          sponsorship: t.sponsorship,
          notes: t.notes,
          self_pick: t.self_pick,
          visibility: t.visibility,
        }}
      />
    </div>
  );
}
