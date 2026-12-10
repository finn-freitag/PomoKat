import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon } from '@/components/Icon';
import { PhoneFrame } from '@/components/PhoneFrame';
import { env } from '@/lib/env';

export const metadata: Metadata = {
  title: 'Funktionen',
  description:
    'Alle Funktionen von PomoKat: Luftbildkarte, 162 Obstsorten, pomologische Bestimmung, 2-Tap-Pflege, Erträge & Alternanz, QR-Plaketten, Freigaben und offene Exporte.',
};

const SECTIONS = [
  { id: 'karte', label: 'Karte & Luftbilder' },
  { id: 'sorten', label: 'Sorten & Bestimmung' },
  { id: 'pflege', label: 'Pflege & Planung' },
  { id: 'ertraege', label: 'Erträge & Kataster' },
  { id: 'plaketten', label: 'QR-Plaketten & Seiten' },
  { id: 'team', label: 'Vereine & Datenschutz' },
  { id: 'export', label: 'Offline & Export' },
];

export default function FeaturesPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container stack">
          <span className="kicker">
            <Icon name="tree-outline" size={18} /> Funktionsübersicht
          </span>
          <h1>Alles, was auf der Streuobstwiese zählt</h1>
          <p className="lead">
            PomoKat verbindet eine schnelle, offline-fähige Android-App mit einer optionalen Web-Plattform. Hier findest du alle Werkzeuge im Überblick – vom Luftbild bis zum
            GIS-Export.
          </p>
          <div className="chips" style={{ marginTop: 8 }}>
            {SECTIONS.map((s) => (
              <a className="chip" key={s.id} href={`#${s.id}`}>
                {s.label}
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="karte">
        <div className="container feature-split">
          <div className="stack">
            <span className="kicker">01 · Karte &amp; Verortung</span>
            <h2>Flächen zeichnen und Bäume punktgenau setzen</h2>
            <p className="muted">
              Streuobstwiesen entstehen direkt auf dem hochauflösenden Luftbild als Polygon – die Fläche in m² oder Hektar berechnet PomoKat automatisch. Jeder Baum innerhalb
              eines Polygons wird der passenden Wiese zugeordnet.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Fadenkreuz oder gemitteltes GPS:</strong> Schiebe das Fadenkreuz direkt auf die Baumkrone im Luftbild – oder nutze die 8-Sekunden-GPS-Mittelung, die
                  Messwerte unter dichten Kronen nach Genauigkeit gewichtet.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Flexible Kartenquellen:</strong> Esri World Imagery, amtliche Orthophotos (DOP) für NRW und Bayern über WMS (Open Data), OpenStreetMap oder eine eigene
                  XYZ-Kachel-URL.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Farbcodierte Marker:</strong> Bestimmungsstatus (gesichert, vermutet, unbestimmt), Selbstpflück-Punkt und Filter nach Obstart direkt auf der Karte.
                </span>
              </li>
            </ul>
          </div>
          <div className="feature-media">
            <PhoneFrame
              src="/screenshots/app-map.webp"
              alt="Luftbildkarte in PomoKat mit eingezeichneter Streuobstwiese und nummerierten Bäumen"
              size="md"
            />
          </div>
        </div>
      </section>

      <section className="section alt" id="sorten">
        <div className="container feature-split reverse">
          <div className="stack">
            <span className="kicker">02 · Pomologie &amp; Sortenkatalog</span>
            <h2>162 Sorten an Bord – bereit für Mehrsortenbäume</h2>
            <p className="muted">
              Vom Weißen Klarapfel über Schöner aus Boskoop bis zur Guten Luise und Großen Schwarzen Knorpelkirsche: PomoKat liefert 162 verbreitete Streuobst- und Regionalsorten
              mit Pflück- und Genussreife, Geschmack und Verwendung mit. Eigene oder lokale Sorten ergänzt du jederzeit.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Alle wichtigen Obstarten:</strong> Apfel, Birne, Süß- und Sauerkirsche, Zwetschge/Pflaume, Mirabelle/Reneklode, Quitte, Walnuss, Speierling/Elsbeere und
                  Sonstige – mit passender Unterlagen-Auswahl.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Nachvollziehbare Bestimmungshistorie:</strong> Status <em>unbestimmt</em>, <em>vermutet</em>, <em>gesichert</em>, <em>nicht bestimmbar</em>,{' '}
                  <em>Sämling</em> oder <em>Unterlage durchgewachsen</em> samt Bestimmer/in, Datum, Methode, Belegfrüchten und Arbeitsnamen.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Bestimmungsfotos &amp; Befruchter-Hinweis:</strong> Fotos gezielt nach Frucht ganz, Längs- und Querschnitt, Kelch, Stiel, Blüte, Blatt und Habitus
                  sortieren. Bei triploiden Sorten warnt PomoKat, wenn im 100-m-Umkreis kein passender diploider Befruchter steht.
                </span>
              </li>
            </ul>
          </div>
          <div className="feature-media">
            <PhoneFrame
              src="/screenshots/app-varieties.webp"
              alt="Sortenkatalog in PomoKat mit 162 mitgelieferten Sorten, Obstart-Filtern und Reifezeiten"
              size="md"
            />
          </div>
        </div>
      </section>

      <section className="section" id="pflege">
        <div className="container feature-split">
          <div className="stack">
            <span className="kicker">03 · Pflege, Sammel-Einsätze &amp; Planung</span>
            <h2>Schnell am Baum dokumentiert – statt abends am Zettel</h2>
            <p className="muted">
              Mit kalten Fingern oder Handschuhen zählt jeder Tipp: Häufige Maßnahmen speicherst du mit einem Tippen (inkl. Rückgängig-Funktion). Für längere Beobachtungen steht
              in App und Browser eine Diktierfunktion bereit.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>2-Tap-Schnellerfassung:</strong> Erziehungsschnitt, Erhaltungsschnitt, Mistelentfernung und Wühlmausschutz sofort verbuchen – plus über 15 weitere
                  Maßnahmen von Verbissschutz bis Nachpflanzung.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Sammel-Einsatz für ganze Flächen:</strong> Bei Vereinseinsätzen eine Maßnahme einmal eingeben, Bäume auswählen sowie Arbeitsstunden und Beteiligte
                  festhalten.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Pflegeplanung &amp; Foto-Zeitstrahl:</strong> Geplante Arbeiten für Bäume oder ganze Wiesen terminieren („überfällig“, „anstehend“, „geplant“) und mit
                  einem Tipp als erledigten Eintrag übernehmen. Fotos lassen sich direkt nebeneinander vergleichen („letztes Nachher-Foto ↔ aktuelles Foto“).
                </span>
              </li>
            </ul>
          </div>
          <div className="feature-media">
            <PhoneFrame
              src="/screenshots/app-tree.webp"
              alt="Schnellerfassung von Schnitt, Misteln, Wühlmaus, Ernte und Fotos direkt am Baumprofil"
              size="md"
            />
          </div>
        </div>
      </section>

      <section className="section alt" id="ertraege">
        <div className="container feature-split reverse">
          <div className="stack">
            <span className="kicker">04 · Erträge, Alternanz &amp; Baumkataster</span>
            <h2>Behang, Vitalität und Maße über Jahre im Blick</h2>
            <p className="muted">
              Wer alte Sorten kennt, weiß um die Alternanz. In PomoKat hältst du Ernten als schnelle Behangsbonitur (0–5) oder konkrete Menge fest – auch rückwirkend für
              Vorjahre.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Praxisnahe Einheiten:</strong> Erntemengen in kg, Kisten (15 kg), Säcken (25 kg), Zentnern (50 kg) oder Litern Saft erfassen – Auswertungen rechnen
                  automatisch vergleichbar in kg um.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Kataster-Daten &amp; Zustand:</strong> Stammform, Kronenform, Pflanzjahr (auch geschätzt), Stammumfang in 1 m Höhe, Stamm- und Baumhöhe,
                  Kronendurchmesser sowie Baumzustand (lebend, abgängig, abgestorben, gefällt – die Historie bleibt erhalten).
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Vitalität, Schäden &amp; Habitat:</strong> Schäden/Krankheiten mit Schweregrad (inkl. Meldehinweis bei Feuerbrand) und ökologische Habitatmerkmale wie
                  Spechthöhlen oder Totholz. Diese Fachdaten bleiben stets privat.
                </span>
              </li>
            </ul>
          </div>
          <div className="feature-media">
            <PhoneFrame
              src="/screenshots/app-yield.webp"
              alt="Ertrags- und Alternanz-Diagramm über mehrere Jahre samt geplanter Maßnahme am Baum"
              size="md"
            />
          </div>
        </div>
      </section>

      <section className="section" id="plaketten">
        <div className="container feature-split">
          <div className="stack">
            <span className="kicker">05 · QR-Plaketten &amp; öffentliche Infoseiten</span>
            <h2>Wissen direkt an den Stamm hängen</h2>
            <p className="muted">
              Mit einem Cloud-Konto erstellt PomoKat druckfertige QR-Plaketten als PDF oder SVG – einzeln oder als A4-Bogen (85 × 55 mm) zum Lasern, Gravieren oder Laminieren.
            </p>
            <ul className="check-list">
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Baum-Plaketten (/b/…):</strong> Zeigen die Sorte groß und lesbar plus QR-Code zur Baum-Infoseite mit Geschmack, Reifezeit, Patenschaft, Fotos und
                  Selbstpflück-Hinweis.
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Wiesen-Plaketten (/w/…):</strong> Ein Schild am Eingang der Streuobstwiese führt zur öffentlichen Übersicht mit Karte, allen freigegebenen Bäumen und
                  Reifekalender („Was ist wann reif?“).
                </span>
              </li>
              <li>
                <Icon name="check" size={20} />
                <span>
                  <strong>Eigene Profilseite (/benutzername):</strong> Vereine, Gemeinden und Pomologen können eine öffentliche Seite aus Kacheln (Über mich, Kennzahlen, Karte,
                  Sorten, Selbstpflücken) zusammenstellen – oder ihr Profil komplett privat halten.
                </span>
              </li>
            </ul>
          </div>
          <div className="feature-media">
            <PhoneFrame
              src="/screenshots/app-tasks.webp"
              alt="Pflegeplanung in PomoKat mit überfälligen, anstehenden und geplanten Maßnahmen"
              size="md"
            />
          </div>
        </div>
      </section>

      <section className="section alt" id="team">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="kicker">06 · Zusammenarbeit &amp; Datenschutz</span>
            <h2>Im Verein teilen – aber nur das, was du willst</h2>
            <p>
              Alles in PomoKat ist standardmäßig privat. Du steuerst die Sichtbarkeit auf Konto-, Flächen- und Baumebene mit Vererbung.
            </p>
          </div>
          <div className="grid-3">
            <div className="card stack">
              <Icon name="account-multiple-outline" size={30} color="var(--primary)" />
              <h3 style={{ margin: 0 }}>Gezielte Freigaben</h3>
              <p className="muted small" style={{ margin: 0 }}>
                Gib ganze Flächen (inkl. aller Bäume darauf) oder einzelne Bäume per Benutzername zum Lesen oder Bearbeiten frei – ideal für Pflegegruppen und Paten.
              </p>
            </div>
            <div className="card stack">
              <Icon name="lock-outline" size={30} color="var(--primary)" />
              <h3 style={{ margin: 0 }}>Schutz vor Erntediebstahl</h3>
              <p className="muted small" style={{ margin: 0 }}>
                Wähle für öffentliche Seiten, ob die Baumposition exakt, nur ungefähr oder gar nicht angezeigt wird. Eigentümerangaben, Pflegenotizen, Schäden und Foto-EXIF-Daten
                bleiben immer geschützt.
              </p>
            </div>
            <div className="card stack">
              <Icon name="hand-heart-outline" size={30} color="var(--accent)" />
              <h3 style={{ margin: 0 }}>Selbstpflücken markieren</h3>
              <p className="muted small" style={{ margin: 0 }}>
                Kennzeichne pro Fläche oder Baum, wo Obst ausdrücklich gepflückt werden darf (z. B. Gelbes Band). Erscheint als roter Punkt auf der Karte und auf der Infoseite.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="export">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="kicker">07 · Offline-First &amp; Offene Exporte</span>
            <h2>Kein Empfang? Kein Problem. Kein Lock-in.</h2>
            <p>
              Die App speichert alle Daten zuerst lokal in SQLite und synchronisiert im Hintergrund, sobald wieder Netz da ist. Fotos werden standardmäßig nur im WLAN hochgeladen.
            </p>
          </div>
          <div className="grid-2">
            <div className="card stack">
              <div className="row">
                <Icon name="database-export-outline" size={28} color="var(--primary)" />
                <h3 style={{ margin: 0 }}>Export für GIS, Tabellen &amp; Förderprogramme</h3>
              </div>
              <ul className="check-list small">
                <li>
                  <Icon name="check" size={18} />
                  <span>
                    <strong>GeoJSON, KML &amp; GPX</strong> für QGIS, Google Earth, Behörden und GPS-Geräte
                  </span>
                </li>
                <li>
                  <Icon name="check" size={18} />
                  <span>
                    <strong>CSV je Baum und je Sorte am Baum</strong> für Excel, LibreOffice und Sortenkartierungen
                  </span>
                </li>
                <li>
                  <Icon name="check" size={18} />
                  <span>
                    <strong>Maßnahmennachweis je Fläche &amp; Zeitraum</strong> inkl. Flurstück, Förderprogramm und Vertragsnummer
                  </span>
                </li>
                <li>
                  <Icon name="check" size={18} />
                  <span>
                    <strong>Vollständige JSON-Datensicherung</strong> und DSGVO-Datenexport jederzeit auf Knopfdruck
                  </span>
                </li>
              </ul>
            </div>

            <div className="card stack">
              <div className="row">
                <Icon name="wifi-off" size={28} color="var(--primary)" />
                <h3 style={{ margin: 0 }}>Offline-Karten &amp; zuverlässiger Abgleich</h3>
              </div>
              <ul className="check-list small">
                <li>
                  <Icon name="check" size={18} />
                  <span>Jede angesehene Luftbildkachel bleibt automatisch im Cache auf dem Smartphone</span>
                </li>
                <li>
                  <Icon name="check" size={18} />
                  <span>Ganze Kartenausschnitte lassen sich im WLAN vorab für den Einsatz ohne Netz laden</span>
                </li>
                <li>
                  <Icon name="check" size={18} />
                  <span>Feldweiser Abgleich (Last-Write-Wins pro Feld): Bearbeiten zwei Personen unterschiedliche Angaben desselben Baums, bleibt beides erhalten</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="cta-band">
            <h2>PomoKat direkt ausprobieren</h2>
            <p>Lade die Android-App herunter oder lege ein kostenloses Konto für das Web-Dashboard an.</p>
            <div className="row">
              <Link className="btn big btn-accent" href="/download">
                <Icon name="download" /> Android-App laden
              </Link>
              {env.allowSignup ? (
                <Link className="btn big secondary" href="/signup">
                  Kostenloses Cloud-Konto
                </Link>
              ) : (
                <Link className="btn big secondary" href="/login">
                  Anmelden
                </Link>
              )}
              <Link className="btn big secondary" href="/hilfe">
                Hilfe &amp; FAQ
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
