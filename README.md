<p align="center">
  <img src="web/public/pomokat-icon.svg" alt="PomoKat Logo" width="84" />
</p>

<h1 align="center">PomoKat</h1>

<p align="center">
  <strong>Open-Source-Software zur Dokumentation von Streuobstbäumen – offline auf der Wiese und optional gemeinsam in der Cloud.</strong>
</p>

<p align="center">
  Für Pomologinnen und Pomologen, Streuobstvereine, Kommunen und Baumpaten · Kostenlos · Werbe- &amp; trackingfrei · DSGVO-konform · MIT-Lizenz
</p>

---

## Einblick in die App

<table>
  <tr>
    <td align="center" width="33%">
      <img src="web/public/screenshots/app-map.webp" alt="Luftbildkarte mit eingezeichneter Streuobstwiese und nummerierten Bäumen" width="220" /><br />
      <strong>Luftbildkarte &amp; Flächen</strong><br />
      <sub>Polygone, Fadenkreuz, GPS-Mittelung &amp; Offline-Gebiete</sub>
    </td>
    <td align="center" width="33%">
      <img src="web/public/screenshots/app-tree.webp" alt="Baumprofil mit Schnell-Tasten für Schnitt, Misteln, Wühlmaus, Ernte und Fotos" width="220" /><br />
      <strong>Baumprofil &amp; 2-Tap-Pflege</strong><br />
      <sub>Schnitt, Misteln, Wühlmaus, Ernte &amp; Fotos mit großen Tasten</sub>
    </td>
    <td align="center" width="33%">
      <img src="web/public/screenshots/app-yield.webp" alt="Sorten, geplante Maßnahmen sowie Balkendiagramm für Ertrag und Alternanz" width="220" /><br />
      <strong>Erträge &amp; Alternanz</strong><br />
      <sub>Behang 0–5, Erntemengen &amp; mehrjähriger Verlauf</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="web/public/screenshots/app-trees.webp" alt="Baumliste mit Suche, Obstart-Filtern, Reifemonaten und Status-Markierungen" width="220" /><br />
      <strong>Baumliste &amp; Filter</strong><br />
      <sub>Obstart, Pflückreife, offene Bestimmung &amp; Schnittbedarf</sub>
    </td>
    <td align="center" width="33%">
      <img src="web/public/screenshots/app-varieties.webp" alt="Sortenkatalog mit 162 mitgelieferten Obstsorten und Filter nach Obstart" width="220" /><br />
      <strong>Sortenkatalog (162 Sorten)</strong><br />
      <sub>Apfel, Birne, Kirsche, Zwetschge, Quitte, Walnuss u. v. m.</sub>
    </td>
    <td align="center" width="33%">
      <img src="web/public/screenshots/app-tasks.webp" alt="Pflegeplanung mit überfälligen, anstehenden und geplanten Maßnahmen" width="220" /><br />
      <strong>Pflegeplanung</strong><br />
      <sub>Überfällige und anstehende Maßnahmen je Baum &amp; Fläche</sub>
    </td>
  </tr>
</table>

## Überblick & Funktionen

PomoKat besteht aus einer **offline-fähigen Android-App** (nutzbar ganz ohne Konto) und einer **selbst hostbaren Web-Cloud** für Synchronisation, Teamarbeit, Auswertungen und QR-Plaketten:

