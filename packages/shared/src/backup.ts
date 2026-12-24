import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

import { isValidShortId } from './ids';
import { JSON_FIELDS, META_FIELDS, SYNC_FIELDS, SYNC_TABLES, type SyncTable } from './sync';
import { isBuiltinVarietyId } from './varieties';

export type BackupTableRows = Record<SyncTable, Record<string, unknown>[]>;

export type BackupCounts = {
  meadows: number;
  trees: number;
  customVarieties: number;
  grafts: number;
  determinations: number;
  logs: number;
  photos: number;
  tasks: number;
  embeddedPhotoFiles: number;
};

export type ParsedBackup = {
  version: number;
  exportedAt: string | null;
  tables: BackupTableRows;
  /** Zuordnung photoId → relativer Dateipfad im ZIP-Archiv. */
  photoFiles: Record<string, string>;
  counts: BackupCounts;
};

export type BackupPhotoBinary = {
  id: string;
  /** Dateiendung mit Punkt, z. B. ".jpg". */
  ext: string;
  bytes: Uint8Array;
};

const INT_BOOL_FIELDS = new Set(['self_pick', 'is_main', 'is_custom', 'planting_year_estimated']);

function normalizeExt(ext: string): string {
  const clean = ext.trim().toLowerCase();
  if (!clean) return '.jpg';
  const withDot = clean.startsWith('.') ? clean : `.${clean}`;
  return /^\.[a-z0-9]{2,5}$/.test(withDot) ? withDot : '.jpg';
}

function toSqliteScalar(field: string, value: unknown): string | number | null {
  if (value === undefined || value === null) return null;
  if (JSON_FIELDS.has(field)) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return field === 'polygon' ? '[]' : null;
      try {
        JSON.parse(trimmed);
        return trimmed;
      } catch {
        return field === 'polygon' ? '[]' : null;
      }
    }
    return JSON.stringify(value);
  }
  if (INT_BOOL_FIELDS.has(field)) {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : 0;
    if (value === '1' || value === 'true') return 1;
    if (value === '0' || value === 'false') return 0;
    return null;
  }
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function normalizeRow(table: SyncTable, raw: unknown, fallbackNow: string): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const id = typeof src.id === 'string' ? src.id.trim() : '';
  if (!id) return null;
  if (table === 'varieties' && (isBuiltinVarietyId(id) || src.is_custom === 0 || src.is_custom === false)) return null;

  const allowed = [...SYNC_FIELDS[table], ...META_FIELDS];
  const out: Record<string, unknown> = { id };

  for (const key of allowed) {
    if (key in src) {
      out[key] = toSqliteScalar(key, src[key]);
    }
  }

  if (typeof out.created_at !== 'string' || !out.created_at) out.created_at = fallbackNow;
  if (typeof out.updated_at !== 'string' || !out.updated_at) out.updated_at = out.created_at;
  if (!('deleted_at' in out)) out.deleted_at = null;

  if (table === 'meadows') {
    if (typeof out.name !== 'string' || !out.name.trim()) out.name = 'Fläche';
    if (typeof out.polygon !== 'string' || !out.polygon) out.polygon = '[]';
    if (typeof out.color !== 'string' || !out.color) out.color = '#F2C14E';
    if (out.visibility == null) out.visibility = 'null';
    if (out.self_pick == null) out.self_pick = 0;
  } else if (table === 'varieties') {
    if (typeof out.name !== 'string' || !out.name.trim()) return null;
    if (typeof out.species !== 'string' || !out.species) out.species = 'apfel';
    out.is_custom = 1;
  } else if (table === 'trees') {
    if (typeof out.short_id !== 'string' || !isValidShortId(out.short_id.toLowerCase())) {
      out.short_id = typeof src.short_id === 'string' && src.short_id.trim() ? src.short_id.trim().slice(0, 12) : '';
    } else {
      out.short_id = out.short_id.toLowerCase();
    }
    if (typeof out.species !== 'string' || !out.species) out.species = 'apfel';
    if (typeof out.tree_status !== 'string' || !out.tree_status) out.tree_status = 'lebend';
    if (out.planting_year_estimated == null) out.planting_year_estimated = 0;
  } else if (table === 'grafts') {
    if (typeof out.tree_id !== 'string' || !out.tree_id) return null;
    if (typeof out.status !== 'string' || !out.status) out.status = 'unbestimmt';
    if (out.is_main == null) out.is_main = 0;
  } else if (table === 'determinations') {
    if (typeof out.tree_id !== 'string' || !out.tree_id || typeof out.graft_id !== 'string' || !out.graft_id) return null;
    if (typeof out.date !== 'string' || !out.date) out.date = String(out.created_at).slice(0, 10);
    if (typeof out.status !== 'string' || !out.status) out.status = 'unbestimmt';
  } else if (table === 'logs') {
    if (typeof out.tree_id !== 'string' || !out.tree_id) return null;
    if (typeof out.type !== 'string' || !out.type) out.type = 'sonstiges';
    if (typeof out.date !== 'string' || !out.date) out.date = String(out.created_at).slice(0, 10);
  } else if (table === 'photos') {
    if (typeof out.tree_id !== 'string' || !out.tree_id) return null;
    if (typeof out.kind !== 'string' || !out.kind) out.kind = 'allgemein';
    if (typeof out.taken_at !== 'string' || !out.taken_at) out.taken_at = out.created_at;
  } else if (table === 'tasks') {
    if ((typeof out.tree_id !== 'string' || !out.tree_id) && (typeof out.meadow_id !== 'string' || !out.meadow_id)) return null;
    if (typeof out.type !== 'string' || !out.type) out.type = 'sonstiges';
    if (typeof out.due !== 'string' || !out.due) out.due = String(out.created_at).slice(0, 10);
  }

  return out;
}

