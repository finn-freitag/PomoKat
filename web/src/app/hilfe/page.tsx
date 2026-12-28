import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon } from '@/components/Icon';
import { env } from '@/lib/env';

export const metadata: Metadata = {
  title: 'Hilfe, Einstieg & FAQ',
  description:
    'In 5 Minuten zur ersten Streuobstwiese: Kurzanleitung und häufige Fragen zu Offline-Karten, GPS-Mittelung, Sortenbestimmung, QR-Plaketten, Datenschutz und Export.',
};

type FaqItem = { q: string; a: string };
type FaqGroup = { id: string; title: string; items: FaqItem[] };

const FAQ_GROUPS: FaqGroup[] = [
  {
    id: 'faq-offline',
    title: 'App, Offline-Karten & GPS',
    items: [
      {
        q: 'Kann ich PomoKat ohne Konto und ohne Internet nutzen?',
        a: 'Ja! Die Android-App funktioniert komplett lokal auf deinem Smartphone – ohne Registrierung, ohne Cloud und ohne Mobilfunkempfang. Alle Daten liegen in einer SQLite-Datenbank direkt auf deinem Gerät. Wenn du später doch ein Cloud-Konto anlegst, lassen sich deine vorhandenen Bäume und Flächen auf Wunsch übernehmen.',
      },
      {
        q: 'Wie lade ich Luftbilder vorab für den Offline-Einsatz?',
        a: 'Jede Kachel, die du einmal auf der Karte angesehen hast, bleibt automatisch im lokalen Cache. Für Quellen, die den Massendownload erlauben (z. B. amtliche Orthophotos oder OpenStreetMap), zoome auf der Karte auf deine Gemarkung und tippe unter „Mehr → Offline-Karte“ auf „Aktuellen Ausschnitt laden“ – am besten zu Hause im WLAN.',
      },
      {
        q: 'Wie genau ist die Baumverortung unter dichten Baumkronen?',
        a: 'Normales Smartphone-GPS weicht unter Laub oft 3–5 Meter ab. Deshalb bietet PomoKat zwei Lösungen: Entweder du schiebst das Fadenkreuz direkt auf die im Luftbild sichtbare Baumkrone, oder du nutzt „GPS mitteln“ – dabei misst die App 8 Sekunden lang und gewichtet die Messungen nach Genauigkeit.',
      },
      {
        q: 'Welche Luftbildquellen stehen zur Verfügung?',
        a: 'Eingebaut sind amtliche Orthophotos (DOP) als Open-Data-WMS für Baden-Württemberg, Bayern, Brandenburg/Berlin, Hessen, Niedersachsen, Nordrhein-Westfalen, Rheinland-Pfalz, Sachsen und Thüringen sowie OpenStreetMap als weltweite Straßenkarte. Unter „Mehr → Karte“ kannst du zusätzlich jede eigene HTTPS-XYZ-Kachel-URL (mit {z}/{x}/{y}) hinterlegen.',
      },
    ],
  },
  {
    id: 'faq-pomologie',
    title: 'Sorten, Bestimmung & Pflege',
    items: [
      {
        q: 'Was bedeuten die verschiedenen Bestimmungsstatus?',
        a: 'Jede Sorte am Baum hat einen Bestimmungsstatus: „Unbestimmt“ (noch offen, gerne mit Arbeitsnamen wie „Später Mostapfel am Weg“), „Vermutet“ (erster Verdacht, z. B. durch Nachprüfung zu sichern), „Gesichert“ (eindeutig bestimmt, z. B. durch Pomologin oder Baumschul-Nachweis), sowie „Nicht bestimmbar“, „Sämling“ und „Unterlage durchgewachsen“. Alle Schritte werden in der Bestimmungshistorie mit Datum, Bestimmer/in, Methode und Belegfruchtzahl protokolliert.',
      },
      {
        q: 'Unterstützt PomoKat Mehrsortenbäume und verschiedene Obstarten?',
        a: 'Ja! Du kannst pro Baum beliebig viele Sorten (Veredelungen) anlegen – jeweils mit eigenem Veredelungsjahr, Kronenbereich (z. B. „Südost-Leitast“), eigenem Bestimmungsstatus und Markierung der Hauptsorte. Unterstützt werden Apfel, Birne, Süß- und Sauerkirsche, Zwetschge/Pflaume, Mirabelle/Reneklode, Quitte, Walnuss, Speierling/Elsbeere und Sonstige.',
      },
      {
        q: 'Wie funktioniert der Befruchter-Hinweis?',
        a: 'Triploide Apfelsorten (wie Schöner aus Boskoop, Gravensteiner oder Kaiser Wilhelm) bilden kaum fruchtbaren Pollen und brauchen einen diploiden Befruchter mit ähnlicher Blütezeit in der Nähe. PomoKat prüft für bekannte Apfelsorten automatisch, ob im Umkreis von 100 Metern ein passender diploider Baum eingetragen ist, und zeigt andernfalls einen Hinweis am Baumprofil.',
      },
      {
        q: 'Was passiert mit meinen Fotos und ihren Metadaten?',
        a: 'In der App werden Fotos zuerst lokal gespeichert und (wenn ein Cloud-Konto verbunden ist) standardmäßig nur im WLAN hochgeladen. Zum Schutz deiner Privatsphäre entfernt PomoKat beim Upload alle EXIF-, XMP- und IPTC-Metadaten inklusive GPS-Koordinaten und speichert das Bild sauber ausgerichtet.',
      },
    ],
  },
  {
    id: 'faq-plaketten',
    title: 'QR-Plaketten, Sichtbarkeit & Selbstpflücken',
    items: [
      {
        q: 'Wie funktionieren die QR-Plaketten für Bäume und Wiesen?',
        a: 'Jeder Baum erhält beim Anlegen eine dauerhafte Kurz-ID (z. B. /b/3tgsp), jede Fläche eine eigene Wiesen-URL (/w/…). Im Cloud-Dashboard unter „QR-Plaketten“ (und auch aus der App heraus) erzeugst du druckfertige PDFs oder SVGs – einzeln oder als A4-Bogen (85 × 55 mm), die du z. B. auf Alu-Schilder lasern oder wetterfest drucken lassen kannst. Wenn später eine Sorte bestimmt wird, bleibt das Schild gültig – die Infoseite aktualisiert sich automatisch.',
      },
      {
        q: 'Sind meine Bäume und Standorte öffentlich sichtbar?',
        a: 'Nein – standardmäßig ist alles privat. Du kannst auf Konto-, Flächen- und Baumebene (mit Vererbung) genau festlegen, was öffentlich erscheint. Gegen Vandalismus und Erntediebstahl lässt sich die Position pro Fläche oder Baum auf „ungefähr“ oder „gar nicht“ stellen. Eigentümerangaben, Pflegenotizen, Vitalität, Schäden und Habitatmerkmale werden niemals veröffentlicht.',
      },
      {
        q: 'Wie kennzeichne ich Bäume zum Selbstpflücken (z. B. Gelbes Band)?',
        a: 'Du kannst „Selbstpflücken erlaubt“ für eine ganze Fläche einschalten und bei einzelnen Bäumen abweichend erlauben oder ausschließen. Auf der Karte erscheint ein deutlicher roter Punkt, in der Baumliste gibt es einen eigenen Filter, und auf öffentlichen Baum- und Profilseiten wird der Hinweis hervorgehoben. Hat die Instanz die öffentliche Selbstpflück-Karte eingeschaltet, erscheinen dort alle Bäume, die zugleich öffentlich sichtbar sind – mit genauer oder ungefährer Position, je nach deiner Einstellung; mit Position „gar nicht“ fehlen sie dort.',
      },
    ],
  },
  {
    id: 'faq-cloud',
    title: 'Cloud, eigener Server, Export & Support',
    items: [
      {
        q: 'Wie verbinde ich die Android-App mit der Cloud oder meinem eigenen Server?',
        a: 'Lege zuerst über die Website der gewünschten PomoKat-Instanz ein Konto an (Konten entstehen aus Sicherheitsgründen nur im Browser). Öffne dann in der App den Tab „Mehr → PomoKat-Cloud“, trage die Server-Adresse (z. B. deine eigene https://-Domain) sowie Benutzername/E-Mail und Passwort ein. Beim ersten Login fragt dich die App, ob bereits lokal erfasste Bäume ins Konto übernommen werden sollen.',
      },
      {
        q: 'Welche Exportformate gibt es für QGIS, Vereine oder Förderanträge?',
        a: 'Sowohl in der App als auch im Web-Dashboard kannst du deine Daten als GeoJSON (direkt für QGIS und Behörden), KML (Google Earth), GPX (GPS-Geräte), CSV je Baum, CSV je Sorte am Baum (Sortenkartierung), Maßnahmennachweis je Fläche und Zeitraum (mit Flurstück, Förderprogramm und Vertragsnummer) sowie als vollständige JSON-Datensicherung exportieren.',
      },
      {
        q: 'Wo bekomme ich Hilfe oder kann Fehler und fehlende Sorten melden?',
        a: 'Am schnellsten über die GitHub-Issues des Projekts – dort kannst du Fehler melden, fehlende Regionalsorten vorschlagen oder Funktionswünsche diskutieren. Hinweise zur Mitarbeit und zum Selbsthosten findest du außerdem auf der Seite „Selbst hosten & Mitmachen“.',
      },
    ],
  },
];

