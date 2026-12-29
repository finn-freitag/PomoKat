# Datenschutzerklärung

> **Hinweis für Betreiber (diesen Absatz vor Veröffentlichung entfernen):**
> Diese Vorlage ist auf den tatsächlichen Funktionsumfang der PomoKat-Cloud und der PomoKat-App abgestimmt. Bitte alle Platzhalter in `[eckigen Klammern]` durch eure Angaben ersetzen, nicht genutzte optionale Bausteine (z. B. SMTP oder S3) streichen und die Erklärung per `PRIVACY_MARKDOWN_FILE` einbinden. Diese Vorlage ersetzt keine Rechtsberatung.

## 1. Verantwortlicher

Verantwortlich für die Datenverarbeitung auf dieser PomoKat-Instanz im Sinne der Datenschutz-Grundverordnung (DSGVO) ist:

**[Name / Verein / Kommune]**  
**[Straße Hausnummer]**  
**[PLZ Ort, Land]**  
**E-Mail:** [datenschutz@example.org]  
**[Optional: Telefon / Datenschutzbeauftragte*r]**

## 2. Grundsätze dieser Anwendung

PomoKat ist eine datensparsame Open-Source-Software zur Dokumentation von Streuobstwiesen:

- **Kein Tracking, keine Werbung, keine Analyse-Tools** (z. B. kein Google Analytics, keine Werbe-Pixel).
- **Keine externen Schriftarten oder CDNs:** Schriften, Icons und Skripte werden lokal ausgeliefert.
- **Privat als Standard:** Neue Benutzerprofile, Flächen und Bäume sind standardmäßig privat und für Fremde nicht sichtbar.

## 3. Bereitstellung der Website und Server-Logfiles

Beim Aufruf dieser Website verarbeitet unser Webserver bzw. Reverse-Proxy technisch erforderliche Verbindungsdaten (z. B. IP-Adresse, Datum und Uhrzeit, aufgerufene Seite, HTTP-Statuscode, Browsertyp/-version).

- **Zweck:** Auslieferung der Website, Systemsicherheit und Fehleranalyse.
- **Rechtsgrundlage:** Berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO).
- **Speicherdauer:** Server-Logfiles werden spätestens nach **[z. B. 7 oder 14 Tagen]** automatisch gelöscht oder anonymisiert.

Zum Schutz vor Missbrauch (Brute-Force-Angriffe auf Anmeldung, Registrierung und E-Mail-Funktionen sowie massenhafte Meldungen) speichert die Anwendung IP-Adressen vorübergehend im Arbeitsspeicher (Rate-Limiting, Art. 6 Abs. 1 lit. f DSGVO). Diese Einträge werden nach Ablauf des Zeitfensters (15 bis 60 Minuten) verworfen und nicht dauerhaft auf der Festplatte gespeichert.

## 4. Cookies und lokaler Browserspeicher (§ 25 TDDDG)

Diese Website setzt **keine Tracking- oder Marketing-Cookies**. Es kommen ausschließlich technisch notwendige Speicherungen gemäß § 25 Abs. 2 Nr. 2 TDDDG zum Einsatz:

- **Sitzungs-Cookie (`__Host-pk_session`):** Wird ausschließlich nach der Anmeldung gesetzt, um die aktive Sitzung zuzuordnen (`HttpOnly`, `Secure`, `SameSite=Lax`). Gültigkeit: bis zu 30 Tage nach letzter Nutzung, maximal 180 Tage.
- **`localStorage` (`pomokat.plaque-fields`):** Speichert im eingeloggten Plaketten-Generator lokal im Browser, welche Felder zuletzt für den Druck ausgewählt wurden.
- **`sessionStorage` (`pomokat.public-map-consent`):** Speichert nur dann, wenn du auf einer öffentlichen Seite ausdrücklich „Auswahl für diese Browser-Sitzung merken“ ankreuzt, deine Einwilligung zum Laden externer Luftbildkacheln bis zum Schließen des Browser-Tabs.

## 5. Benutzerkonto, Synchronisation und Fachdaten

Bei der Registrierung und Nutzung eines Kontos verarbeiten wir folgende Daten:

