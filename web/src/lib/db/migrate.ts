import path from 'node:path';

import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

import { VARIETY_SEED } from '@pomokat/shared';
import { db } from './index';
import { varieties } from './schema';

/**
 * Führt die versionierten Migrationen aus (drizzle/*.sql) und legt die
 * mitgelieferten Sorten an bzw. aktualisiert sie. Läuft beim Serverstart.
 */
export async function runMigrations() {
  const folder = process.env.MIGRATIONS_DIR ?? path.join(process.cwd(), 'drizzle');
  await migrate(db, { migrationsFolder: folder });
  await seedBuiltinVarieties();
}

export async function seedBuiltinVarieties() {
  const ts = '2025-01-01T00:00:00.000Z';
  for (const v of VARIETY_SEED) {
    await db
      .insert(varieties)
      .values({
        id: v.id,
        owner_id: null,
        name: v.name,
        synonyms: v.synonyms ?? null,
        ripening_month: v.ripening,
        eating_ripeness: v.eating,
        taste: v.taste,
        usage: v.usage,
        is_custom: 0,
        created_at: ts,
        updated_at: ts,
      })
      .onConflictDoUpdate({
        target: varieties.id,
        set: {
          name: v.name,
          synonyms: v.synonyms ?? null,
          ripening_month: v.ripening,
          eating_ripeness: v.eating,
          taste: v.taste,
          usage: v.usage,
        },
        setWhere: sql`${varieties.owner_id} IS NULL`,
      });
  }
}
