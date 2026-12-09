# PomoKat-Cloud (Web-App)

Selbst hostbare Web-Anwendung zu PomoKat: Landingpage, Benutzerkonten, Dashboard mit Karte und vollständiger Datenverwaltung, öffentliche Profilseiten und Baum-Infoseiten, Freigaben und Synchronisation mit der Mobile-App.

Technik: Next.js 16 (App Router, TypeScript strict), PostgreSQL mit Drizzle ORM, Leaflet. Gemeinsamer Code mit der App liegt in [`packages/shared`](../packages/shared).

## Funktionen

- **Landingpage** mit Download der neuesten APK, Repo-Link und Anleitung zum Selbsthosten.
- **Konten:** Registrierung nur über die Website (E-Mail, Passwort, Username, Anzeigename). Username 3–30 Zeichen `a-z 0-9 - _`, reservierte Namen sind gesperrt, alte Usernames bleiben reserviert und leiten weiter. Argon2id, Rate-Limiting, Origin-Prüfung, sichere Cookies. E-Mail-Bestätigung und Passwort-Reset mit SMTP, sonst per Admin-Werkzeug. Sitzungen und Geräte einsehen und widerrufen, Datenexport (DSGVO), Konto löschen.
- **Dashboard:** Karte mit allen eigenen und geteilten Flächen und Bäumen (gleiche Luftbildquellen wie die App, inkl. WMS-DOPs), Marker nach Bestimmungsstatus, Selbstpflücken markiert. Flächen zeichnen, Umriss ändern, Bäume setzen und verschieben.
- **Datenverwaltung wie in der App:** Flächen, Bäume, Sorten am Baum mit Bestimmung und Bestimmungsfotos, Sortenkatalog mit eigenen Sorten, Schnellerfassung, Erträge (auch Vorjahre), Einträge bearbeiten und löschen, Foto-Zeitstrahl mit Vergleich, Sammel-Einsatz, Diktat über die Web Speech API.
- **Auswertungen:** Filter (z. B. „> 3 Jahre ohne Schnitt“, „Pflückreife im Oktober“, „Bestimmung offen“, „Selbstpflücken“), Ertragsverlauf nach Sorte, Fläche und Baum, Arbeitsstunden pro Person und Fläche.
- **Export:** GeoJSON (QGIS, Behörden), CSV und vollständige Datensicherung.
- **QR-Plaketten:** für Bäume (Kurz-URL `/b/<short_id>`, Sorte groß aufgedruckt) und für ganze Wiesen (`/w/<short_id>`), PDF/SVG einzeln oder als A4-Bogen (85 × 55 mm).
- **Öffentliche Wiesenseite `/w/<short_id>`** mit Karte, Sorten, Reifekalender („Was ist wann reif?“), allen öffentlichen Bäumen und optionalem öffentlichen Text.
- **Profilbilder:** eigenes Profilbild für die Profilseite; je Baum ein Foto als Profilbild der Infoseite.
- **Profilseite `/<username>`** aus Kacheln (Über mich, Kennzahlen, Karte, Ernte, Bäume, Sorten, Flächen, Selbstpflücken), jeweils ein/aus, sortierbar, öffentlich/privat. Komplett privates Profil möglich (404 für Fremde).
- **Sichtbarkeit:** Standard privat. Vererbung Konto → Fläche → Baum mit Hauptschalter, Position exakt/ungefähr/gar nicht, Fotos, Ertragsdaten, Selbstpflücken. Pflegenotizen, Eigentümer-/Adressangaben und Anmeldedaten sind nie öffentlich.
- **Freigaben:** Flächen (inkl. aller Bäume darauf) und einzelne Bäume per Username zum Lesen oder Bearbeiten.
- **Administration:** Konten sperren, Admin-Rolle vergeben, E-Mails (Markdown, mit Vorschau und Testmail) an alle oder ausgewählte Konten senden.
- **E-Mails** als gestaltetes HTML mit Textfassung (Bestätigung, Passwort-Reset, Hinweis bei Passwortänderung, Admin-Nachrichten); das Logo ist eingebettet, es wird nichts nachgeladen. Das erste Konto einer Instanz wird Administrator.

