# PomoKat – Mobile-App

Offline-App (React Native mit Expo SDK 58), mit der man Streuobstbäume direkt auf der Wiese dokumentiert – optional synchronisiert mit einer PomoKat-Cloud.

<table>
  <tr>
    <td align="center" width="33%"><img src="../web/public/screenshots/app-map.webp" alt="Luftbildkarte" width="200" /><br /><sub>Karte &amp; Flächen</sub></td>
    <td align="center" width="33%"><img src="../web/public/screenshots/app-tree.webp" alt="Baumprofil" width="200" /><br /><sub>2-Tap-Erfassung</sub></td>
    <td align="center" width="33%"><img src="../web/public/screenshots/app-tasks.webp" alt="Pflegeplanung" width="200" /><br /><sub>Pflegeplanung</sub></td>
  </tr>
</table>

## Funktionen

- **Karte und Flächen:** Wiesen bzw. Flurstücke als Polygon auf dem Luftbild zeichnen (Ecken antippen oder am Fadenkreuz setzen, Ecken verschieben). Die Fläche wird automatisch berechnet.
- **Bäume verorten:** Fadenkreuz auf den Stamm im Luftbild schieben. Alternativ **GPS mitteln**: 8 Sekunden lang wird gemessen und nach Genauigkeit gewichtet, weil GPS unter Baumkronen 3–5 m abweicht. Ein Baum, der innerhalb einer Fläche gesetzt wird, wird ihr automatisch zugeordnet.
- **Karten und Luftbilder:** Amtliche Open-Data-DOPs für 9 Bundesländer (BW, BY, BB, HE, NI, NRW, RLP, SN, TH via WMS), OpenStreetMap (Voreinstellung) sowie eigene XYZ- oder WMS-Quellen.
- **Große Bestände, Kompass & QR-Scanner:** Räumliches Marker-Clustering auf der Karte (500+ Bäume), Kompass-Blickrichtungsanzeige mit Blickkegel sowie integrierter Offline-QR-Code-Scanner (direkt per lokaler `short_id` ins Baumprofil).
- **Onboarding & Beispielwiese:** Geführter Einstieg beim ersten Start mit optionaler Beispiel-Streuobstwiese (jederzeit mit einem Tipp entfernbar).
- **Offline-Kartenverwaltung:** Jede angesehene Kachel bleibt im Cache. Für Quellen mit erlaubtem Massendownload (z. B. amtliche DOPs) lassen sich gezielt Flächen oder Ausschnitte samt Detailstufe vorab herunterladen, verwalten und als Abdeckungs-Overlay auf der Karte anzeigen.
- **Baumprofil:** Pflanzjahr, Stammform, Unterlage, Patenschaft, Notizen und eine dauerhafte Kurz-ID (z. B. `3tgsp`) für QR-Plaketten (`/b/<id>` in der Cloud).
- **Mehrsortenbäume:** beliebig viele Sorten pro Baum, jeweils mit Veredelungsjahr, Kronenbereich und Kennzeichnung der Hauptsorte.
- **Bestimmungsstatus:** Unbestimmt / Vermutet / Gesichert sowie Nicht bestimmbar, Sämling und Unterlage durchgewachsen, dazu Datum, Bestimmer/in, Begründung und Fotos von Frucht, Kelch und Stiel. Für unbestimmte Sorten gibt es einen Arbeitsnamen.
- **Erfassung mit 2 Taps:** Erziehungsschnitt, Erhaltungsschnitt, Misteln und Wühlmausschutz werden mit einem Tipp gespeichert. Danach kann man den Eintrag rückgängig machen.
- **Ernte und Erträge:** Bonitur 0–5 (ein Tipp) und optional die Erntemenge in kg, Kisten, Säcken, Zentnern oder Litern Saft (für die Auswertung in kg umgerechnet). Vorjahre lassen sich nachtragen. Ein Balkendiagramm zeigt die Alternanz.
- **Sammel-Einsatz:** eine Maßnahme für viele Bäume einer Fläche auf einmal erfassen, mit Stunden und Beteiligten.
- **Bestimmung:** Bestimmungshistorie je Sorte am Baum (Bestimmer/in, Datum, Status, Methode, Belegfrüchte, Notiz); der aktuelle Status ergibt sich aus der jüngsten Bestimmung mit Ergebnis. Bestimmungsfotos: Frucht ganz, Längs- und Querschnitt, Kelch, Stiel, Blüte, Blatt, Habitus.
- **Pflegeplanung:** Maßnahmen für Baum oder Fläche mit Fälligkeitsdatum planen, Übersicht „überfällig / anstehend“, „Erledigt“ legt normale Einträge an (ohne Push-Erinnerungen).
- **Befruchter-Hinweis:** Warnung, wenn eine triploide Sorte keine diploide Sorte ähnlicher Blütezeit im Umkreis von 100 m hat (Blütezeit/Ploidie der mitgelieferten Apfelsorten nach Befruchtertabellen).
- **Foto-Zeitstrahl:** Fotos nach Monaten gruppiert (Bestimmungsfotos nach Fotoart), getaggt als vorher, nachher, Frucht, Längsschnitt usw. Ein Vergleich stellt zwei Fotos nebeneinander, mit einem Tipp „letztes Nachher-Foto ↔ aktuelles Foto“.
- **Für den Feldeinsatz:** Bedienelemente mindestens 56 px hoch, großer Kontrast, warmer Hintergrund gegen Blendung, haptisches Feedback, Diktierfunktion für alle Notizen.
- **Fotos:** werden zuerst lokal gespeichert und landen in einer Upload-Warteschlange (Standard: nur über WLAN). Mit Cloud-Konto werden sie hochgeladen; Fotos anderer Geräte und geteilter Bäume lädt die App bei Bedarf und speichert sie im Cache.
- **PomoKat-Cloud (optional):** Unter „Mehr“ mit Server-Adresse, E-Mail/Benutzername und Passwort anmelden (Konten entstehen nur auf der Website). Beim ersten Login werden vorhandene Daten auf Wunsch ins Konto übernommen. Synchronisiert wird beim Start, bei Netzwechsel, kurz nach Änderungen und per „Jetzt synchronisieren“ – offline geht nichts verloren. Beim Abmelden lassen sich die lokalen Daten behalten oder löschen.
- **Freigaben:** Flächen und einzelne Bäume per Benutzername zum Lesen oder Bearbeiten freigeben; geteilte Daten sind mit „geteilt von …“ gekennzeichnet und bei Lese-Freigaben schreibgeschützt.
- **Melden und Blockieren:** Geteilte Flächen, Bäume, fremde Fotos und Personen lassen sich den Betreibern der verbundenen Cloud melden (mit optionaler Beschreibung, nur online). „Person blockieren“ entfernt ihre Freigaben an dich und verhindert neue; aufheben unter *Mehr → PomoKat-Cloud → Blockierte Personen*. Was angeboten wird, richtet sich nach `/api/v1/instance` der Cloud.
- **Selbstpflücken:** pro Fläche (Standard aus) und pro Baum (wie Fläche / erlaubt / nicht erlaubt); Filter in der Baumliste und roter Punkt auf der Karte.
- **Sichtbarkeit:** Standard privat. Pro Konto, Fläche und Baum einstellbar (vererbt): öffentlich ja/nein, Position exakt/ungefähr/gar nicht, Sorte, Geschmack, Reife, Patenschaft, Pflanzjahr, Fotos, Ertragsdaten, Selbstpflücken.
- **Mit Konto außerdem:** Profil-Kacheln der öffentlichen Profilseite konfigurieren, Arbeitsstunden pro Person und Fläche, QR-Plaketten als PDF teilen.
- **Filter & Sortierung:** Sortierbar nach GPS-Entfernung („In meiner Nähe“ mit Live-Meteranzeige), Fläche, Nummer, letztem Schnitt, Sorte und Änderungsdatum; Filter für „Bestimmung offen“, „> 3 Jahre ohne Schnitt“, „ohne Sorte“, „ohne Position“ und Pflückreife nach Monat.
- **Import & Datensicherung:** Bestandsdaten-Import aus GeoJSON, CSV, KML und GPX (z. B. QGIS, QField, Excel, SEPP – inkl. ETRS89/UTM32-Umrechnung) sowie Komplett-Backup als ZIP inklusive Fotos und Backup-Wiederherstellung (JSON & ZIP).
- **Export:** CSV je Baum und je Sorte am Baum (Sortenkartierung, lesbare Statusnamen), GeoJSON (QGIS, Behörden), KML (Google Earth), GPX (GPS-Geräte), Maßnahmennachweis je Fläche und Zeitraum (CSV, mit Flurstück und Förderprogramm), JSON-Datensicherung und ZIP-Komplett-Backup inkl. Fotos.
- **Sortenkatalog:** 162 Sorten (Apfel, Birne, Kirsche, Zwetschge/Pflaume, Mirabelle/Reneklode, Quitte, Walnuss – verbreitete Streuobst- und Regionalsorten) mit Pflück- und Genussreife sind dabei und werden bei jedem App-Start mit der mitgelieferten Liste abgeglichen; eigene Sorten lassen sich ergänzen und bleiben unberührt.
- **Datenschutz:** Kein Tracking, keine Werbung. Ohne Cloud-Login bleiben alle Daten lokal auf dem Gerät; EXIF-/GPS-Metadaten werden beim Speichern von Fotos entfernt; Anmelde-Tokens liegen verschlüsselt in `expo-secure-store` (nur über HTTPS). Unter „Mehr“ sind Datenschutz-, Impressums-, Nutzungsbedingungs- (falls hinterlegt) und Kontoeinstellungs-Links der verbundenen Cloud-Instanz direkt erreichbar.

