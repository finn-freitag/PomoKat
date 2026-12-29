import { PHOTO_KINDS_V3 } from './constants';
import type { ReportMode } from './report';
import type { AccessRole } from './types';
import { BUILTIN_VARIETY_PREFIX, VARIETY_SEED } from './varieties';

/**
 * Sync-Protokoll zwischen App und PomoKat-Cloud.
 *
 * Verfahren (ausführlich in web/README.md):
 * - Jede Zeile hat eine UUID. Der Server vergibt bei jeder Änderung eine
 *   monoton steigende Änderungsnummer `server_seq`. Der Client merkt sich den
 *   höchsten gesehenen Wert als Cursor und holt beim Pull nur Neueres.
 * - Lokale Änderungen erkennt der Client über eine Liste geänderter Felder
 *   (`dirty`) und einen Revisionszähler (`local_rev`) je Zeile – nicht über
 *   Uhrzeiten (Uhrabweichung!).
 * - Konflikte: Last-Write-Wins pro Feld in der Reihenfolge, in der der Server
 *   die Änderungen erhält. Der Client schickt nur die geänderten Felder.
 *   Beim Pull behält der Client lokal geänderte, noch nicht hochgeladene
 *   Felder; sie überschreiben den Serverstand beim nächsten Push.
 * - Löschungen haben Vorrang: Eine gelöschte Zeile wird durch spätere
 *   Änderungen nicht wiederbelebt.
 * - Rechte prüft der Server bei jedem Push.
 */

export const SYNC_PROTOCOL_VERSION = 1;

/**
 * Datenstand des Clients: welche Felder und Enum-Werte er kennt. Unabhängig vom
 * Wire-Protokoll (SYNC_PROTOCOL_VERSION bleibt 1, damit neue Apps auch mit
 * älteren Servern synchronisieren). Die App sendet ihn beim Pull
 * (`?data_version=`) und Push (`data_version`); fehlt er, gilt 1.
 *  - 1: App ≤ 1.1.0 – Status nur unbestimmt/verdacht/gesichert, Sorten 1–31
 *  - 2: Obstart, Baumzustand, Maße, Schäden, Habitat, neue Bestimmungsstatus
 *  - 3: Tabellen determinations (Bestimmungshistorie) und tasks (Pflegeplanung),
 *       Bestimmungs-Fotoarten, Erntemenge mit Einheit, Blütezeit/Ploidie,
 *       Förder-/Flächenangaben
 * Für ältere Clients bildet der Server unbekannte Werte nur in der Pull-Antwort
 * auf sichere Werte ab (downgradePulledRow) und verhindert, dass diese
 * Ersatzwerte beim Push die echten Daten überschreiben (protectLegacyPush).
 */
export const SYNC_DATA_VERSION = 3;

/** Bestimmungsstatus, die Clients mit Datenstand 1 kennen (andere Werte bringen sie zum Absturz). */
export const LEGACY_V1_STATUSES: readonly string[] = ['unbestimmt', 'verdacht', 'gesichert'];
/** Höchste mitgelieferte Sorten-Nr., die Clients mit Datenstand 1 kennen. */
export const LEGACY_V1_MAX_BUILTIN = 31;

/** Tabellen, die erst ab Datenstand 3 existieren (älteren Clients nie liefern). */
export const SYNC_TABLES_V3: readonly string[] = ['determinations', 'tasks'];

/** Tabellen, die ein Client mit diesem Datenstand kennt. */
export function syncTablesFor(dataVersion: number): SyncTable[] {
  return SYNC_TABLES.filter((t) => dataVersion >= 3 || !SYNC_TABLES_V3.includes(t));
}

/** Datenstand aus Anfrageparameter/Body lesen (fehlend oder ungültig = 1). */
export function parseDataVersion(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : 1;
}

function builtinNumber(id: unknown): number | null {
  if (typeof id !== 'string' || !id.startsWith(BUILTIN_VARIETY_PREFIX)) return null;
  const n = Number(id.slice(BUILTIN_VARIETY_PREFIX.length));
  return Number.isInteger(n) ? n : null;
}

/** Name einer mitgelieferten Sorte, die ein Client mit Datenstand 1 nicht kennt (sonst null). */
function unknownBuiltinName(varietyId: unknown): string | null {
  const n = builtinNumber(varietyId);
  if (n == null || n <= LEGACY_V1_MAX_BUILTIN) return null;
  return VARIETY_SEED.find((v) => v.id === varietyId)?.name ?? null;
}

/**
 * Pull-Antwort für ältere Clients entschärfen (verändert nur die Kopie):
 *  - neue Bestimmungsstatus → 'unbestimmt' (alte Apps lesen STATUS[x] ohne Rückfall)
 *  - mitgelieferte Sorte, die die alte App nicht kennt → Sortenname als
 *    Arbeitsname (sofern keiner gesetzt ist), damit sie lesbar bleibt
 * Neue Felder brauchen keine Abbildung: Clients übernehmen nur die Felder
 * ihrer eigenen SYNC_FIELDS-Liste.
 */
