import * as SQLite from 'expo-sqlite';

import {
  APP_LEGACY_DETERMINATIONS_SQL,
  APP_MIGRATION_V5_SQL,
  BUILTIN_VARIETY_UPSERT_SQL,
  builtinVarietyUpsertParams,
  VARIETY_SEED,
  varietySeedFingerprint,
} from '@pomokat/shared';

/**
 * Lokale Offline-Datenbank. Schema-Versionen werden über PRAGMA user_version
 * migriert. Alle Datentabellen besitzen Sync-Spalten (updated_at, deleted_at),
 * damit die spätere Cloud-Synchronisation Änderungen seit dem letzten Abgleich
 * ermitteln kann.
 */

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('pomokat.db');
      await migrate(db);
      await syncBuiltinVarieties(db);
      return db;
    })();
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

const SYNC_COLS = `
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
`;

const MIGRATIONS: ((db: SQLite.SQLiteDatabase) => Promise<void>)[] = [
  // v1 – Grundschema
  async (db) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS meadows (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        notes TEXT,
        owner_info TEXT,
        polygon TEXT NOT NULL DEFAULT '[]',
        color TEXT NOT NULL DEFAULT '#F2C14E',
        visibility TEXT NOT NULL,
        ${SYNC_COLS}
      );

      CREATE TABLE IF NOT EXISTS trees (
        id TEXT PRIMARY KEY NOT NULL,
        short_id TEXT NOT NULL UNIQUE,
        meadow_id TEXT REFERENCES meadows(id),
        label TEXT,
        lat REAL,
        lng REAL,
        position_source TEXT,
        gps_accuracy REAL,
        planting_year INTEGER,
        stem_form TEXT,
        rootstock TEXT,
        notes TEXT,
        sponsorship TEXT,
        visibility TEXT,
        ${SYNC_COLS}
      );
      CREATE INDEX IF NOT EXISTS idx_trees_meadow ON trees(meadow_id);

      CREATE TABLE IF NOT EXISTS varieties (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        synonyms TEXT,
        ripening_month INTEGER,
        eating_ripeness TEXT,
        taste TEXT,
        usage TEXT,
        is_custom INTEGER NOT NULL DEFAULT 0,
        ${SYNC_COLS}
      );

      CREATE TABLE IF NOT EXISTS grafts (
        id TEXT PRIMARY KEY NOT NULL,
        tree_id TEXT NOT NULL REFERENCES trees(id),
        variety_id TEXT REFERENCES varieties(id),
        working_name TEXT,
        graft_year INTEGER,
        crown_section TEXT,
        status TEXT NOT NULL DEFAULT 'unbestimmt',
        determined_at TEXT,
        determined_by TEXT,
        determination_notes TEXT,
        is_main INTEGER NOT NULL DEFAULT 0,
        ${SYNC_COLS}
      );
      CREATE INDEX IF NOT EXISTS idx_grafts_tree ON grafts(tree_id);

      CREATE TABLE IF NOT EXISTS logs (
        id TEXT PRIMARY KEY NOT NULL,
        tree_id TEXT NOT NULL REFERENCES trees(id),
        graft_id TEXT REFERENCES grafts(id),
        type TEXT NOT NULL,
        date TEXT NOT NULL,
        bonitur INTEGER,
        kg REAL,
        duration_min INTEGER,
        notes TEXT,
        author TEXT,
        ${SYNC_COLS}
      );
      CREATE INDEX IF NOT EXISTS idx_logs_tree ON logs(tree_id, date);

      CREATE TABLE IF NOT EXISTS photos (
        id TEXT PRIMARY KEY NOT NULL,
        tree_id TEXT NOT NULL REFERENCES trees(id),
        graft_id TEXT REFERENCES grafts(id),
        log_id TEXT REFERENCES logs(id),
        kind TEXT NOT NULL DEFAULT 'allgemein',
        uri TEXT NOT NULL,
        taken_at TEXT NOT NULL,
        caption TEXT,
        upload_status TEXT NOT NULL DEFAULT 'pending',
        ${SYNC_COLS}
      );
      CREATE INDEX IF NOT EXISTS idx_photos_tree ON photos(tree_id, taken_at);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT
      );
    `);

    const now = new Date().toISOString();
    for (const v of VARIETY_SEED) {
      await db.runAsync(
        `INSERT INTO varieties (id, name, synonyms, ripening_month, eating_ripeness, taste, usage, is_custom, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [v.id, v.name, v.synonyms ?? null, v.ripening, v.eating, v.taste, v.usage, now, now],
      );
    }
  },

  // v2 – Cloud: Sync-Metadaten, Eigentum/Freigaben, Selbstpflücken, feste Sorten-IDs
  async (db) => {
    const tables = ['meadows', 'trees', 'varieties', 'grafts', 'logs', 'photos'];
    for (const t of tables) {
      // server_seq: letzte bekannte Änderungsnummer der Cloud (NULL = nie synchronisiert)
      // dirty: lokal geänderte Felder ('*' = ganze Zeile), local_rev: Revisionszähler
      await db.execAsync(`
        ALTER TABLE ${t} ADD COLUMN server_seq INTEGER;
        ALTER TABLE ${t} ADD COLUMN dirty TEXT;
        ALTER TABLE ${t} ADD COLUMN local_rev INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE ${t} ADD COLUMN owner_id TEXT;
        CREATE INDEX IF NOT EXISTS idx_${t}_dirty ON ${t}(dirty) WHERE dirty IS NOT NULL;
      `);
    }
    await db.execAsync(`
      ALTER TABLE meadows ADD COLUMN self_pick INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE meadows ADD COLUMN owner_name TEXT;
      ALTER TABLE meadows ADD COLUMN role TEXT;
      ALTER TABLE trees ADD COLUMN self_pick INTEGER;
      ALTER TABLE trees ADD COLUMN owner_name TEXT;
      ALTER TABLE trees ADD COLUMN role TEXT;
      ALTER TABLE grafts ADD COLUMN created_by TEXT;
      ALTER TABLE grafts ADD COLUMN user_name TEXT;
      ALTER TABLE logs ADD COLUMN created_by TEXT;
      ALTER TABLE logs ADD COLUMN user_name TEXT;
      ALTER TABLE photos ADD COLUMN created_by TEXT;
      ALTER TABLE photos ADD COLUMN user_name TEXT;
      ALTER TABLE photos ADD COLUMN remote_file INTEGER NOT NULL DEFAULT 0;
    `);
    // Mitgelieferte Sorten bekommen feste IDs (gleich auf allen Geräten und in der Cloud)
    const now = new Date().toISOString();
    for (const v of VARIETY_SEED) {
      const old = await db.getAllAsync<{ id: string }>(`SELECT id FROM varieties WHERE is_custom = 0 AND name = ? AND id <> ?`, [v.name, v.id]);
      await db.runAsync(
        `INSERT OR IGNORE INTO varieties (id, name, synonyms, ripening_month, eating_ripeness, taste, usage, is_custom, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [v.id, v.name, v.synonyms ?? null, v.ripening, v.eating, v.taste, v.usage, now, now],
      );
      for (const o of old) {
        await db.runAsync(`UPDATE grafts SET variety_id = ? WHERE variety_id = ?`, [v.id, o.id]);
        await db.runAsync(`DELETE FROM varieties WHERE id = ?`, [o.id]);
      }
    }
  },

  // v3 – Kronenform getrennt von der Stammform (Spindel/Spalier waren Kronenformen)
  async (db) => {
    await db.execAsync(`
      ALTER TABLE trees ADD COLUMN crown_form TEXT;
      UPDATE trees SET crown_form = stem_form, stem_form = NULL WHERE stem_form IN ('spindel', 'spalier');
    `);
  },

  // v4 – Datenstand 2: Obstart, Baumzustand, Kataster-Maße, Schäden, Habitat, Sorten-Notizen
  async (db) => {
    await db.execAsync(`
      ALTER TABLE trees ADD COLUMN species TEXT NOT NULL DEFAULT 'apfel';
      ALTER TABLE trees ADD COLUMN tree_status TEXT NOT NULL DEFAULT 'lebend';
      ALTER TABLE trees ADD COLUMN status_date TEXT;
      ALTER TABLE trees ADD COLUMN vitality INTEGER;
      ALTER TABLE trees ADD COLUMN care_state TEXT;
      ALTER TABLE trees ADD COLUMN trunk_circumference_cm INTEGER;
      ALTER TABLE trees ADD COLUMN trunk_height_cm INTEGER;
      ALTER TABLE trees ADD COLUMN tree_height_m REAL;
      ALTER TABLE trees ADD COLUMN crown_diameter_m REAL;
      ALTER TABLE trees ADD COLUMN measured_at TEXT;
      ALTER TABLE trees ADD COLUMN planting_year_estimated INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE trees ADD COLUMN damages TEXT;
      ALTER TABLE trees ADD COLUMN habitat TEXT;
      ALTER TABLE varieties ADD COLUMN species TEXT NOT NULL DEFAULT 'apfel';
      ALTER TABLE varieties ADD COLUMN notes TEXT;
      CREATE INDEX IF NOT EXISTS idx_trees_status ON trees(tree_status);
    `);
    // Die Cloud kennt die neuen Felder (und z. B. die Kronenform aus v3) evtl. schon,
    // die alte App hat sie beim Pull aber verworfen: einmal alles neu holen. Lokal
    // geänderte Felder bleiben dabei erhalten (Pull-Merge pro Feld).
    await db.runAsync(`UPDATE settings SET value = '0' WHERE key = 'syncCursor'`);
  },

  // v5 – Datenstand 3: Bestimmungshistorie, Pflegeplanung, Erntemenge mit Einheit,
  // Blütezeit/Ploidie, Förder-/Flächenangaben (SQL gemeinsam mit den Tests in @pomokat/shared)
  async (db) => {
    await db.execAsync(APP_MIGRATION_V5_SQL);
    // Bisherige Bestimmungsangaben als erste Bestimmung übernehmen (gleiche ID wie in der Cloud)
    await db.runAsync(APP_LEGACY_DETERMINATIONS_SQL);
    // Die Cloud hat die neuen Tabellen ggf. schon befüllt: einmal alles neu holen
    await db.runAsync(`UPDATE settings SET value = '0' WHERE key = 'syncCursor'`);
  },

  // v6 – Lokale Offline-Kartengebiete (rein lokal auf dem Gerät, kein Cloud-Sync)
  async (db) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS offline_regions (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        source_id TEXT NOT NULL,
        source_name TEXT NOT NULL,
        north REAL NOT NULL,
        south REAL NOT NULL,
        east REAL NOT NULL,
        west REAL NOT NULL,
        min_zoom INTEGER NOT NULL,
        max_zoom INTEGER NOT NULL,
        tile_count INTEGER NOT NULL,
        cached_count INTEGER NOT NULL DEFAULT 0,
        bytes INTEGER NOT NULL DEFAULT 0,
        meadow_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_offline_regions_source ON offline_regions(source_id);
    `);
  },
];

