import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatDate, isUuid, logTypeDef, photoKindLabel, relativeFromNow, STATUS, stemFormLabel, yieldByYear } from '@pomokat/shared';
import { KV, PickBadge, SharedBadge, StatusBadge, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { Map } from '@/components/map/Map';
import { PhotoUpload } from '@/components/PhotoUpload';
import { requireUser } from '@/lib/auth/current';
import { canEdit } from '@/lib/data/access';
import { getTree, getUserSettings, listGrafts, listLogs, listPhotos } from '@/lib/data/queries';
import { LogHistory, QuickLog, YieldEntry } from './TreeClient';

export default async function TreePage(props: PageProps<'/app/trees/[id]'>) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const t = await getTree(user.id, id);
  if (!t) notFound();
  const [grafts, logs, photos, settings] = await Promise.all([listGrafts(id), listLogs(id), listPhotos(id), getUserSettings(user.id)]);
  const editable = canEdit(t.role);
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
                <StatusBadge status={t.worst_status} />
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
        </div>
      </div>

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
                    <Icon name={STATUS[g.status].icon} color={STATUS[g.status].color} />
                    <span style={{ flex: 1 }}>
                      <span className="bold" style={{ display: 'block' }}>
                        {g.variety_name ?? g.working_name ?? 'Unbestimmte Sorte'}
                        {g.is_main ? ' · Hauptsorte' : ''}
                      </span>
                      <span className="muted small">
                        {STATUS[g.status].label}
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
            <KV k="Pflanzjahr" v={t.planting_year ?? '–'} />
            <KV k="Stammform" v={stemFormLabel(t.stem_form)} />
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
