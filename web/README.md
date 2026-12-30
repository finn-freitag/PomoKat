# PomoKat-Cloud (Web-App)

Selbst hostbare Web-Anwendung zu PomoKat: Landingpage, Benutzerkonten, Dashboard mit Karte und vollständiger Datenverwaltung, öffentliche Profilseiten und Baum-Infoseiten, Freigaben und Synchronisation mit der Mobile-App.

Technik: Next.js 16 (App Router, TypeScript strict), PostgreSQL mit Drizzle ORM, Leaflet. Gemeinsamer Code mit der App liegt in [`packages/shared`](../packages/shared).

## Funktionen

- **Öffentliche Website:** Mehrseitige Vorstellung (Startseite, `/funktionen`, `/download` mit APK-Installationsanleitung, `/hilfe` mit Schnellstart & FAQ, `/selbsthosten`) mit echten App-Screenshots und serverseitigem Abruf der neuesten GitHub-Release-APK.
- **Konten:** Registrierung nur über die Website (E-Mail, Passwort, Benutzername, Anzeigename). Benutzername 3–30 Zeichen `a-z 0-9 - _`, reservierte Namen sind gesperrt, alte Benutzernamen bleiben reserviert und leiten weiter. Argon2id, Rate-Limiting, Origin-Prüfung, sichere Cookies. E-Mail-Bestätigung und Passwort-Reset mit SMTP, sonst per Admin-Werkzeug. Der Bestätigungslink bestätigt erst per Klick auf den Button (nicht beim bloßen Öffnen – Link-Scanner der Mailanbieter rufen Links automatisch auf); unter `/verify` und in den Einstellungen lässt sich die Bestätigungsmail erneut anfordern. Beim Start prüft der Server die SMTP-Verbindung und schreibt das Ergebnis ins Log, ebenso die Antwort des Mailservers zu jeder versendeten Mail. Sitzungen und Geräte einsehen und widerrufen, Datenexport (DSGVO), Konto löschen.
- **Dashboard:** Karte mit allen eigenen und geteilten Flächen und Bäumen (gleiche Luftbildquellen wie die App, inkl. WMS-DOPs), Marker nach Bestimmungsstatus, Selbstpflücken markiert. Flächen zeichnen, Umriss ändern, Bäume setzen und verschieben.
- **Datenverwaltung wie in der App:** Flächen, Bäume, Sorten am Baum mit Bestimmung und Bestimmungsfotos, Sortenkatalog mit eigenen Sorten, Schnellerfassung, Erträge (auch Vorjahre), Einträge bearbeiten und löschen, Foto-Zeitstrahl mit Vergleich, Sammel-Einsatz, Diktat über die Web Speech API.
- **Pomologische Erfassung:** Obstart je Baum und Sorte (Apfel, Birne, Süß-/Sauerkirsche, Zwetschge/Pflaume, Mirabelle/Reneklode, Quitte, Walnuss, Speierling/Elsbeere, Sonstige) mit passender Unterlagen-Auswahl; mitgelieferter Sortenkatalog mit Notizfeld. Baumzustand (lebend, abgängig, abgestorben, gefällt mit Datum – abgegangene Bäume bleiben mit Historie erhalten und sind standardmäßig ausgeblendet), Vitalität, Pflegezustand, Kataster-Maße (Stammumfang in 1 m Höhe, Stammhöhe, Baumhöhe, Kronendurchmesser, geschätztes Pflanzjahr), Schäden/Krankheiten mit Schweregrad (Hinweis zur Meldung bei Feuerbrand) und Habitatmerkmale. Vitalität, Pflegezustand, Schäden und Habitat sind nie öffentlich.
- **Auswertungen:** Filter (z. B. „> 3 Jahre ohne Schnitt“, „Pflückreife im Oktober“, „Bestimmung offen“, „Selbstpflücken“), Ertragsverlauf nach Sorte, Fläche und Baum, Arbeitsstunden pro Person und Fläche.
- **Export:** GeoJSON (QGIS, Behörden), CSV und vollständige Datensicherung.
- **QR-Plaketten:** für Bäume (Kurz-URL `/b/<short_id>`, Sorte groß aufgedruckt) und für ganze Wiesen (`/w/<short_id>`), PDF/SVG einzeln oder als A4-Bogen (85 × 55 mm).
- **Öffentliche Wiesenseite `/w/<short_id>`** mit Karte, Sorten, Reifekalender („Was ist wann reif?“), allen öffentlichen Bäumen und optionalem öffentlichen Text.
- **Selbstpflück-Karte `/selbstpfluecken`** (optional, `SELF_PICK_MAP=true`): für alle Besucher einsehbare Karte und Liste aller Bäume der Instanz, die öffentlich freigegeben und als „Selbstpflücken erlaubt“ markiert sind. Bäume mit „ungefährer“ Position erscheinen nur als gerundeter Kreis, solche mit verborgener Position gar nicht. Mit `false` (oder ohne Angabe) gibt es weder Seite noch Menüpunkt noch Hinweis auf der Startseite.
- **Profilbilder:** eigenes Profilbild für die Profilseite; je Baum ein Foto als Profilbild der Infoseite.
- **Profilseite `/<username>`** aus Kacheln (Über mich, Kennzahlen, Karte, Ernte, Bäume, Sorten, Flächen, Selbstpflücken), jeweils ein/aus, sortierbar, öffentlich/privat. Komplett privates Profil möglich (404 für Fremde).
- **Sichtbarkeit:** Standard privat. Vererbung Konto → Fläche → Baum mit Hauptschalter, Position exakt/ungefähr/gar nicht, Fotos, Ertragsdaten, Selbstpflücken. Pflegenotizen, Eigentümer-/Adressangaben und Anmeldedaten sind nie öffentlich.
- **Freigaben:** Flächen (inkl. aller Bäume darauf) und einzelne Bäume per Benutzername zum Lesen oder Bearbeiten.
- **Melden:** Bäume, Flächen, Fotos, Personen und öffentliche Seiten lassen sich in App und Web melden. Die Meldung geht per E-Mail an `REPORT_EMAIL` und wird nicht gespeichert. Gemeldet werden kann nur, was die Person sehen darf; Besitzer und Link ermittelt der Server. Ohne Anmeldung ist eine E-Mail-Adresse Pflicht (in der Mail als „nicht bestätigt“ gekennzeichnet). Limits: 10 Meldungen je Konto und Stunde, ohne Anmeldung 3 je IP und Stunde und 20 je Instanz in 6 Stunden.
- **Blockieren:** entfernt alle Freigaben einer Person an dich und verhindert neue. Eigene Freigaben an sie bleiben. Aufheben unter *Konto → Blockierte Personen* (App: *Mehr → PomoKat-Cloud*).
- **Administration:** Konten sperren, Admin-Rolle vergeben, Anrede und Grußformel der E-Mail-Vorlage (Markdown & Platzhalter) konfigurieren, E-Mails (Markdown, mit Vorschau, Testmail und Filter auf bestätigte Adressen) an alle oder ausgewählte Konten senden.
- **E-Mails** als gestaltetes HTML mit Textfassung (Bestätigung, Passwort-Reset, Hinweis bei Passwortänderung, Admin-Nachrichten); das Logo ist eingebettet, es wird nichts nachgeladen.
- **Datenschutz & Rechtliches (DSGVO / DSA):** Kein Tracking, keine externen Schriftarten/CDNs, nur ein technisch notwendiges Session-Cookie (`__Host-pk_session`). Auf öffentlichen Seiten lädt die Karte (OpenStreetMap) erst nach Klick (2-Klick-Lösung); Kachelabrufe senden keinen Referrer (Ausnahme OpenStreetMap: nur die Domain, weil deren Nutzungsregeln das verlangen). Neue Profile, Flächen und Bäume sind standardmäßig privat (`hidden`). Sitzungen speichern IP-Adressen nur gekürzt (IPv4 `/24`, IPv6 `/48`); abgelaufene Sitzungen, E-Mail-Tokens und Dateien gelöschter Fotos werden automatisch bereinigt. Beim Foto- und Profilbild-Upload entfernt der Server alle EXIF-, XMP- und IPTC-Metadaten. Selbstbedienungs-Datenauskunft (`/api/v1/export/backup?account=1`) und vollständige Kontolöschung (inkl. Anonymisierung von Namensnennungen in geteilten Einträgen). Optional lassen sich Nutzungsbedingungen (`TERMS_MARKDOWN` / `TERMS_MARKDOWN_FILE`) und Melden (`REPORT_EMAIL`, siehe unten) aktivieren – unkonfiguriert bleiben beide in Web und App ausgeblendet. Fertige Vorlagen liegen in [`docs/datenschutz-vorlage.md`](docs/datenschutz-vorlage.md) und [`docs/nutzungsbedingungen-vorlage.md`](docs/nutzungsbedingungen-vorlage.md).

