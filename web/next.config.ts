import path from 'node:path';

import type { NextConfig } from 'next';

/** Zusätzliche erlaubte Origins für Server Actions (z. B. hinter Reverse-Proxy mit anderem Host). */
const extraOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  output: 'standalone',
  // Monorepo: Abhängigkeiten liegen im Root-node_modules
  outputFileTracingRoot: path.join(__dirname, '..'),
  outputFileTracingIncludes: { '/**': ['./drizzle/**/*'] },
  transpilePackages: ['@pomokat/shared'],
  serverExternalPackages: ['@node-rs/argon2'],
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: '25mb',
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
        ],
      },
    ];
  },
};

export default nextConfig;