- **Kontodaten:** E-Mail-Adresse, Benutzername (inkl. reservierter früherer Benutzernamen bei Namenswechsel), Anzeigename, Passwort (ausschließlich als kryptografischer Argon2id-Hash), optionale Profilangaben und Profilbild.
- **Fachdaten:** Angelegte Flächen, Bäume (inkl. Koordinaten), Sorten, Bestimmungen, Pflege- und Ertragseinträge, geplante Maßnahmen, Fotos sowie Freigaben an andere Konten.
- **Blockierte Personen:** Blockierst du jemanden, speichern wir, welches Konto du wann blockiert hast, damit diese Person dir nichts mehr freigeben kann. Die Liste siehst nur du (*Konto → Blockierte Personen*), sie ist Teil deines Datenexports. Der Eintrag wird gelöscht, wenn du die Blockierung aufhebst oder eines der beiden Konten gelöscht wird. Rechtsgrundlage ist unser berechtigtes Interesse und das der Nutzerinnen und Nutzer am Schutz vor Belästigung (Art. 6 Abs. 1 lit. f DSGVO).
- **Sitzungsdaten:** Zur Sicherheit und Geräteverwaltung (abrufbar unter *Konto → Sitzungen & Geräte*) speichern wir pro Sitzung Gerätetyp/Browser (`User-Agent`), Zeitstempel (Erstellung, letzte Aktivität) sowie die **gekürzte IP-Adresse** (IPv4 `/24`, IPv6 `/48`).
- **Foto-Metadaten:** Beim Hochladen von Fotos und Profilbildern entfernt der Server automatisch alle EXIF-, XMP- und IPTC-Metadaten (insbesondere GPS-Koordinaten und Gerätedaten).
- **Rechtsgrundlage:** Vertragserfüllung bzw. Bereitstellung der Plattform (Art. 6 Abs. 1 lit. b DSGVO); Sitzungsübersicht zudem berechtigtes Interesse an der Kontosicherheit (Art. 6 Abs. 1 lit. f DSGVO).

## 6. E-Mail-Versand *(falls SMTP eingerichtet)*

Sofern auf dieser Instanz der E-Mail-Versand aktiviert ist, senden wir E-Mails zur Bestätigung deiner E-Mail-Adresse, zum Zurücksetzen des Passworts, bei sicherheitsrelevanten Änderungen (Passwort- oder E-Mail-Wechsel) sowie für wichtige betriebliche Mitteilungen zu deinem Konto.

- **Rechtsgrundlage:** Vertragserfüllung (Art. 6 Abs. 1 lit. b DSGVO) bzw. berechtigtes Interesse an der Kontosicherheit (Art. 6 Abs. 1 lit. f DSGVO).
- **Einmal-Links (Tokens):** Bestätigungslinks sind 72 Stunden, Passwort-Reset-Links 2 Stunden gültig. Abgelaufene Tokens werden automatisch aus der Datenbank gelöscht.
- **Versanddienstleister:** **[Eigener Mailserver / Name und Sitz des SMTP-Anbieters; ggf. Hinweis auf Auftragsverarbeitung nach Art. 28 DSGVO]**.

## 7. Öffentliche Seiten, QR-Plaketten und Freigaben

Standardmäßig sind dein Profil sowie alle Flächen und Bäume privat. Erst wenn du einzelne Kacheln, Flächen oder Bäume ausdrücklich auf „öffentlich“ stellst oder gezielt für andere Benutzerkonten freigibst, werden die ausgewählten Angaben angezeigt (Art. 6 Abs. 1 lit. a bzw. lit. b DSGVO).

Öffentlich freigegebene Bäume, die als „Selbstpflücken erlaubt“ markiert sind, erscheinen zusätzlich gesammelt auf der für alle einsehbaren Selbstpflück-Karte (`/selbstpfluecken`) – mit genauer oder ungefährer Position, je nach deiner Einstellung. [Absatz entfernen, falls `SELF_PICK_MAP` nicht aktiviert ist.]

Interne Felder wie Pflegenotizen, Eigentümer-/Adressangaben, Flurstücks- und Förderdaten, Vitalität, Schäden und Habitatmerkmale werden niemals öffentlich angezeigt.

## 8. Meldungen von Inhalten und Personen *(falls `REPORT_EMAIL` eingerichtet)*

Meldest du in der App oder auf der Website einen Inhalt oder eine Person, schickt der Server die Meldung per E-Mail an unsere Meldeadresse. In der Anwendungsdatenbank wird sie nicht gespeichert.

