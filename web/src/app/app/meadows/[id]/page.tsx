import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatArea, formatDate, isGoneStatus, isUuid, notCutSince, POLLINATOR_RADIUS_M, pollinationWarnings, speciesCounts, speciesDef, yieldByYear } from '@pomokat/shared';
import { KV, PickBadge, SharedBadge, TreeRow, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { Map } from '@/components/map/Map';
import { ReportContentLink } from '@/components/ReportContentLink';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { ensureMeadowShortId } from '@/lib/data/mutate';
import { getMeadow, getUserSettings, listTasks, listTrees, pollinationTrees, yieldsBy } from '@/lib/data/queries';
import { TaskPanel } from '@/components/TaskPanel';

export default async function MeadowPage(props: PageProps<'/app/meadows/[id]'>) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const m = await getMeadow(user.id, id);
  if (!m) notFound();
  const [allTrees, settings, yields, tasks, polTrees] = await Promise.all([
    listTrees(user.id, { meadowId: id }),
    getUserSettings(user.id),
    yieldsBy(user.id, 'meadow', { meadowId: id }),
    listTasks(user.id, { meadowId: id }),
    pollinationTrees(user.id),
  ]);
  // Abgegangene Bäume zählen nicht mit und stehen getrennt am Ende der Liste
  const trees = allTrees.filter((t) => !isGoneStatus(t.tree_status));
  const gone = allTrees.filter((t) => isGoneStatus(t.tree_status));
  const bySpecies = speciesCounts(trees);
  const editable = canEdit(m.role);
  const shortId = m.short_id ?? (await ensureMeadowShortId(m.id));
  const undetermined = trees.filter((t) => t.worst_status === 'unbestimmt' || t.worst_status === 'verdacht').length;
  const notCut = trees.filter((t) => notCutSince(t.last_cut, 3)).length;
  const lastLog = trees.map((t) => t.last_log).filter(Boolean).sort().at(-1) ?? null;
  // Befruchter-Hinweise für Bäume dieser Fläche (Befruchter dürfen auch außerhalb stehen)
  const onMeadow = new Set(trees.map((t) => t.id));
  const pollination = pollinationWarnings(polTrees).filter((w) => onMeadow.has(w.tree_id));
  const treeById = new globalThis.Map(trees.map((t) => [t.id, t]));
  return (
    <div className="container page stack-lg">
      <div>
        <div className="crumbs">
          <Link href="/app/meadows">Flächen</Link> ›
        </div>
        <div className="page-head">
          <h1>{m.name}</h1>
          <div className="row">
            {m.self_pick ? <PickBadge /> : null}
            {m.role !== 'owner' ? <SharedBadge owner={m.owner_name} role={m.role} /> : null}
            {shortId ? (
              <Link href={`/w/${shortId}`} className="badge share" title="Öffentliche Flächenseite (QR)">
                <Icon name="earth" size={16} /> Öffentliche Seite
              </Link>
            ) : null}
            {m.role !== 'owner' ? (
              <ReportContentLink
                path={`/app/meadows/${id}`}
                mailLabel={`Fläche ${m.name} von @${m.owner_username}`}
                options={[
                  { type: 'meadow', id, label: `Fläche ${m.name}` },
                  { type: 'user', id: m.owner_id, label: `${m.owner_name} (@${m.owner_username})` },
                ]}
              />
            ) : null}
          </div>
        </div>
        {editable ? (
          <div className="row">
            <Link className="btn" href={`/app/meadows/${id}/batch`}>
              <Icon name="account-group" /> Sammel-Einsatz
            </Link>
            <Link className="btn secondary" href={`/app/meadows/${id}/edit`}>
              <Icon name="pencil" /> Bearbeiten
            </Link>
            <Link className="btn secondary" href={`/app?editMeadow=${id}`}>
              <Icon name="vector-polygon" /> Umriss ändern
            </Link>
            {m.role === 'owner' ? (
              <Link className="btn secondary" href={`/app/shares?scope=meadow&id=${id}`}>
                <Icon name="share-variant" /> Freigeben
              </Link>
            ) : null}
            <Link className="btn ghost" href={`/app/work?meadow=${id}`}>
              <Icon name="clock-outline" /> Stunden
            </Link>
            <Link className="btn ghost" href={`/app/plaques?meadow=${id}`}>
              <Icon name="qrcode" /> Plaketten
            </Link>
            <Link className="btn ghost" href={`/app/meadows/${id}/report`}>
              <Icon name="file-document-outline" /> Maßnahmennachweis
            </Link>
          </div>
        ) : (
          <div className="row">
            <Link className="btn ghost" href={`/app/meadows/${id}/report`}>
              <Icon name="file-document-outline" /> Maßnahmennachweis
            </Link>
          </div>
        )}
      </div>
      <div className="grid-2">
        <Map
          tileSource={settings.tile_source}
          customTileUrl={settings.custom_tile_url}
          meadows={[{ id: m.id, name: m.name, color: m.color, polygon: m.polygon }]}
          trees={trees.filter((t) => t.lat != null).map((t) => ({ id: t.id, lat: t.lat!, lng: t.lng!, label: t.label, status: t.worst_status, pick: t.pick_allowed }))}
          fitKey={id}
        />
        <div className="card">
          <dl style={{ margin: 0 }}>
            <KV k="Größe" v={m.polygon.length >= 3 ? formatArea(m.area) : '–'} />
            <KV k="Bäume" v={`${trees.length}${gone.length ? ` (+ ${gone.length} abgegangen)` : ''}`} />
            {bySpecies.length > 1 ? <KV k="Obstarten" v={bySpecies.map((c) => `${speciesDef(c.species).label} ${c.count}`).join(', ')} /> : null}
            <KV k="Bestimmung offen" v={undetermined} />
            <KV k="> 3 Jahre ohne Schnitt" v={notCut} />
            <KV k="Letzter Eintrag" v={formatDate(lastLog)} />
            {m.owner_info && editable ? <KV k="Eigentümer/Adresse (privat)" v={m.owner_info} /> : null}
            {m.parcel ? <KV k="Gemarkung / Flurstück" v={m.parcel} /> : null}
            {m.funding_program && editable ? <KV k="Förderprogramm" v={`${m.funding_program}${m.contract_number ? ` · Nr. ${m.contract_number}` : ''}`} /> : null}
            {m.managed_since ? <KV k="Bewirtschaftung seit" v={m.managed_since.length >= 10 ? formatDate(m.managed_since) : m.managed_since} /> : null}
          </dl>
          {m.notes ? <p style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>{m.notes}</p> : null}
          {m.public_info ? (
            <p className="small" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>
              <b>Öffentlicher Text:</b> {m.public_info}
            </p>
          ) : null}
        </div>
      </div>
      {pollination.length ? (
        <div className="alert warn" role="note">
          <b>Befruchter-Hinweis:</b> Für {pollination.length === 1 ? 'einen Baum' : `${pollination.length} Bäume`} mit triploider Sorte steht im Umkreis von {POLLINATOR_RADIUS_M} m keine diploide Sorte ähnlicher Blütezeit:{' '}
          {pollination.map((w, i) => (
            <span key={w.tree_id}>
              {i ? ', ' : ''}
              <Link href={`/app/trees/${w.tree_id}`}>
                {treeById.get(w.tree_id)?.label ?? treeById.get(w.tree_id)?.short_id} ({w.varieties.join(', ')})
              </Link>
            </span>
          ))}
          . Bei der Nachpflanzung einen passenden Befruchter einplanen.
        </div>
      ) : null}
      <TaskPanel
        tasks={tasks.map((k) => ({ ...k, editable: canEdit(k.role) }))}
        meadowId={id}
        canAdd={editable}
        title="Geplante Maßnahmen (Fläche und Bäume)"
        emptyText="Keine geplanten Maßnahmen. Für einzelne Bäume lassen sich Maßnahmen auf der Baumseite planen."
      />
      <section className="card">
        <h2>Ertragsverlauf der Fläche</h2>
        <YieldChart data={yieldByYear(yields.map((y) => ({ type: 'ertrag', date: `${y.year}-01-01`, bonitur: y.bonitur, kg: y.kg })))} currentYear={new Date().getFullYear()} />
      </section>
      <section className="stack">
        <h2>Bäume</h2>
        {trees.length ? (
          <ul className="list">
            {trees.map((t) => (
              <li key={t.id}>
                <TreeRow t={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Noch keine Bäume auf dieser Fläche. Setze Bäume auf der Karte – sie werden automatisch zugeordnet.</p>
        )}
        {gone.length ? (
          <details>
            <summary>Abgegangene Bäume ({gone.length})</summary>
            <ul className="list" style={{ marginTop: 8 }}>
              {gone.map((t) => (
                <li key={t.id}>
                  <TreeRow t={t} />
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    </div>
  );
}
