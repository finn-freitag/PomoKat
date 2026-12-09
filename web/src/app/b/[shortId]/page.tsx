import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatDate, isValidShortId, MONTHS, photoKindLabel } from '@pomokat/shared';
import { StatusBadge, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { PublicMap } from '@/components/PublicMap';
import { getUser } from '@/lib/auth/current';
import { publicTreeByShortId } from '@/lib/data/public';
import { env } from '@/lib/env';

type Params = { params: Promise<{ shortId: string }> };

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shortId } = await params;
  return { title: `Baum ${shortId}`, robots: { index: false } };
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

  return (
    <div className="narrow page stack-lg" style={{ maxWidth: 760 }}>
      <div className="row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pomokat-icon.svg" alt="" width={56} height={56} style={{ borderRadius: 14 }} />
        <div>
          <div className="muted small">Baum-ID</div>
          <h1 style={{ margin: 0 }} className="mono">
            {d.shortId}
          </h1>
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
          {t.self_pick ? (
            <div className="alert ok row" style={{ fontSize: 19 }}>
              <Icon name="hand-heart-outline" size={32} />
              <span>
                <b>Äpfel dürfen hier kostenlos gepflückt werden.</b>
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
                    {g.status !== 'gesichert' ? <span className="hint">{g.status === 'verdacht' ? 'Die Sorte ist noch nicht sicher bestimmt.' : 'Die Sorte ist noch unbestimmt.'}</span> : null}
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

          {t.planting_year || t.stem_form || t.sponsorship || t.meadow_name ? (
            <section className="card">
              <dl style={{ margin: 0 }}>
                {t.meadow_name ? (
                  <div className="kv">
                    <dt>Fläche</dt>
                    <dd>{t.meadow_name}</dd>
                  </div>
                ) : null}
                {t.planting_year ? (
                  <div className="kv">
                    <dt>Pflanzjahr</dt>
                    <dd>{t.planting_year}</dd>
                  </div>
                ) : null}
                {t.stem_form ? (
                  <div className="kv">
                    <dt>Stammform</dt>
                    <dd>{t.stem_form}</dd>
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

          {d.owner.profileVisible ? (
            <p className="muted">
              Betreut von <Link href={`/${d.owner.username}`}>{d.owner.display_name}</Link>.
            </p>
          ) : null}
        </>
      )}
      <p className="small muted">
        Diese Seite gehört zu einer QR-Baumplakette. Mehr über PomoKat, die freie Software für Streuobstwiesen: <Link href="/">{env.baseUrl.replace(/^https?:\/\//, '')}</Link>
      </p>
    </div>
  );
}

