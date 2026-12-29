import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { sql } from 'drizzle-orm';

import { formatArea, MONTHS_SHORT, PROFILE_TILES, emptyStatusCounts, PUBLIC_STATUS_ORDER, STATUS, normalizeProfile, normalizeUsername, worstStatusOf, yieldByYear, type DeterminationStatus, type ProfileTileType } from '@pomokat/shared';
import { Avatar, YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { PublicMap } from '@/components/PublicMap';
import { ReportContentLink } from '@/components/ReportContentLink';
import { getUser } from '@/lib/auth/current';
import { db } from '@/lib/db';
import { getOwner, profileData, type ProfileData } from '@/lib/data/public';
import { fmtNumber } from '@/lib/i18n';

type Params = { params: Promise<{ username: string }> };

async function resolveOwner(raw: string, viewerId: string | null) {
  const uname = normalizeUsername(decodeURIComponent(raw));
  if (!/^[a-z0-9_-]{3,30}$/.test(uname)) return { owner: null, redirectTo: null };
  const [u] = await db.execute<{ id: string }>(sql`SELECT id FROM users WHERE username = ${uname} AND disabled_at IS NULL`);
  if (u) return { owner: await getOwner(u.id), redirectTo: null };
  // Alte Usernames leiten nur weiter, wenn das Konto aktiv und das Profil sichtbar ist
  // (sonst verriete die Weiterleitung den neuen Benutzernamen eines privaten/gesperrten Kontos).
  const [r] = await db.execute<{ id: string; username: string; profile: unknown }>(
    sql`SELECT u.id, u.username, u.profile FROM username_redirects r JOIN users u ON u.id = r.user_id WHERE r.old_username = ${uname} AND u.disabled_at IS NULL`,
  );
  if (!r) return { owner: null, redirectTo: null };
  if (normalizeProfile(r.profile).mode === 'public') return { owner: null, redirectTo: r.username };
  if (viewerId) {
    const isOwner = viewerId === r.id;
    const hasShare = !isOwner && (await db.execute(sql`SELECT 1 FROM shares WHERE owner_id = ${r.id} AND target_user_id = ${viewerId} LIMIT 1`)).length > 0;
    if (isOwner || hasShare) return { owner: null, redirectTo: r.username };
  }
  return { owner: null, redirectTo: null };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username } = await params;
  const { owner } = await resolveOwner(username, null);
  if (!owner || owner.profile.mode === 'hidden') return { title: 'Profil', robots: { index: false } };
  return { title: owner.display_name, description: `${owner.display_name} auf PomoKat – Streuobstbäume und Sorten.` };
}

