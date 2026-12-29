import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import type { Damages, HabitatFeature, LatLng, ProfileSettings, VisibilityOverride } from '@pomokat/shared';

/**
 * Datenbankschema der PomoKat-Cloud.
 *
 * Die Fachtabellen entsprechen den Tabellen der App (gleiche Spaltennamen,
 * UUIDs, ISO-Zeitstempel als Text). Zusätzlich:
 *  - owner_id: Eigentümer der Daten (bei Sorten am Baum, Einträgen und Fotos
 *    der Eigentümer des Baums, denormalisiert für schnellen Pull)
 *  - server_seq: monotone Änderungsnummer aus der Sequenz sync_seq; jede
 *    Änderung bekommt eine neue Nummer (Grundlage für den Pull-Cursor)
 *  - created_by / user_name: wer den Eintrag angelegt hat (Freigaben)
 */

export const syncSeq = pgSequence('sync_seq', { startWith: 1 });

const seq = () => bigint('server_seq', { mode: 'number' }).notNull().default(sql`nextval('sync_seq')`);

const syncCols = () => ({
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
  deleted_at: text('deleted_at'),
  server_seq: seq(),
});

// ───────────────────────── Konten ─────────────────────────

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    username: text('username').notNull(),
    display_name: text('display_name').notNull(),
    password_hash: text('password_hash').notNull(),
    role: text('role').$type<'user' | 'admin'>().notNull().default('user'),
    email_verified_at: timestamp('email_verified_at', { withTimezone: true }),
    disabled_at: timestamp('disabled_at', { withTimezone: true }),
    profile: jsonb('profile').$type<ProfileSettings>(),
    default_visibility: jsonb('default_visibility').$type<VisibilityOverride>(),
    tile_source: text('tile_source').notNull().default('osm'),
    custom_tile_url: text('custom_tile_url').notNull().default(''),
    /** Profilbild (Dateischlüssel im Foto-Speicher), nur Web */
    avatar_key: text('avatar_key'),
    /** Neue, noch nicht bestätigte E-Mail-Adresse (wird erst nach Klick auf den Link übernommen) */
    pending_email: text('pending_email'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_idx').on(t.email), uniqueIndex('users_username_idx').on(t.username)],
);

