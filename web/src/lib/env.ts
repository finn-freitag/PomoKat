import 'server-only';

import fs from 'node:fs';

/**
 * Zentrale Konfiguration aus Umgebungsvariablen (dokumentiert in .env.example).
 */
function bool(v: string | undefined, def: boolean) {
  if (v == null || v === '') return def;
  return ['1', 'true', 'yes', 'ja', 'on'].includes(v.toLowerCase());
}

/** Text direkt aus der Variable oder – bei *_FILE – aus einer Datei. */
function textOrFile(name: string): string {
  const file = process.env[`${name}_FILE`];
  if (file) {
    try {
      return fs.readFileSync(file, 'utf8');
    } catch {
      console.warn(`[PomoKat] ${name}_FILE (${file}) konnte nicht gelesen werden.`);
    }
  }
  return (process.env[name] ?? '').replace(/\\n/g, '\n');
}

/**
 * Anzahl eigener Reverse-Proxys vor der App. Die Client-IP ist dann der
 * n-te Eintrag von rechts in X-Forwarded-For (die Einträge links davon
 * kann der Client selbst setzen). 0 = keinem Header vertrauen.
 * Standard 1 (ein Proxy wie Caddy/nginx/Traefik); TRUST_PROXY=false entspricht 0.
 */
function proxyHops(): number {
  const raw = process.env.TRUST_PROXY_HOPS;
  if (raw != null && raw !== '') {
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 0 && n <= 10) return n;
    console.warn(`[PomoKat] TRUST_PROXY_HOPS=${raw} ist ungültig – verwende 1.`);
    return 1;
  }
  return bool(process.env.TRUST_PROXY, true) ? 1 : 0;
}

/** Speicherlimit je Konto in Bytes (STORAGE_LIMIT_GB, Standard 2 GB, 0 = unbegrenzt). */
function storageLimit(): number {
  const raw = (process.env.STORAGE_LIMIT_GB ?? '').trim();
  const gb = raw === '' ? 2 : Number(raw.replace(',', '.'));
  if (Number.isFinite(gb) && gb >= 0) return Math.round(gb * 1024 ** 3);
  console.warn(`[PomoKat] STORAGE_LIMIT_GB=${raw} ist ungültig – verwende 2.`);
  return 2 * 1024 ** 3;
}

const adminEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();

const baseUrl = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export const env = {
  baseUrl,
  secure: baseUrl.startsWith('https://'),
  instanceName: process.env.INSTANCE_NAME || 'PomoKat',
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://pomokat:pomokat@localhost:5432/pomokat',
  secret: process.env.SECRET ?? '',
  allowSignup: bool(process.env.ALLOW_SIGNUP, true),
  /**
   * Öffentliche Selbstpflück-Karte (/selbstpfluecken) samt Menüpunkt und Hinweis auf der Startseite.
   * Ohne Angabe aus: Bestehende Instanzen veröffentlichen die Sammelkarte erst nach bewusster Entscheidung.
   */
  selfPickMap: bool(process.env.SELF_PICK_MAP, false),
  requireEmailVerification: bool(process.env.REQUIRE_EMAIL_VERIFICATION, false),
  trustProxyHops: proxyHops(),
  /** Diese E-Mail-Adresse wird bei der Registrierung (bzw. nach Bestätigung) Administrator. */
  adminEmail,
  uploadDir: process.env.UPLOAD_DIR ?? '/data/uploads',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 15),
  storageLimitBytes: storageLimit(),
  s3: process.env.S3_BUCKET
    ? {
        endpoint: (process.env.S3_ENDPOINT ?? '').replace(/\/+$/, ''),
        region: process.env.S3_REGION ?? 'auto',
        bucket: process.env.S3_BUCKET,
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
      }
    : null,
  smtp: process.env.SMTP_HOST
    ? {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: bool(process.env.SMTP_SECURE, false),
        user: process.env.SMTP_USER ?? '',
        pass: process.env.SMTP_PASSWORD ?? '',
        from: process.env.SMTP_FROM ?? `PomoKat <noreply@${new URL(baseUrl).hostname}>`,
      }
    : null,
  githubRepo: process.env.GITHUB_REPO || 'finn-freitag/PomoKat',
  get imprint() {
    return textOrFile('IMPRINT_MARKDOWN');
  },
  get privacy() {
    return textOrFile('PRIVACY_MARKDOWN');
  },
  get terms() {
    return textOrFile('TERMS_MARKDOWN');
  },
  /** Moderationsadresse: Empfängerin aller Meldungen aus App und Web (leer = Melden ausgeblendet). */
  get reportEmail() {
    const v = (process.env.REPORT_EMAIL ?? '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : '';
  },
};

export const APP_VERSION = process.env.APP_VERSION || '1.3.0';
