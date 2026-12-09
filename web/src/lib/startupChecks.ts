/**
 * Prüfungen beim Serverstart (nur Node-Runtime, aus instrumentation.ts).
 * Ohne SECRET würden Tokens nur per einfachem SHA-256 gespeichert – in
 * Produktion wird der Start daher abgebrochen.
 */
export function checkSecret() {
  const secret = process.env.SECRET ?? '';
  if (secret.length >= 32) return;
  if (process.env.NODE_ENV === 'production') {
    console.error('[PomoKat] SECRET fehlt oder ist kürzer als 32 Zeichen. Bitte in der .env setzen, z. B.: openssl rand -base64 48');
    process.exit(1);
  }
  console.warn('[PomoKat] SECRET ist nicht gesetzt oder kürzer als 32 Zeichen (in Produktion bricht der Start ab).');
}
