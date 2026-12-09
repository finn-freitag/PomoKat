import Link from 'next/link';
import { notFound } from 'next/navigation';

import { isUuid, photoKindLabel } from '@pomokat/shared';
import { PhotoUpload } from '@/components/PhotoUpload';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getTree, listGrafts, listPhotos, listVarieties } from '@/lib/data/queries';
import { GraftForm } from './GraftForm';

export const metadata = { title: 'Sorte am Baum' };

export default async function Page(props: PageProps<'/app/trees/[id]/variety/[gid]'>) {
  const user = await requireUser();
  const { id, gid } = await props.params;
  if (!isUuid(id) || (gid !== 'new' && !isUuid(gid))) notFound();
  const t = await getTree(user.id, id);
  if (!t) notFound();
  const editable = canEdit(t.role);
  const graft = gid === 'new' ? null : ((await listGrafts(id)).find((g) => g.id === gid) ?? null);
  if (gid !== 'new' && !graft) notFound();
  if (!editable && !graft) notFound();
  const [varieties, photos] = await Promise.all([listVarieties(user.id), graft ? listPhotos(id, graft.id) : Promise.resolve([])]);
  return (
    <div className="narrow page stack-lg" style={{ maxWidth: 760 }}>
      <div>
        <div className="crumbs">
          <Link href={`/app/trees/${id}`}>Baum {t.label ?? t.short_id}</Link> ›
        </div>
        <h1>{graft ? (graft.variety_name ?? graft.working_name ?? 'Unbestimmte Sorte') : 'Sorte hinzufügen'}</h1>
      </div>
      <GraftForm
        treeId={id}
        editable={editable}
        userName={user.display_name}
        varieties={varieties.map((v) => ({ id: v.id, name: v.name, synonyms: v.synonyms, ripening_month: v.ripening_month, is_custom: v.is_custom }))}
        graft={
          graft
            ? {
                id: graft.id,
                variety_id: graft.variety_id,
                working_name: graft.working_name,
                graft_year: graft.graft_year,
                crown_section: graft.crown_section,
                status: graft.status,
                determined_at: graft.determined_at,
                determined_by: graft.determined_by,
                determination_notes: graft.determination_notes,
                is_main: graft.is_main,
              }
            : null
        }
      />
      {graft ? (
        <section className="card stack">
          <h2 style={{ margin: 0 }}>Bestimmungsfotos</h2>
          {editable ? (
            <div className="row">
              {(['frucht', 'kelch', 'stiel'] as const).map((k) => (
                <PhotoUpload key={k} treeId={id} graftId={graft.id} kind={k} label={photoKindLabel(k)} compact />
              ))}
            </div>
          ) : null}
          {photos.length ? (
            <div className="photos">
              {photos.map((p) => (
                <a key={p.id} className="photo" href={`/api/v1/photos/${p.id}/file`} target="_blank" rel="noopener">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.has_file ? <img src={`/api/v1/photos/${p.id}/file`} alt={photoKindLabel(p.kind)} loading="lazy" /> : null}
                  <span className="cap">{photoKindLabel(p.kind)}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="muted">Fotos von Frucht, Kelch und Stiel helfen bei der Bestimmung.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
