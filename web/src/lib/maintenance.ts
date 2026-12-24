import 'server-only';

import { sql } from 'drizzle-orm';

import { syncConfiguredAdmin } from './accounts';
import { maskIp } from './auth/request';
import { purgeExpiredEmailTokens, purgeExpiredSessions } from './auth/sessions';
import { db } from './db';
import { purgeDeletedPhotoFiles, stripStoredPhotoMetadata } from './data/photoCleanup';
import { env } from './env';

/**
 * Wartung beim Serverstart (aus instrumentation.ts, nach den Migrationen):
 *  - ADMIN_EMAIL anwenden und Hinweis, falls es noch keinen Administrator gibt
 *  - einmalig Metadaten aus bereits gespeicherten Fotos entfernen
 *  - einmalig bestehende Sitzungs-IPs kürzen (IPv4 /24, IPv6 /48)
 *  - Dateien gelöschter Fotos sowie abgelaufene Sitzungen und E-Mail-Tokens regelmäßig entfernen
 * Alles im Hintergrund – der Server beantwortet währenddessen Anfragen.
 */
export async function startMaintenance() {
  await syncConfiguredAdmin().catch((e) => console.warn('[PomoKat] ADMIN_EMAIL konnte nicht angewendet werden:', (e as Error).message));
  const [admins] = await db.execute<{ c: number }>(sql`SELECT COUNT(*)::int AS c FROM users WHERE role = 'admin'`);
  if (!admins?.c) {
    console.log(
      env.adminEmail
        ? '[PomoKat] Noch kein Administrator. Das Konto mit der konfigurierten ADMIN_EMAIL wird nach der Bestätigung seiner Adresse Administrator.' +
            (env.smtp ? '' : ' Ohne SMTP ist keine Bestätigung möglich – bitte stattdessen: node scripts/admin.mjs make-admin <username>')
        : '[PomoKat] Noch kein Administrator. Nach der Registrierung: docker compose exec web node scripts/admin.mjs make-admin <username> (oder ADMIN_EMAIL setzen).',
    );
  }

  void runOnce('strip-photo-metadata-v1', async () => {
    const s = await stripStoredPhotoMetadata();
    console.log(`[PomoKat] Foto-Metadaten bereinigt: ${s.cleaned} Dateien neu geschrieben, ${s.skipped} ohne Metadaten, ${s.failed} nicht verarbeitbar.`);
  });

  void runOnce('mask-session-ips-v1', async () => {
    const rows = await db.execute<{ id: string; ip: string }>(sql`SELECT id, ip FROM sessions WHERE ip IS NOT NULL`);
    let updated = 0;
    for (const r of rows) {
      const masked = maskIp(r.ip);
      if (masked !== r.ip) {
        await db.execute(sql`UPDATE sessions SET ip = ${masked} WHERE id = ${r.id}`);
        updated++;
      }
    }
    if (updated) console.log(`[PomoKat] ${updated} bestehende Sitzungs-IPs gekürzt.`);
  });

  const cleanup = async () => {
    await purgeDeletedPhotoFiles()
      .then((n) => n && console.log(`[PomoKat] ${n} Dateien gelöschter Fotos entfernt.`))
      .catch((e) => console.warn('[PomoKat] Aufräumen gelöschter Fotos fehlgeschlagen:', (e as Error).message));
    await purgeExpiredSessions()
      .then((n) => n && console.log(`[PomoKat] ${n} abgelaufene Sitzungen entfernt.`))
      .catch((e) => console.warn('[PomoKat] Aufräumen abgelaufener Sitzungen fehlgeschlagen:', (e as Error).message));
    await purgeExpiredEmailTokens()
      .then((n) => n && console.log(`[PomoKat] ${n} abgelaufene E-Mail-Tokens entfernt.`))
      .catch((e) => console.warn('[PomoKat] Aufräumen abgelaufener E-Mail-Tokens fehlgeschlagen:', (e as Error).message));
  };
  void cleanup();
  setInterval(cleanup, 6 * 3600_000).unref();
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
