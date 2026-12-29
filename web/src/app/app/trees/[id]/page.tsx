import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  careStateLabel,
  crownFormLabel,
  damageEntries,
  DAMAGE_GRADES,
  formatDate,
  formatMeasure,
  formatPlantingYear,
  habitatList,
  isUuid,
  logTypeDef,
  MEASURE_FIELDS,
  MEASURE_LIMITS,
  photoKindLabel,
  pollinationHint,
  pollinationWarnings,
  relativeFromNow,
  speciesLabel,
  statusDef,
  stemFormLabel,
  treeStatusDef,
  vitalityLabel,
  yieldByYear,
} from '@pomokat/shared';
import { KV, PickBadge, SharedBadge, SpeciesBadge, StatusBadge, TreeStatusBadge, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { Map } from '@/components/map/Map';
import { PhotoUpload } from '@/components/PhotoUpload';
import { ReportContentLink } from '@/components/ReportContentLink';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getTree, getUserSettings, listGrafts, listLogs, listPhotos, listTasks, pollinationTrees } from '@/lib/data/queries';
import { TaskPanel } from '@/components/TaskPanel';
import { LogHistory, QuickLog, YieldEntry } from './TreeClient';

export default async function TreePage(props: PageProps<'/app/trees/[id]'>) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const t = await getTree(user.id, id);
  if (!t) notFound();
  const [grafts, logs, photos, settings, tasks, polTrees] = await Promise.all([
    listGrafts(id),
    listLogs(id),
    listPhotos(id),
    getUserSettings(user.id),
    listTasks(user.id, { treeId: id }),
    pollinationTrees(user.id),
  ]);
  const editable = canEdit(t.role);
  const pollination = pollinationWarnings(polTrees).find((w) => w.tree_id === id);
  const yields = yieldByYear(logs);
  const thisYear = new Date().getFullYear();
  return (
    <div className="container page stack-lg">
      <div>
        <div className="crumbs">
          <Link href="/app/trees">Bäume</Link> › {t.meadow_id ? <Link href={`/app/meadows/${t.meadow_id}`}>{t.meadow_name}</Link> : 'ohne Fläche'}
        </div>
        <div className="page-head">
          <div className="row">
            {t.cover_photo_id ? (
              <Link href={`/app/trees/${id}/photos`} title="Profilbild (im Foto-Zeitstrahl änderbar)">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/v1/photos/${t.cover_photo_id}/file`} alt="" className="cover" style={{ width: 72, height: 72, borderRadius: 16 }} />
              </Link>
            ) : null}
            <span className={`tree-num ${t.worst_status ?? ''}`} style={{ minWidth: 56, height: 56, fontSize: 20 }}>
              {t.label ?? '?'}
            </span>
            <div>
              <h1 style={{ margin: 0 }}>{t.varieties || 'Sorte noch nicht erfasst'}</h1>
              <div className="row" style={{ gap: 8, marginTop: 4 }}>
                <SpeciesBadge species={t.species} />
                <StatusBadge status={t.worst_status} />
                <TreeStatusBadge status={t.tree_status} date={t.status_date} />
                {t.pick_allowed ? <PickBadge /> : null}
                {t.role !== 'owner' ? <SharedBadge owner={t.owner_name} role={t.role} /> : null}
                <Link href={`/b/${t.short_id}`} className="badge share mono" title="Öffentliche Infoseite (QR)">
                  <Icon name="qrcode" size={16} /> {t.short_id}
                </Link>
              </div>
            </div>
          </div>
          {editable ? (
            <div className="row">
              <Link className="btn secondary" href={`/app/trees/${id}/edit`}>
                <Icon name="pencil" /> Profil
              </Link>
              {t.role === 'owner' ? (
                <Link className="btn ghost" href={`/app/shares?scope=tree&id=${id}`}>
                  <Icon name="share-variant" /> Freigeben
                </Link>
              ) : null}
            </div>
          ) : null}
          {t.role !== 'owner' ? (
            <ReportContentLink
              path={`/app/trees/${id}`}
              mailLabel={`Baum ${t.label ?? t.short_id} von @${t.owner_username}`}
              options={[
                { type: 'tree', id, label: `Baum ${t.label ?? t.short_id}` },
                { type: 'user', id: t.owner_id, label: `${t.owner_name} (@${t.owner_username})` },
              ]}
            />
          ) : null}
        </div>
      </div>

      {pollination ? (
        <div className="alert warn" role="note">
          <b>Befruchter-Hinweis:</b> {pollinationHint(pollination)}
        </div>
      ) : null}

      {editable ? (
        <section className="stack">
          <h2>Schnellerfassung</h2>
          <QuickLog treeId={id} />
          <YieldEntry treeId={id} grafts={grafts.map((g) => ({ id: g.id, name: g.variety_name ?? g.working_name ?? 'Unbestimmte Sorte' }))} />
        </section>
      ) : null}

      <div className="grid-2">
        <section className="card stack">
          <div className="row-between">
            <h2 style={{ margin: 0 }}>Sorten</h2>
            {editable ? (
              <Link className="btn secondary compact" href={`/app/trees/${id}/variety/new`}>
                <Icon name="plus" size={20} /> Sorte
              </Link>
            ) : null}
          </div>
          {grafts.length ? (
            <ul className="list">
              {grafts.map((g) => (
                <li key={g.id}>
                  <Link className="list-item" href={`/app/trees/${id}/variety/${g.id}`}>
                    <Icon name={statusDef(g.status).icon} color={statusDef(g.status).color} />
                    <span style={{ flex: 1 }}>
                      <span className="bold" style={{ display: 'block' }}>
                        {g.variety_name ?? g.working_name ?? 'Unbestimmte Sorte'}
                        {g.is_main ? ' · Hauptsorte' : ''}
                      </span>
                      <span className="muted small">
                        {statusDef(g.status).label}
                        {g.determined_by ? ` · ${g.determined_by}` : ''}
                        {g.crown_section ? ` · ${g.crown_section}` : ''}
                        {g.graft_year ? ` · veredelt ${g.graft_year}` : ''}
                      </span>
                    </span>
                    <Icon name="chevron-right" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Noch keine Sorte erfasst.</p>
          )}
        </section>
        <section className="card">
          <h2>Ertragsverlauf</h2>
          <YieldChart data={yields} currentYear={thisYear} />
        </section>
      </div>

      <TaskPanel
        tasks={tasks.map((k) => ({ ...k, editable: canEdit(k.role) }))}
        treeId={id}
        canAdd={editable}
        emptyText="Keine geplanten Maßnahmen für diesen Baum."
      />

      <section className="card stack">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>Fotos ({photos.length})</h2>
          <div className="row">
            {editable ? <PhotoUpload treeId={id} kind="allgemein" compact /> : null}
            <Link className="btn ghost compact" href={`/app/trees/${id}/photos`}>
              Zeitstrahl <Icon name="chevron-right" size={20} />
            </Link>
          </div>
        </div>
        {photos.length ? (
          <div className="photos">
            {photos.slice(0, 8).map((p) => (
              <Link key={p.id} href={`/app/trees/${id}/photos`} className="photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.has_file ? <img src={`/api/v1/photos/${p.id}/file`} alt={p.caption ?? photoKindLabel(p.kind)} loading="lazy" /> : <span className="muted small">wird hochgeladen …</span>}
                <span className="cap">{photoKindLabel(p.kind)}</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="muted">Noch keine Fotos.</p>
        )}
        {editable && photos.length && !t.cover_photo_id ? <span className="hint">Tipp: Im Zeitstrahl ein Foto antippen und „Als Profilbild verwenden“ wählen – es erscheint dann oben auf der Infoseite hinter dem QR-Code.</span> : null}
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Profil</h2>
          <dl style={{ margin: 0 }}>
            <KV k="Obstart" v={speciesLabel(t.species)} />
            <KV k="Pflanzjahr" v={formatPlantingYear(t.planting_year, t.planting_year_estimated)} />
            <KV k="Stammform" v={stemFormLabel(t.stem_form)} />
            {t.crown_form ? <KV k="Kronenform" v={crownFormLabel(t.crown_form)} /> : null}
            <KV k="Unterlage" v={t.rootstock ?? '–'} />
            <KV k="Patenschaft" v={t.sponsorship ?? '–'} />
            <KV k="Letzter Schnitt" v={t.last_cut ? `${formatDate(t.last_cut)} (${relativeFromNow(t.last_cut)})` : 'nie'} />
            <KV k="Position" v={t.lat != null ? `${t.lat.toFixed(6)}, ${t.lng!.toFixed(6)}${t.position_source === 'gps' ? ` (GPS ±${Math.round(t.gps_accuracy ?? 0)} m)` : ''}` : 'keine'} />
            <KV k="Selbstpflücken" v={t.self_pick == null ? `wie Fläche (${t.pick_allowed ? 'erlaubt' : 'nein'})` : t.self_pick ? 'erlaubt' : 'nicht erlaubt'} />
          </dl>
          {t.notes ? <p style={{ whiteSpace: 'pre-wrap', marginTop: 12 }}>{t.notes}</p> : null}
        </section>
        <section className="stack">
          {t.lat != null ? (
            <Map tileSource={settings.tile_source} customTileUrl={settings.custom_tile_url} meadows={[]} trees={[{ id: t.id, lat: t.lat, lng: t.lng!, label: t.label, status: t.worst_status, pick: t.pick_allowed, selected: true }]} fitKey={id} />
          ) : (
            <div className="card muted">Keine Position erfasst.</div>
          )}
          {editable ? (
            <Link className="btn secondary" href={`/app?moveTree=${id}`}>
              <Icon name="crosshairs-gps" /> {t.lat != null ? 'Position korrigieren' : 'Auf der Karte setzen'}
            </Link>
          ) : null}
        </section>
      </div>

      <section className="card stack">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>Zustand & Kataster</h2>
          {editable ? (
            <Link className="btn ghost compact" href={`/app/trees/${id}/edit`}>
              <Icon name="pencil" size={20} /> Bearbeiten
            </Link>
          ) : null}
        </div>
        <div className="grid-2">
          <dl style={{ margin: 0 }}>
            <KV k="Status" v={`${treeStatusDef(t.tree_status).label}${t.status_date ? ` seit ${formatDate(t.status_date)}` : ''}`} />
            <KV k="Vitalität" v={t.vitality != null ? `${t.vitality} · ${vitalityLabel(t.vitality)}` : '–'} />
            <KV k="Pflegezustand" v={careStateLabel(t.care_state)} />
          </dl>
          <dl style={{ margin: 0 }}>
            {MEASURE_FIELDS.map((f) => (
              <KV key={f} k={MEASURE_LIMITS[f].label} v={formatMeasure(f, t[f])} />
            ))}
            {t.measured_at ? <KV k="Gemessen am" v={formatDate(t.measured_at)} /> : null}
          </dl>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <span className="bold">Schäden & Krankheiten</span>
          {damageEntries(t.damages).length ? (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {damageEntries(t.damages).map(({ def, grade }) => (
                <span key={def.value} className="badge damage" title={def.notice}>
                  {def.label}: {def.gradeLabel ? `${def.gradeLabel} ` : ''}
                  {DAMAGE_GRADES.find((g) => g.value === grade)?.label ?? grade}
                </span>
              ))}
            </div>
          ) : (
            <span className="muted">keine erfasst</span>
          )}
          {t.damages?.feuerbrand ? <div className="alert warn">{damageEntries(t.damages).find((d) => d.def.value === 'feuerbrand')?.def.notice}</div> : null}
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <span className="bold">Habitatmerkmale</span>
          {habitatList(t.habitat).length ? (
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {habitatList(t.habitat).map((h) => (
                <span key={h.value} className="badge habitat">
                  {h.label}
                </span>
              ))}
            </div>
          ) : (
            <span className="muted">keine erfasst</span>
          )}
        </div>
      </section>

      <section className="stack">
        <h2>Verlauf</h2>
        <LogHistory
          editable={editable}
          logs={logs.map((l) => ({ ...l, label: logTypeDef(l.type).label, icon: logTypeDef(l.type).icon }))}
          grafts={grafts.map((g) => ({ id: g.id, name: g.variety_name ?? g.working_name ?? 'Unbestimmte Sorte' }))}
        />
      </section>
    </div>
  );
}
