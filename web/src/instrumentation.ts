/**
 * Wird einmal beim Start des Next-Servers ausgeführt: Datenbank-Migrationen
 * laufen automatisch, bevor Anfragen beantwortet werden; danach startet die
 * Hintergrund-Wartung (lib/maintenance.ts).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const { checkSecret } = await import('./lib/startupChecks');
  checkSecret();
  if (process.env.SKIP_MIGRATIONS === '1') return;
  const { runMigrations } = await import('./lib/db/migrate');
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      await runMigrations();
      console.log(`[PomoKat] Datenbank bereit (${Date.now() - started} ms).`);
      break;
    } catch (e) {
      // Postgres ist beim ersten Start oft noch nicht bereit
      if (attempt >= 30) throw e;
      console.warn(`[PomoKat] Datenbank noch nicht erreichbar (Versuch ${attempt}): ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const { checkMailTransport } = await import('./lib/mail');
  void checkMailTransport();
  const { startMaintenance } = await import('./lib/maintenance');
  await startMaintenance().catch((e) => console.warn('[PomoKat] Wartung beim Start fehlgeschlagen', e));
}
