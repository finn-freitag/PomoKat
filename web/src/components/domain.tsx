import Link from 'next/link';

import { DEFAULT_SPECIES, relativeFromNow, speciesDef, statusDef, treeStatusDef, worstStatusOf, type DeterminationStatus, type YieldYear } from '@pomokat/shared';
import { Icon } from './Icon';

export function StatusBadge({ status }: { status: DeterminationStatus | null }) {
  if (!status)
    return (
      <span className="badge unbestimmt">
        <Icon name="minus-circle-outline" size={16} />
        Keine Sorte
      </span>
    );
  const s = statusDef(status);
  return (
    <span className={`badge ${status}`}>
      <Icon name={s.icon} size={16} />
      {s.label}
    </span>
  );
}

export function SharedBadge({ owner, role }: { owner: string; role: string }) {
  return (
    <span className="badge share" title={role === 'edit' ? 'Bearbeiten erlaubt' : 'Nur lesen'}>
      <Icon name="account-multiple-outline" size={16} />
      geteilt von {owner}
      {role === 'read' ? ' (lesen)' : ''}
    </span>
  );
}

export function PickBadge() {
  return (
    <span className="badge pick">
      <Icon name="hand-heart-outline" size={16} />
      Selbstpflücken
    </span>
  );
}

/** Obstart als kleines Abzeichen (Äpfel ohne Abzeichen, wenn `hideApple`). */
export function SpeciesBadge({ species, hideApple }: { species: string | null | undefined; hideApple?: boolean }) {
  if (hideApple && (species ?? DEFAULT_SPECIES) === DEFAULT_SPECIES) return null;
  const d = speciesDef(species);
  return (
    <span className="badge species">
      <Icon name={d.icon} size={16} />
      {d.label}
    </span>
  );
}

/** Zustand, falls nicht „lebend“ (abgängig, abgestorben, gefällt). */
export function TreeStatusBadge({ status, date }: { status: string | null | undefined; date?: string | null }) {
  const d = treeStatusDef(status);
  if (d.value === 'lebend') return null;
  return (
    <span className={`badge tree-status ${d.gone ? 'gone' : 'declining'}`} title={d.hint}>
      <Icon name={d.gone ? 'grave-stone' : 'alert-outline'} size={16} />
      {d.label}
      {date ? ` (${date.slice(0, 4)})` : ''}
    </span>
  );
}

export type TreeRowData = {
  id: string;
  label: string | null;
  varieties: string | null;
  worst_status: DeterminationStatus | null;
  meadow_name: string | null;
  last_cut: string | null;
  pick_allowed: boolean;
  role: string;
  owner_name: string;
  short_id: string;
  species?: string | null;
  tree_status?: string | null;
  status_date?: string | null;
};

export function TreeRow({ t, href }: { t: TreeRowData; href?: string }) {
  return (
    <Link className={`list-item${treeStatusDef(t.tree_status).gone ? ' gone' : ''}`} href={href ?? `/app/trees/${t.id}`}>
      <span className={`tree-num ${t.worst_status ?? ''}`}>{t.label ?? '?'}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="bold" style={{ display: 'block' }}>
          {t.varieties || 'Sorte noch nicht erfasst'}
        </span>
        <span className="muted small">
          {t.meadow_name ?? 'ohne Fläche'} · Schnitt: {relativeFromNow(t.last_cut)} · <span className="mono">{t.short_id}</span>
        </span>
      </span>
      <span className="row" style={{ gap: 6 }}>
        <TreeStatusBadge status={t.tree_status} date={t.status_date} />
        <SpeciesBadge species={t.species} hideApple />
        {t.pick_allowed ? <PickBadge /> : null}
        {t.role !== 'owner' ? <SharedBadge owner={t.owner_name} role={t.role} /> : null}
      </span>
      <Icon name="chevron-right" />
    </Link>
  );
}

/** Ertragsverlauf: Balken = Bonitur je Jahr (Alternanz auf einen Blick), kg als Zusatz. */
export function YieldChart({ data, years = 10, currentYear }: { data: YieldYear[]; years?: number; currentYear: number }) {
  if (!data.length) return <p className="muted">Noch keine Ertragsdaten.</p>;
  const from = Math.min(data[0].year, currentYear - 5);
  const ys = Array.from({ length: currentYear - from + 1 }, (_, i) => from + i).slice(-years);
  const byYear = new Map(data.map((d) => [d.year, d]));
  const maxKg = Math.max(1, ...data.map((d) => d.kg ?? 0));
  return (
    <div>
      <div className="chart" role="img" aria-label="Ertragsverlauf">
        {ys.map((y) => {
          const d = byYear.get(y);
          const val = d?.bonitur ?? (d?.kg != null ? (d.kg / maxKg) * 5 : null);
          const color = val == null ? 'transparent' : val >= 4 ? 'var(--primary)' : val >= 2 ? '#7FA65A' : 'var(--accent)';
          return (
            <div className="col" key={y} title={d ? `${y}: Bonitur ${d.bonitur ?? '–'}, ${d.kg != null ? `${Math.round(d.kg)} kg` : 'ohne kg'}` : `${y}: keine Daten`}>
              <span className="val">{d?.bonitur ?? (d?.kg != null ? `${Math.round(d.kg)}` : '')}</span>
              <div className="track">{val != null ? <div className="bar" style={{ height: `${Math.max(4, (val / 5) * 100)}%`, background: color }} /> : null}</div>
              <span className="yr">{String(y).slice(2)}</span>
            </div>
          );
        })}
      </div>
      <p className="tiny muted" style={{ margin: '4px 0 0' }}>
        Balken = Behang 0–5 (Zahl darüber). Ohne Bonitur wird kg relativ dargestellt.
      </p>
    </div>
  );
}

export function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="kv">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

export const avatarUrl = (userId: string, key: string | null | undefined) => (key ? `/api/v1/avatars/${userId}?v=${key.slice(-16, -4)}` : null);

export function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  );
}

/** Profilbild oder – ohne Bild – Initialen im farbigen Kreis. */
export function Avatar({ userId, avatarKey, name, size = 56 }: { userId: string; avatarKey: string | null | undefined; name: string; size?: number }) {
  const url = avatarUrl(userId, avatarKey);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="avatar" style={{ width: size, height: size }} />;
  }
  const initials = initialsOf(name);
  return (
    <span className="avatar avatar-initials" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {initials}
    </span>
  );
}

/** Schlechtester Bestimmungsstatus mehrerer Sorten (für die Farbe der Baumnummer). */
export function worstStatus(grafts: { status: DeterminationStatus }[] | null | undefined): DeterminationStatus | null {
  if (!grafts?.length) return null;
  return worstStatusOf(grafts.map((g) => g.status));
}