export default async function ProfilePage({ params }: Params) {
  const { username } = await params;
  const viewer = await getUser();
  const { owner, redirectTo } = await resolveOwner(username, viewer?.id ?? null);
  // Temporärer Redirect (307), damit Browser bei späterem Wechsel auf „privat“ nichts cachen
  if (redirectTo) redirect(`/${redirectTo}`);
  if (!owner) notFound();
  const isOwner = viewer?.id === owner.id;
  let hasShare = false;
  if (viewer && !isOwner) {
    const rows = await db.execute(sql`SELECT 1 FROM shares WHERE owner_id = ${owner.id} AND target_user_id = ${viewer.id} LIMIT 1`);
    hasShare = rows.length > 0;
  }
  const privileged = isOwner || hasShare;
  if (owner.profile.mode === 'hidden' && !privileged) notFound();

  const data = await profileData(owner, viewer?.id ?? null);
  const tiles = owner.profile.tiles.filter((t) => t.enabled && (t.public || privileged));
  const rendered = tiles.map((t) => ({ t, node: renderTile(t.type, data, owner.profile.about) })).filter((x) => x.node != null);

  return (
    <div className="container page stack-lg">
      <div className="page-head">
        <div className="row">
          <Avatar userId={owner.id} avatarKey={owner.avatar_key} name={owner.display_name} size={72} />
          <div>
            <h1 style={{ margin: 0 }}>{owner.display_name}</h1>
            <span className="muted">@{owner.username}</span>
          </div>
        </div>
        {isOwner ? (
          <Link className="btn secondary" href="/app/profile">
            <Icon name="pencil" /> Profil bearbeiten
          </Link>
        ) : null}
      </div>
      {isOwner ? (
        <div className="alert info">
          Du siehst dein Profil mit allen eingeblendeten Kacheln. Kacheln mit dem Schloss sind privat
          {owner.profile.mode === 'hidden' ? '; das ganze Profil ist für Fremde unsichtbar.' : '.'}
        </div>
      ) : hasShare ? (
        <div className="alert info">Du siehst auch private Kacheln und die mit dir geteilten Flächen und Bäume.</div>
      ) : null}
      {rendered.length ? (
        <div className="tiles">
          {rendered.map(({ t, node }) => {
            const m = PROFILE_TILES.find((x) => x.type === t.type)!;
            return (
              <section key={t.type} className={`card stack ${t.type === 'map' || t.type === 'harvest' ? 'tile-wide' : ''}`}>
                <div className="row-between">
                  <h2 style={{ margin: 0 }} className="row">
                    <Icon name={m.icon} color="var(--primary)" /> {m.label}
                  </h2>
                  {!t.public ? <Icon name="lock-outline" color="var(--muted)" title="Private Kachel" /> : null}
                </div>
                {node}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card muted">Dieses Profil hat noch keine öffentlichen Inhalte.</div>
      )}
      {!isOwner ? (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <ReportContentLink
            text="Profil melden"
            path={`/${owner.username}`}
            mailLabel={`Profil @${owner.username}`}
            options={[{ type: 'user', id: owner.id, label: `${owner.display_name} (@${owner.username})` }]}
          />
        </div>
      ) : null}
    </div>
  );
}

function renderTile(type: ProfileTileType, d: ProfileData, about: string): React.ReactNode | null {
  switch (type) {
    case 'about':
      return about.trim() ? <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{about}</p> : null;
    case 'stats': {
      if (!d.trees.length && !d.meadows.length) return null;
      const varieties = new Set(d.trees.flatMap((t) => (t.grafts ?? []).filter((g) => g.status !== 'unbestimmt').map((g) => g.name)));
      return (
        <div className="row" style={{ gap: 28 }}>
          <div>
            <div className="stat-num">{d.trees.length}</div>
            <div className="muted">Bäume</div>
          </div>
          <div>
            <div className="stat-num">{varieties.size}</div>
            <div className="muted">Sorten</div>
          </div>
          <div>
            <div className="stat-num">{d.meadows.length}</div>
            <div className="muted">Flächen</div>
          </div>
        </div>
      );
    }
    case 'map': {
      const trees = d.trees
        .filter((t) => t.position && !t.position.approx)
        .map((t) => ({ id: t.id, lat: t.position!.lat, lng: t.position!.lng, label: t.label, status: worst(t.grafts), pick: !!t.self_pick, title: t.grafts?.map((g) => g.name).join(', '), href: `/b/${t.short_id}` }));
      const meadows = d.meadows.filter((m) => m.polygon).map((m) => ({ id: m.id, name: m.name, color: '#F2C14E', polygon: m.polygon! }));
      const markers = [
        ...d.meadows.filter((m) => !m.polygon && m.center).map((m) => ({ ...m.center!, title: `${m.name} (ungefähre Lage)` })),
        ...dedupe(d.trees.filter((t) => t.position?.approx).map((t) => ({ lat: t.position!.lat, lng: t.position!.lng, title: 'Bäume (ungefähre Lage)' }))),
      ];
      if (!trees.length && !meadows.length && !markers.length) return null;
      return (
        <>
          <PublicMap trees={trees} meadows={meadows} markers={markers} />
          <span className="hint">Gelbe Kreise zeigen nur die ungefähre Lage.</span>
        </>
      );
    }
    case 'harvest': {
      if (!d.harvest.length) return null;
      const total = yieldByYear(d.harvest.map((h) => ({ type: 'ertrag', date: `${h.year}-01-01`, bonitur: h.bonitur, kg: h.kg })));
      const year = new Date().getFullYear();
      const byVariety = new Map<string, typeof d.harvest>();
      for (const h of d.harvest) byVariety.set(h.label, [...(byVariety.get(h.label) ?? []), h]);
      const years = Array.from({ length: 5 }, (_, i) => year - 4 + i);
      return (
        <>
          <YieldChart data={total} currentYear={year} />
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Sorte</th>
                  {years.map((y) => (
                    <th key={y} className="num">
                      {y}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...byVariety.entries()].map(([label, rows]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    {years.map((y) => {
                      const r = rows.find((x) => x.year === y);
                      return (
                        <td key={y} className="num">
                          {r ? `${r.bonitur ?? '–'}${r.kg != null ? ` · ${fmtNumber(r.kg)} kg` : ''}` : ''}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    }
    case 'trees':
      if (!d.trees.length) return null;
      return (
        <ul className="list">
          {d.trees.slice(0, 200).map((t) => (
            <li key={t.id}>
              <Link className="list-item" href={`/b/${t.short_id}`}>
                <span className={`tree-num ${worst(t.grafts) ?? ''}`}>{t.label ?? '?'}</span>
                <span style={{ flex: 1 }}>
                  <span className="bold" style={{ display: 'block' }}>
                    {t.grafts?.length ? t.grafts.map((g) => g.name).join(', ') : t.grafts ? 'Sorte noch nicht erfasst' : `Baum ${t.short_id}`}
                  </span>
                  <span className="muted small">{[t.meadow_name, t.species && t.species !== 'Apfel' ? t.species : null, t.planting_year ? `gepflanzt ${t.planting_year_estimated ? 'ca. ' : ''}${t.planting_year}` : null].filter(Boolean).join(' · ')}</span>
                </span>
                {t.self_pick ? <Icon name="hand-heart-outline" color="var(--accent)" title="Selbstpflücken erlaubt" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      );
    case 'varieties': {
      const map = new Map<string, { count: number; status: Record<DeterminationStatus, number>; ripening: number | null | undefined }>();
      for (const t of d.trees)
        for (const g of t.grafts ?? []) {
          const v = map.get(g.name) ?? { count: 0, status: emptyStatusCounts(), ripening: g.ripening_month };
          v.count++;
          v.status[g.status]++;
          map.set(g.name, v);
        }
      if (!map.size) return null;
      return (
        <ul className="list">
          {[...map.entries()]
            .sort((a, b) => b[1].count - a[1].count)
            .map(([name, v]) => (
              <li key={name} className="list-item">
                <span style={{ flex: 1 }}>
                  <b>{name}</b>
                  <span className="muted small" style={{ display: 'block' }}>
                    {v.count} {v.count === 1 ? 'Baum' : 'Bäume'}
                    {v.ripening ? ` · Pflückreife ${MONTHS_SHORT[v.ripening - 1]}` : ''}
                  </span>
                </span>
                {PUBLIC_STATUS_ORDER
                  .filter((s) => v.status[s])
                  .map((s) => (
                    <span key={s} className={`badge ${s}`} title={STATUS[s].label}>
                      {v.status[s]} {STATUS[s].label}
                    </span>
                  ))}
              </li>
            ))}
        </ul>
      );
    }
    case 'meadows':
      if (!d.meadows.length) return null;
      return (
        <ul className="list">
          {d.meadows.map((m) => (
            <li key={m.id}>
              <Link className="list-item" href={m.short_id ? `/w/${m.short_id}` : '#'}>
                <Icon name="vector-polygon" color="var(--primary)" />
                <span style={{ flex: 1 }}>
                  <b>{m.name}</b>
                  <span className="muted small" style={{ display: 'block' }}>
                    {d.trees.filter((t) => t.meadow_id === m.id).length} öffentliche Bäume{m.area != null ? ` · ${formatArea(m.area)}` : ''}
                  </span>
                </span>
                {m.self_pick ? <Icon name="hand-heart-outline" color="var(--accent)" title="Selbstpflücken erlaubt" /> : null}
                <Icon name="chevron-right" />
              </Link>
            </li>
          ))}
        </ul>
      );
    case 'selfpick': {
      const trees = d.trees.filter((t) => t.self_pick);
      if (!trees.length) return null;
      return (
        <>
          <p className="muted" style={{ margin: 0 }}>
            An diesen Bäumen darf Obst kostenlos gepflückt werden. Bitte rücksichtsvoll ernten und nichts beschädigen.
          </p>
          <ul className="list">
            {trees.map((t) => (
              <li key={t.id}>
                <Link className="list-item" href={`/b/${t.short_id}`}>
                  <Icon name="hand-heart-outline" color="var(--accent)" />
                  <span style={{ flex: 1 }}>
                    <b>{t.grafts?.map((g) => g.name).join(', ') || `Baum ${t.label ?? t.short_id}`}</b>
                    <span className="muted small" style={{ display: 'block' }}>
                      {[t.meadow_name, t.grafts?.find((g) => g.ripening_month)?.ripening_month ? `reif ab ${MONTHS_SHORT[t.grafts.find((g) => g.ripening_month)!.ripening_month! - 1]}` : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      );
    }
  }
}

function worst(grafts: { status: DeterminationStatus }[] | null): DeterminationStatus | null {
  if (!grafts?.length) return null;
  return worstStatusOf(grafts.map((g) => g.status));
}

function dedupe<T extends { lat: number; lng: number }>(arr: T[]): T[] {
  const seen = new Set<string>();
  return arr.filter((p) => {
    const k = `${p.lat},${p.lng}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const dynamic = 'force-dynamic';