- **Karte & Offline-Luftbilder:** Flächen als Polygon zeichnen, Bäume per Fadenkreuz oder 8-Sekunden-GPS-Mittelung verorten, Kompass-Blickrichtung auf der Karte sowie performantes Marker-Clustering für große Bestände (500+ Bäume). Unterstützt amtliche Open-Data-Orthophotos aus 9 Bundesländern (BW, BY, BB, HE, NI, NRW, RLP, SN, TH via WMS), OpenStreetMap als Straßenkarte sowie eigene HTTPS-XYZ- und WMS-Quellen – inkl. Offline-Kartenverwaltung mit Gebietsauswahl und Abdeckungs-Overlay.
- **Pomologie & Mehrsortenbäume:** 162 vorinstallierte Obstsorten (erweiterbar), beliebig viele Sorten pro Baum, Bestimmungshistorie (Status, Bestimmer/in, Methode, Belegfrüchte), strukturierte Bestimmungsfotos (Längs-/Querschnitt, Kelch, Stiel, Blüte, Blatt, Habitus) und automatischer Befruchter-Hinweis für triploide Apfelsorten.
- **Pflege, Erträge & Kataster:** 2-Tap-Erfassung draußen auf der Wiese, Diktierfunktion, Sammel-Einsätze mit Arbeitsstunden, Pflegeplanung, Ertrags-/Alternanz-Verlauf, Stamm- und Kronenmaße, Vitalität, Schäden (inkl. Feuerbrand-Hinweis) und Habitatmerkmale.
- **QR-Plaketten & öffentliche Seiten:** Druckfertige PDF- und SVG-Plaketten (einzeln oder A4-Bogen) mit dauerhaften Kurz-URLs für Bäume (`/b/<id>`) und Wiesen (`/w/<id>` mit Reifekalender) sowie konfigurierbaren Profilseiten (`/<username>`).
- **Teamarbeit, Import & offene Exporte:** Flächen oder Bäume per Benutzername zum Lesen oder Bearbeiten freigeben. Bestandsdaten-Import (GeoJSON, CSV, KML, GPX – inkl. ETRS89/UTM32) sowie Export als GeoJSON (QGIS/Behörden), KML, GPX, CSV (je Baum oder je Sorte), Förder-Maßnahmennachweis, JSON-Datensicherung und Komplett-Backup als ZIP inklusive Fotos (mit Wiederherstellung).
- **Datenschutz & DSGVO:** Kein Tracking, keine Werbung, keine externen Schriftarten/CDNs. Profile, Flächen und Bäume sind standardmäßig privat; interne Felder (Notizen, Eigentümer-/Flurstücksangaben, Schäden, Habitat) werden nie veröffentlicht. 2-Klick-Lösung für externe Luftbilder auf öffentlichen Seiten, automatische EXIF-/GPS-Entfernung aus Fotos, gekürzte Sitzungs-IPs (`/24` bzw. `/48`), automatische Bereinigung abgelaufener Sitzungen/Tokens, Selbstbedienungs-Datenauskunft, vollständige Kontolöschung sowie fertige [Muster-Datenschutzerklärung](web/docs/datenschutz-vorlage.md).

## Aufbau des Repositories

| Teil | Ordner | Stand | Beschreibung |
| --- | --- | --- | --- |
| **Mobile-App** (React Native / Expo) | [`mobile/`](mobile/) | 1.2 | Offline-App für den Feldeinsatz mit SQLite, Offline-Karten & optionalem Cloud-Sync |
| **PomoKat-Cloud** (Next.js / PostgreSQL) | [`web/`](web/) | 1.2 | Website, Dashboard, Sync-API, QR-Plaketten, Freigaben, Admin-Konsole & Docker-Setup |
| **Gemeinsamer Code** | [`packages/shared/`](packages/shared/) | 1.2 | Typen, 162 Sorten, Geo, Sichtbarkeit, Filter, Exporte & Sync-Protokoll |

## Schnellstart

### Android-App installieren
Fertige, signierte APKs stehen unter **[GitHub Releases](../../releases)** zum Download bereit. Die App funktioniert sofort lokal ohne Registrierung.

### Eigene PomoKat-Cloud hosten (Docker Compose)

```bash
mkdir pomokat && cd pomokat
curl -O https://raw.githubusercontent.com/finn-freitag/PomoKat/main/web/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/finn-freitag/PomoKat/main/web/.env.example
# .env anpassen: mindestens BASE_URL, SECRET (openssl rand -base64 48) und POSTGRES_PASSWORD
docker compose up -d
```

Ausführliche Betriebs-, Proxy-, SMTP-, S3- und Datenschutz-Hinweise stehen in [`web/README.md`](web/README.md).

## Entwicklung

Das Repository ist ein npm-Workspace. Abhängigkeiten einmal im Root installieren:

```bash
npm install
npm test          # Tests aller Pakete (Web-Integrationstests brauchen TEST_DATABASE_URL)
npm run typecheck
npm run lint
```

Details zu App und Cloud stehen in [`mobile/README.md`](mobile/README.md) und [`web/README.md`](web/README.md).

## Releases

Jeder Push auf den Branch `release` baut über GitHub Actions eine signierte Android-APK und ein App-Bundle (`.aab`), veröffentlicht beide unter [Releases](../../releases), lädt das Bundle zu Google Play hoch (sobald das Secret `PLAY_SERVICE_ACCOUNT_JSON` gesetzt ist, siehe [Workflow](.github/workflows/android-release.yml)) und baut mit demselben Tag das Docker-Image `ghcr.io/finn-freitag/pomokat-web` (`amd64` und `arm64`). Auch manuell erstellte Releases bekommen ein Image.

## Lizenz

[MIT](LICENSE)