export function downgradePulledRow<T extends Record<string, unknown>>(table: SyncTable, row: T, dataVersion: number): T {
  // Datenstand < 3: neue Bestimmungs-Fotoarten als „Frucht“ (alte Apps zeigen sonst den Rohwert)
  if (dataVersion < 3 && table === 'photos' && typeof row.kind === 'string' && (PHOTO_KINDS_V3 as readonly string[]).includes(row.kind)) {
    return { ...row, kind: 'frucht' };
  }
  if (dataVersion >= 2 || table !== 'grafts') return row;
  const out: Record<string, unknown> = { ...row };
  if (typeof out.status === 'string' && !LEGACY_V1_STATUSES.includes(out.status)) out.status = 'unbestimmt';
  const name = unknownBuiltinName(out.variety_id);
  if (name && (out.working_name == null || out.working_name === '')) out.working_name = name;
  return out as T;
}

/**
 * Push eines älteren Clients: Felder entfernen, die nur den Ersatzwert aus
 * downgradePulledRow zurückschicken (sonst würde z. B. „Sämling“ beim nächsten
 * Speichern in der alten App zu „unbestimmt“). Eine echte Änderung (anderer
 * Wert) wird normal übernommen.
 */
export function protectLegacyPush(
  table: SyncTable,
  fields: Record<string, unknown>,
  existing: Record<string, unknown> | null,
  dataVersion: number,
): Record<string, unknown> {
  if (dataVersion < 3 && table === 'photos' && existing && fields.kind === 'frucht' && (PHOTO_KINDS_V3 as readonly string[]).includes(existing.kind as string)) {
    const out = { ...fields };
    delete out.kind;
    return out;
  }
  if (dataVersion >= 2 || table !== 'grafts' || !existing) return fields;
  const out = { ...fields };
  const stored = existing.status;
  if ('status' in out && typeof stored === 'string' && !LEGACY_V1_STATUSES.includes(stored) && out.status === 'unbestimmt') delete out.status;
  if ('working_name' in out && (existing.working_name == null || existing.working_name === '')) {
    const name = unknownBuiltinName(existing.variety_id);
    if (name && out.working_name === name) delete out.working_name;
  }
  return out;
}

/** Höchstzahl an Änderungen, die der Server pro Push-Anfrage annimmt. */
export const MAX_PUSH = 1000;
/** Paketgröße, in der die App pusht (deutlich unter MAX_PUSH). */
export const PUSH_BATCH_SIZE = 500;

/**
 * Referenzen auf andere Sync-Zeilen (Feld → Tabelle). Eine Kind-Zeile darf erst
 * hochgeladen werden, wenn die referenzierte Zeile auf dem Server existiert
 * (bzw. im selben Paket davor steht) – sonst verwirft der Server die
 * Verknüpfung oder meldet 'retry'.
 */
export const SYNC_REFS: Record<SyncTable, readonly (readonly [string, SyncTable])[]> = {
  meadows: [],
  varieties: [],
  trees: [['meadow_id', 'meadows']],
  grafts: [['tree_id', 'trees'], ['variety_id', 'varieties']],
  determinations: [['tree_id', 'trees'], ['graft_id', 'grafts'], ['variety_id', 'varieties']],
  logs: [['tree_id', 'trees'], ['graft_id', 'grafts']],
  photos: [['tree_id', 'trees'], ['graft_id', 'grafts'], ['log_id', 'logs']],
  tasks: [['tree_id', 'trees'], ['meadow_id', 'meadows'], ['done_log_id', 'logs']],
};