## Selbst hosten

Voraussetzung: ein Server mit Docker und Docker Compose sowie ein Reverse-Proxy mit HTTPS (z. B. Caddy, Traefik, nginx).

```bash
mkdir pomokat && cd pomokat
curl -O https://raw.githubusercontent.com/finn-freitag/PomoKat/main/web/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/finn-freitag/PomoKat/main/web/.env.example
# .env anpassen: mindestens BASE_URL, SECRET (openssl rand -base64 48) und POSTGRES_PASSWORD
docker compose up -d
```

Die Web-App lauscht auf `127.0.0.1:3000` (`WEB_PORT`) – also nur für einen Reverse-Proxy auf demselben Host, nicht direkt aus dem Internet (Docker würde sonst Firewall-Regeln wie ufw umgehen). Läuft der Reverse-Proxy selbst in einem Container, beide Container in ein gemeinsames Docker-Netz hängen und `ports` weglassen. Beim Start laufen die Datenbank-Migrationen automatisch. Ohne `SECRET` (mind. 32 Zeichen) startet der Server nicht.

**Administrator:** Das erste Konto wird *nicht* automatisch Administrator (sonst könnte jemand eine frisch gestartete Instanz übernehmen, bevor man sich selbst registriert). Stattdessen:

- mit SMTP: `ADMIN_EMAIL=du@example.org` in der `.env` setzen – das Konto mit dieser Adresse wird Administrator, sobald die Adresse über den Link in der Willkommensmail bestätigt ist, oder
- ohne SMTP: unter `BASE_URL` registrieren und dann `docker compose exec web node scripts/admin.mjs make-admin <username>` ausführen.