- **Daten der meldenden Person:** mit Konto Benutzername, Anzeigename und E-Mail-Adresse des Kontos, ohne Konto die angegebene E-Mail-Adresse, dazu Grund, freiwillige Beschreibung und Zeitpunkt. Deine IP-Adresse steht nicht in der Meldung. Sie wird nur für die Begrenzung der Anzahl kurzzeitig im Arbeitsspeicher gehalten (siehe Abschnitt 3).
- **Daten der gemeldeten Person:** Bezeichnung und Link des Inhalts, Benutzername und Anzeigename der Person, der er gehört, bei Fotos auch der Person, die es hochgeladen hat.
- **Server-Log:** Beim Versand wird der Betreff der E-Mail protokolliert (was gemeldet wurde, nicht von wem).
- **Zweck und Rechtsgrundlage:** Prüfung von Hinweisen auf rechtswidrige Inhalte und Verstöße gegen die Nutzungsbedingungen. Soweit wir gesetzlich dazu verpflichtet sind, Art. 6 Abs. 1 lit. c DSGVO in Verbindung mit Art. 16 der Verordnung (EU) 2022/2065 (DSA), im Übrigen berechtigtes Interesse an einem sicheren Dienst (Art. 6 Abs. 1 lit. f DSGVO).
- **Empfänger:** die Betreiber dieser Instanz und die beteiligten E-Mail-Anbieter (Versand siehe Abschnitt 6; Postfach der Meldeadresse: **[Name und Sitz des E-Mail-Anbieters]**).
- **Speicherdauer:** Wir löschen Meldungen, sobald sie abschließend bearbeitet sind und keine gesetzlichen Pflichten oder offenen Rechtsfragen entgegenstehen, in der Regel nach **[z. B. 6 Monaten]**.

*(Ohne SMTP ersetzen durch:)* Der Melden-Knopf öffnet dein eigenes E-Mail-Programm. Wir erhalten die Daten, die du uns mit dieser E-Mail schickst.

## 9. Externe Luftbild- und Kartenquellen

Für die Kartendarstellung können Luftbilder und Kartenkacheln externer Anbieter geladen werden. Dabei überträgt dein Browser bzw. die App technisch bedingt deine IP-Adresse an den jeweiligen Kachelserver. Der Browser sendet dabei keinen `Referer`-Header. Ausnahme ist OpenStreetMap: Die Nutzungsregeln verlangen ihn, übertragen wird nur die Domain dieser Website, nicht die aufgerufene Seite.

