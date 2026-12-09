import Link from 'next/link';

import { formatArea } from '@pomokat/shared';
import { PickBadge, SharedBadge } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { requireUser } from '@/lib/auth/current';
import { listMeadows } from '@/lib/data/queries';

export const metadata = { title: 'Flächen' };

export default async function MeadowsPage() {
  const user = await requireUser();
  const meadows = await listMeadows(user.id);
  return (
    <div className="container page">
      <div className="page-head">
        <h1>Flächen</h1>
        <Link className="btn" href="/app?draw=1">
          <Icon name="vector-polygon" /> Neue Fläche zeichnen
        </Link>
      </div>
      {!meadows.length ? (
        <div className="card center stack">
          <Icon name="vector-polygon" size={48} color="var(--muted)" />
          <p>Noch keine Flächen. Zeichne deine erste Fläche auf der Karte.</p>
        </div>
      ) : (
        <ul className="list">
          {meadows.map((m) => (
            <li key={m.id}>
              <Link className="list-item" href={`/app/meadows/${m.id}`}>
                <span style={{ width: 18, height: 46, borderRadius: 6, background: m.color, border: '2px solid var(--text)', flex: 'none' }} />
                <span style={{ flex: 1 }}>
                  <span className="bold" style={{ display: 'block' }}>
                    {m.name}
                  </span>
                  <span className="muted small">
                    {m.tree_count} {m.tree_count === 1 ? 'Baum' : 'Bäume'} · {m.polygon.length >= 3 ? formatArea(m.area) : 'ohne Umriss'}
                  </span>
                </span>
                {m.self_pick ? <PickBadge /> : null}
                {m.role !== 'owner' ? <SharedBadge owner={m.owner_name} role={m.role} /> : null}
                <Icon name="chevron-right" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