/** Prüft, ob ein JSON-Objekt eine PomoKat-Datensicherung ist. */
export function isPomoKatBackupObject(obj: unknown): obj is { app: string; version?: number; exported_at?: string; data: Record<string, unknown>; photo_files?: Record<string, string> } {
  if (!obj || typeof obj !== 'object') return false;
  const o = obj as Record<string, unknown>;
  return o.app === 'PomoKat' && !!o.data && typeof o.data === 'object' && !Array.isArray(o.data);
}

/** Liest und validiert eine PomoKat-JSON-Datensicherung (App v1 & Cloud v2). */
export function parseBackupJson(rawText: string): ParsedBackup {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(clean);
  } catch {
    throw new Error('Die Datei enthält kein gültiges JSON.');
  }
  if (!isPomoKatBackupObject(parsed)) {
    throw new Error('Keine gültige PomoKat-Datensicherung erkannt (Feld „app: PomoKat“ fehlt).');
  }

  const fallbackNow = typeof parsed.exported_at === 'string' && parsed.exported_at ? parsed.exported_at : new Date().toISOString();
  const tables: BackupTableRows = {
    meadows: [],
    varieties: [],
    trees: [],
    grafts: [],
    determinations: [],
    logs: [],
    photos: [],
    tasks: [],
  };

  for (const table of SYNC_TABLES) {
    const rawList = parsed.data[table];
    if (!Array.isArray(rawList)) continue;
    const seen = new Set<string>();
    for (const item of rawList) {
      const norm = normalizeRow(table, item, fallbackNow);
      if (!norm) continue;
      const id = norm.id as string;
      if (seen.has(id)) continue;
      seen.add(id);
      tables[table].push(norm);
    }
  }

  const photoFiles: Record<string, string> = {};
  if (parsed.photo_files && typeof parsed.photo_files === 'object') {
    for (const [k, v] of Object.entries(parsed.photo_files)) {
      if (typeof v === 'string' && v && !v.includes('..') && !v.startsWith('/')) {
        photoFiles[k] = v;
      }
    }
  }

  const activeCount = (rows: Record<string, unknown>[]) => rows.filter((r) => r.deleted_at == null).length;

  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    exportedAt: typeof parsed.exported_at === 'string' ? parsed.exported_at : null,
    tables,
    photoFiles,
    counts: {
      meadows: activeCount(tables.meadows),
      trees: activeCount(tables.trees),
      customVarieties: activeCount(tables.varieties),
      grafts: activeCount(tables.grafts),
      determinations: activeCount(tables.determinations),
      logs: activeCount(tables.logs),
      photos: activeCount(tables.photos),
      tasks: activeCount(tables.tasks),
      embeddedPhotoFiles: Object.keys(photoFiles).length,
    },
  };
}