/** Reihenfolge = Abhängigkeiten (Eltern vor Kindern). */
export const SYNC_TABLES = ['meadows', 'varieties', 'trees', 'grafts', 'determinations', 'logs', 'photos', 'tasks'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

/** Felder, die ein Client je Tabelle schreiben darf (zusätzlich created_at/updated_at/deleted_at). */
export const SYNC_FIELDS: Record<SyncTable, readonly string[]> = {
  meadows: [
    'name', 'notes', 'owner_info', 'polygon', 'color', 'visibility', 'self_pick',
    // Datenstand 3
    'parcel', 'funding_program', 'contract_number', 'managed_since',
  ],
  varieties: ['name', 'synonyms', 'ripening_month', 'eating_ripeness', 'taste', 'usage', 'species', 'notes', 'bloom', 'ploidy'],
  trees: [
    'short_id', 'meadow_id', 'label', 'lat', 'lng', 'position_source', 'gps_accuracy', 'planting_year', 'stem_form',
    'crown_form', 'rootstock', 'notes', 'sponsorship', 'visibility', 'self_pick',
    // Datenstand 2
    'species', 'tree_status', 'status_date', 'vitality', 'care_state', 'trunk_circumference_cm', 'trunk_height_cm',
    'tree_height_m', 'crown_diameter_m', 'measured_at', 'planting_year_estimated', 'damages', 'habitat',
  ],
  grafts: [
    'tree_id', 'variety_id', 'working_name', 'graft_year', 'crown_section', 'status', 'determined_at', 'determined_by',
    'determination_notes', 'is_main',
  ],
  determinations: ['tree_id', 'graft_id', 'date', 'determined_by', 'status', 'variety_id', 'method', 'sample_count', 'notes'],
  logs: ['tree_id', 'graft_id', 'type', 'date', 'bonitur', 'kg', 'duration_min', 'notes', 'author', 'amount', 'unit'],
  photos: ['tree_id', 'graft_id', 'log_id', 'kind', 'taken_at', 'caption'],
  tasks: ['tree_id', 'meadow_id', 'type', 'due', 'notes', 'done_at', 'done_log_id'],
};

export const META_FIELDS = ['created_at', 'updated_at', 'deleted_at'] as const;

/** Felder, die als JSON (Objekt/Array) übertragen werden. In SQLite als Text gespeichert. */
export const JSON_FIELDS = new Set(['polygon', 'visibility', 'damages', 'habitat']);

export type Dirty = '*' | string[] | null;

/** Liest die gespeicherte dirty-Spalte ('*' = ganze Zeile neu, sonst JSON-Liste). */
export function parseDirty(s: string | null | undefined): Dirty {
  if (!s) return null;
  if (s === '*') return '*';
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) && v.length ? v.map(String) : null;
  } catch {
    return '*';
  }
}

export function serializeDirty(d: Dirty): string | null {
  if (!d) return null;
  if (d === '*') return '*';
  return d.length ? JSON.stringify([...new Set(d)].sort()) : null;
}

/** Fügt geänderte Felder hinzu. */
export function addDirty(prev: Dirty, fields: string[]): Dirty {
  if (prev === '*') return '*';
  const set = new Set(prev ?? []);
  for (const f of fields) if (f !== 'updated_at' && f !== 'id') set.add(f);
  return set.size ? [...set].sort() : prev;
}

export type PushChange = {
  table: SyncTable;
  id: string;
  /** Nur geänderte Felder (bzw. alle bei neuen Zeilen). JSON-Felder als Objekt. */
  fields: Record<string, unknown>;
};

/**
 * - ok: übernommen
 * - deleted: Zeile ist auf dem Server gelöscht (Löschung hat Vorrang)
 * - forbidden / invalid: Änderung abgelehnt, Client verwirft sie
 * - retry: Elternzeile (z. B. der Baum) ist dem Server noch unbekannt – der
 *   Client behält die Änderung und schickt sie später erneut.
 *   Ältere Apps kennen 'retry' nicht und behandeln es wie 'invalid' (wie zuvor).
 */
export type PushStatus = 'ok' | 'deleted' | 'forbidden' | 'invalid' | 'retry';

/** Soll der Client eine abgelehnte Änderung behalten und später erneut senden? */
export function isRetryResult(r: Pick<PushResult, 'status' | 'message'>): boolean {
  // 'invalid' + „Baum unbekannt“: Antwort älterer Server-Versionen auf denselben Fall
  return r.status === 'retry' || (r.status === 'invalid' && r.message === PARENT_UNKNOWN_MESSAGE);
}

export const PARENT_UNKNOWN_MESSAGE = 'Baum unbekannt';

export type PushResult = {
  table: SyncTable;
  id: string;
  status: PushStatus;
  server_seq?: number;
  /** Vom Server korrigierte Werte, z. B. neue short_id nach Kollision. */
  fix?: Record<string, unknown>;
  message?: string;
};

export type PushRequest = { protocol: number; data_version?: number; changes: PushChange[] };
export type PushResponse = { results: PushResult[] };

/**
 * Eine Zeile beim Pull. Enthält alle Sync-Felder plus Server-Metadaten:
 * server_seq, owner_id, role (meadows/trees), created_by/user_name (grafts/logs/photos),
 * has_file (photos), is_custom (varieties).
 */
export type PulledRow = Record<string, unknown> & {
  id: string;
  server_seq: number;
  deleted_at: string | null;
  owner_id?: string;
  role?: AccessRole;
};

export type PullResponse = {
  /** true: Zugriffsrechte haben sich geändert – Client muss ab Cursor 0 komplett neu holen. */
  reset?: boolean;
  changes: { table: SyncTable; row: PulledRow }[];
  cursor: number;
  more: boolean;
  access_hash: string;
  /** Anzeigenamen der beteiligten Nutzer (Eigentümer geteilter Daten, Autoren). */
  users: Record<string, { username: string; display_name: string }>;
};