## Entwicklung

Das Repository ist ein npm-Workspace (App, Cloud und `packages/shared`). Abhängigkeiten im **Repository-Root** installieren:

```bash
npm install          # im Root; erzeugt über postinstall auch src/map/leafletAssets.ts
cd mobile
npx expo start       # Dev-Server
npm run typecheck
npx expo lint
```

### Expo Go oder Development Build

Fast alles läuft in **Expo Go**. Die eigene Diktier-Taste nutzt `expo-speech-recognition` und braucht deshalb einen Development Build:

```bash
npx expo run:android      # oder: npx eas-cli@latest build --profile development
```

In Expo Go zeigt die App stattdessen den Hinweis, das Mikrofon der Tastatur zu benutzen.

### Im Browser testen

Die Web-Variante ist nur zum Entwickeln gedacht. `expo-sqlite` braucht im Browser die Header `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: credentialless`. Der Expo-Dev-Server setzt sie für die HTML-Seite nicht, deshalb braucht man einen kleinen lokalen Proxy davor. Für Sync-Tests kann die Web-Variante eine lokal laufende Cloud (`http://localhost:3000`) nutzen; die Cloud-API sendet dafür CORS-Header.

Eine Standard-Server-Adresse für das Login-Feld lässt sich in `app.json` unter `expo.extra.defaultCloudUrl` vorbelegen.

