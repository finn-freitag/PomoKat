import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { MONTHS_SHORT, REPORT_PAGE_SELF_PICK } from '@pomokat/shared';
import { worstStatus } from '@/components/domain';
import { Icon } from '@/components/Icon';
import type { MapMarker } from '@/components/map/LeafletMap';
import { PublicMap } from '@/components/PublicMap';
import { ReportContentLink } from '@/components/ReportContentLink';
import { selfPickPlaces, type SelfPickPlace } from '@/lib/data/public';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  if (!env.selfPickMap) return {};
  return {
    title: 'Selbstpflücken',
    description: 'Karte aller Obstbäume, an denen kostenlos selbst gepflückt werden darf.',
  };
}

const treeCount = (n: number) => `${n} ${n === 1 ? 'Baum' : 'Bäume'}`;

const placeHref = (p: SelfPickPlace) => (p.shortId ? `/w/${p.shortId}` : `/b/${p.trees[0].short_id}`);

const varietyNames = (p: SelfPickPlace) => [...new Set(p.trees.flatMap((t) => t.grafts?.map((g) => g.name) ?? []))];

function placeTitle(p: SelfPickPlace) {
  const t = p.trees[0];
  return p.name ?? (varietyNames(p).join(', ') || t.species || `Baum ${t.label ?? t.short_id}`);
}

/** Kreise für ungefähre Positionen; mehrere Orte am selben gerundeten Punkt werden zusammengefasst. */
function approxMarkers(places: SelfPickPlace[]): MapMarker[] {
  const spots = new Map<string, { lat: number; lng: number; count: number; places: Set<SelfPickPlace> }>();
  for (const p of places)
    for (const { position } of p.trees) {
      if (!position?.approx) continue;
      const key = `${position.lat},${position.lng}`;
      const spot = spots.get(key) ?? { lat: position.lat, lng: position.lng, count: 0, places: new Set() };
      spot.count++;
      spot.places.add(p);
      spots.set(key, spot);
    }
  return [...spots.values()].map((s) => {
    const [first, ...others] = s.places;
    const single = others.length === 0;
    return {
      lat: s.lat,
      lng: s.lng,
      title: `${single ? `${placeTitle(first)}: ` : ''}${treeCount(s.count)} (ungefähre Lage)`,
      ...(single ? { href: placeHref(first) } : {}),
    };
  });
}

/**
 * Öffentliche Selbstpflück-Karte: alle Bäume, deren Eigentümer das Pflücken öffentlich
 * erlaubt haben. Existiert nur mit SELF_PICK_MAP=true.
 */
export default async function SelfPickPage() {
  if (!env.selfPickMap) notFound();
  const places = await selfPickPlaces();
  const trees = places.flatMap((p) => p.trees);
  const mapTrees = trees
    .filter((t) => !t.position!.approx)
    .map((t) => ({ id: t.id, lat: t.position!.lat, lng: t.position!.lng, label: t.label, status: worstStatus(t.grafts), title: t.grafts?.map((g) => g.name).join(', ') || undefined, href: `/b/${t.short_id}` }));
  const markers = approxMarkers(places);
  const thisMonth = new Date().getMonth() + 1;

  return (
    <div className="container page stack-lg">
      <div>
        <h1>Hier darfst du selbst pflücken</h1>
        <p className="muted" style={{ margin: 0 }}>
          {trees.length
            ? `An ${trees.length === 1 ? 'diesem Baum' : `diesen ${trees.length} Bäumen`} darf Obst kostenlos gepflückt werden.`
            : 'Auf dieser Karte erscheinen Bäume, an denen Obst kostenlos gepflückt werden darf.'}
        </p>
      </div>

      {trees.length ? (
        <>
          <div className="alert ok row">
            <Icon name="hand-heart-outline" size={28} />
            <span style={{ flex: '1 1 240px' }}>Bitte rücksichtsvoll ernten, keine Äste abbrechen und nur für den eigenen Bedarf pflücken.</span>
          </div>

          <section className="stack" aria-label="Karte">
            <PublicMap trees={mapTrees} meadows={[]} markers={markers} className="full" />
            <span className="hint">
              Ein Klick auf einen Baum öffnet seine Infoseite.{markers.length ? ' Gelbe Kreise zeigen nur die ungefähre Lage.' : ''}
            </span>
          </section>

          <section className="stack">
            <h2 style={{ margin: 0 }}>Alle Orte</h2>
            <ul className="list">
              {places.map((p) => {
                const months = [...new Set(p.trees.flatMap((t) => t.grafts?.flatMap((g) => g.ripening_month ?? []) ?? []))].sort((a, b) => a - b);
                return (
                  <li key={p.key}>
                    <Link className="list-item" href={placeHref(p)}>
                      <Icon name={p.name ? 'vector-polygon' : 'tree-outline'} color="var(--primary)" />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <b>{placeTitle(p)}</b>
                        <span className="muted small" style={{ display: 'block' }}>
                          {[
                            p.name ? treeCount(p.trees.length) : null,
                            p.name ? varietyNames(p).join(', ') : null,
                            months.length ? `Pflückreife ${months.map((m) => MONTHS_SHORT[m - 1]).join(', ')}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      {months.includes(thisMonth) ? <span className="badge pick">jetzt reif</span> : null}
                      <Icon name="chevron-right" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : (
        <div className="card muted">Zurzeit sind keine Bäume zum Selbstpflücken freigegeben. Schau gern später noch einmal vorbei.</div>
      )}

      <div className="row-between">
        <p className="small muted" style={{ margin: 0, flex: '1 1 280px' }}>
          Gezeigt werden nur Bäume, die ihre Eigentümer öffentlich zum Selbstpflücken freigegeben haben.
        </p>
        <ReportContentLink text="Inhalt melden" path="/selbstpfluecken" mailLabel="Selbstpflück-Karte" options={[{ type: 'page', id: REPORT_PAGE_SELF_PICK, label: 'Selbstpflück-Karte' }]} />
      </div>
    </div>
  );
}
