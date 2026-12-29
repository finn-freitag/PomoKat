import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatArea, isValidShortId, MONTHS, MONTHS_SHORT, emptyStatusCounts, PUBLIC_STATUS_ORDER, STATUS, type DeterminationStatus } from '@pomokat/shared';
import { Avatar, worstStatus, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { PublicMap } from '@/components/PublicMap';
import { ReportContentLink } from '@/components/ReportContentLink';
import { getUser } from '@/lib/auth/current';
import { publicMeadowByShortId } from '@/lib/data/public';
import type { PublicTree } from '@/lib/data/publicFilter';
import { env } from '@/lib/env';

type Params = { params: Promise<{ shortId: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shortId } = await params;
  const d = isValidShortId(shortId.toLowerCase()) ? await publicMeadowByShortId(shortId.toLowerCase(), null) : null;
  return { title: d?.meadow?.name ?? 'Streuobstwiese', robots: { index: false } };
}

type VarietyAgg = { name: string; trees: PublicTree[]; status: Record<DeterminationStatus, number>; ripening: number | null; taste: string | null; usage: string | null; eating: string | null };

/**
 * Öffentliche Wiesenseite hinter der Wiesen-Plakette: Übersicht über alle
 * öffentlichen Bäume, Sorten und Reifezeiten. Notizen und Eigentümerangaben nie.
 */
export default async function MeadowInfoPage({ params }: Params) {
  const { shortId: raw } = await params;
  const shortId = raw.toLowerCase();
  if (!isValidShortId(shortId)) notFound();
  const viewer = await getUser();
  const d = await publicMeadowByShortId(shortId, viewer?.id ?? null);
  if (!d) notFound();
  const m = d.meadow;

  const varieties = new Map<string, VarietyAgg>();
  for (const t of d.trees)
    for (const g of t.grafts ?? []) {
      const v = varieties.get(g.name) ?? { name: g.name, trees: [], status: emptyStatusCounts(), ripening: g.ripening_month ?? null, taste: g.taste ?? null, usage: g.usage ?? null, eating: g.eating_ripeness ?? null };
      if (!v.trees.includes(t)) v.trees.push(t);
      v.status[g.status]++;
      varieties.set(g.name, v);
    }
  const sortedVarieties = [...varieties.values()].sort((a, b) => b.trees.length - a.trees.length || a.name.localeCompare(b.name, 'de'));
  const known = sortedVarieties.filter((v) => v.status.gesichert + v.status.verdacht > 0 && v.name !== 'Unbestimmte Sorte');
  const byMonth = new Map<number, VarietyAgg[]>();
  for (const v of known) if (v.ripening) byMonth.set(v.ripening, [...(byMonth.get(v.ripening) ?? []), v]);
  const thisMonth = new Date().getMonth() + 1;
  const pickTrees = d.trees.filter((t) => t.self_pick);
  const allPick = m?.self_pick && pickTrees.length === d.trees.length;

  const mapTrees = d.trees
    .filter((t) => t.position && !t.position.approx)
    .map((t) => ({ id: t.id, lat: t.position!.lat, lng: t.position!.lng, label: t.label, status: worstStatus(t.grafts), pick: !!t.self_pick, title: t.grafts?.map((g) => g.name).join(', '), href: `/b/${t.short_id}` }));
  const approxTree = d.trees.find((t) => t.position?.approx);
  const markers = [
    ...(m && !m.polygon && m.center ? [{ ...m.center, title: `${m.name} (ungefähre Lage)` }] : []),
    ...(approxTree && !(m && !m.polygon && m.center) ? [{ lat: approxTree.position!.lat, lng: approxTree.position!.lng, title: 'Bäume (ungefähre Lage)' }] : []),
  ];

  return (
    <div className="container page stack-lg" style={{ maxWidth: 960 }}>
      <div className="public-head">
        <span className="cover" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--primary-soft)', borderColor: 'var(--primary)' }} aria-hidden="true">
          <Icon name="tree" size={52} color="var(--primary-dark)" />
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="muted small">Streuobstwiese</div>
          <h1>{m?.name ?? 'Streuobstwiese'}</h1>
          {m ? (
            <div className="muted">
              {d.trees.length} {d.trees.length === 1 ? 'Baum' : 'Bäume'}
              {known.length ? ` · ${known.length} ${known.length === 1 ? 'Sorte' : 'Sorten'}` : ''}
              {m.area != null ? ` · ${formatArea(m.area)}` : ''}
            </div>
          ) : null}
        </div>
      </div>

      {d.access ? (
        <div className="alert info row-between">
          <span>Du hast Zugriff auf diese Fläche.</span>
          <Link className="btn compact" href={`/app/meadows/${d.meadowId}`}>
            Im Dashboard öffnen
          </Link>
        </div>
      ) : null}

      {!m ? (
        <div className="card stack">
          <p style={{ margin: 0 }}>Zu dieser Fläche sind keine öffentlichen Informationen freigegeben.</p>
          <p className="muted small" style={{ margin: 0 }}>
            Sie wird mit {env.instanceName} dokumentiert.
            {d.owner.profileVisible ? (
              <>
                {' '}
                Betreut von <Link href={`/${d.owner.username}`}>{d.owner.display_name}</Link>.
              </>
            ) : null}
          </p>
        </div>
      ) : (
        <>
          {pickTrees.length ? (
            <div className="alert ok row" style={{ fontSize: 19 }}>
              <Icon name="hand-heart-outline" size={32} />
              <span>
                <b>{allPick ? 'Auf dieser Fläche darf kostenlos gepflückt werden.' : `An ${pickTrees.length} ${pickTrees.length === 1 ? 'Baum' : 'Bäumen'} darf kostenlos gepflückt werden.`}</b>
                <br />
                <span className="small">Bitte rücksichtsvoll ernten, keine Äste abbrechen und nur für den eigenen Bedarf.{!allPick ? ' Die Bäume sind unten markiert.' : ''}</span>
              </span>
            </div>
          ) : null}

          {m.public_info ? (
            <section className="card">
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{m.public_info}</p>
            </section>
          ) : null}

          {mapTrees.length || m.polygon || markers.length ? (
            <section className="stack">
              <PublicMap trees={mapTrees} meadows={m.polygon ? [{ id: m.id, name: m.name, color: '#F2C14E', polygon: m.polygon }] : []} markers={markers} />
              {markers.length ? <span className="hint">Gelbe Kreise zeigen nur die ungefähre Lage.</span> : <span className="hint">Ein Klick auf einen Baum öffnet seine Infoseite.</span>}
            </section>
          ) : null}

          {byMonth.size ? (
            <section className="card stack">
              <h2 style={{ margin: 0 }} className="row">
                <Icon name="calendar" color="var(--primary)" /> Was ist wann reif?
              </h2>
              <div className="ripe-cal">
                {[...byMonth.entries()]
                  .sort((a, b) => a[0] - b[0])
                  .map(([month, vs]) => (
                    <div key={month} className={`m ${month === thisMonth ? 'now' : ''}`}>
                      <b>
                        {MONTHS[month - 1]}
                        {month === thisMonth ? ' · jetzt' : ''}
                      </b>
                      <span className="small">{vs.map((v) => v.name).join(', ')}</span>
                    </div>
                  ))}
              </div>
              <span className="hint">Pflückreife; je nach Jahr und Lage einige Wochen früher oder später.</span>
            </section>
          ) : null}

          {sortedVarieties.length ? (
            <section className="card stack">
              <h2 style={{ margin: 0 }} className="row">
                <Icon name="food-apple-outline" color="var(--primary)" /> Sorten
              </h2>
              <ul className="list">
                {sortedVarieties.map((v) => (
                  <li key={v.name} className="list-item" style={{ alignItems: 'flex-start' }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b>{v.name}</b>
                      <span className="muted small" style={{ display: 'block' }}>
                        {v.trees.length} {v.trees.length === 1 ? 'Baum' : 'Bäume'}
                        {v.ripening ? ` · Pflückreife ${MONTHS_SHORT[v.ripening - 1]}` : ''}
                        {v.eating ? ` · Genussreife ${v.eating}` : ''}
                      </span>
                      {v.taste || v.usage ? <span className="small" style={{ display: 'block' }}>{[v.taste, v.usage].filter(Boolean).join(' · ')}</span> : null}
                    </span>
                    {PUBLIC_STATUS_ORDER
                      .filter((s) => v.status[s] && !(s === 'gesichert' && v.status[s] === v.trees.length))
                      .map((s) => (
                        <span key={s} className={`badge ${s}`} title={STATUS[s].label}>
                          {v.status[s]} {STATUS[s].label}
                        </span>
                      ))}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {d.trees.length ? (
            <section className="stack">
              <h2 style={{ margin: 0 }}>Bäume</h2>
              <ul className="list">
                {d.trees.map((t) => (
                  <li key={t.id}>
                    <Link className="list-item" href={`/b/${t.short_id}`}>
                      {t.cover_photo_id ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/v1/photos/${t.cover_photo_id}/file`} alt="" className="cover-sm" loading="lazy" />
                      ) : (
                        <span className={`tree-num ${worstStatus(t.grafts) ?? ''}`}>{t.label ?? '?'}</span>
                      )}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span className="bold" style={{ display: 'block' }}>
                          {t.grafts?.length ? t.grafts.map((g) => g.name).join(', ') : t.grafts ? 'Sorte noch nicht erfasst' : `Baum ${t.label ?? ''}`}
                        </span>
                        <span className="muted small">
                          {[t.label ? `Baum ${t.label}` : null, t.species && t.species !== 'Apfel' ? t.species : null, t.planting_year ? `gepflanzt ${t.planting_year_estimated ? 'ca. ' : ''}${t.planting_year}` : null, t.sponsorship ? `Pate: ${t.sponsorship}` : null].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      {t.self_pick && !allPick ? <Icon name="hand-heart-outline" color="var(--accent)" title="Selbstpflücken erlaubt" /> : null}
                      <Icon name="chevron-right" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="muted">Zu dieser Fläche sind noch keine Bäume öffentlich.</p>
          )}

          {d.yields.length ? (
            <section className="card">
              <h2>Ertrag der letzten Jahre</h2>
              <YieldChart data={d.yields} currentYear={new Date().getFullYear()} />
            </section>
          ) : null}

          {d.owner.profileVisible ? (
            <Link href={`/${d.owner.username}`} className="row" style={{ textDecoration: 'none', color: 'inherit' }}>
              <Avatar userId={d.owner.id} avatarKey={d.owner.avatar_key} name={d.owner.display_name} size={44} />
              <span>
                <span className="muted small" style={{ display: 'block' }}>
                  Betreut von
                </span>
                <b>{d.owner.display_name}</b>
              </span>
            </Link>
          ) : null}
        </>
      )}
      <div className="row-between" style={{ alignItems: 'center' }}>
        <p className="small muted" style={{ margin: 0, flex: '1 1 280px' }}>
          Diese Seite gehört zu einer QR-Plakette. Mehr über PomoKat, die freie Software für Streuobstwiesen: <Link href="/">{env.baseUrl.replace(/^https?:\/\//, '')}</Link>
        </p>
        {/* Ohne freigegebene Angaben gibt es hier nichts zu melden, eigene Flächen ebenfalls nicht */}
        {m && viewer?.id !== d.owner.id ? (
          <ReportContentLink
            text="Inhalt melden"
            path={`/w/${shortId}`}
            mailLabel={`Wiese ${m.name} (${shortId})`}
            options={[
              { type: 'meadow', id: d.meadowId, label: 'Diese Wiesenseite' },
              ...(d.owner.profileVisible ? [{ type: 'user' as const, id: d.owner.id, label: `${d.owner.display_name} (@${d.owner.username})` }] : []),
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}