- **Öffentliche Seiten (`/b/…`, `/w/…`, `/<username>`, `/selbstpfluecken`):** Kartenbilder von **OpenStreetMap** (OpenStreetMap Foundation, Vereinigtes Königreich) werden erst geladen, nachdem du ausdrücklich auf **„Karte laden“** geklickt hast (2-Klick-Lösung, Art. 6 Abs. 1 lit. a DSGVO). Du kannst eine gemerkte Sitzungs-Einwilligung jederzeit direkt unter der Karte widerrufen.
  **Hinweis zur Drittlandübermittlung:** Für das Vereinigte Königreich besteht ein Angemessenheitsbeschluss der EU-Kommission (Art. 45 DSGVO). Die OpenStreetMap Foundation liefert Kacheln über ein weltweites Servernetz aus. Einzelheiten stehen in ihrer [Datenschutzerklärung](https://osmfoundation.org/wiki/Privacy_Policy).
- **Eingeloggter Bereich & Mobile-App:** In den Einstellungen kannst du selbst wählen, welche Kartenquelle genutzt wird:
  - *OpenStreetMap* (OpenStreetMap Foundation, Vereinigtes Königreich),
  - amtliche Luftbilder (DOP) der Landesvermessung von Baden-Württemberg, Bayern, Brandenburg/Berlin, Hessen, Niedersachsen, Nordrhein-Westfalen, Rheinland-Pfalz, Sachsen und Thüringen (Behörden in Deutschland),
  - oder eine selbst eingetragene HTTPS-Kachel-URL.

## 10. Optionale Diktierfunktion (Spracherkennung)

Die Diktierfunktion in Textfeldern wird ausschließlich auf deinen ausdrücklichen Klick auf die Mikrofon-Taste aktiviert (Art. 6 Abs. 1 lit. a DSGVO).

- **Im Browser:** Nutzt die eingebaute Web Speech API deines Browsers. Je nach Browser (z. B. Chrome, Edge, Safari) können Sprachdaten zur Umwandlung in Text an Server des Browser-Herstellers (ggf. in den USA) übertragen werden.
- **In der Android-App:** Nutzt die Spracherkennung des Betriebssystems (je nach Geräteeinstellung lokal auf dem Gerät oder über den eingestellten Sprachdienst).

## 11. Mobile-App (PomoKat für Android)

Die Android-App funktioniert vollständig offline und ohne Konto. Alle Daten bleiben lokal in einer SQLite-Datenbank und im App-Dateispeicher auf deinem Gerät, bis du dich aktiv mit dieser oder einer anderen PomoKat-Cloud verbindest.

- **Berechtigungen:** Standort (GPS) nur zur Baumverortung und Kartenposition; Kamera/Fotos nur für Baumfotos; Mikrofon nur für die optionale Diktierfunktion.
- **Anmeldedaten:** Access- und Refresh-Tokens werden verschlüsselt im sicheren Speicher des Betriebssystems (`expo-secure-store`) abgelegt.
- **APK-Download:** Links zum Download der Android-App verweisen auf GitHub Releases (`github.com`). Erst beim Anklicken des Download-Links wird eine Verbindung zu GitHub (GitHub Inc., USA) hergestellt.

## 12. Hosting und Empfänger

Diese Instanz wird betrieben bei: **[Name und Anschrift des Hosting-Anbieters, z. B. Serverstandort Deutschland / EU, AVV nach Art. 28 DSGVO abgeschlossen]**.

*(Optional, falls S3 genutzt wird:)* Hochgeladene Fotos werden in einem S3-kompatiblen Objektspeicher bei **[Name, Standort des S3-Anbieters]** gespeichert.

Eine sonstige Weitergabe deiner Daten an Dritte erfolgt nicht, es sei denn, wir sind gesetzlich dazu verpflichtet.

## 13. Speicherdauer und Löschung

- **Kontodaten und Inhalte:** Werden gespeichert, solange dein Konto besteht. Du kannst dein Konto jederzeit selbst unter *Konto → Konto löschen* vollständig löschen (oder dich per E-Mail an uns wenden).
- **Wirkung der Löschung:** Mit der Kontolöschung werden dein Konto, alle eigenen Flächen, Bäume, Einträge, Fotos, Profilbild, Sitzungen, Tokens, Freigaben und reservierten Benutzernamen endgültig gelöscht. Sofern du über Freigaben an Einträgen anderer Nutzer mitgewirkt hast, wird dort dein Name bzw. deine Benutzer-ID anonymisiert.
- **Automatische Bereinigung:** Abgelaufene Sitzungen (inkl. gekürzter IP-Adresse), abgelaufene E-Mail-Tokens sowie Dateien gelöschter Fotos werden regelmäßig automatisch entfernt.

## 14. Deine Rechte (Betroffenenrechte)

Du hast nach der DSGVO jederzeit folgende Rechte gegenüber dem Verantwortlichen:

- **Auskunft (Art. 15 DSGVO) & Datenübertragbarkeit (Art. 20 DSGVO):** Du kannst alle zu deinem Konto gespeicherten Daten jederzeit direkt unter *Konto → Vollständiger Datenexport (DSGVO)* im maschinenlesbaren JSON-Format herunterladen (sowie GeoJSON, CSV, KML, GPX).
- **Berichtigung (Art. 16 DSGVO):** Du kannst deine Angaben jederzeit in den Kontoeinstellungen korrigieren.
- **Löschung (Art. 17 DSGVO):** Du kannst dein Konto und alle Daten selbst unter *Konto → Konto löschen* entfernen oder die Löschung bei uns beantragen.
- **Einschränkung der Verarbeitung (Art. 18 DSGVO)** sowie **Widerspruch (Art. 21 DSGVO)** gegen Verarbeitungen auf Grundlage von Art. 6 Abs. 1 lit. f DSGVO.
- **Widerruf erteilter Einwilligungen (Art. 7 Abs. 3 DSGVO)** jederzeit mit Wirkung für die Zukunft.

## 15. Beschwerderecht bei einer Aufsichtsbehörde (Art. 77 DSGVO)

Du hast das Recht, dich bei einer Datenschutz-Aufsichtsbehörde über die Verarbeitung deiner personenbezogenen Daten durch uns zu beschweren – insbesondere bei der für deinen Wohnort oder für unseren Sitz zuständigen Landesdatenschutzbehörde (**[Optional: Name und Website der zuständigen Landesdatenschutzbehörde]**).

*Stand: [Monat Jahr]*