## Selbst hosten

Voraussetzung: ein Server mit Docker und Docker Compose sowie ein Reverse-Proxy mit HTTPS (z. B. Caddy, Traefik, nginx).

```bash
mkdir pomokat && cd pomokat
curl -O https://raw.githubusercontent.com/finn-freitag/PomoKat/main/web/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/finn-freitag/PomoKat/main/web/.env.example
# .env anpassen: mindestens BASE_URL, SECRET (openssl rand -base64 48) und POSTGRES_PASSWORD
docker compose up -d
```

Die Web-App lauscht auf Port 3000 (`WEB_PORT`). Beim Start laufen die Datenbank-Migrationen automatisch. Danach unter `BASE_URL` das erste Konto registrieren – es wird Administrator. Wer keine weiteren Registrierungen möchte, setzt danach `ALLOW_SIGNUP=false` und startet mit `docker compose up -d` neu.

Beispiel für Caddy:

```
pomokat.example.org {
  reverse_proxy localhost:3000
}
```

Alle Einstellungen stehen kommentiert in [`.env.example`](.env.example): Basis-URL, Secret, Datenbank, SMTP (optional), `ALLOW_SIGNUP`, Foto-Speicher (Volume oder S3-kompatibel), Impressum und Datenschutzerklärung (Markdown direkt oder als Datei über `*_FILE`).

### Betrieb

```bash
docker compose pull && docker compose up -d                       # aktualisieren
docker compose logs -f web                                        # Logs
docker compose exec web node scripts/admin.mjs reset-password anna   # Passwort zurücksetzen (ohne E-Mail)
docker compose exec web node scripts/admin.mjs make-admin anna
docker compose exec web node scripts/admin.mjs list-users
docker compose exec db pg_dump -U pomokat pomokat > sicherung.sql # Datenbank sichern
```

Fotos liegen im Volume `uploads` (`/data/uploads`); für eine vollständige Sicherung auch dieses Volume sichern.

### Image selbst bauen

```bash
# im Repository-Root
docker build -f web/Dockerfile -t pomokat-web .
# oder mit Compose
cd web && docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Fertige Images: `ghcr.io/finn-freitag/pomokat-web:<Release-Tag>` und `:latest` (amd64 und arm64). Sie entstehen automatisch bei jedem Release (siehe [`docker-image.yml`](../.github/workflows/docker-image.yml)).

## Entwicklung

```bash
npm install                 # im Repository-Root (npm-Workspaces)
cd web
cp .env.example .env.local  # DATABASE_URL auf eine lokale Postgres-Datenbank setzen
npm run dev                 # http://localhost:3000
npm run typecheck
npm run lint
npm test                    # Vitest; Integrationstests brauchen TEST_DATABASE_URL (eigene, leere Datenbank)
npm run db:generate         # neue Migration nach Änderungen an src/lib/db/schema.ts
node scripts/dev-seed.mjs   # Testkonten anna / bernd für die lokale Entwicklung
```

### Aufbau

```
src/
  app/                Seiten (App Router): Landingpage, Anmeldung, /app (Dashboard), /[username], /b/[shortId], /admin, /api/v1
  components/         Karte (Leaflet), Formulare, Icons, Darstellung
  lib/
    auth/             Passwörter, Sitzungen und App-Tokens, Rate-Limiting, Origin-Prüfung
    data/             Rechteprüfung (access), einzige Schreibstelle (mutate), Abfragen, öffentliche Filter, Freigaben, Export
    sync/             Push und Pull für die App
    db/               Drizzle-Schema, Migrationen
