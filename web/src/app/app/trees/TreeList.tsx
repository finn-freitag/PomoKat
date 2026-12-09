'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';

import {
  isGoneStatus,
  matchesTreeFilter,
  matchesSearch,
  MONTHS_SHORT,
  notCutSince,
  speciesDef,
  speciesFilterOptions,
  type Damages,
  type SpeciesFilter,
} from '@pomokat/shared';
import { TreeRow, type TreeRowData } from '@/components/domain';
import { ExportLinks } from '@/components/ExportLinks';
import { Icon } from '@/components/Icon';
import { createTree } from '../actions';

type T = TreeRowData & { lat: number | null; graft_count: number; ripening_months: number[]; notes: string | null; variety_synonyms?: string | null; damages?: Damages | null; habitat?: string[] | null };

/** `withGone`: Filter zeigt auch abgegangene Bäume (sonst ausgeblendet, außer „Abgegangene anzeigen“). */
const FILTERS: { value: string; label: string; test: (t: T) => boolean; withGone?: boolean }[] = [
  { value: 'all', label: 'Alle', test: () => true },
  { value: 'undetermined', label: 'Bestimmung offen', test: (t) => t.worst_status === 'unbestimmt' || t.worst_status === 'verdacht' },
  { value: 'notCut3', label: '> 3 Jahre ohne Schnitt', test: (t) => notCutSince(t.last_cut, 3) },
  { value: 'noVariety', label: 'Ohne Sorte', test: (t) => t.graft_count === 0 },
  { value: 'noPosition', label: 'Ohne Position', test: (t) => t.lat == null },
  { value: 'selfPick', label: 'Selbstpflücken', test: (t) => t.pick_allowed },
  { value: 'shared', label: 'Geteilt mit mir', test: (t) => t.role !== 'owner' },
  { value: 'damaged', label: 'Mit Schäden', test: (t) => !!t.damages && Object.keys(t.damages).length > 0 },
  { value: 'habitat', label: 'Habitatbäume', test: (t) => !!t.habitat?.length },
  { value: 'replant', label: 'Nachpflanzung nötig', test: (t) => t.tree_status === 'abgaengig' || isGoneStatus(t.tree_status), withGone: true },
];

export function TreeList({ trees, initialFilter, initialMonth, initialSpecies = 'all' }: { trees: T[]; initialFilter: string; initialMonth: number | null; initialSpecies?: SpeciesFilter }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(FILTERS.some((f) => f.value === initialFilter) ? initialFilter : 'all');
  const [month, setMonth] = useState<number | null>(initialMonth && initialMonth >= 1 && initialMonth <= 12 ? initialMonth : null);
  const [species, setSpecies] = useState<SpeciesFilter>(initialSpecies);
  const [showGone, setShowGone] = useState(false);
  const speciesOptions = useMemo(() => {
    const o = speciesFilterOptions(trees);
    return species !== 'all' && !o.includes(species) ? [...o, species] : o;
  }, [trees, species]);
  const goneCount = useMemo(() => trees.filter((t) => isGoneStatus(t.tree_status)).length, [trees]);
  const [pending, start] = useTransition();
  // Hauptmonate plus alle vorkommenden Reifemonate – und immer der aktive Monat, damit er abwählbar ist
  const monthChips = useMemo(
    () => [...new Set([7, 8, 9, 10, 11, ...trees.flatMap((t) => t.ripening_months), ...(month ? [month] : [])])].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b),
    [trees, month],
  );
  const shown = useMemo(() => {
    const f = FILTERS.find((x) => x.value === filter)!;
    return trees.filter(
      (t) =>
        f.test(t) &&
        matchesTreeFilter(t, { species, showGone: showGone || f.withGone }) &&
        (month == null || t.ripening_months.includes(month)) &&
        matchesSearch(q, t.label, t.varieties, t.variety_synonyms, t.meadow_name, t.short_id, t.notes, t.owner_name),
    );
  }, [trees, q, filter, month, species, showGone]);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Bäume</h1>
        <div className="row">
          <ExportLinks compact />
          <Link className="btn compact" href="/app?place=1">
            <Icon name="map-marker-plus" size={20} /> Baum auf Karte setzen
          </Link>
          <button
            className="btn secondary compact"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await createTree({});
                if (r.ok && r.id) router.push(`/app/trees/${r.id}/edit?isNew=1`);
              })
            }>
            <Icon name="plus" size={20} /> Baum ohne Karte
          </button>
        </div>
      </div>
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Suchen: Nummer, Sorte, Fläche, ID …" aria-label="Bäume durchsuchen" />
      <div className="chips" role="group" aria-label="Filter">
        {FILTERS.map((f) => (
          <button key={f.value} className="chip" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>
      {speciesOptions.length ? (
        <div className="chips" role="group" aria-label="Obstart">
          <button className="chip" aria-pressed={species === 'all'} onClick={() => setSpecies('all')}>
            Alle Obstarten
          </button>
          {speciesOptions.map((sp) => (
            <button key={sp} className="chip" aria-pressed={species === sp} onClick={() => setSpecies(species === sp ? 'all' : sp)}>
              {speciesDef(sp).label}
            </button>
          ))}
        </div>
      ) : null}
      {goneCount ? (
        <label className="check">
          <input type="checkbox" checked={showGone} onChange={(e) => setShowGone(e.target.checked)} />
          <span>Abgegangene Bäume anzeigen ({goneCount})</span>
        </label>
      ) : null}
      <div className="row">
        <span className="muted small">Pflückreife im Monat:</span>
        <div className="chips">
          {monthChips.map((m) => (
            <button key={m} className="chip accent" aria-pressed={month === m} onClick={() => setMonth(month === m ? null : m)}>
              {MONTHS_SHORT[m - 1]}
            </button>
          ))}
        </div>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {shown.length} von {trees.length} Bäumen
      </p>
      {shown.length ? (
        <ul className="list">
          {shown.map((t) => (
            <li key={t.id}>
              <TreeRow t={t} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="card center muted">{trees.length ? 'Keine Treffer – Filter oder Suche anpassen.' : 'Noch keine Bäume. Setze deinen ersten Baum auf der Karte.'}</div>
      )}
    </div>
  );
}
