import 'server-only';

import { sql } from 'drizzle-orm';

import { syncConfiguredAdmin } from './accounts';
import { db } from './db';
import { purgeDeletedPhotoFiles, stripStoredPhotoMetadata } from './data/photoCleanup';
import { env } from './env';

/**
 * Wartung beim Serverstart (aus instrumentation.ts, nach den Migrationen):
 *  - ADMIN_EMAIL anwenden und Hinweis, falls es noch keinen Administrator gibt
 *  - einmalig Metadaten aus bereits gespeicherten Fotos entfernen
 *  - Dateien gelöschter Fotos regelmäßig aus dem Speicher entfernen
 * Alles im Hintergrund – der Server beantwortet währenddessen Anfragen.
 */
export async function startMaintenance() {
  await syncConfiguredAdmin().catch((e) => console.warn('[PomoKat] ADMIN_EMAIL konnte nicht angewendet werden', e));
  const [admins] = await db.execute<{ c: number }>(sql`SELECT COUNT(*)::int AS c FROM users WHERE role = 'admin'`);
  if (!admins?.c) {
    console.log(
      env.adminEmail
        ? `[PomoKat] Noch kein Administrator. Das Konto mit der E-Mail-Adresse ${env.adminEmail} (ADMIN_EMAIL) wird nach der Bestätigung seiner Adresse Administrator.` +
            (env.smtp ? '' : ' Ohne SMTP ist keine Bestätigung möglich – bitte stattdessen: node scripts/admin.mjs make-admin <username>')
        : '[PomoKat] Noch kein Administrator. Nach der Registrierung: docker compose exec web node scripts/admin.mjs make-admin <username> (oder ADMIN_EMAIL setzen).',
    );
  }

  void runOnce('strip-photo-metadata-v1', async () => {
    const s = await stripStoredPhotoMetadata();
    console.log(`[PomoKat] Foto-Metadaten bereinigt: ${s.cleaned} Dateien neu geschrieben, ${s.skipped} ohne Metadaten, ${s.failed} nicht verarbeitbar.`);
  });

  const purge = () =>
    purgeDeletedPhotoFiles()
      .then((n) => n && console.log(`[PomoKat] ${n} Dateien gelöschter Fotos entfernt.`))
      .catch((e) => console.warn('[PomoKat] Aufräumen gelöschter Fotos fehlgeschlagen', e));
  void purge();
  setInterval(purge, 6 * 3600_000).unref();
}

/** Aufgabe genau einmal pro Datenbank ausführen (Advisory-Lock gegen parallele Instanzen). */
async function runOnce(name: string, fn: () => Promise<void>) {
  try {
    const [done] = await db.execute(sql`SELECT 1 FROM maintenance_runs WHERE name = ${name}`);
    if (done) return;
    await db.transaction(async (tx) => {
      const [{ locked }] = await tx.execute<{ locked: boolean }>(sql`SELECT pg_try_advisory_xact_lock(424243) AS locked`);
      if (!locked) return;
      const [again] = await tx.execute(sql`SELECT 1 FROM maintenance_runs WHERE name = ${name}`);
      if (again) return;
      await fn();
      await tx.execute(sql`INSERT INTO maintenance_runs (name) VALUES (${name}) ON CONFLICT DO NOTHING`);
    });
  } catch (e) {
    console.warn(`[PomoKat] Wartungsaufgabe ${name} fehlgeschlagen (wird beim nächsten Start wiederholt)`, e);
  }
}
