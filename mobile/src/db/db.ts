import * as SQLite from 'expo-sqlite';

import { VARIETY_SEED } from '@pomokat/shared';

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