/** Prüft anhand der Magic-Bytes (`PK\x03\x04`), ob es sich um ein ZIP-Archiv handelt. */
export function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05);
}

/**
 * Erzeugt ein Komplett-Backup als ZIP-Archiv:
 * - `backup.json` (komprimiert)
 * - `photos/<photoId>.<ext>` (unkomprimiert gespeichert, da JPEG/PNG/WebP bereits komprimiert sind).
 */
export function buildBackupZip(
  data: Record<string, unknown[]>,
  photos: readonly BackupPhotoBinary[],
  exportedAt = new Date().toISOString(),
): Uint8Array {
  const photoFiles: Record<string, string> = {};
  const entries: Zippable = {};

  for (const p of photos) {
    if (!p.id || !p.bytes?.length) continue;
    const ext = normalizeExt(p.ext);
    const relPath = `photos/${p.id}${ext}`;
    photoFiles[p.id] = relPath;
    entries[relPath] = [p.bytes, { level: 0 }];
  }

  const manifest = {
    app: 'PomoKat',
    version: 2,
    exported_at: exportedAt,
    photo_files: photoFiles,
    data,
  };
  entries['backup.json'] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];
  return zipSync(entries);
}

/** Entpackt ein PomoKat-Komplett-Backup (ZIP) inklusive aller enthaltenen Fotodateien. */
export function parseBackupZip(zipBytes: Uint8Array): { backup: ParsedBackup; photos: Map<string, BackupPhotoBinary> } {
  if (!isZipBytes(zipBytes)) {
    throw new Error('Die ausgewählte Datei ist kein gültiges ZIP-Archiv.');
  }
  let archive: Record<string, Uint8Array>;
  try {
    archive = unzipSync(zipBytes);
  } catch {
    throw new Error('Das ZIP-Archiv konnte nicht entpackt werden.');
  }

  const names = Object.keys(archive);
  const jsonEntry =
    names.find((n) => n === 'backup.json' || n.endsWith('/backup.json')) ??
    names.find((n) => n.toLowerCase().endsWith('.json') && !n.includes('__MACOSX'));

  if (!jsonEntry) {
    throw new Error('Im ZIP-Archiv wurde keine backup.json gefunden.');
  }

  const prefix = jsonEntry.endsWith('backup.json') ? jsonEntry.slice(0, -'backup.json'.length) : '';
  const backup = parseBackupJson(strFromU8(archive[jsonEntry]));
  const photos = new Map<string, BackupPhotoBinary>();

  // 1. Explizit im Manifest verzeichnete Fotodateien
  for (const [photoId, relPath] of Object.entries(backup.photoFiles)) {
    const entry = archive[prefix + relPath] ?? archive[relPath];
    if (!entry?.length) continue;
    const dot = relPath.lastIndexOf('.');
    const ext = dot >= 0 ? normalizeExt(relPath.slice(dot)) : '.jpg';
    photos.set(photoId, { id: photoId, ext, bytes: entry });
  }

  // 2. Fallback: Dateien unter photos/<photoId>.<ext>
  const knownPhotoIds = new Set(backup.tables.photos.map((p) => String(p.id)));
  for (const name of names) {
    const clean = prefix && name.startsWith(prefix) ? name.slice(prefix.length) : name;
    const m = /^photos\/([^/]+?)(\.[a-zA-Z0-9]{2,5})$/.exec(clean);
    if (!m) continue;
    const [, pid, rawExt] = m;
    if (!photos.has(pid) && knownPhotoIds.has(pid) && archive[name]?.length) {
      photos.set(pid, { id: pid, ext: normalizeExt(rawExt), bytes: archive[name] });
    }
  }

  backup.counts.embeddedPhotoFiles = photos.size;
  return { backup, photos };
}
