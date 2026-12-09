import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatArea, formatDate, formatHarvest, isUuid, logTypeDef, participantsOf, speciesLabel, summarizeReport, type LogType } from '@pomokat/shared';
import { Icon } from '@/components/Icon';
import { requireUser } from '@/lib/auth/current';
import { meadowReportFor, reportPeriod } from '@/lib/data/export';
import { fmtNumber } from '@/lib/i18n';
import { PrintButton } from './PrintButton';

export const metadata = { title: 'Maßnahmennachweis' };

/**
 * Maßnahmennachweis je Fläche und Zeitraum (Förderanträge): Druckansicht mit
 * Flächenangaben, allen Einträgen und Summen je Maßnahme; dazu CSV-Download.
 */
export default async function ReportPage(props: PageProps<'/app/meadows/[id]/report'>) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!isUuid(id)) notFound();
  const sp = await props.searchParams;
  const year = new Date().getFullYear();
  const raw = { from: typeof sp.from === 'string' ? sp.from : `${year}-01-01`, to: typeof sp.to === 'string' ? sp.to : `${year}-12-31` };
  const { from, to } = reportPeriod(raw);
  const r = await meadowReportFor(user.id, id, from, to);
  if (!r) notFound();
  const { meadow: m, logs } = r;
  const summary = summarizeReport(logs);
  const totalMin = logs.reduce((s, l) => s + (l.duration_min ?? 0), 0);
  const csvHref = `/api/v1/export/meadow-report?${new URLSearchParams({ meadow: id, ...(from ? { from } : {}), ...(to ? { to } : {}) })}`;
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date) || (a.label ?? '').localeCompare(b.label ?? '', 'de', { numeric: true }));
  return (
    <div className="container page stack-lg report">
      <div className="no-print">
        <div className="crumbs">
          <Link href={`/app/meadows/${id}`}>{m.name}</Link> ›
        </div>
        <form className="row" action={`/app/meadows/${id}/report`}>
          <label className="row" style={{ gap: 6 }}>
            von <input type="date" className="input" name="from" defaultValue={from ?? ''} />
          </label>
          <label className="row" style={{ gap: 6 }}>
            bis <input type="date" className="input" name="to" defaultValue={to ?? ''} />
          </label>
          <button className="btn secondary compact">Anzeigen</button>
          <span style={{ flex: 1 }} />
          <a className="btn secondary compact" href={csvHref}>
            <Icon name="download" size={20} /> CSV
          </a>
          <PrintButton />
        </form>
      </div>
      <div>
        <h1 style={{ marginBottom: 4 }}>Maßnahmennachweis: {m.name}</h1>
        <p className="muted" style={{ margin: 0 }}>
          Zeitraum {from ? formatDate(from) : 'Anfang'} – {to ? formatDate(to) : 'heute'} · erstellt am {formatDate(new Date().toISOString())} mit PomoKat
        </p>
      </div>
      <dl className="report-kv">
        {m.parcel ? (
          <>
            <dt>Gemarkung / Flurstück</dt>
            <dd>{m.parcel}</dd>
          </>
        ) : null}
        {m.funding_program ? (
          <>
            <dt>Förderprogramm</dt>
            <dd>{m.funding_program}</dd>
          </>
        ) : null}
        {m.contract_number ? (
          <>
            <dt>Vertragsnummer</dt>
            <dd>{m.contract_number}</dd>
          </>
        ) : null}
        {m.managed_since ? (
          <>
            <dt>Bewirtschaftung seit</dt>
            <dd>{m.managed_since.length >= 10 ? formatDate(m.managed_since) : m.managed_since}</dd>
          </>
        ) : null}
        <dt>Größe</dt>
        <dd>{m.polygon.length >= 3 ? formatArea(m.area) : '–'}</dd>
        <dt>Bäume (lebend)</dt>
        <dd>{m.tree_count}</dd>
        <dt>Bewirtschafter/in</dt>
        <dd>{m.owner_name}</dd>
      </dl>
      {!m.parcel && !m.funding_program && m.role !== 'read' ? (
        <p className="hint no-print">
          Tipp: Flurstück, Förderprogramm und Vertragsnummer lassen sich unter <Link href={`/app/meadows/${id}/edit`}>Fläche bearbeiten</Link> eintragen.
        </p>
      ) : null}
      <section className="stack">
        <h2 style={{ margin: 0 }}>Summen je Maßnahme</h2>
        {summary.length ? (
          <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Maßnahme</th>
                <th className="num">Einträge</th>
                <th className="num">Bäume</th>
                <th className="num">Stunden</th>
                <th className="num">Menge (kg)</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((s) => (
                <tr key={s.type}>
                  <td>{s.label}</td>
                  <td className="num">{s.entries}</td>
                  <td className="num">{s.trees}</td>
                  <td className="num">{s.minutes ? fmtNumber(s.minutes / 60, 1) : '–'}</td>
                  <td className="num">{s.kg ? fmtNumber(s.kg, 1) : '–'}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <b>Gesamt</b>
                </td>
                <td className="num">
                  <b>{logs.length}</b>
                </td>
                <td className="num">
                  <b>{new Set(logs.map((l) => l.tree_id)).size}</b>
                </td>
                <td className="num">
                  <b>{totalMin ? fmtNumber(totalMin / 60, 1) : '–'}</b>
                </td>
                <td />
              </tr>
            </tbody>
          </table>
          </div>
        ) : (
          <p className="muted">Im Zeitraum wurden auf dieser Fläche keine Maßnahmen erfasst.</p>
        )}
      </section>
      {sorted.length ? (
        <section className="stack">
          <h2 style={{ margin: 0 }}>Einzelnachweis</h2>
          <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Datum</th>
                <th>Maßnahme</th>
                <th>Baum</th>
                <th>Sorten</th>
                <th className="num">Dauer</th>
                <th>Menge</th>
                <th>Beteiligte</th>
                <th>Notizen</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((l, i) => (
                <tr key={`${l.tree_id}-${l.date}-${i}`}>
                  <td>{formatDate(l.date)}</td>
                  <td>{logTypeDef(l.type as LogType).label}</td>
                  <td>
                    {l.label ?? l.short_id}
                    {l.species && l.species !== 'apfel' ? <span className="hint"> · {speciesLabel(l.species)}</span> : null}
                  </td>
                  <td>{l.varieties}</td>
                  <td className="num">{l.duration_min ? `${Math.round(l.duration_min)} min` : ''}</td>
                  <td>{formatHarvest(l)}</td>
                  <td>{participantsOf(l).join(', ')}</td>
                  <td>{l.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
      ) : null}
      <p className="hint">Vorher/Nachher-Fotos der Schnittmaßnahmen finden sich im Foto-Zeitstrahl des jeweiligen Baums.</p>
    </div>
  );
}
