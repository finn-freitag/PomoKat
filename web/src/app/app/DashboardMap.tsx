'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';

import { formatArea, isGoneStatus, matchesTreeFilter, polygonArea, speciesDef, speciesFilterOptions, STATUS, STATUS_MARKER_COLORS, type DeterminationStatus, type LatLng, type SpeciesFilter } from '@pomokat/shared';
import { Icon } from '@/components/Icon';
import { Map } from '@/components/map/Map';
import type { MapMode } from '@/components/map/LeafletMap';
import { createMeadow, createTree, moveTree, updateRecord } from './actions';

export type DashTree = { id: string; lat: number | null; lng: number | null; label: string | null; status: DeterminationStatus | null; pick: boolean; varieties: string | null; meadow_name: string | null; owner_name: string; shared: boolean; species: string; tree_status: string };
export type DashMeadow = { id: string; name: string; color: string; polygon: LatLng[]; shared: boolean; owner_name: string; canEdit: boolean };

type Task = { kind: 'none' } | { kind: 'draw'; meadowId?: string } | { kind: 'place' } | { kind: 'move'; treeId: string };

export function DashboardMap({
  trees,
  meadows,
  tileSource,
  customTileUrl,
  initialTask,
}: {
  trees: DashTree[];
  meadows: DashMeadow[];
  tileSource: string;
  customTileUrl: string;
  initialTask: Task;
}) {
  const router = useRouter();
  const [task, setTask] = useState<Task>(initialTask);
  const [draft, setDraft] = useState<LatLng[]>(() => (initialTask.kind === 'draw' && initialTask.meadowId ? (meadows.find((m) => m.id === initialTask.meadowId)?.polygon ?? []) : []));
  const [drawStart, setDrawStart] = useState<LatLng[]>(draft);
  const [drawRev, setDrawRev] = useState(0);
  const [selected, setSelected] = useState<string | null>(initialTask.kind === 'move' ? initialTask.treeId : null);
  const [statusFilter, setStatusFilter] = useState<DeterminationStatus | 'none' | null>(null);
  const [pickOnly, setPickOnly] = useState(false);
  const [species, setSpecies] = useState<SpeciesFilter>('all');
  const [showGone, setShowGone] = useState(false);
  const speciesOptions = useMemo(() => speciesFilterOptions(trees), [trees]);
  const hasGone = useMemo(() => trees.some((t) => isGoneStatus(t.tree_status)), [trees]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const shownTrees = useMemo(
    () =>
      trees.filter((t) => {
        if (t.id === selected) return true; // z. B. abgegangenen Baum verschieben
        if (!matchesTreeFilter(t, { species, showGone })) return false;
        if (pickOnly && !t.pick) return false;
        if (statusFilter === 'none') return t.status == null;
        if (statusFilter) return t.status === statusFilter;
        return true;
      }),
    [trees, statusFilter, pickOnly, species, showGone, selected],
  );
  const mapTrees = shownTrees
    .filter((t) => t.lat != null && t.lng != null)
    .map((t) => ({ id: t.id, lat: t.lat!, lng: t.lng!, label: t.label, status: t.status, pick: t.pick, selected: t.id === selected, title: t.varieties ?? undefined }));
  const sel = trees.find((t) => t.id === selected);
  const mode: MapMode = task.kind === 'draw' ? 'draw' : task.kind === 'place' || task.kind === 'move' ? 'place' : 'view';

  function finish(r: { ok: boolean; error?: string; id?: string }, then?: () => void) {
    if (!r.ok) setError(r.error ?? 'Fehler');
    else {
      setError(null);
      setTask({ kind: 'none' });
      setDraft([]);
      setDrawStart([]);
      then?.();
      router.refresh();
    }
  }

  function onMapClick(p: LatLng) {
    if (task.kind === 'place') {
      start(async () => {
        const r = await createTree({ lat: p.lat, lng: p.lng, position_source: 'manual' });
        finish(r, () => r.id && router.push(`/app/trees/${r.id}?isNew=1`));
      });
    } else if (task.kind === 'move') {
      start(async () => finish(await moveTree(task.treeId, p.lat, p.lng)));
    } else setSelected(null);
  }

  /** Letzte Ecke entfernen: Karte und Entwurf (Fläche, Speichern) gemeinsam zurücksetzen. */
  function undoLastVertex() {
    const next = draft.slice(0, -1);
    setDrawStart(next);
    setDraft(next);
    setDrawRev((r) => r + 1);
  }

  function saveDraw() {
    if (draft.length < 3) return setError('Bitte mindestens 3 Ecken setzen.');
    start(async () => {
      if (task.kind === 'draw' && task.meadowId) {
        const id = task.meadowId;
        finish(await updateRecord('meadows', id, { polygon: draft }), () => router.push(`/app/meadows/${id}`));
      } else {
        const r = await createMeadow(draft);
        finish(r, () => r.id && router.push(`/app/meadows/${r.id}/edit?isNew=1`));
      }
    });
  }

  return (
    <div className="stack">
      <div className="map-toolbar">
        {task.kind === 'none' ? (
          <>
            <button className="btn" onClick={() => setTask({ kind: 'place' })}>
              <Icon name="map-marker-plus" /> Baum setzen
            </button>
            <button
              className="btn secondary"
              onClick={() => {
                setDraft([]);
                setDrawStart([]);
                setTask({ kind: 'draw' });
              }}>
              <Icon name="vector-polygon" /> Fläche zeichnen
            </button>
            <span style={{ flex: 1 }} />
            <div className="chips" role="group" aria-label="Filter">
              {(['unbestimmt', 'verdacht', 'gesichert'] as const).map((s) => (
                <button key={s} className="chip" aria-pressed={statusFilter === s} onClick={() => setStatusFilter(statusFilter === s ? null : s)}>
                  {STATUS[s].label}
                </button>
              ))}
              <button className="chip" aria-pressed={statusFilter === 'none'} onClick={() => setStatusFilter(statusFilter === 'none' ? null : 'none')}>
                Ohne Sorte
              </button>
              <button className="chip accent" aria-pressed={pickOnly} onClick={() => setPickOnly(!pickOnly)}>
                <Icon name="hand-heart-outline" size={18} /> Selbstpflücken
              </button>
              {hasGone ? (
                <button className="chip" aria-pressed={showGone} onClick={() => setShowGone(!showGone)}>
                  Abgegangene
                </button>
              ) : null}
              {speciesOptions.length ? (
                <select className="input compact" style={{ width: 'auto', minHeight: 40 }} value={species} onChange={(e) => setSpecies(e.target.value as SpeciesFilter)} aria-label="Obstart">
                  <option value="all">Alle Obstarten</option>
                  {speciesOptions.map((sp) => (
                    <option key={sp} value={sp}>
                      {speciesDef(sp).label}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </>
        ) : task.kind === 'draw' ? (
          <>
            <strong>
              {task.meadowId ? 'Umriss ändern' : 'Neue Fläche'}: Ecken auf die Karte klicken, verschieben per Ziehen, Rechtsklick entfernt eine Ecke. {draft.length >= 3 ? `(${formatArea(polygonArea(draft))})` : ''}
            </strong>
            <span style={{ flex: 1 }} />
            <button className="btn secondary compact" disabled={!draft.length} onClick={undoLastVertex}>
              <Icon name="undo" size={20} /> Letzte Ecke
            </button>
            <button className="btn ghost compact" onClick={() => finish({ ok: true })}>
              Abbrechen
            </button>
            <button className="btn compact" disabled={pending || draft.length < 3} onClick={saveDraw}>
              <Icon name="check-bold" size={20} /> Speichern
            </button>
          </>
        ) : (
          <>
            <strong>{task.kind === 'place' ? 'Klicke auf den Stamm im Luftbild, um den Baum zu setzen.' : 'Klicke auf die neue Position des Baums.'}</strong>
            <span style={{ flex: 1 }} />
            <button className="btn ghost compact" onClick={() => finish({ ok: true })}>
              Abbrechen
            </button>
          </>
        )}
      </div>
      {error ? <div className="alert err">{error}</div> : null}
      <Map
        className="full"
        tileSource={tileSource}
        customTileUrl={customTileUrl}
        meadows={meadows}
        trees={mapTrees}
        mode={mode}
        drawStart={drawStart}
        drawRevision={drawRev}
        onDraw={setDraft}
        onMapClick={onMapClick}
        onTreeClick={(id) => setSelected(id)}
        onMeadowClick={(id) => router.push(`/app/meadows/${id}`)}
      />
      <div className="row-between">
        <div className="map-legend">
          <span>
            <i className="dot" style={{ background: '#fff', borderStyle: 'dashed' }} />
            ohne Sorte
          </span>
          <span>
            <i className="dot" style={{ background: '#fff' }} />
            unbestimmt
          </span>
          <span>
            <i className="dot" style={{ background: STATUS_MARKER_COLORS.verdacht }} />
            vermutet
          </span>
          <span>
            <i className="dot" style={{ background: STATUS_MARKER_COLORS.gesichert }} />
            gesichert
          </span>
          <span>
            <i className="dot" style={{ background: STATUS_MARKER_COLORS.nicht_bestimmbar }} />
            nicht bestimmbar / Sämling / Unterlage
          </span>
          <span>
            <i className="dot" style={{ background: '#B3261E', width: 10, height: 10 }} />
            Selbstpflücken
          </span>
        </div>
        <span className="muted small">
          {shownTrees.length} Bäume · {meadows.length} Flächen
        </span>
      </div>
      {sel ? (
        <div className="card row-between">
          <div>
            <div className="bold">
              Baum {sel.label ?? '?'} · {sel.varieties ?? 'Sorte noch nicht erfasst'}
            </div>
            <div className="muted small">
              {sel.meadow_name ?? 'ohne Fläche'}
              {sel.shared ? ` · geteilt von ${sel.owner_name}` : ''}
              {sel.pick ? ' · Selbstpflücken erlaubt' : ''}
            </div>
          </div>
          <div className="row">
            <button className="btn secondary compact" onClick={() => setTask({ kind: 'move', treeId: sel.id })}>
              <Icon name="crosshairs-gps" size={20} /> Verschieben
            </button>
            <Link className="btn compact" href={`/app/trees/${sel.id}`}>
              Öffnen <Icon name="chevron-right" size={20} />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
