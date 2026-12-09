import path from 'node:path';

import type { NextConfig } from 'next';

/** Zusätzliche erlaubte Origins für Server Actions (z. B. hinter Reverse-Proxy mit anderem Host). */
const extraOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const isDev = process.env.NODE_ENV === 'development';

/**
 * Content-Security-Policy für alle Seiten.
 * - script-src: Next.js fügt Inline-Skripte für Hydration/RSC ein; Nonces würden
 *   erzwingen, dass alle Seiten dynamisch gerendert werden – daher vorerst
 *   'unsafe-inline' (Skripte aus fremden Quellen bleiben trotzdem gesperrt).
 *   'unsafe-eval' nur im Entwicklungsmodus (React-Debugging).
 * - style-src 'unsafe-inline': style-Attribute (React) und Leaflet.
 * - img-src https:: Kartenkacheln kommen von frei wählbaren Kachel-Servern
 *   (tileSources.ts bzw. eigene Kachel-URL der Nutzer, immer https).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "media-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

/**
 * Ausgelieferte Dateien (Fotos, Profilbilder, SVG-Plaketten): keine Skripte,
 * nichts nachladen – auch wenn eine Datei direkt im Browser geöffnet wird.
 * (Gleicher Wert wie FILE_RESPONSE_CSP in lib/storage.ts; Header aus der
 * Konfiguration haben Vorrang vor denen der Route-Handler.)
 */
const fileCsp = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";
const FILE_ROUTES = '/api/v1/(photos/[^/]+/file|avatars/[^/]+|plaques)';

const nextConfig: NextConfig = {
  output: 'standalone',
  // Monorepo: Abhängigkeiten liegen im Root-node_modules
  outputFileTracingRoot: path.join(__dirname, '..'),
  outputFileTracingIncludes: { '/**': ['./drizzle/**/*'] },
  transpilePackages: ['@pomokat/shared'],
  serverExternalPackages: ['@node-rs/argon2', 'sharp'],
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // Dateien laufen ausschließlich über Route-Handler (mit eigenem Limit)
      bodySizeLimit: '1mb',
      allowedOrigins: extraOrigins,
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=(self), microphone=(self)' },
          // Browser werten HSTS nur über HTTPS aus (über http:// wird der Header ignoriert).
          // Ohne includeSubDomains, damit andere Subdomains derselben Domain nicht betroffen sind.
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      {
        // alle Pfade außer den Datei-Routen
        source: '/((?!api/v1/(?:photos/[^/]+/file|avatars/[^/]+|plaques)$).*)',
        headers: [{ key: 'Content-Security-Policy', value: csp }],
      },
      {
        source: FILE_ROUTES,
        headers: [{ key: 'Content-Security-Policy', value: fileCsp }],
      },
    ];
  },
};

export default nextConfig;
