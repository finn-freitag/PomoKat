/**
 * Wird einmal beim Start des Next-Servers ausgeführt: Datenbank-Migrationen
 * laufen automatisch, bevor Anfragen beantwortet werden.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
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
  const { env } = await import('./lib/env');
  if (!env.secret || env.secret.length < 32) {
    console.warn('[PomoKat] SECRET ist nicht gesetzt oder kürzer als 32 Zeichen. Bitte in der .env setzen.');
  }
}
