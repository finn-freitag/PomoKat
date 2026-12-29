import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatDate, formatMeasure, formatPlantingYear, isValidShortId, MONTHS, photoKindLabel } from '@pomokat/shared';
import { Avatar, StatusBadge, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { PublicMap } from '@/components/PublicMap';
import { ReportContentLink } from '@/components/ReportContentLink';
import { getUser } from '@/lib/auth/current';
import { publicTreeByShortId } from '@/lib/data/public';
import { env } from '@/lib/env';

/** Erklärung des Bestimmungsstatus für Besucher (gesichert braucht keine). */
const STATUS_HINTS: Partial<Record<string, string>> = {
  unbestimmt: 'Die Sorte ist noch unbestimmt.',
  verdacht: 'Die Sorte ist vermutet, aber noch nicht sicher bestimmt.',
  nicht_bestimmbar: 'Die Sorte ließ sich nicht bestimmen.',
  saemling: 'Der Baum ist ein Sämling, keine bekannte Sorte.',
  unterlage: 'Hier ist die Unterlage durchgewachsen, die ursprüngliche Sorte ist verloren.',
};

type Params = { params: Promise<{ shortId: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const sid = (await params).shortId.toLowerCase();
  const d = isValidShortId(sid) ? await publicTreeByShortId(sid, null) : null;
  const name = d?.tree?.grafts?.[0]?.name;
  return { title: name ? `${name} – Baum-Infos` : 'Baum-Infos', robots: { index: false } };
}

/**
 * Öffentliche Infoseite hinter der QR-Plakette. Zeigt nur freigegebene Felder;
 * Pflegenotizen, Eigentümer-/Adressangaben und Login-Daten nie.
 */
export default async function TreeInfoPage({ params }: Params) {
  const { shortId: raw } = await params;
  const shortId = raw.toLowerCase();
  if (!isValidShortId(shortId)) notFound();
  const viewer = await getUser();
  const d = await publicTreeByShortId(shortId, viewer?.id ?? null);
  if (!d) notFound();
  const t = d.tree;

  const main = t?.grafts?.[0] ?? null;
  const title = main ? (t!.grafts!.length > 1 ? t!.grafts!.map((g) => g.name).join(' · ') : main.name) : t?.label ? `Baum ${t.label}` : 'Streuobstbaum';
  const meadowLink = t?.meadow_name ? (d.meadowShortId ? <Link href={`/w/${d.meadowShortId}`}>{t.meadow_name}</Link> : t.meadow_name) : null;

  return (
    <div className="narrow page stack-lg" style={{ maxWidth: 760 }}>
      <div className="public-head">
        {t?.cover_photo_id ? (
          <a href={`/api/v1/photos/${t.cover_photo_id}/file`} target="_blank" rel="noopener">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/v1/photos/${t.cover_photo_id}/file`} alt="Foto des Baums" className="cover" />
          </a>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/pomokat-icon.svg" alt="" width={72} height={72} style={{ borderRadius: 18, flex: 'none' }} />
        )}
        <div style={{ minWidth: 0 }}>
          <h1>{title}</h1>
          {t ? (
            <div className="muted">
              {main && t.label ? `Baum ${t.label}` : null}
              {main && t.label && meadowLink ? ' · ' : null}
              {meadowLink}
            </div>
          ) : null}
        </div>
      </div>

      {d.access ? (
        <div className="alert info row-between">
          <span>Du hast Zugriff auf diesen Baum.</span>
          <Link className="btn compact" href={`/app/trees/${d.treeId}`}>
            Im Dashboard öffnen
          </Link>
        </div>
      ) : null}

      {!t ? (
        <div className="card stack">
          <p style={{ margin: 0 }}>Zu diesem Baum sind keine öffentlichen Informationen freigegeben.</p>
          <p className="muted small" style={{ margin: 0 }}>
            Er wird mit {env.instanceName} dokumentiert.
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
          {t.gone ? (
            <div className="alert warn">Dieser Baum ist abgegangen (abgestorben oder gefällt) und steht nicht mehr. Die Angaben dienen der Dokumentation.</div>
          ) : null}
          {t.self_pick && !t.gone ? (
            <div className="alert ok row" style={{ fontSize: 19 }}>
              <Icon name="hand-heart-outline" size={32} />
              <span>
                <b>Das Obst darf hier kostenlos gepflückt werden.</b>
                <br />
                <span className="small">Bitte rücksichtsvoll ernten, keine Äste abbrechen und nur für den eigenen Bedarf.</span>
              </span>
            </div>
          ) : null}

          {t.grafts ? (
            <section className="card stack">
              <h2 style={{ margin: 0 }}>{t.grafts.length > 1 ? 'Sorten' : 'Sorte'}</h2>
              {t.grafts.length ? (
                t.grafts.map((g, i) => (
                  <div key={i} className="stack" style={{ gap: 6, borderTop: i ? '1px solid var(--surface-alt)' : undefined, paddingTop: i ? 12 : 0 }}>
                    <div className="row-between">
                      <span style={{ fontSize: 24, fontWeight: 800 }}>{g.name}</span>
                      <StatusBadge status={g.status} />
                    </div>
                    {STATUS_HINTS[g.status] ? <span className="hint">{STATUS_HINTS[g.status]}</span> : null}
                    <dl style={{ margin: 0 }}>
                      {g.taste ? (
                        <div className="kv">
                          <dt>Geschmack</dt>
                          <dd>{g.taste}</dd>
                        </div>
                      ) : null}
                      {g.usage ? (
                        <div className="kv">
                          <dt>Verwendung</dt>
                          <dd>{g.usage}</dd>
                        </div>
                      ) : null}
                      {g.ripening_month ? (
                        <div className="kv">
                          <dt>Pflückreife</dt>
                          <dd>{MONTHS[g.ripening_month - 1]}</dd>
                        </div>
                      ) : null}
                      {g.eating_ripeness ? (
                        <div className="kv">
                          <dt>Genussreife</dt>
                          <dd>{g.eating_ripeness}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                ))
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Die Sorte ist noch nicht erfasst.
                </p>
              )}
            </section>
          ) : null}

          {t.planting_year || t.stem_form || t.sponsorship || t.meadow_name || t.species || t.measures ? (
            <section className="card">
              <dl style={{ margin: 0 }}>
                {t.species ? (
                  <div className="kv">
                    <dt>Obstart</dt>
                    <dd>{t.species}</dd>
                  </div>
                ) : null}
                {t.meadow_name ? (
                  <div className="kv">
                    <dt>Fläche</dt>
                    <dd>{meadowLink}</dd>
                  </div>
                ) : null}
                {t.planting_year ? (
                  <div className="kv">
                    <dt>Pflanzjahr</dt>
                    <dd>{formatPlantingYear(t.planting_year, t.planting_year_estimated)}</dd>
                  </div>
                ) : null}
                {t.stem_form ? (
                  <div className="kv">
                    <dt>Stammform</dt>
                    <dd>{t.stem_form}</dd>
                  </div>
                ) : null}
                {t.measures?.trunk_circumference_cm != null ? (
                  <div className="kv">
                    <dt>Stammumfang</dt>
                    <dd>{formatMeasure('trunk_circumference_cm', t.measures.trunk_circumference_cm)}</dd>
                  </div>
                ) : null}
                {t.measures?.tree_height_m != null ? (
                  <div className="kv">
                    <dt>Baumhöhe</dt>
                    <dd>{formatMeasure('tree_height_m', t.measures.tree_height_m)}</dd>
                  </div>
                ) : null}
                {t.measures?.crown_diameter_m != null ? (
                  <div className="kv">
                    <dt>Kronendurchmesser</dt>
                    <dd>{formatMeasure('crown_diameter_m', t.measures.crown_diameter_m)}</dd>
                  </div>
                ) : null}
                {t.sponsorship ? (
                  <div className="kv">
                    <dt>Patenschaft</dt>
                    <dd>{t.sponsorship}</dd>
                  </div>
                ) : null}
              </dl>
            </section>
          ) : null}

          {d.yields.length ? (
            <section className="card">
              <h2>Ertrag der letzten Jahre</h2>
              <YieldChart data={d.yields} currentYear={new Date().getFullYear()} />
            </section>
          ) : null}

          {d.photos.length ? (
            <section className="card stack">
              <h2 style={{ margin: 0 }}>Fotos</h2>
              <div className="photos">
                {d.photos.map((p) => (
                  <a key={p.id} className="photo" href={`/api/v1/photos/${p.id}/file`} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/v1/photos/${p.id}/file`} alt={p.caption ?? photoKindLabel(p.kind as never)} loading="lazy" />
                    <span className="cap">
                      {photoKindLabel(p.kind as never)} · {formatDate(p.taken_at)}
                    </span>
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          {t.position ? (
            <section className="stack">
              <PublicMap
                trees={t.position.approx ? [] : [{ id: t.id, lat: t.position.lat, lng: t.position.lng, label: t.label, status: t.grafts?.[0]?.status ?? null, pick: !!t.self_pick }]}
                meadows={[]}
                markers={t.position.approx ? [{ lat: t.position.lat, lng: t.position.lng, title: 'Ungefähre Lage' }] : []}
              />
              {t.position.approx ? <span className="hint">Die Karte zeigt nur die ungefähre Lage.</span> : null}
            </section>
          ) : null}

          {d.meadowShortId ? (
            <Link className="btn secondary" href={`/w/${d.meadowShortId}`}>
              <Icon name="vector-polygon" /> Alle Bäume der Fläche „{t.meadow_name}“
            </Link>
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
          Baum-ID <span className="mono">{d.shortId}</span> · Diese Seite gehört zu einer QR-Baumplakette. Mehr über PomoKat, die freie Software für Streuobstwiesen:{' '}
          <Link href="/">{env.baseUrl.replace(/^https?:\/\//, '')}</Link>
        </p>
        {/* Ohne freigegebene Angaben gibt es hier nichts zu melden, eigene Bäume ebenfalls nicht */}
        {t && viewer?.id !== d.owner.id ? (
          <ReportContentLink
            text="Inhalt melden"
            path={`/b/${d.shortId}`}
            mailLabel={`Baum ${d.shortId}`}
            options={[
              { type: 'tree', id: d.treeId, label: 'Diese Baumseite' },
              ...(d.owner.profileVisible ? [{ type: 'user' as const, id: d.owner.id, label: `${d.owner.display_name} (@${d.owner.username})` }] : []),
            ]}
          />
        ) : null}
      </div>
    </div>
  );
}

