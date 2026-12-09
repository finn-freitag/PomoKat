import { notFound } from 'next/navigation';

import { isUuid, resolveVisibility } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getMeadow, getUserSettings } from '@/lib/data/queries';
import { MeadowEditForm } from './MeadowEditForm';

export const metadata = { title: 'Fläche bearbeiten' };

export default async function Page(props: PageProps<'/app/meadows/[id]/edit'>) {
  const user = await requireUser();
  const { id } = await props.params;
  const sp = await props.searchParams;
  if (!isUuid(id)) notFound();
  const m = await getMeadow(user.id, id);
  if (!m || !canEdit(m.role)) notFound();
  // Geerbte Sichtbarkeit kommt vom Konto des Eigentümers
  const ownerSettings = m.role === 'owner' ? await getUserSettings(user.id) : null;
  return (
    <div className="narrow page" style={{ maxWidth: 760 }}>
      <h1>{sp.isNew ? 'Neue Fläche' : 'Fläche bearbeiten'}</h1>
      <MeadowEditForm
        isNew={!!sp.isNew}
        isOwner={m.role === 'owner'}
        accountVisibility={resolveVisibility(ownerSettings?.default_visibility ?? null)}
        meadow={{ id: m.id, name: m.name, color: m.color, owner_info: m.owner_info, notes: m.notes, self_pick: m.self_pick, visibility: m.visibility, public_info: m.public_info, short_id: m.short_id, parcel: m.parcel, funding_program: m.funding_program, contract_number: m.contract_number, managed_since: m.managed_since }}
      />
    </div>
  );
}