/** Alte Usernames bleiben reserviert und leiten auf das aktuelle Profil weiter. */
export const usernameRedirects = pgTable('username_redirects', {
  old_username: text('old_username').primaryKey(),
  user_id: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Sitzungen: Web (Cookie) und App (Access-/Refresh-Token). Tokens nur als SHA-256-Hash. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    user_id: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'web' | 'app'>().notNull(),
    token_hash: text('token_hash').notNull(),
    refresh_hash: text('refresh_hash'),
    /** Vorheriges Refresh-Token (Hash): erneute Verwendung = Diebstahl → Sitzung wird beendet */
    prev_refresh_hash: text('prev_refresh_hash'),
    device_name: text('device_name'),
    user_agent: text('user_agent'),
    ip: text('ip'),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    last_used_at: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
    expires_at: timestamp('expires_at', { withTimezone: true }).notNull(),
    refresh_expires_at: timestamp('refresh_expires_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('sessions_token_idx').on(t.token_hash),
    uniqueIndex('sessions_refresh_idx').on(t.refresh_hash),
    index('sessions_prev_refresh_idx').on(t.prev_refresh_hash),
    index('sessions_user_idx').on(t.user_id),
  ],
);

/** Einmal-Tokens für E-Mail-Bestätigung und Passwort-Reset. */
export const emailTokens = pgTable('email_tokens', {
  token_hash: text('token_hash').primaryKey(),
  user_id: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  purpose: text('purpose').$type<'verify' | 'reset'>().notNull(),
  /** Adresse, an die das Token ging (Bestätigung gilt nur für genau diese Adresse) */
  email: text('email'),
  expires_at: timestamp('expires_at', { withTimezone: true }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Einmalige Wartungsaufgaben beim Serverstart (z. B. Metadaten aus alten Fotos entfernen). */
export const maintenanceRuns = pgTable('maintenance_runs', {
  name: text('name').primaryKey(),
  done_at: timestamp('done_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Instanzweite Einstellungen aus der Admin-Konsole (Schlüssel-Wert). */
export const instanceSettings = pgTable('instance_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ───────────────────────── Fachdaten ─────────────────────────

export const meadows = pgTable(
  'meadows',
  {
    id: uuid('id').primaryKey(),
    owner_id: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    notes: text('notes'),
    owner_info: text('owner_info'),
    polygon: jsonb('polygon').$type<LatLng[]>().notNull().default([]),
    color: text('color').notNull().default('#F2C14E'),
    visibility: jsonb('visibility').$type<VisibilityOverride>(),
    self_pick: integer('self_pick').notNull().default(0),
    created_by: uuid('created_by'),
    /** Kurz-ID für die öffentliche Wiesenseite /w/<short_id> (nur Server, wird nicht synchronisiert) */
    short_id: text('short_id'),
    /** Öffentlicher Infotext für die Wiesenseite (nur Web, im Gegensatz zu notes öffentlich) */
    public_info: text('public_info'),
    /** Förder- und Flächenangaben (privat, nie öffentlich) */
    parcel: text('parcel'),
    funding_program: text('funding_program'),
    contract_number: text('contract_number'),
    managed_since: text('managed_since'),
    ...syncCols(),
  },
  (t) => [uniqueIndex('meadows_short_id_idx').on(t.short_id), index('meadows_owner_seq_idx').on(t.owner_id, t.server_seq), index('meadows_seq_idx').on(t.server_seq)],
);

export const trees = pgTable(
  'trees',
  {
    id: uuid('id').primaryKey(),
    owner_id: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    short_id: text('short_id').notNull(),
    meadow_id: uuid('meadow_id').references(() => meadows.id, { onDelete: 'set null' }),
    label: text('label'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    position_source: text('position_source'),
    gps_accuracy: doublePrecision('gps_accuracy'),
    planting_year: integer('planting_year'),
    stem_form: text('stem_form'),
    crown_form: text('crown_form'),
    rootstock: text('rootstock'),
    notes: text('notes'),
    sponsorship: text('sponsorship'),
    visibility: jsonb('visibility').$type<VisibilityOverride>(),
    self_pick: integer('self_pick'),
    /** Obstart (Altbestand = Apfel) */
    species: text('species').notNull().default('apfel'),
    /** Zustand/Abgang: lebend, abgaengig, abgestorben, gefaellt (abgegangene Bäume bleiben erhalten) */
    tree_status: text('tree_status').notNull().default('lebend'),
    status_date: text('status_date'),
    vitality: integer('vitality'),
    care_state: text('care_state'),
    trunk_circumference_cm: integer('trunk_circumference_cm'),
    trunk_height_cm: integer('trunk_height_cm'),
    tree_height_m: doublePrecision('tree_height_m'),
    crown_diameter_m: doublePrecision('crown_diameter_m'),
    measured_at: text('measured_at'),
    planting_year_estimated: integer('planting_year_estimated').notNull().default(0),
    damages: jsonb('damages').$type<Damages>(),
    habitat: jsonb('habitat').$type<HabitatFeature[]>(),
    created_by: uuid('created_by'),
    /** Foto, das als Profilbild des Baums auf der Infoseite erscheint (nur Web, nicht synchronisiert) */
    cover_photo_id: uuid('cover_photo_id'),
    ...syncCols(),
  },
  (t) => [
    uniqueIndex('trees_short_id_idx').on(t.short_id),
    index('trees_owner_seq_idx').on(t.owner_id, t.server_seq),
    index('trees_meadow_idx').on(t.meadow_id),
    index('trees_seq_idx').on(t.server_seq),
  ],
);

export const varieties = pgTable(
  'varieties',
  {
    id: uuid('id').primaryKey(),
    /** null = mitgelieferte Sorte (global) */
    owner_id: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    synonyms: text('synonyms'),
    ripening_month: integer('ripening_month'),
    eating_ripeness: text('eating_ripeness'),
    taste: text('taste'),
    usage: text('usage'),
    species: text('species').notNull().default('apfel'),
    notes: text('notes'),
    /** Blütezeit (frueh … spaet) und Ploidie (2/3) für den Befruchter-Hinweis */
    bloom: text('bloom'),
    ploidy: integer('ploidy'),
    is_custom: integer('is_custom').notNull().default(1),
    ...syncCols(),
  },
  (t) => [index('varieties_owner_seq_idx').on(t.owner_id, t.server_seq)],
);

const treeChildCols = () => ({
  owner_id: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tree_id: uuid('tree_id')
    .notNull()
    .references(() => trees.id, { onDelete: 'cascade' }),
  created_by: uuid('created_by'),
  user_name: text('user_name'),
});

export const grafts = pgTable(
  'grafts',
  {
    id: uuid('id').primaryKey(),
    ...treeChildCols(),
    variety_id: uuid('variety_id').references(() => varieties.id, { onDelete: 'set null' }),
    working_name: text('working_name'),
    graft_year: integer('graft_year'),
    crown_section: text('crown_section'),
    status: text('status').notNull().default('unbestimmt'),
    determined_at: text('determined_at'),
    determined_by: text('determined_by'),
    determination_notes: text('determination_notes'),
    is_main: integer('is_main').notNull().default(0),
    ...syncCols(),
  },
  (t) => [index('grafts_tree_idx').on(t.tree_id), index('grafts_owner_seq_idx').on(t.owner_id, t.server_seq)],
);

export const logs = pgTable(
  'logs',
  {
    id: uuid('id').primaryKey(),
    ...treeChildCols(),
    graft_id: uuid('graft_id').references(() => grafts.id, { onDelete: 'set null' }),
    type: text('type').notNull(),
    date: text('date').notNull(),
    bonitur: integer('bonitur'),
    kg: doublePrecision('kg'),
    duration_min: integer('duration_min'),
    notes: text('notes'),
    author: text('author'),
    /** Erntemenge in der eingegebenen Einheit (kg enthält die Umrechnung) */
    amount: doublePrecision('amount'),
    unit: text('unit'),
    ...syncCols(),
  },
  (t) => [index('logs_tree_idx').on(t.tree_id, t.date), index('logs_owner_seq_idx').on(t.owner_id, t.server_seq)],
);

/** Bestimmungshistorie je Sorte am Baum (der aktuelle Stand steht zusätzlich in grafts). */
export const determinations = pgTable(
  'determinations',
  {
    id: uuid('id').primaryKey(),
    ...treeChildCols(),
    graft_id: uuid('graft_id')
      .notNull()
      .references(() => grafts.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    determined_by: text('determined_by'),
    status: text('status').notNull().default('unbestimmt'),
    variety_id: uuid('variety_id').references(() => varieties.id, { onDelete: 'set null' }),
    method: text('method'),
    sample_count: integer('sample_count'),
    notes: text('notes'),
    ...syncCols(),
  },
  (t) => [index('determinations_graft_idx').on(t.graft_id, t.date), index('determinations_owner_seq_idx').on(t.owner_id, t.server_seq)],
);

/**
 * Geplante Pflegemaßnahmen für einen Baum oder eine ganze Fläche. owner_id =
 * Eigentümer des Baums bzw. der Fläche; Rechte wie dort.
 */
export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey(),
    owner_id: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tree_id: uuid('tree_id').references(() => trees.id, { onDelete: 'cascade' }),
    meadow_id: uuid('meadow_id').references(() => meadows.id, { onDelete: 'cascade' }),
    created_by: uuid('created_by'),
    user_name: text('user_name'),
    type: text('type').notNull(),
    due: text('due').notNull(),
    notes: text('notes'),
    done_at: text('done_at'),
    done_log_id: uuid('done_log_id').references(() => logs.id, { onDelete: 'set null' }),
    ...syncCols(),
  },
  (t) => [
    index('tasks_tree_idx').on(t.tree_id),
    index('tasks_meadow_idx').on(t.meadow_id),
    index('tasks_owner_seq_idx').on(t.owner_id, t.server_seq),
  ],
);

export const photos = pgTable(
  'photos',
  {
    id: uuid('id').primaryKey(),
    ...treeChildCols(),
    graft_id: uuid('graft_id').references(() => grafts.id, { onDelete: 'set null' }),
    log_id: uuid('log_id').references(() => logs.id, { onDelete: 'set null' }),
    kind: text('kind').notNull().default('allgemein'),
    taken_at: text('taken_at').notNull(),
    caption: text('caption'),
    file_key: text('file_key'),
    file_mime: text('file_mime'),
    file_size: integer('file_size'),
    ...syncCols(),
  },
  (t) => [index('photos_tree_idx').on(t.tree_id, t.taken_at), index('photos_owner_seq_idx').on(t.owner_id, t.server_seq)],
);

// ───────────────────────── Freigaben ─────────────────────────

/** Freigabe einer Fläche (gilt für alle Bäume darauf) oder eines einzelnen Baums an einen Nutzer. */
export const shares = pgTable(
  'shares',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    owner_id: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    target_user_id: uuid('target_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    scope: text('scope').$type<'meadow' | 'tree'>().notNull(),
    scope_id: uuid('scope_id').notNull(),
    role: text('role').$type<'read' | 'edit'>().notNull(),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('shares_scope_target_idx').on(t.scope, t.scope_id, t.target_user_id), index('shares_target_idx').on(t.target_user_id)],
);

/**
 * Blockierte Personen: `blocked` kann `blocker` nichts mehr freigeben. Umgekehrt
 * bleibt alles unverändert.
 */
export const userBlocks = pgTable(
  'user_blocks',
  {
    blocker_id: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blocked_id: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.blocker_id, t.blocked_id] }), index('user_blocks_blocked_idx').on(t.blocked_id), check('user_blocks_not_self', sql`${t.blocker_id} <> ${t.blocked_id}`)],
);

export type UserRow = typeof users.$inferSelect;
export type MeadowRow = typeof meadows.$inferSelect;
export type TreeRow = typeof trees.$inferSelect;
export type VarietyRow = typeof varieties.$inferSelect;
export type GraftRow = typeof grafts.$inferSelect;
export type LogRow = typeof logs.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;
export type DeterminationRow = typeof determinations.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
export type ShareRow = typeof shares.$inferSelect;

