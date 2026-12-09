import type { DeterminationStatus } from './types';

/**
 * Bestimmungshistorie: Mehrere Bestimmungen je Sorte am Baum (Vorbestimmung,
 * Belegfrüchte, Bestätigung durch weitere Pomologen …). Der aktuelle Stand am
 * Baum (grafts.status, determined_at, determined_by, determination_notes,
 * variety_id) wird beim Speichern aus der maßgeblichen Bestimmung abgeleitet –
 * so bleiben Filter, Karte, öffentliche Seiten und ältere Apps unverändert.
 */

export type DeterminationLike = {
  id: string;
  date: string;
  status: string;
  determined_by: string | null;
  variety_id: string | null;
  notes: string | null;
  created_at?: string;
  deleted_at?: string | null;
};

/** Neueste zuerst (Datum, dann Anlagezeitpunkt). */
export function sortDeterminations<T extends DeterminationLike>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id.localeCompare(a.id));
}

/**
 * Maßgebliche Bestimmung: die jüngste mit Ergebnis (Status ≠ „unbestimmt“).
 * Einträge ohne Ergebnis (z. B. „Belegfrüchte an X gesendet“) sind
 * Verlaufsschritte und ändern den Stand nur, wenn es noch kein Ergebnis gibt.
 * Gelöschte Einträge zählen nicht.
 */
export function currentDetermination<T extends DeterminationLike>(list: readonly T[]): T | null {
  const alive = sortDeterminations(list.filter((d) => !d.deleted_at));
  return alive.find((d) => d.status !== 'unbestimmt') ?? alive[0] ?? null;
}

export type GraftDeterminationFields = {
  status: DeterminationStatus;
  determined_at: string | null;
  determined_by: string | null;
  determination_notes: string | null;
  variety_id?: string | null;
};

/**
 * Felder der Sorte am Baum aus der Historie. Ohne Bestimmungen: unbestimmt.
 * `variety_id` nur, wenn gerade die Bestimmung `savedId` gespeichert wurde, sie
 * maßgeblich ist und eine Sorte nennt – sonst bleibt die Sortenzuordnung (z. B.
 * eine spätere Korrektur im Formular oder ein Arbeitsname) unverändert.
 */
export function graftFieldsFromDeterminations(list: readonly DeterminationLike[], savedId?: string): GraftDeterminationFields {
  const cur = currentDetermination(list);
  if (!cur) return { status: 'unbestimmt', determined_at: null, determined_by: null, determination_notes: null };
  const out: GraftDeterminationFields = {
    status: cur.status as DeterminationStatus,
    determined_at: cur.date,
    determined_by: cur.determined_by,
    determination_notes: cur.notes,
  };
  if (savedId && cur.id === savedId && cur.variety_id) out.variety_id = cur.variety_id;
  return out;
}

/**
 * Feste ID der aus den bisherigen Feldern übernommenen Bestimmung (Migration):
 * gleich in App und Cloud, damit die Übernahme nicht doppelt entsteht.
 * Entspricht SQL `'de7e' || substr(id, 5)`.
 */
export const legacyDeterminationId = (graftId: string) => `de7e${graftId.slice(4)}`;

/** SQL-Bedingung: Hat die Sorte am Baum bisherige Bestimmungsangaben, die in die Historie übernommen werden? */
export const LEGACY_DETERMINATION_WHERE = `(status <> 'unbestimmt' OR determined_by IS NOT NULL OR determined_at IS NOT NULL OR determination_notes IS NOT NULL)`;

/**
 * App (SQLite): bisherige Bestimmungsangaben als erste Bestimmung übernehmen –
 * gleiche ID wie in der Cloud-Migration. Nur noch nicht hochgeladene Sorten
 * (server_seq IS NULL) werden als neu markiert (dirty = '*'); für schon
 * synchronisierte Sorten liefert der anschließende Voll-Abgleich die Zeile der
 * Cloud (sonst könnte eine dort inzwischen bearbeitete Bestimmung überschrieben
 * oder eine fremde, nur lesbare mit „nicht erlaubt“ abgelehnt werden).
 * Verweise auf lokal fehlende Bäume/Sorten (beim Abgleich ohne Fremdschlüssel-
 * prüfung möglich) werden ausgelassen, damit die Migration nie scheitert.
 */