export default function HelpPage() {
  const repo = `https://github.com/${env.githubRepo}`;
  return (
    <>
      <section className="page-hero">
        <div className="container stack">
          <span className="kicker">
            <Icon name="help-circle-outline" size={18} /> Einstieg &amp; Häufige Fragen
          </span>
          <h1>In 5 Minuten zur ersten Streuobstwiese</h1>
          <p className="lead">
            Egal ob du allein deine Obstbäume sortierst oder im Verein hunderte Hochstämme pflegst: Hier findest du den schnellsten Einstieg und Antworten auf die wichtigsten
            Fragen.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container stack-lg">
          <div>
            <h2>Schnellstart: Deine ersten 5 Schritte</h2>
            <p className="muted">Funktioniert komplett offline in der Android-App – oder genauso direkt im Web-Dashboard.</p>
          </div>

          <ol className="steps">
            <li className="step">
              <span className="step-num">1</span>
              <div>
                <h3>App installieren oder im Browser anmelden</h3>
                <p className="muted small">
                  Installiere die <Link href="/download">Android-App (APK)</Link> auf deinem Smartphone oder lege direkt ein{' '}
                  {env.allowSignup ? <Link href="/signup">kostenloses Cloud-Konto</Link> : <Link href="/login">Konto</Link>} an. Für den lokalen Start in der App brauchst du
                  kein Konto.
                </p>
              </div>
            </li>

            <li className="step">
              <span className="step-num">2</span>
              <div>
                <h3>Erste Streuobstwiese auf dem Luftbild einzeichnen</h3>
                <p className="muted small">
                  Öffne den Tab <strong>Flächen</strong> (oder die Karte) und tippe auf <strong>„Neue Fläche auf der Karte zeichnen“</strong>. Setze die Eckpunkte deiner Wiese,
                  vergib Namen, Farbe und optional Flurstück oder Förderprogramm – die Fläche wird automatisch berechnet.
                </p>
              </div>
            </li>

            <li className="step">
              <span className="step-num">3</span>
              <div>
                <h3>Bäume punktgenau setzen</h3>
                <p className="muted small">
                  Tippe auf der Karte auf das <strong>+</strong>-Symbol, schiebe das Fadenkreuz direkt auf die Baumkrone im Luftbild oder nutze <strong>„GPS mitteln“</strong> (8
                  Sekunden unter dem Baum). Liegt der Baum in einer Fläche, ordnet PomoKat ihn automatisch zu.
                </p>
              </div>
            </li>

            <li className="step">
              <span className="step-num">4</span>
              <div>
                <h3>Sorte, Pflege, Fotos &amp; Erträge festhalten</h3>
                <p className="muted small">
                  Öffne den Baum und wähle eine der 162 mitgelieferten Sorten (oder vergib erst einmal einen Arbeitsnamen mit Status <em>Unbestimmt</em>). Mit den großen
                  Schnell-Tasten buchst du Schnitt, Misteln, Wühlmaus, Ernte und Vorher/Nachher-Fotos in zwei Tipps.
                </p>
              </div>
            </li>

            <li className="step">
              <span className="step-num">5</span>
              <div>
                <h3>Optional: Cloud verbinden, im Verein teilen &amp; QR-Plaketten drucken</h3>
                <p className="muted small">
                  Unter <strong>Mehr → PomoKat-Cloud</strong> verbindest du die App bei Bedarf mit diesem Server oder einer <Link href="/selbsthosten">eigenen Vereins-Instanz</Link>.
                  Anschließend kannst du Flächen freigeben, Auswertungen am PC nutzen und QR-Plaketten als PDF/SVG erstellen.
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <section className="section alt" id="faq">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="kicker">Häufige Fragen</span>
            <h2>FAQ zu App, Pomologie, QR-Plaketten &amp; Datenschutz</h2>
            <p>Klicke eine Frage an, um die Antwort aufzuklappen – mehrere Antworten lassen sich gleichzeitig offen lassen und direkt über die Browser-Suche durchsuchen.</p>
          </div>

          <div className="stack-lg">
            {FAQ_GROUPS.map((group) => (
              <section key={group.id} className="faq-group" aria-labelledby={group.id}>
                <h2 id={group.id}>{group.title}</h2>
                {group.items.map((item) => (
                  <details className="faq-item" key={item.q}>
                    <summary>{item.q}</summary>
                    <div className="faq-body">
                      <p>{item.a}</p>
                    </div>
                  </details>
                ))}
              </section>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="card stack">
            <div className="row">
              <Icon name="github" size={28} color="var(--primary)" />
              <h2 style={{ margin: 0 }}>Noch eine Frage offen?</h2>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Melde Fehler, stell Fragen oder schlage neue Obstsorten direkt auf GitHub vor. Wenn du PomoKat selbst betreiben oder mitentwickeln möchtest, findest du alle
              technischen Details auf der Selbsthosten-Seite.
            </p>
            <div className="row" style={{ marginTop: 4 }}>
              <a className="btn" href={`${repo}/issues`} rel="noopener noreferrer">
                <Icon name="github" size={20} /> Frage oder Fehler auf GitHub melden
              </a>
              <Link className="btn secondary" href="/selbsthosten">
                Selbst hosten &amp; Mitmachen
              </Link>
              <Link className="btn secondary" href="/funktionen">
                Alle Funktionen ansehen
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