async function migrate(db: SQLite.SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  while (current < MIGRATIONS.length) {
    const step = MIGRATIONS[current];
    await db.withTransactionAsync(async () => {
      await step(db);
    });
    current++;
    await db.execAsync(`PRAGMA user_version = ${current}`);
  }
}

const SEED_KEY = 'variety_seed_fingerprint';

/**
 * Gleicht die mitgelieferten Sorten bei jedem Start mit VARIETY_SEED ab (wie
 * die Cloud beim Serverstart): neue Sorten einfügen, mitgelieferte Einträge
 * aktualisieren, eigene Sorten (is_custom = 1) nie anfassen, IDs nie ändern.
 * Geschrieben wird nur, wenn sich die Liste seit dem letzten Abgleich geändert hat.
 */
export async function syncBuiltinVarieties(db: SQLite.SQLiteDatabase) {
  const fingerprint = varietySeedFingerprint();
  const row = await db.getFirstAsync<{ value: string | null }>('SELECT value FROM settings WHERE key = ?', [SEED_KEY]);
  if (row?.value === fingerprint) return;
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const v of VARIETY_SEED) {
      await db.runAsync(BUILTIN_VARIETY_UPSERT_SQL, builtinVarietyUpsertParams(v, now));
    }
    await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [SEED_KEY, fingerprint]);
  });
}