/**
 * Pull-Merge pro Feld: Welche Werte einer eingehenden Zeile übernimmt der Client?
 * - Server-Löschung gewinnt immer.
 * - Lokal geänderte (dirty) Felder bleiben erhalten, alle anderen kommen vom Server.
 * - '*' (lokal neu/komplett geändert): nur Löschung und Server-Metadaten übernehmen.
 */
export function mergeIncoming(
  table: SyncTable,
  incoming: Record<string, unknown>,
  local: { dirty: Dirty } | null,
): { action: 'insert' | 'update' | 'delete' | 'skip'; fields: Record<string, unknown> } {
  const deleted = incoming.deleted_at != null;
  if (!local) {
    if (deleted) return { action: 'skip', fields: {} };
    return { action: 'insert', fields: pick(incoming, [...SYNC_FIELDS[table], ...META_FIELDS]) };
  }
  if (deleted) return { action: 'delete', fields: { deleted_at: incoming.deleted_at, updated_at: incoming.updated_at } };
  const dirty = local.dirty;
  if (dirty === '*') return { action: 'update', fields: {} };
  const keep = new Set(dirty ?? []);
  const fields = pick(
    incoming,
    [...SYNC_FIELDS[table], 'updated_at'].filter((f) => !keep.has(f)),
  );
  return { action: 'update', fields };
}

function pick(o: Record<string, unknown>, keys: readonly string[]) {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in o) out[k] = o[k];
  return out;
}

/** Auth-API (App-Login). */
export type LoginRequest = { identifier: string; password: string; device_name?: string };
export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  /** Sekunden bis zum Ablauf des Access-Tokens. */
  expires_in: number;
  user: AccountInfo;
};

export type AccountInfo = {
  id: string;
  username: string;
  display_name: string;
  email: string;
};

export type InstanceInfo = {
  name: string;
  version: string;
  signup_enabled: boolean;
  signup_url: string;
  protocol: number;
  /** Datenstand des Servers (fehlt bei älteren Servern = 1). */
  data_version?: number;
  /** So nimmt die Instanz Meldungen an (fehlt bei älteren Servern: Melden wird nicht unterstützt). */
  report_mode?: ReportMode;
  /** Meldeadresse, nur bei report_mode „mail“ (die App öffnet dann das Mailprogramm). */
  report_email?: string;
  /** true = Nutzungsbedingungen unter /nutzungsbedingungen hinterlegt (fehlt bei älteren Servern). */
  terms?: boolean;
  /** true = Personen lassen sich blockieren, /api/v1/blocks (fehlt bei älteren Servern). */
  blocking?: boolean;
};

/**
 * Stellt ein Push-Paket zusammen. Zeilen werden in SYNC_TABLES-Reihenfolge
 * angeboten (Eltern vor Kindern). Eine Zeile, die auf eine lokal neue, noch
 * nicht hochgeladene Elternzeile verweist, wird nur aufgenommen, wenn diese
 * im selben Paket davor steht – sonst wird sie zurückgestellt und in einer
 * späteren Runde gesendet (nachdem die Eltern angekommen sind).
 */
export class PushBatchBuilder {
  readonly changes: PushChange[] = [];
  private readonly keys = new Set<string>();

  /**
   * @param pending je Tabelle die IDs lokal neuer Zeilen, die noch auf dem
   *   Server fehlen (dirty und ohne server_seq)
   * @param max Paketgröße
   * @param skip Schlüssel `table:id`, die in diesem Lauf nicht mehr gesendet werden
   */
  constructor(
    private readonly pending: Partial<Record<SyncTable, ReadonlySet<string>>>,
    readonly max: number = PUSH_BATCH_SIZE,
    private readonly skip: ReadonlySet<string> = new Set(),
  ) {}

  get full(): boolean {
    return this.changes.length >= this.max;
  }

  /** Fehlt eine Elternzeile noch auf dem Server (und steht nicht im Paket)? */
  waitsForParent(change: PushChange): boolean {
    for (const [field, ref] of SYNC_REFS[change.table]) {
      const v = change.fields[field];
      if (typeof v !== 'string' || !v) continue;
      if (this.pending[ref]?.has(v) && !this.keys.has(`${ref}:${v}`)) return true;
    }
    return false;
  }

  offer(change: PushChange): 'added' | 'deferred' | 'skipped' | 'full' {
    if (this.full) return 'full';
    const key = `${change.table}:${change.id}`;
    if (this.skip.has(key) || this.keys.has(key)) return 'skipped';
    if (this.waitsForParent(change)) return 'deferred';
    this.changes.push(change);
    this.keys.add(key);
    return 'added';
  }
}
