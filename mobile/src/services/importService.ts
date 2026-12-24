import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import {
  BUILTIN_VARIETY_PREFIX,
  detectImportFormat,
  isValidShortId,
  isZipBytes,
  MEADOW_COLORS,
  normalizeSearch,
  parseBackupJson,
  parseBackupZip,
  parseImportDataset,
  pointInPolygon,
  SYNC_TABLES,
  type BackupPhotoBinary,
  type LatLng,
  type ParsedBackup,
  type ParsedImportDataset,
  type Species,
  type Variety,
} from '@pomokat/shared';
import { getDb, syncBuiltinVarieties } from '@/db/db';
import { listMeadows, listVarieties, setSetting } from '@/db/repo';
import { shortId, uuid } from '@/lib/id';
import { notifyChange } from '@/lib/store';
import { deletePhotoFile } from './photos';
import { syncNow } from './sync';
import { processUploadQueue } from './uploadQueue';

export type AnalyzedImportFile =
  | {
      kind: 'backup';
      formatLabel: string;
      filename: string;
      backup: ParsedBackup;
      photos: Map<string, BackupPhotoBinary> | null;
    }
  | {
      kind: 'dataset';
      formatLabel: string;
      filename: string;
      dataset: ParsedImportDataset;
    };

const FORMAT_LABELS: Record<ParsedImportDataset['format'], string> = {
  geojson: 'GeoJSON',
  csv: 'CSV-Tabelle',
  kml: 'KML (Google Earth / GIS)',
  gpx: 'GPX (GPS-Wegpunkte)',
};

function ensurePhotoDir(): Directory {
  const d = new Directory(Paths.document, 'photos');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

async function readPickedBytes(asset: DocumentPicker.DocumentPickerAsset): Promise<Uint8Array> {
  if (Platform.OS === 'web') {
    if (asset.file) {
      return new Uint8Array(await asset.file.arrayBuffer());
    }
    const res = await fetch(asset.uri);
    return new Uint8Array(await res.arrayBuffer());
  }
  const f = new File(asset.uri);
  return f.bytes();
}

/** Datei über den System-Auswahldialog öffnen und automatisch analysieren (ZIP, Backup-JSON, GeoJSON, CSV, KML, GPX). */
export async function pickAndAnalyzeImportFile(): Promise<AnalyzedImportFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    base64: false,
  });
  if (res.canceled || !res.assets?.[0]) return null;

  const asset = res.assets[0];
  const filename = asset.name || 'import';
  const bytes = await readPickedBytes(asset);
  if (!bytes.length) throw new Error('Die ausgewählte Datei ist leer.');

  if (isZipBytes(bytes) || filename.toLowerCase().endsWith('.zip')) {
    const { backup, photos } = parseBackupZip(bytes);
    return {
      kind: 'backup',
      formatLabel: 'ZIP-Komplettsicherung',
      filename,
      backup,
      photos,
    };
  }

  const text = new TextDecoder('utf-8').decode(bytes);
  const fmt = detectImportFormat(filename, text);
  if (fmt === 'backup-json') {
    const backup = parseBackupJson(text);
    return {
      kind: 'backup',
      formatLabel: 'JSON-Datensicherung',
      filename,
      backup,
      photos: null,
    };
  }

  const dataset = parseImportDataset(filename, text);
  return {
    kind: 'dataset',
    formatLabel: FORMAT_LABELS[dataset.format],
    filename,
    dataset,
  };
}

export type RestoreResult = {
  meadows: number;
  trees: number;
  logs: number;
  photosRestored: number;
};

/**
 * Stellt eine PomoKat-Sicherung (JSON oder ZIP inkl. Fotos) wieder her.
 * - `merge`: Vorhandene Daten behalten, fehlende ergänzen und neuere Stände übernehmen.
 * - `replace`: Lokalen Bestand komplett durch die Sicherung ersetzen.
 */
