import Link from 'next/link';
import { notFound } from 'next/navigation';

import { isUuid } from '@pomokat/shared';
import { PhotoUpload } from '@/components/PhotoUpload';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getTree, listPhotos } from '@/lib/data/queries';
import { reportChannel } from '@/lib/reports';
import { PhotoTimeline } from './PhotoTimeline';

export const metadata = { title: 'Fotos' };

export default async function Page(props: PageProps<'/app/trees/[id]/photos'>) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const t = await getTree(user.id, id);
  if (!t) notFound();
  const photos = await listPhotos(id);
  const editable = canEdit(t.role);
  return (
    <div className="container page stack-lg">
      <div>
        <div className="crumbs">
          <Link href={`/app/trees/${id}`}>Baum {t.label ?? t.short_id}</Link> ›
        </div>
        <div className="page-head">
          <h1>Foto-Zeitstrahl</h1>
          {editable ? <PhotoUpload treeId={id} kind="allgemein" /> : null}
        </div>
      </div>
      <PhotoTimeline photos={photos} editable={editable} isOwner={t.role === 'owner'} treeId={id} coverId={t.cover_photo_id} report={{ channel: reportChannel(true), userId: user.id, owner: { id: t.owner_id, name: `${t.owner_name} (@${t.owner_username})` } }} />
    </div>
  );
}
