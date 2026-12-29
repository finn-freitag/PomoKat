# PomoKat-Cloud – Docker-Image
# Build-Kontext ist das Repository-Root (Monorepo mit packages/shared):
#   docker build -f web/Dockerfile -t pomokat-web .

FROM node:24-bookworm-slim AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY web/package.json web/
# Die App wird nicht gebaut, ihre package.json braucht npm aber für den Workspace-Lockfile
COPY mobile/package.json mobile/
RUN npm ci -w pomokat-web -w @pomokat/shared --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS build
WORKDIR /repo
COPY --from=deps /repo/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY web ./web
ARG APP_VERSION=dev
ENV NEXT_TELEMETRY_DISABLED=1 SKIP_MIGRATIONS=1 APP_VERSION=${APP_VERSION}
RUN npm run build -w pomokat-web

FROM node:24-bookworm-slim AS run
WORKDIR /app
ARG APP_VERSION=dev
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    UPLOAD_DIR=/data/uploads MIGRATIONS_DIR=/app/web/drizzle APP_VERSION=${APP_VERSION}
RUN groupadd -r pomokat && useradd -r -g pomokat -d /app pomokat && mkdir -p /data/uploads && chown -R pomokat:pomokat /data
# Standalone-Server (enthält nur die benötigten Abhängigkeiten)
COPY --from=build --chown=pomokat:pomokat /repo/web/.next/standalone ./
COPY --from=build --chown=pomokat:pomokat /repo/web/.next/static ./web/.next/static
COPY --from=build --chown=pomokat:pomokat /repo/web/public ./web/public
COPY --from=build --chown=pomokat:pomokat /repo/web/drizzle ./web/drizzle
# Admin-Werkzeug (Passwort-Reset ohne E-Mail) mit seinen Abhängigkeiten.
# Nur admin.mjs – das Entwicklungs-Seed-Skript (bekannte Passwörter) gehört nicht ins Image.
COPY --from=build --chown=pomokat:pomokat /repo/web/scripts/admin.mjs ./web/scripts/admin.mjs
COPY --from=build --chown=pomokat:pomokat /repo/node_modules/postgres ./node_modules/postgres
COPY --from=build --chown=pomokat:pomokat /repo/node_modules/@node-rs ./node_modules/@node-rs
COPY --from=build --chown=pomokat:pomokat /repo/node_modules/aws4fetch ./node_modules/aws4fetch
# Bildverarbeitung (Entfernen von EXIF/GPS beim Upload) mit nativen libvips-Binärdateien
COPY --from=build --chown=pomokat:pomokat /repo/node_modules/sharp ./node_modules/sharp
COPY --from=build --chown=pomokat:pomokat /repo/node_modules/@img ./node_modules/@img
COPY --from=build --chown=pomokat:pomokat /repo/node_modules/detect-libc ./node_modules/detect-libc
USER pomokat
VOLUME ["/data/uploads"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/instance').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /app/web
# Bricht den Build ab, wenn dem Admin-Werkzeug eine Abhängigkeit fehlt (zeigt nur die Hilfe, ohne Datenbank)
RUN DATABASE_URL=postgres://pomokat@127.0.0.1/pomokat node scripts/admin.mjs
# Migrationen laufen beim Start automatisch (instrumentation.ts)
CMD ["node", "server.js"]