Bestehende Administratoren bleiben beim Update Administratoren. Wer keine weiteren Registrierungen möchte, setzt danach `ALLOW_SIGNUP=false` und startet mit `docker compose up -d` neu.

**Reverse-Proxy und Client-IP:** Für das Rate-Limiting (Login, Registrierung, E-Mails) liest die App die Client-IP aus `X-Forwarded-For` – und zwar den Eintrag, den der *eigene* Proxy rechts anhängt (`TRUST_PROXY_HOPS`, Standard `1`). Bei zwei Proxys hintereinander (z. B. CDN + Caddy) `TRUST_PROXY_HOPS=2` setzen. Der Proxy muss die Client-Adresse anhängen (Caddy und Traefik tun das automatisch, bei nginx `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`). Ist die App ohne Proxy erreichbar, kann jeder den Header fälschen – daher die Bindung an `127.0.0.1`.

**Security-Header:** Die App setzt selbst eine Content-Security-Policy und `Strict-Transport-Security` (ohne `includeSubDomains`; Browser beachten HSTS nur über HTTPS). Wer HSTS auf alle Subdomains ausdehnen möchte, ergänzt das im Reverse-Proxy.

Beispiel für Caddy:

```
pomokat.example.org {
  reverse_proxy localhost:3000
}
```

**Wenn sich andere Personen registrieren können** (`ALLOW_SIGNUP=true`), setze unbedingt auch:

- `TERMS_MARKDOWN_FILE` (oder `TERMS_MARKDOWN`): eigene Nutzungsbedingungen, denen neue Konten zustimmen müssen. Vorlage: [`docs/nutzungsbedingungen-vorlage.md`](docs/nutzungsbedingungen-vorlage.md). Web und App verlinken sie als `BASE_URL/nutzungsbedingungen`.
- `REPORT_EMAIL`: Adresse der Person, die Meldungen prüft. Du bist auf deiner Instanz für die Moderation zuständig.
- `SMTP_*`: damit der Server Meldungen selbst verschicken kann. Ohne SMTP öffnet „Melden“ nur das Mailprogramm der meldenden Person, und `REPORT_EMAIL` ist öffentlich sichtbar.

Alle Einstellungen stehen kommentiert in [`.env.example`](.env.example): Basis-URL, Secret, Datenbank, SMTP (optional), `ALLOW_SIGNUP`, `SELF_PICK_MAP`, `ADMIN_EMAIL`, `TRUST_PROXY_HOPS`, Foto-Speicher (Volume oder S3-kompatibel), Speicherlimit je Konto (`STORAGE_LIMIT_GB`, Standard 2 GB), `REPORT_EMAIL`, Impressum, Datenschutzerklärung und Nutzungsbedingungen (Markdown direkt oder als Datei über `*_FILE`).

### Betrieb

