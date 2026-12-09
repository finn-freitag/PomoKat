'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';

import { formatArea, polygonArea, STATUS, type DeterminationStatus, type LatLng } from '@pomokat/shared';
import { Icon } from '@/components/Icon';
import { Map } from '@/components/map/Map';
import type { MapMode } from '@/components/map/LeafletMap';
import { createMeadow, createTree, updateRecord } from './actions';

export type DashTree = { id: string; lat: number | null; lng: number | null; label: string | null; status: DeterminationStatus | null; pick: boolean; varieties: string | null; meadow_name: string | null; owner_name: string; shared: boolean };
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
  const [selected, setSelected] = useState<string | null>(initialTask.kind === 'move' ? initialTask.treeId : null);
  const [statusFilter, setStatusFilter] = useState<DeterminationStatus | 'none' | null>(null);
  const [pickOnly, setPickOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const shownTrees = useMemo(
    () =>
      trees.filter((t) => {
        if (pickOnly && !t.pick) return false;
        if (statusFilter === 'none') return t.status == null;
        if (statusFilter) return t.status === statusFilter;
        return true;
      }),
    [trees, statusFilter, pickOnly],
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
      start(async () => finish(await updateRecord('trees', task.treeId, { lat: p.lat, lng: p.lng, position_source: 'manual', gps_accuracy: null })));
    } else setSelected(null);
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
            </div>
          </>
        ) : task.kind === 'draw' ? (
          <>
            <strong>
              {task.meadowId ? 'Umriss ändern' : 'Neue Fläche'}: Ecken auf die Karte klicken, verschieben per Ziehen, Rechtsklick entfernt eine Ecke. {draft.length >= 3 ? `(${formatArea(polygonArea(draft))})` : ''}
            </strong>
            <span style={{ flex: 1 }} />
            <button className="btn secondary compact" disabled={!draft.length} onClick={() => setDrawStart(draft.slice(0, -1))}>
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
            <i className="dot" style={{ background: '#E0A100' }} />
            Verdacht
          </span>
          <span>
            <i className="dot" style={{ background: '#2F5D1E' }} />
            gesichert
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
