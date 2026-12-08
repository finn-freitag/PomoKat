# PomoKat – Mobile-App

Offline-App (React Native mit Expo SDK 58), mit der man Streuobstbäume direkt auf der Wiese dokumentiert.

## Funktionen

- **Karte und Flächen:** Wiesen bzw. Flurstücke als Polygon auf dem Luftbild zeichnen (Ecken antippen oder am Fadenkreuz setzen, Ecken verschieben). Die Fläche wird automatisch berechnet.
- **Bäume verorten:** Fadenkreuz auf den Stamm im Luftbild schieben. Alternativ **GPS mitteln**: 8 Sekunden lang wird gemessen und nach Genauigkeit gewichtet, weil GPS unter Baumkronen 3–5 m abweicht. Ein Baum, der innerhalb einer Fläche gesetzt wird, wird ihr automatisch zugeordnet.
- **Luftbilder:** Esri World Imagery, amtliche DOP für NRW und Bayern (WMS, Open Data), OpenStreetMap oder eine eigene XYZ-URL.
- **Offline-Karten:** Jede angesehene Kachel bleibt im Cache. Für Quellen, die es erlauben, lassen sich ganze Ausschnitte vorab herunterladen.
- **Baumprofil:** Pflanzjahr, Stammform, Unterlage, Patenschaft, Notizen und eine dauerhafte Kurz-ID (z. B. `3tgsp`) für spätere QR-Plaketten.
- **Mehrsortenbäume:** beliebig viele Sorten pro Baum, jeweils mit Veredelungsjahr, Kronenbereich und Kennzeichnung der Hauptsorte.
- **Bestimmungsstatus:** Unbestimmt / Verdacht / Gesichert, dazu Datum, Bestimmer/in, Begründung und Fotos von Frucht, Kelch und Stiel. Für unbestimmte Sorten gibt es einen Arbeitsnamen.
- **Erfassung mit 2 Taps:** Erziehungsschnitt, Erhaltungsschnitt, Misteln und Wühlmausschutz werden mit einem Tipp gespeichert. Danach kann man den Eintrag rückgängig machen.
- **Erträge:** Bonitur 0–5 (ein Tipp) und optional kg. Vorjahre lassen sich nachtragen. Ein Balkendiagramm zeigt die Alternanz.
- **Sammel-Einsatz:** eine Maßnahme für viele Bäume einer Fläche auf einmal erfassen, mit Stunden und Beteiligten.
- **Foto-Zeitstrahl:** Fotos nach Monaten gruppiert, getaggt als vorher, nachher, Frucht usw. Ein Vergleich stellt zwei Fotos nebeneinander, mit einem Tipp „letztes Nachher-Foto ↔ aktuelles Foto“.
- **Für den Feldeinsatz:** Bedienelemente mindestens 56 px hoch, großer Kontrast, warmer Hintergrund gegen Blendung, haptisches Feedback, Diktierfunktion für alle Notizen.
- **Fotos:** werden zuerst lokal gespeichert und landen in einer Upload-Warteschlange (Standard: nur über WLAN). Der Upload selbst kommt mit der Cloud-Synchronisation.
- **Filter:** „Bestimmung offen“, „> 3 Jahre ohne Schnitt“, „ohne Sorte“, „ohne Position“ und Pflückreife nach Monat.
- **Export:** GeoJSON (für QGIS und Behörden), CSV (mit Excel-tauglichen Umlauten) und eine vollständige JSON-Datensicherung.
- **Sortenkatalog:** 31 verbreitete Streuobstsorten mit Pflück- und Genussreife sind dabei, eigene Sorten lassen sich ergänzen.

## Entwicklung

```bash
npm install          # erzeugt über postinstall auch src/map/leafletAssets.ts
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

Die Web-Variante ist nur zum Entwickeln gedacht. `expo-sqlite` braucht im Browser die Header `Cross-Origin-Opener-Policy: same-origin` und `Cross-Origin-Embedder-Policy: credentialless`. Der Expo-Dev-Server setzt sie für die HTML-Seite nicht, deshalb braucht man einen kleinen lokalen Proxy davor.

## Aufbau

```
src/
  app/            Bildschirme (Expo Router): Tabs Karte/Bäume/Flächen/Mehr, Baum, Sorte, Fotos, Fläche, Sammel-Einsatz
  components/     UI-Bausteine (große Buttons, Bonitur, Diagramm, Diktierfeld, Toast, Sheet)
  db/             SQLite: Schema und Migrationen (db.ts), Datenzugriff (repo.ts), Sortenliste
  domain/         Typen und fachliche Konstanten (Stammformen, Maßnahmen, Status …)
  map/            Leaflet-Karte (WebView bzw. iframe), Kachelquellen, Offline-Kachel-Cache
  services/       Fotos, GPS (inkl. Mittelung), Upload-Warteschlange, Export
  lib/            Hilfsfunktionen (Geo, Datum, IDs, Änderungs-Bus)
```

**Vorbereitung für die Synchronisation:** Alle Datensätze haben UUIDs sowie `created_at`, `updated_at` und `deleted_at` (Soft-Delete). Damit kann die Cloud später Änderungen seit dem letzten Abgleich ermitteln. Bäume haben zusätzlich eine unveränderliche `short_id` für die QR-Kurz-URL `/b/<id>`. Die Sichtbarkeit auf der öffentlichen Infoseite wird schon jetzt pro Fläche oder Baum gepflegt.

## Lizenz

[MIT](../LICENSE)