```bash
docker compose pull && docker compose up -d                       # aktualisieren
docker compose logs -f web                                        # Logs
docker compose exec web node scripts/admin.mjs reset-password anna   # Passwort zurücksetzen (ohne E-Mail)
docker compose exec web node scripts/admin.mjs make-admin anna     # Administrator-Rolle vergeben
docker compose exec web node scripts/admin.mjs delete-user anna    # Konto samt Fotos löschen (DSGVO)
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
- **Push** (`POST /api/v1/sync/push`): Die App schickt nur die geänderten Felder. Der Server prüft bei jeder Änderung die Rechte (Eigentum oder Freigabe „Bearbeiten“; Sichtbarkeit und Löschen von Flächen/Bäumen nur Eigentümer) und validiert die Felder. Bestätigte Zeilen verlieren ihre dirty-Markierung, aber nur, wenn `local_rev` unverändert ist. Der Server nimmt höchstens 1000 Änderungen pro Anfrage an (`MAX_PUSH`), die App sendet in Paketen zu 500 (`PUSH_BATCH_SIZE`), Eltern vor Kindern: Eine Sorte am Baum, ein Eintrag oder Foto geht erst hoch, wenn der zugehörige Baum (bzw. die Fläche, Sorte oder der Eintrag) schon auf dem Server ist oder im selben Paket davor steht. Kennt der Server den Baum noch nicht oder tritt ein vorübergehender Fehler auf, antwortet er mit `retry`; die App behält die Änderung und sendet sie später erneut. Unveränderte Felder ignoriert der Server (keine neue `server_seq`).
- **Pull** (`GET /api/v1/sync/pull?cursor=…`): Der Server liefert alle sichtbaren Zeilen mit `server_seq > cursor`, seitenweise. Der Client übernimmt pro Feld den Serverwert, außer das Feld ist lokal noch nicht hochgeladen.
- **Konflikte:** Last-Write-Wins pro Feld, in der Reihenfolge, in der die Änderungen beim Server eingehen. Ändern zwei Geräte verschiedene Felder desselben Baums, bleiben beide Änderungen erhalten.
- **Löschungen haben Vorrang:** Gelöschte Zeilen (Soft-Delete) werden durch spätere Änderungen nicht wiederbelebt; ein gelöschter Baum löscht seine Sorten, Einträge und Fotos mit.
- **Freigaben:** Der Pull liefert einen `access_hash` über alle fremden Flächen, Bäume und Sorten samt Rolle. Ändert er sich (neue oder entzogene Freigabe, Baum verschoben), holt die App alles ab Cursor 0 neu und entfernt fremde Daten, die nicht mehr geliefert werden.
- **Kurz-ID (`short_id`):** entsteht offline. Ist sie beim ersten Sync schon vergeben, vergibt der Server eine neue und meldet sie zurück. Danach ist sie unveränderlich (sie steht auf Schildern).
- **Datenstand und ältere Apps:** Neben dem Wire-Protokoll (`protocol`, weiterhin 1) meldet die App ihren Datenstand `data_version` (`SYNC_DATA_VERSION`, derzeit 3) beim Pull als Parameter `?data_version=3` und beim Push im Body. Fehlt er, behandelt der Server den Client als Datenstand 1 (App ≤ 1.1.0):
  - *Neue Felder* (Obstart, Zustand, Maße, Schäden, Habitat, Sorten-Notizen, Kronenform) sind unkritisch: Clients übernehmen beim Pull nur die Felder ihrer eigenen `SYNC_FIELDS`-Liste und schicken nur diese zurück; der Server setzt beim Anlegen durch alte Apps die Standardwerte (`apfel`, `lebend`).
  - *Neue Enum-Werte*, die alte Apps zum Absturz bringen würden (Bestimmungsstatus `nicht_bestimmbar`, `saemling`, `unterlage`), bildet der Server **nur in der Pull-Antwort** auf `unbestimmt` ab (`downgradePulledRow`). Mitgelieferte Sorten, die die alte App nicht kennt (Nr. > 31), erscheinen dort als Arbeitsname, sofern keiner gesetzt ist. Schickt die alte App genau diese Ersatzwerte zurück (z. B. weil eine andere Angabe geändert wurde), verwirft der Server sie (`protectLegacyPush`) – der echte Wert bleibt erhalten; eine echte Änderung (anderer Wert) wird normal übernommen.
  - Neue Pflegemaßnahmen (`befund`, `abgang`, `nachpflanzung` u. a.) brauchen keine Abbildung: alte Apps zeigen unbekannte Typen als „Sonstiges“ an, ohne den gespeicherten Wert zu ändern. Abgegangene Bäume erscheinen in alten Apps als normale Bäume.
  - Unbekannte Schadensarten/Habitatmerkmale (künftiger Versionen) verwirft der Server beim Push still, statt die ganze Änderung abzulehnen; neue Apps zeigen unbekannte Werte mit Rückfall an (`statusDef`, `speciesDef`, `treeStatusDef`).
  - *Datenstand 3:* Die Tabellen `determinations` (Bestimmungshistorie je Sorte am Baum) und `tasks` (geplante Maßnahmen für Baum oder Fläche) liefert der Pull nur an Clients mit Datenstand ≥ 3 (`syncTablesFor`). Der aktuelle Stand der Bestimmung steht weiterhin in `grafts` (Status, Bestimmer, Datum, Begründung) und wird beim Speichern einer Bestimmung aus der maßgeblichen (jüngsten mit Ergebnis) abgeleitet – Filter, Karte, öffentliche Seiten und alte Apps sehen ihn unverändert. Ändert eine alte App den Status direkt, fehlt dieser Schritt in der Historie. Die neuen Bestimmungs-Fotoarten (`laengsschnitt`, `querschnitt`, `bluete`, `blatt`, `habitus`) sehen ältere Clients als `frucht`; schicken sie diesen Ersatzwert zurück, bleibt der echte Wert erhalten. Erntemengen mit Einheit (`amount`, `unit`) setzen serverseitig `kg` aus der Umrechnung (Kiste 15 kg, Sack 25 kg, Zentner 50 kg, Liter Saft 1,5 kg) – alte Apps und alle Auswertungen arbeiten weiter mit `kg`. Neue Sorten- (`bloom`, `ploidy`) und Flächenfelder (`parcel`, `funding_program`, `contract_number`, `managed_since`) brauchen keine Abbildung. Bei der Migration übernimmt die Cloud bisherige Bestimmungsangaben als erste Bestimmung (feste ID `de7e…`, gleich in App-Migration v5, daher keine Doppelungen). Eine neue App an einem älteren Server bekommt Änderungen an den neuen Tabellen als „abgelehnt“ zurück – Cloud vor den Apps aktualisieren.
  - Nach dem App-Update (SQLite-Migration v4 bzw. v5) holt die App einmal alles ab Cursor 0 neu, damit Felder, die die alte Version beim Pull verworfen hat, nachgeladen werden. `/api/v1/instance` meldet den Datenstand des Servers (`data_version`).
- **Fotos:** Erst wird die Foto-Zeile synchronisiert, dann die Datei per `PUT /api/v1/photos/<id>/file` hochgeladen (Einstellung „nur im WLAN“, Wiederholung beim nächsten Sync oder Netzwechsel). Ist das Speicherlimit des Kontos erreicht, antwortet der Server mit `507`; das Foto bleibt dann auf dem Gerät in der Warteschlange. Fotos anderer Geräte lädt die App bei Bedarf und speichert sie im Cache.

### API für die App

| Methode | Pfad | Zweck |
| --- | --- | --- |
| GET | `/api/v1/instance` | Instanz-Infos (prüft die Server-URL) und Fähigkeiten (`report_mode`, `terms`, `blocking`; fehlen bei älteren Servern) |
| POST | `/api/v1/auth/login`, `/refresh`, `/logout` | Anmeldung mit Access- und Refresh-Token |
| GET/PATCH | `/api/v1/me` | Konto und Konto-Sichtbarkeit |
| POST | `/api/v1/sync/push` | Änderungen hochladen |
| GET | `/api/v1/sync/pull` | Änderungen holen |
| GET/PUT | `/api/v1/photos/<id>/file` | Fotodatei laden oder hochladen |
| GET/PUT | `/api/v1/profile` | Profil-Kacheln |
| GET/POST/PATCH/DELETE | `/api/v1/shares` | Freigaben |
| POST | `/api/v1/reports` | Inhalt oder Person melden (`{type, id, reason?, description?}`) |
| GET/POST | `/api/v1/blocks` | Blockierte Personen auflisten, Person blockieren |
| DELETE | `/api/v1/blocks/<user_id>` | Blockierung aufheben |
| GET | `/api/v1/work` | Arbeitsstunden |
| GET | `/api/v1/plaques` | QR-Plaketten als PDF/SVG |
| GET | `/api/v1/export/geojson`, `/csv`, `/grafts` (je Sorte am Baum), `/kml`, `/gpx`, `/backup` | Export (eigene und freigegebene Bäume) |
| GET | `/api/v1/export/meadow-report?meadow=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD` | Maßnahmennachweis einer Fläche (CSV) |

## Lizenz

[MIT](../LICENSE)