drizzle/              versionierte SQL-Migrationen
scripts/              Admin-Werkzeug, Dev-Seed
test/                 Vitest (Sync, Rechte, Konflikte, Konten, öffentliche Filter)
```

## Synchronisation (Verfahren)

Die App bleibt offline-first; ohne Anmeldung funktioniert alles lokal.

- **IDs:** Alle Datensätze haben UUIDs, die auf dem Gerät entstehen. Mitgelieferte Sorten haben feste IDs (gleich auf allen Geräten und Servern).
- **Änderungsnummer:** Jede Änderung auf dem Server bekommt eine neue, monoton steigende `server_seq` (Postgres-Sequenz). Schreibende Transaktionen laufen unter einem Advisory-Lock, damit die Nummern der Commit-Reihenfolge entsprechen und kein Client beim Pull eine Änderung überspringt.
- **Lokale Änderungen** erkennt die App nicht über Uhrzeiten, sondern über die Spalte `dirty` (Liste geänderter Felder, `*` für neue Zeilen) und einen Revisionszähler `local_rev`. Formulare markieren nur Felder, die sich wirklich geändert haben.
- **Push** (`POST /api/v1/sync/push`): Die App schickt nur die geänderten Felder. Der Server prüft bei jeder Änderung die Rechte (Eigentum oder Freigabe „Bearbeiten“; Sichtbarkeit und Löschen von Flächen/Bäumen nur Eigentümer) und validiert die Felder. Bestätigte Zeilen verlieren ihre dirty-Markierung, aber nur, wenn `local_rev` unverändert ist.
- **Pull** (`GET /api/v1/sync/pull?cursor=…`): Der Server liefert alle sichtbaren Zeilen mit `server_seq > cursor`, seitenweise. Der Client übernimmt pro Feld den Serverwert, außer das Feld ist lokal noch nicht hochgeladen.
- **Konflikte:** Last-Write-Wins pro Feld, in der Reihenfolge, in der die Änderungen beim Server eingehen. Ändern zwei Geräte verschiedene Felder desselben Baums, bleiben beide Änderungen erhalten.
- **Löschungen haben Vorrang:** Gelöschte Zeilen (Soft-Delete) werden durch spätere Änderungen nicht wiederbelebt; ein gelöschter Baum löscht seine Sorten, Einträge und Fotos mit.
- **Freigaben:** Der Pull liefert einen `access_hash` über alle fremden Flächen, Bäume und Sorten samt Rolle. Ändert er sich (neue oder entzogene Freigabe, Baum verschoben), holt die App alles ab Cursor 0 neu und entfernt fremde Daten, die nicht mehr geliefert werden.
- **Kurz-ID (`short_id`):** entsteht offline. Ist sie beim ersten Sync schon vergeben, vergibt der Server eine neue und meldet sie zurück. Danach ist sie unveränderlich (sie steht auf Schildern).
- **Fotos:** Erst wird die Foto-Zeile synchronisiert, dann die Datei per `PUT /api/v1/photos/<id>/file` hochgeladen (Einstellung „nur im WLAN“, Wiederholung beim nächsten Sync oder Netzwechsel). Fotos anderer Geräte lädt die App bei Bedarf und speichert sie im Cache.

### API für die App

| Methode | Pfad | Zweck |
| --- | --- | --- |
| GET | `/api/v1/instance` | Instanz-Infos (prüft die Server-URL) |
| POST | `/api/v1/auth/login`, `/refresh`, `/logout` | Anmeldung mit Access- und Refresh-Token |
| GET/PATCH | `/api/v1/me` | Konto und Konto-Sichtbarkeit |
| POST | `/api/v1/sync/push` | Änderungen hochladen |
| GET | `/api/v1/sync/pull` | Änderungen holen |
| GET/PUT | `/api/v1/photos/<id>/file` | Fotodatei laden oder hochladen |
| GET/PUT | `/api/v1/profile` | Profil-Kacheln |
| GET/POST/PATCH/DELETE | `/api/v1/shares` | Freigaben |
| GET | `/api/v1/work` | Arbeitsstunden |
| GET | `/api/v1/plaques` | QR-Plaketten als PDF/SVG |
| GET | `/api/v1/export/geojson`, `/csv`, `/backup` | Export |

## Lizenz

[MIT](../LICENSE)