## Aufbau

```
src/
  app/            Bildschirme (Expo Router): Tabs Karte/Bäume/Flächen/Mehr, Baum, Sorte, Fotos, Fläche, Sammel-Einsatz
  components/     UI-Bausteine (große Buttons, Bonitur, Diagramm, Diktierfeld, Toast, Sheet)
  db/             SQLite: Schema und Migrationen (db.ts), Datenzugriff (repo.ts), Sortenliste
  domain/         Typen und fachliche Konstanten (Stammformen, Maßnahmen, Status …)
  map/            Leaflet-Karte (WebView bzw. iframe), Kachelquellen, Offline-Kachel-Cache
  services/       Fotos, GPS (inkl. Mittelung), Upload-Warteschlange, Export, Cloud-Login (cloudAuth), Sync, Konto/Freigaben
  lib/            Hilfsfunktionen (Geo, Datum, IDs, Änderungs-Bus)
```

**Synchronisation:** Alle Datensätze haben UUIDs sowie `created_at`, `updated_at` und `deleted_at` (Soft-Delete). Schema v2 ergänzt `server_seq`, `dirty` (geänderte Felder) und `local_rev` sowie Eigentum und Freigabe-Rolle. Fachtypen, Konstanten, Kachelquellen, Sortenliste und das Sync-Protokoll kommen aus `packages/shared`. Das Verfahren (Last-Write-Wins pro Feld, Löschungen haben Vorrang, Neuabgleich bei geänderten Freigaben) ist in [`web/README.md`](../web/README.md#synchronisation-verfahren) beschrieben.

## Lizenz

[MIT](../LICENSE)