export async function restoreBackupToDb(
  backup: ParsedBackup,
  photoMap: Map<string, BackupPhotoBinary> | null,
  mode: 'merge' | 'replace',
): Promise<RestoreResult> {
  const db = await getDb();

  // 1. Eingebettete Fotodateien aus dem ZIP in den App-Fotospeicher schreiben
  const savedPhotoUris = new Map<string, string>();
  if (photoMap && photoMap.size > 0 && Platform.OS !== 'web') {
    const dir = ensurePhotoDir();
    for (const [photoId, item] of photoMap.entries()) {
      try {
        const dest = new File(dir, `${photoId}${item.ext || '.jpg'}`);
        dest.create({ overwrite: true });
        await dest.write(item.bytes);
        savedPhotoUris.set(photoId, dest.uri);
      } catch (e) {
        console.warn('[Restore] Fotodatei konnte nicht gespeichert werden', photoId, e);
      }
    }
  }

  if (mode === 'replace') {
    const oldPhotos = await db.getAllAsync<{ id: string; uri: string }>('SELECT id, uri FROM photos WHERE uri <> \'\'');
    for (const p of oldPhotos) {
      if (!savedPhotoUris.has(p.id) && p.uri) deletePhotoFile(p.uri);
    }
  }

  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    await db.withTransactionAsync(async () => {
      if (mode === 'replace') {
        for (const t of [...SYNC_TABLES].reverse()) {
          await db.runAsync(`DELETE FROM ${t} ${t === 'varieties' ? `WHERE id NOT LIKE '${BUILTIN_VARIETY_PREFIX}%'` : ''}`);
        }
      }

      const usedShortIds = new Set<string>(
        (await db.getAllAsync<{ short_id: string }>('SELECT short_id FROM trees')).map((r) => r.short_id.toLowerCase()),
      );

      for (const table of SYNC_TABLES) {
        const rows = backup.tables[table] ?? [];
        for (const rawRow of rows) {
          const row: Record<string, unknown> = { ...rawRow };
          const id = String(row.id);

          const existing =
            mode === 'merge'
              ? await db.getFirstAsync<{ id: string; updated_at: string; short_id?: string; uri?: string }>(
                  `SELECT id, updated_at${table === 'trees' ? ', short_id' : ''}${table === 'photos' ? ', uri' : ''} FROM ${table} WHERE id = ?`,
                  [id],
                )
              : null;

          if (table === 'trees') {
            if (existing?.short_id) {
              row.short_id = existing.short_id;
            } else {
              let sid = typeof row.short_id === 'string' ? row.short_id.toLowerCase() : '';
              if (!isValidShortId(sid) || usedShortIds.has(sid)) {
                sid = shortId();
                while (usedShortIds.has(sid)) sid = shortId();
              }
              usedShortIds.add(sid);
              row.short_id = sid;
            }
          }

          if (table === 'photos') {
            const restoredUri = savedPhotoUris.get(id);
            if (restoredUri) {
              row.uri = restoredUri;
              row.upload_status = Platform.OS === 'web' ? 'local_only' : 'pending';
            } else if (existing?.uri) {
              row.uri = existing.uri;
            } else {
              row.uri = '';
              row.upload_status = 'local_only';
            }
          }

          if (existing) {
            const incTs = String(row.updated_at ?? '');
            const locTs = String(existing.updated_at ?? '');
            const hasNewPhotoFile = table === 'photos' && savedPhotoUris.has(id) && !existing.uri;
            if (incTs < locTs && !hasNewPhotoFile) continue;

            const updateCols = Object.keys(row).filter((k) => k !== 'id');
            if (!updateCols.length) continue;
            await db.runAsync(
              `UPDATE ${table} SET ${updateCols.map((k) => `${k} = ?`).join(', ')}, dirty = '*', local_rev = local_rev + 1 WHERE id = ?`,
              [...updateCols.map((k) => (row[k] ?? null) as string | number | null), id],
            );
          } else {
            row.dirty = '*';
            row.local_rev = 1;
            const cols = Object.keys(row);
            await db.runAsync(
              `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
              cols.map((k) => (row[k] ?? null) as string | number | null),
            );
          }
        }
      }
    });
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }

  await syncBuiltinVarieties(db);
  await setSetting('onboardingDone', true, true);
  if (mode === 'replace') await setSetting('demoMeadowId', '', true);
  notifyChange();
  syncNow().catch(() => {});
  processUploadQueue().catch(() => {});

  return {
    meadows: backup.counts.meadows,
    trees: backup.counts.trees,
    logs: backup.counts.logs,
    photosRestored: savedPhotoUris.size,
  };
}

// ───────────────────────── Bestandsdaten-Import ─────────────────────────

export type CommitDatasetOptions = {
  /** 'auto' = aus Datei / Punkt-in-Polygon, 'none' = ohne Fläche, sonst feste meadowId. */
  targetMeadowId: 'auto' | 'none' | string;
  /** Vorhandene Bäume mit identischer Kurz-ID überspringen. */
  skipExistingShortIds: boolean;
};

export type CommitDatasetResult = {
  meadowsCreated: number;
  treesCreated: number;
  varietiesCreated: number;
  skippedDuplicates: number;
  fitPoints: LatLng[];
};

function buildVarietyMatcher(varieties: Variety[]) {
  const byExact = new Map<string, Variety>();
  const bySynonym = new Map<string, Variety | null>();

  for (const v of varieties) {
    byExact.set(`${v.species}:${normalizeSearch(v.name)}`, v);
    byExact.set(`*:${normalizeSearch(v.name)}`, v);
    if (v.synonyms) {
      for (const syn of v.synonyms.split(/[,;]/)) {
        const key = normalizeSearch(syn);
        if (!key) continue;
        // Nur eindeutige Synonyme automatisch zuordnen
        bySynonym.set(key, bySynonym.has(key) ? null : v);
      }
    }
  }

  return (name: string, species: Species): Variety | null => {
    const key = normalizeSearch(name);
    if (!key) return null;
    return byExact.get(`${species}:${key}`) ?? byExact.get(`*:${key}`) ?? bySynonym.get(key) ?? null;
  };
}

export async function commitDatasetImport(
  dataset: ParsedImportDataset,
  opts: CommitDatasetOptions,
): Promise<CommitDatasetResult> {
  const db = await getDb();
  const [existingMeadows, existingVarieties, existingShortRows] = await Promise.all([
    listMeadows(),
    listVarieties(),
    db.getAllAsync<{ short_id: string }>('SELECT short_id FROM trees WHERE deleted_at IS NULL'),
  ]);

  const activeShortIds = new Set(existingShortRows.map((r) => r.short_id.toLowerCase()));
  const allShortIds = new Set(
    (await db.getAllAsync<{ short_id: string }>('SELECT short_id FROM trees')).map((r) => r.short_id.toLowerCase()),
  );

  const matchVariety = buildVarietyMatcher(existingVarieties);
  const createdVarieties = new Map<string, string>(); // normName -> varietyId

  const meadowByName = new Map<string, { id: string; polygon: LatLng[] }>();
  const polygonMeadows: { id: string; polygon: LatLng[] }[] = [];
  for (const m of existingMeadows) {
    meadowByName.set(normalizeSearch(m.name), { id: m.id, polygon: m.polygon });
    if (m.polygon.length >= 3) polygonMeadows.push({ id: m.id, polygon: m.polygon });
  }

  // Nächste laufende Baumnummer je Fläche verfolgen
  const nextLabelByMeadow = new Map<string, number>();
  const labelRows = await db.getAllAsync<{ meadow_id: string | null; n: number | null }>(
    `SELECT meadow_id, MAX(CAST(label AS INTEGER)) AS n FROM trees
     WHERE deleted_at IS NULL AND label <> '' AND label NOT GLOB '*[^0-9]*' AND length(label) <= 9
     GROUP BY meadow_id`,
  );
  for (const r of labelRows) {
    nextLabelByMeadow.set(r.meadow_id ?? '__none__', r.n ?? 0);
  }
  const allocLabel = (meadowId: string | null) => {
    const key = meadowId ?? '__none__';
    const next = (nextLabelByMeadow.get(key) ?? 0) + 1;
    nextLabelByMeadow.set(key, next);
    return String(next);
  };

  let meadowsCreated = 0;
  let treesCreated = 0;
  let varietiesCreated = 0;
  let skippedDuplicates = 0;
  const fitPoints: LatLng[] = [];
  const ts = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    let colorIdx = existingMeadows.length;

    const insertMeadowRecord = async (name: string, polygon: LatLng[], notes: string | null, parcel: string | null, selfPick: boolean) => {
      const id = uuid();
      const color = MEADOW_COLORS[colorIdx++ % MEADOW_COLORS.length];
      await db.runAsync(
        `INSERT INTO meadows (id, name, notes, polygon, color, visibility, self_pick, parcel, created_at, updated_at, deleted_at, dirty, local_rev)
         VALUES (?, ?, ?, ?, ?, 'null', ?, ?, ?, ?, NULL, '*', 1)`,
        [id, name, notes, JSON.stringify(polygon), color, selfPick ? 1 : 0, parcel, ts, ts],
      );
      meadowsCreated++;
      const entry = { id, polygon };
      meadowByName.set(normalizeSearch(name), entry);
      if (polygon.length >= 3) {
        polygonMeadows.push(entry);
        fitPoints.push(...polygon);
      }
      return id;
    };

    // 1. Flächen aus der Datei anlegen (oder vorhandene ohne Polygon aktualisieren)
    for (const m of dataset.meadows) {
      const norm = normalizeSearch(m.name);
      const found = norm ? meadowByName.get(norm) : undefined;
      if (found) {
        if (found.polygon.length < 3 && m.polygon.length >= 3) {
          await db.runAsync(
            `UPDATE meadows SET polygon = ?, updated_at = ?, dirty = '*', local_rev = local_rev + 1 WHERE id = ?`,
            [JSON.stringify(m.polygon), ts, found.id],
          );
          found.polygon = m.polygon;
          polygonMeadows.push(found);
        }
        fitPoints.push(...m.polygon);
      } else {
        await insertMeadowRecord(m.name, m.polygon, m.notes, m.parcel, m.selfPick);
      }
    }

    // 2. Bäume + Sorten importieren
    for (const t of dataset.trees) {
      if (opts.skipExistingShortIds && t.shortId && activeShortIds.has(t.shortId.toLowerCase())) {
        skippedDuplicates++;
        continue;
      }

      let sid = t.shortId && isValidShortId(t.shortId) && !allShortIds.has(t.shortId) ? t.shortId : shortId();
      while (allShortIds.has(sid)) sid = shortId();
      allShortIds.add(sid);
      activeShortIds.add(sid);

      let meadowId: string | null = null;
      if (opts.targetMeadowId === 'none') {
        meadowId = null;
      } else if (opts.targetMeadowId !== 'auto') {
        meadowId = opts.targetMeadowId;
      } else {
        if (t.meadowName) {
          const norm = normalizeSearch(t.meadowName);
          const existing = norm ? meadowByName.get(norm) : undefined;
          if (existing) {
            meadowId = existing.id;
          } else if (norm) {
            meadowId = await insertMeadowRecord(t.meadowName, [], null, null, false);
          }
        }
        if (!meadowId && t.lat != null && t.lng != null) {
          const pt = { lat: t.lat, lng: t.lng };
          meadowId = polygonMeadows.find((pm) => pointInPolygon(pt, pm.polygon))?.id ?? null;
        }
      }

      const label = t.label || allocLabel(meadowId);
      const treeId = uuid();

      await db.runAsync(
        `INSERT INTO trees (
          id, short_id, meadow_id, label, lat, lng, position_source, gps_accuracy,
          planting_year, planting_year_estimated, stem_form, crown_form, rootstock,
          trunk_circumference_cm, trunk_height_cm, tree_height_m, crown_diameter_m,
          vitality, care_state, self_pick, sponsorship, notes, species, tree_status,
          created_at, updated_at, deleted_at, dirty, local_rev
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
        [
          treeId,
          sid,
          meadowId,
          label,
          t.lat,
          t.lng,
          t.positionSource,
          t.gpsAccuracy,
          t.plantingYear,
          t.plantingYearEstimated ? 1 : 0,
          t.stemForm ?? 'hochstamm',
          t.crownForm,
          t.rootstock,
          t.trunkCircumferenceCm,
          t.trunkHeightCm,
          t.treeHeightM,
          t.crownDiameterM,
          t.vitality,
          t.careState,
          t.selfPick == null ? null : t.selfPick ? 1 : 0,
          t.sponsorship,
          t.notes,
          t.species,
          t.treeStatus,
          ts,
          ts,
        ],
      );
      treesCreated++;
      if (t.lat != null && t.lng != null) fitPoints.push({ lat: t.lat, lng: t.lng });

      for (const [gIdx, g] of t.grafts.entries()) {
        let varietyId: string | null = null;
        if (g.varietyName) {
          const matched = matchVariety(g.varietyName, t.species);
          if (matched) {
            varietyId = matched.id;
          } else {
            const customKey = `${t.species}:${normalizeSearch(g.varietyName)}`;
            const prevCreated = createdVarieties.get(customKey);
            if (prevCreated) {
              varietyId = prevCreated;
            } else {
              const newVid = uuid();
              await db.runAsync(
                `INSERT INTO varieties (id, name, species, is_custom, created_at, updated_at, deleted_at, dirty, local_rev)
                 VALUES (?, ?, ?, 1, ?, ?, NULL, '*', 1)`,
                [newVid, g.varietyName, t.species, ts, ts],
              );
              createdVarieties.set(customKey, newVid);
              varietyId = newVid;
              varietiesCreated++;
            }
          }
        }

        const graftId = uuid();
        const isMain = gIdx === 0 ? 1 : g.isMain ? 1 : 0;
        await db.runAsync(
          `INSERT INTO grafts (
            id, tree_id, variety_id, working_name, graft_year, crown_section,
            status, determined_at, determined_by, determination_notes, is_main,
            created_at, updated_at, deleted_at, dirty, local_rev
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
          [
            graftId,
            treeId,
            varietyId,
            g.workingName,
            g.graftYear,
            g.crownSection,
            g.status,
            g.determinedAt,
            g.determinedBy,
            g.determinationNotes,
            isMain,
            ts,
            ts,
          ],
        );

        if (g.status !== 'unbestimmt' || g.determinedBy || g.determinationNotes) {
          await db.runAsync(
            `INSERT INTO determinations (
              id, tree_id, graft_id, date, determined_by, status, variety_id, notes,
              created_at, updated_at, deleted_at, dirty, local_rev
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '*', 1)`,
            [
              uuid(),
              treeId,
              graftId,
              g.determinedAt ?? ts.slice(0, 10),
              g.determinedBy,
              g.status,
              g.status === 'unbestimmt' ? null : varietyId,
              g.determinationNotes,
              ts,
              ts,
            ],
          );
        }
      }
    }
  });

  await setSetting('onboardingDone', true, true);
  notifyChange();
  syncNow().catch(() => {});

  return {
    meadowsCreated,
    treesCreated,
    varietiesCreated,
    skippedDuplicates,
    fitPoints,
  };
}
