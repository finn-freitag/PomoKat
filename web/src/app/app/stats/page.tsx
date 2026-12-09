import Link from 'next/link';

import { filterTrees, isGoneStatus, MONTHS, notCutSince, parseSpeciesFilter, speciesCounts, speciesDef, yieldByYear } from '@pomokat/shared';
import { YieldChart } from '@/components/domain';
import { ExportLinks } from '@/components/ExportLinks';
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
  const species = parseSpeciesFilter(sp.species);
  const [stats, allTrees, rows] = await Promise.all([getStats(user.id), listTrees(user.id), yieldsBy(user.id, by, { species: species === 'all' ? undefined : species })]);
  // Abgegangene Bäume zählen in den Kacheln nicht mit (außer bei „Nachpflanzung nötig“)
  const trees = filterTrees(allTrees, { species });
  const counts = speciesCounts(filterTrees(allTrees, {}));
  const sq = species === 'all' ? '' : `&species=${species}`;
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
    { label: 'Nachpflanzung nötig (abgängig/abgegangen)', count: filterTrees(allTrees, { species, showGone: true }).filter((t) => t.tree_status === 'abgaengig' || isGoneStatus(t.tree_status)).length, href: `/app/trees?filter=replant${sq}`, icon: 'sprout' },
    { label: 'Mit Schäden', count: trees.filter((t) => t.damages && Object.keys(t.damages).length).length, href: `/app/trees?filter=damaged${sq}`, icon: 'stethoscope' },
    { label: 'Habitatbäume', count: trees.filter((t) => t.habitat?.length).length, href: `/app/trees?filter=habitat${sq}`, icon: 'tree' },
    { label: '> 3 Jahre ohne Schnitt', count: trees.filter((t) => notCutSince(t.last_cut, 3)).length, href: `/app/trees?filter=notCut3${sq}`, icon: 'content-cut' },
    { label: 'Bestimmung offen', count: trees.filter((t) => t.worst_status === 'unbestimmt' || t.worst_status === 'verdacht').length, href: `/app/trees?filter=undetermined${sq}`, icon: 'magnify' },
    { label: `Pflückreife im ${MONTHS[month - 1]}`, count: trees.filter((t) => t.ripening_months.includes(month)).length, href: `/app/trees?month=${month}${sq}`, icon: 'basket-outline' },
    // Feste Oktober-Kachel nur außerhalb des Oktobers (sonst doppelt mit dem aktuellen Monat)
    ...(month !== 10 ? [{ label: 'Pflückreife im Oktober', count: trees.filter((t) => t.ripening_months.includes(10)).length, href: `/app/trees?month=10${sq}`, icon: 'food-apple-outline' }] : []),
    { label: 'Selbstpflücken erlaubt', count: trees.filter((t) => t.pick_allowed).length, href: `/app/trees?filter=selfPick${sq}`, icon: 'hand-heart-outline' },
    { label: 'Ohne Position', count: trees.filter((t) => t.lat == null).length, href: `/app/trees?filter=noPosition${sq}`, icon: 'crosshairs-gps' },
  ];
  return (
    <div className="container page stack-lg">
      <div className="page-head">
        <h1>Auswertung</h1>
        <div className="row">
          <ExportLinks compact />
          <a className="btn secondary compact" href="/api/v1/export/backup">
            <Icon name="database-export-outline" size={20} /> Datensicherung
          </a>
        </div>
      </div>
      <div className="grid-3">
        <div className="card">
          <div className="stat-num">{stats.trees}</div>
          <div className="muted">Bäume{stats.gone ? ` (+ ${stats.gone} abgegangen)` : ''}</div>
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
          <div className="muted">Sorten unbestimmt / vermutet</div>
        </div>
      </div>
      {counts.length ? (
        <section className="stack">
          <h2>Obstarten</h2>
          <div className="chips" role="group" aria-label="Obstart">
            <Link className={`chip ${species === 'all' ? 'on' : ''}`} href={`/app/stats?by=${by}`}>
              Alle ({counts.reduce((a, c) => a + c.count, 0)})
            </Link>
            {counts.map((c) => (
              <Link key={c.species} className={`chip ${species === c.species ? 'on' : ''}`} href={`/app/stats?by=${by}&species=${c.species}`}>
                {speciesDef(c.species).label} ({c.count})
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <section className="stack">
        <h2>Filter{species !== 'all' ? ` · ${speciesDef(species).plural}` : ''}</h2>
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
              <Link key={k} className={`chip ${by === k ? 'on' : ''}`} href={`/app/stats?by=${k}${sq}`}>
                nach {BY[k]}
              </Link>
            ))}
          </div>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Erntemengen in Kisten (≈ 15 kg), Säcken (≈ 25 kg), Zentnern (50 kg) oder Litern Saft (≈ 1,5 kg Obst je Liter) sind hier in kg umgerechnet.
        </p>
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