export const APP_LEGACY_DETERMINATIONS_SQL = `INSERT OR IGNORE INTO determinations
  (id, tree_id, graft_id, date, determined_by, status, variety_id, notes, created_at, updated_at, deleted_at, owner_id, created_by, user_name, dirty, local_rev)
SELECT 'de7e' || substr(g.id, 5), g.tree_id, g.id, COALESCE(g.determined_at, substr(g.created_at, 1, 10)), g.determined_by, g.status,
  CASE WHEN g.status <> 'unbestimmt' AND EXISTS (SELECT 1 FROM varieties v WHERE v.id = g.variety_id) THEN g.variety_id END,
  g.determination_notes, g.created_at, g.updated_at, NULL,
  g.owner_id, g.created_by, g.user_name, CASE WHEN g.server_seq IS NULL THEN '*' END, CASE WHEN g.server_seq IS NULL THEN 1 ELSE 0 END
FROM grafts g
WHERE g.deleted_at IS NULL AND EXISTS (SELECT 1 FROM trees t WHERE t.id = g.tree_id)
  AND (g.status <> 'unbestimmt' OR g.determined_by IS NOT NULL OR g.determined_at IS NOT NULL OR g.determination_notes IS NOT NULL)`;

/** App-Migration v5 (SQLite): neue Spalten und Tabellen für Datenstand 3 (ohne Datenübernahme). */
export const APP_MIGRATION_V5_SQL = `
  ALTER TABLE meadows ADD COLUMN parcel TEXT;
  ALTER TABLE meadows ADD COLUMN funding_program TEXT;
  ALTER TABLE meadows ADD COLUMN contract_number TEXT;
  ALTER TABLE meadows ADD COLUMN managed_since TEXT;
  ALTER TABLE varieties ADD COLUMN bloom TEXT;
  ALTER TABLE varieties ADD COLUMN ploidy INTEGER;
  ALTER TABLE logs ADD COLUMN amount REAL;
  ALTER TABLE logs ADD COLUMN unit TEXT;

  CREATE TABLE IF NOT EXISTS determinations (
    id TEXT PRIMARY KEY NOT NULL,
    tree_id TEXT NOT NULL REFERENCES trees(id),
    graft_id TEXT NOT NULL REFERENCES grafts(id),
    date TEXT NOT NULL,
    determined_by TEXT,
    status TEXT NOT NULL DEFAULT 'unbestimmt',
    variety_id TEXT REFERENCES varieties(id),
    method TEXT,
    sample_count INTEGER,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    server_seq INTEGER,
    dirty TEXT,
    local_rev INTEGER NOT NULL DEFAULT 0,
    owner_id TEXT,
    created_by TEXT,
    user_name TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_determinations_graft ON determinations(graft_id, date);
  CREATE INDEX IF NOT EXISTS idx_determinations_dirty ON determinations(dirty) WHERE dirty IS NOT NULL;

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    tree_id TEXT REFERENCES trees(id),
    meadow_id TEXT REFERENCES meadows(id),
    type TEXT NOT NULL,
    due TEXT NOT NULL,
    notes TEXT,
    done_at TEXT,
    done_log_id TEXT REFERENCES logs(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    server_seq INTEGER,
    dirty TEXT,
    local_rev INTEGER NOT NULL DEFAULT 0,
    owner_id TEXT,
    created_by TEXT,
    user_name TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(due) WHERE deleted_at IS NULL;
  CREATE INDEX IF NOT EXISTS idx_tasks_dirty ON tasks(dirty) WHERE dirty IS NOT NULL;
`;
