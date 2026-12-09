import Link from 'next/link';

import { aggregateWork, formatDate, isUuid, logTypeDef, totalWorkMinutes } from '@pomokat/shared';
import { requireUser } from '@/lib/auth/current';
import { listMeadows, workLogs } from '@/lib/data/queries';
import { fmtNumber } from '@/lib/i18n';

export const metadata = { title: 'Arbeitseinsätze' };

export default async function WorkPage(props: PageProps<'/app/work'>) {
  const user = await requireUser();
  const sp = await props.searchParams;
  const meadowId = typeof sp.meadow === 'string' && isUuid(sp.meadow) ? sp.meadow : undefined;
  const year = typeof sp.year === 'string' && /^\d{4}$/.test(sp.year) ? sp.year : String(new Date().getFullYear());
  const [logs, meadows] = await Promise.all([workLogs(user.id, { meadowId, from: `${year}-01-01`, to: `${year}-12-31` }), listMeadows(user.id)]);
  const rows = aggregateWork(logs);
  const people = new Map<string, number>();
  for (const r of rows) people.set(r.person, (people.get(r.person) ?? 0) + r.minutes);
  // Wie die API: Rohsumme der Einträge (nicht Summe gerundeter Zeilen)
  const total = totalWorkMinutes(logs);
  const thisYear = new Date().getFullYear();
  const q = (p: Record<string, string | undefined>) => `/app/work?${new URLSearchParams(Object.entries({ meadow: meadowId, year, ...p }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <div className="container page stack-lg">
      <div>
        <h1>Arbeitseinsätze</h1>
        <p className="muted">Stunden pro Person und Fläche. Gebucht wird über den Sammel-Einsatz einer Fläche oder die Dauer eines Eintrags; die Dauer wird auf alle Beteiligten verteilt.</p>
      </div>
      <div className="row">
        <div className="chips">
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <Link key={y} className={`chip ${String(y) === year ? 'on' : ''}`} href={q({ year: String(y) })}>
              {y}
            </Link>
          ))}
        </div>
        <select className="input" style={{ maxWidth: 320 }} aria-label="Fläche" defaultValue={meadowId ?? ''} form="wf" name="meadow">
          <option value="">Alle Flächen</option>
          {meadows.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <form id="wf" action="/app/work" className="row" style={{ gap: 8 }}>
          <input className="input" style={{ maxWidth: 110 }} type="number" name="year" min={1900} max={thisYear} defaultValue={year} aria-label="Jahr" />
          <button className="btn secondary compact">Anzeigen</button>
        </form>
      </div>
      <div className="grid-3">
        <div className="card">
          <div className="stat-num">{fmtNumber(total / 60, 1)}</div>
          <div className="muted">Stunden {year}</div>
        </div>
        <div className="card">
          <div className="stat-num">{people.size}</div>
          <div className="muted">Beteiligte</div>
        </div>
        <div className="card">
          <div className="stat-num">{new Set(logs.map((l) => l.tree_id)).size}</div>
          <div className="muted">Bäume bearbeitet</div>
        </div>
      </div>
      {rows.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Fläche</th>
                <th className="num">Stunden</th>
                <th className="num">Bäume</th>
                <th className="num">Einträge</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.person}-${r.meadow}`}>
                  <td>
                    <b>{r.person}</b>
                  </td>
                  <td>{r.meadow}</td>
                  <td className="num">{fmtNumber(r.minutes / 60, 1)}</td>
                  <td className="num">{r.trees}</td>
                  <td className="num">{r.entries}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">Keine Einsätze in diesem Zeitraum.</p>
      )}
      {logs.length ? (
        <details>
          <summary>Alle Einträge ({logs.length})</summary>
          <ul className="list">
            {logs.slice(0, 300).map((l) => (
              <li key={l.id} className="list-item small">
                <span style={{ width: 96 }}>{formatDate(l.date)}</span>
                <span style={{ flex: 1 }}>
                  {logTypeDef(l.type).label} · Baum {l.tree_label ?? l.short_id} · {l.meadow_name ?? 'ohne Fläche'}
                </span>
                <span className="muted">{[l.user_name, l.author].filter(Boolean).join(', ')}</span>
                <span>{l.duration_min ? `${l.duration_min} min` : ''}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
