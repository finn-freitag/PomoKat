import Link from 'next/link';

import { MONTHS, notCutSince, yieldByYear } from '@pomokat/shared';
import { YieldChart } from '@/components/domain';
import { Icon } from '@/components/Icon';
import { requireUser } from '@/lib/auth/current';
import { getStats, listTrees, yieldsBy } from '@/lib/data/queries';
import { fmtNumber } from '@/lib/i18n';

export const metadata = { title: 'Auswertung' };

const BY = { variety: 'Sorte', meadow: 'Fläche', tree: 'Baum' } as const;

export default async function StatsPage(props: PageProps<'/app/stats'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const by = (typeof sp.by === 'string' && sp.by in BY ? sp.by : 'variety') as keyof typeof BY;
  const [stats, trees, rows] = await Promise.all([getStats(user.id), listTrees(user.id), yieldsBy(user.id, by)]);
  const thisYear = new Date().getFullYear();
  const groups = new Map<string, { label: string; rows: typeof rows }>();
  for (const r of rows) {
    const g = groups.get(r.key) ?? { label: r.label, rows: [] };
    g.rows.push(r);
    groups.set(r.key, g);
  }
  const years = Array.from({ length: 6 }, (_, i) => thisYear - 5 + i);
  const month = new Date().getMonth() + 1;
  const quick = [
    { label: '> 3 Jahre ohne Schnitt', count: trees.filter((t) => notCutSince(t.last_cut, 3)).length, href: '/app/trees?filter=notCut3', icon: 'content-cut' },
    { label: 'Bestimmung offen', count: trees.filter((t) => t.worst_status === 'unbestimmt' || t.worst_status === 'verdacht').length, href: '/app/trees?filter=undetermined', icon: 'magnify' },
    { label: `Pflückreife im ${MONTHS[month - 1]}`, count: trees.filter((t) => t.ripening_months.includes(month)).length, href: `/app/trees?month=${month}`, icon: 'basket-outline' },
    { label: 'Pflückreife im Oktober', count: trees.filter((t) => t.ripening_months.includes(10)).length, href: '/app/trees?month=10', icon: 'food-apple-outline' },
    { label: 'Selbstpflücken erlaubt', count: trees.filter((t) => t.pick_allowed).length, href: '/app/trees?filter=selfPick', icon: 'hand-heart-outline' },
    { label: 'Ohne Position', count: trees.filter((t) => t.lat == null).length, href: '/app/trees?filter=noPosition', icon: 'crosshairs-gps' },
  ];
  return (
    <div className="container page stack-lg">
      <div className="page-head">
        <h1>Auswertung</h1>
        <div className="row">
          <a className="btn secondary compact" href="/api/v1/export/geojson">
            <Icon name="download" size={20} /> GeoJSON
          </a>
          <a className="btn secondary compact" href="/api/v1/export/csv">
            <Icon name="file-delimited-outline" size={20} /> CSV
          </a>
          <a className="btn secondary compact" href="/api/v1/export/backup">
            <Icon name="database-export-outline" size={20} /> Datensicherung
          </a>
        </div>
      </div>
      <div className="grid-3">
        <div className="card">
          <div className="stat-num">{stats.trees}</div>
          <div className="muted">Bäume</div>
        </div>
        <div className="card">
          <div className="stat-num">{stats.meadows}</div>
          <div className="muted">Flächen</div>
        </div>
        <div className="card">
          <div className="stat-num">{stats.varieties}</div>
          <div className="muted">Sorten</div>
        </div>
        <div className="card">
          <div className="stat-num">
            {stats.unknown} / {stats.suspected}
          </div>
          <div className="muted">Sorten unbestimmt / Verdacht</div>
        </div>
      </div>
      <section className="stack">
        <h2>Filter</h2>
        <div className="grid-3">
          {quick.map((q) => (
            <Link key={q.label} href={q.href} className="list-item">
              <Icon name={q.icon} color="var(--primary)" />
              <span style={{ flex: 1 }}>{q.label}</span>
              <b>{q.count}</b>
              <Icon name="chevron-right" />
            </Link>
          ))}
        </div>
      </section>
      <section className="stack">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>Ertragsverlauf</h2>
          <div className="chips">
            {(Object.keys(BY) as (keyof typeof BY)[]).map((k) => (
              <Link key={k} className={`chip ${by === k ? 'on' : ''}`} href={`/app/stats?by=${k}`}>
                nach {BY[k]}
              </Link>
            ))}
          </div>
        </div>
        {!groups.size ? <p className="muted">Noch keine Ertragsdaten erfasst.</p> : null}
        {groups.size ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{BY[by]}</th>
                  {years.map((y) => (
                    <th key={y} className="num">
                      {y}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...groups.entries()].map(([k, g]) => (
                  <tr key={k}>
                    <td>
                      <b>{g.label}</b>
                    </td>
                    {years.map((y) => {
                      const r = g.rows.find((x) => x.year === y);
                      return (
                        <td key={y} className="num" title="Bonitur (max.) / kg (Summe)">
                          {r ? `${r.bonitur ?? '–'}${r.kg != null ? ` · ${fmtNumber(r.kg, 1)} kg` : ''}` : ''}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <div className="grid-2">
          {[...groups.entries()].slice(0, 12).map(([k, g]) => (
            <div key={k} className="card">
              <h3>{g.label}</h3>
              <YieldChart data={yieldByYear(g.rows.map((r) => ({ type: 'ertrag', date: `${r.year}-01-01`, bonitur: r.bonitur, kg: r.kg })))} currentYear={thisYear} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
