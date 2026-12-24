import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Icon } from '@/components/Icon';
import { PhoneFrame } from '@/components/PhoneFrame';
import { getUser } from '@/lib/auth/current';
import { env } from '@/lib/env';
import { latestApk } from '@/lib/releases';

const SHOWCASE = [
  {
    src: '/screenshots/app-map.webp',
    alt: 'PomoKat-Karte mit Luftbild der Streuobstwiese am Sonnenhang und nummerierten Bäumen',
    title: 'Karte & Luftbilder',
    caption: 'Flächen als Polygon einzeichnen, Bäume per Fadenkreuz oder gemitteltem GPS verorten – auch offline.',
  },
  {
    src: '/screenshots/app-tree.webp',
    alt: 'Baumprofil von Baum 1 Schöner aus Boskoop mit Schnell-Tasten für Schnitt, Misteln, Wühlmaus und Ernte',
    title: 'Pflege mit 2 Taps',
    caption: 'Schnitt, Misteln, Wühlmaus, Ernte und Fotos direkt am Baum erfassen – große Tasten, ideal draußen.',
  },
  {
    src: '/screenshots/app-yield.webp',
    alt: 'Sorten-Bestimmung, geplante Maßnahmen und Balkendiagramm für Ertrag und Alternanz über fünf Jahre',
    title: 'Erträge & Alternanz',
    caption: 'Behang 0–5 und Erntemengen über die Jahre verfolgen, Pflegeeinsätze planen und abhaken.',
  },
  {
    src: '/screenshots/app-trees.webp',
    alt: 'Baumliste mit Suche, Obstart-Filtern, Reifemonaten und Status-Markierungen',
    title: 'Filter & Überblick',
    caption: 'Sofort finden, wo die Bestimmung offen ist, Schnitt ansteht oder im Oktober gepflückt wird.',
  },
];

const AUDIENCES = [
  {
    icon: 'food-apple-outline',
    title: 'Pomologinnen & Pomologen',
    text: '162 vorinstallierte Sorten, Mehrsortenbäume, Bestimmungshistorie mit Belegfrüchten, Schnitt- und Kelchfotos sowie Befruchter-Hinweise.',
  },
  {
    icon: 'account-multiple-outline',
    title: 'Streuobstvereine',
    text: 'Flächen gemeinsam pflegen, Sammel-Einsätze mit Stunden und Beteiligten festhalten, Maßnahmen planen und im Team freigeben.',
  },
  {
    icon: 'vector-polygon',
    title: 'Kommunen & Behörden',
    text: 'Baumkataster mit Stammumfang, Vitalität, Schäden und Habitatmerkmalen. Export als GeoJSON für QGIS, CSV und Maßnahmennachweis.',
  },
  {
    icon: 'hand-heart-outline',
    title: 'Baumpaten & Selbstpflücker',
    text: 'Wetterfeste QR-Plaketten am Baum oder an der Wiese verlinken auf Sorte, Reifekalender und Selbstpflück-Freigaben.',
  },
];

const HIGHLIGHTS = [
  {
    icon: 'map-outline',
    title: 'Amtliche Luftbilder & GPS-Mittelung',
    text: 'Esri World Imagery, amtliche DOPs (z. B. NRW, Bayern), OpenStreetMap oder eigene XYZ-Kacheln – plus 8-Sekunden-GPS-Mittelung unter Baumkronen.',
  },
  {
    icon: 'content-cut',
    title: 'Für die Wiese gebaut',
    text: 'Hoher Kontrast, warmer Hintergrund gegen Blendung, große Bedienelemente für Handschuhe und Diktierfunktion für Notizen.',
  },
  {
    icon: 'qrcode',
    title: 'QR-Plaketten ohne Nachdrucken',
    text: 'Dauerhafte Kurz-IDs für Bäume (/b/…) und Wiesen (/w/…) als PDF oder SVG. Ändert sich die Bestimmung, aktualisiert sich die Infoseite sofort.',
  },
  {
    icon: 'lock-outline',
    title: 'Privat als Standard',
    text: 'Du entscheidest pro Konto, Fläche und Baum, was sichtbar ist – Positionen lassen sich auf Wunsch nur ungefähr anzeigen. EXIF-Daten werden aus Fotos entfernt.',
  },
  {
    icon: 'calendar-clock',
    title: 'Pflegeplanung & Sammel-Einsätze',
    text: 'Anstehende Schnitte und Kontrollen im Blick behalten, Vereins-Einsätze für ganze Flächen auf einmal buchen und Arbeitsstunden auswerten.',
  },
  {
    icon: 'database-export-outline',
    title: 'Offene Formate & kein Lock-in',
    text: 'Deine Daten gehören dir: GeoJSON, KML, GPX, CSV je Baum oder je Sorte, Maßnahmennachweise für Förderprogramme und vollständige JSON-Sicherungen.',
  },
];

export default async function Home() {
  if (await getUser()) redirect('/app');
  const apk = await latestApk();
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="hero-eyebrow">
              <Icon name="open-source-initiative" size={18} />
              Open Source · Kostenlos · Offline-first
            </span>
            <h1>Streuobstbäume dokumentieren – direkt auf der Wiese.</h1>
            <p className="lead">
              PomoKat ist die freie Software für Pomologinnen und Pomologen, Streuobstvereine, Kommunen und Baumpaten: Flächen, Bäume, Sorten, Bestimmung, Pflege, Erträge und
              Fotos – komplett offline in der Android-App und auf Wunsch gemeinsam in der Cloud.
            </p>
            <div className="row" style={{ marginTop: 26 }}>
              <a className="btn big btn-accent" href={apk.url} rel="noopener noreferrer">
                <Icon name="download" /> Android-App laden{apk.version ? ` (${apk.version})` : ''}
              </a>
              {env.allowSignup ? (
                <Link className="btn big secondary" href="/signup">
                  Kostenloses Konto
                </Link>
              ) : (
                <Link className="btn big secondary" href="/login">
                  Anmelden
                </Link>
              )}
            </div>
            <p className="hero-sublink">
              Erstes Mal eine APK installieren?{' '}
              <Link href="/download">Zur Schritt-für-Schritt-Anleitung →</Link>
            </p>
            <ul className="hero-pills">
              <li>
                <Icon name="wifi-off" size={18} /> Komplett offline nutzbar
              </li>
              <li>
                <Icon name="shield-check-outline" size={18} /> Ohne Werbung &amp; Tracking
              </li>
              <li>
                <Icon name="server" size={18} /> Cloud oder eigener Server
              </li>
            </ul>
          </div>

          <div className="hero-visual">
            <PhoneFrame
              src="/screenshots/app-map.webp"
              alt="PomoKat Android-App: Luftbildkarte der Streuobstwiese am Sonnenhang mit ausgewähltem Baum Schöner aus Boskoop"
              size="lg"
              priority
            />
          </div>
        </div>
      </section>

      {env.selfPickMap ? (
        <section className="section" id="selbstpfluecken" style={{ paddingTop: 32, paddingBottom: 32 }}>
          <div className="container">
            <div className="cta-band">
              <h2>Obst zum Selbstpflücken gesucht?</h2>
              <p>Auf unserer Karte siehst du alle Bäume, an denen du kostenlos selbst pflücken darfst – ganz ohne Konto und für alle offen.</p>
              <div className="row">
                <Link className="btn big btn-accent" href="/selbstpfluecken">
                  <Icon name="hand-heart-outline" /> Zur Selbstpflück-Karte
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="section surface" id="einblick">
        <div className="container">
          <div className="section-head">
            <span className="kicker">So sieht PomoKat aus</span>
            <h2>Klar, kontrastreich und mit einer Hand bedienbar</h2>
            <p>
              Keine verschachtelten Menüs und kein winziger Text: PomoKat ist speziell für den Einsatz im Freien entworfen – vom ersten Baum auf der Streuobstwiese bis zur
              langjährigen Ertrags- und Pflegehistorie.
            </p>
          </div>
          <div className="showcase-grid">
            {SHOWCASE.map((item) => (
              <PhoneFrame key={item.src} src={item.src} alt={item.alt} title={item.title} caption={item.caption} size="sm" />
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="zielgruppen">
        <div className="container">
          <div className="section-head">
            <span className="kicker">Für wen ist PomoKat?</span>
            <h2>Gemacht für alle, die alte Obstsorten erhalten</h2>
            <p>Ob einzelne Hauswiese, pomologische Sortenkartierung oder kommunaler Bestand mit hunderten Hochstämmen – PomoKat wächst mit.</p>
          </div>
          <div className="audience-grid">
            {AUDIENCES.map((a) => (
              <div className="card audience-card" key={a.title}>
                <span className="ic-pill">
                  <Icon name={a.icon} size={26} />
                </span>
                <h3>{a.title}</h3>
                <p className="muted small">{a.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section alt" id="funktionen">
        <div className="container stack-lg">
          <div className="row-between" style={{ alignItems: 'flex-end' }}>
            <div className="section-head" style={{ marginBottom: 0 }}>
              <span className="kicker">Funktionsumfang</span>
              <h2>Vom Luftbild bis zur QR-Plakette</h2>
              <p>Alle Werkzeuge, die man auf der Wiese und am Schreibtisch wirklich braucht – ohne Ballast.</p>
            </div>
            <Link className="btn secondary" href="/funktionen">
              Alle Funktionen im Detail <Icon name="chevron-right" size={20} />
            </Link>
          </div>

          <div className="grid-2">
            {HIGHLIGHTS.map((f) => (
              <div className="card feature" key={f.title}>
                <div className="ic">
                  <Icon name={f.icon} size={28} />
                </div>
                <div>
                  <h3>{f.title}</h3>
                  <p className="muted small" style={{ margin: 0 }}>
                    {f.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="cloud-oder-lokal">
        <div className="container">
          <div className="section-head">
            <span className="kicker">Kein Kontozwang</span>
            <h2>App + Cloud – oder einfach komplett lokal</h2>
            <p>Du kannst sofort mit der Android-App starten, ohne dich irgendwo anzumelden. Wenn du später im Team arbeiten oder QR-Plaketten nutzen möchtest, verbindest du einfach ein Konto.</p>
          </div>

          <div className="compare-grid">
            <div className="card compare-card">
              <div className="row">
                <Icon name="cellphone" size={28} color="var(--primary)" />
                <div>
                  <h3 style={{ margin: 0 }}>Nur Android-App (lokal)</h3>
                  <span className="small muted">Sofort loslegen, 100 % auf deinem Gerät</span>
                </div>
              </div>
              <ul className="check-list small">
                <li>
                  <Icon name="check" size={20} />
                  <span>Ohne Registrierung und komplett ohne Internet nutzbar</span>
                </li>
                <li>
                  <Icon name="check" size={20} />
                  <span>Flächen, Bäume, 162 Sorten, Bestimmung, Pflege, Erträge &amp; Fotos lokal gespeichert</span>
                </li>
                <li>
                  <Icon name="check" size={20} />
                  <span>Offline-Luftbilder für deine Gemarkung vorab herunterladbar</span>
                </li>
                <li>
                  <Icon name="check" size={20} />
                  <span>Export als GeoJSON, CSV, KML, GPX und vollständige JSON-Datensicherung</span>
                </li>
              </ul>
              <div style={{ marginTop: 'auto', paddingTop: 8 }}>
                <Link className="btn secondary block" href="/download">
                  <Icon name="download" size={20} /> Android-App laden
                </Link>
              </div>
            </div>

            <div className="card compare-card highlight">
              <div className="row">
                <Icon name="cloud-sync-outline" size={28} color="var(--primary)" />
                <div>
                  <h3 style={{ margin: 0 }}>App + PomoKat-Cloud (oder eigener Server)</h3>
                  <span className="small muted">Synchronisiert, gemeinsam &amp; auch am PC nutzbar</span>
                </div>
              </div>
              <ul className="check-list small">
                <li>
                  <Icon name="check" size={20} />
                  <span>Automatischer Abgleich zwischen Smartphone und Web-Dashboard am Computer</span>
                </li>
                <li>
                  <Icon name="check" size={20} />
                  <span>Flächen und Bäume für Vereinsmitglieder, Kommunen oder Paten freigeben</span>
                </li>
                <li>
                  <Icon name="check" size={20} />
                  <span>QR-Plaketten (PDF/SVG), öffentliche Baum- &amp; Wiesenseiten mit Reifekalender</span>
                </li>
                <li>
                  <Icon name="check" size={20} />
                  <span>Wahlweise hier kostenlos nutzen oder per Docker auf dem eigenen Vereinsserver betreiben</span>
                </li>
              </ul>
              <div style={{ marginTop: 'auto', paddingTop: 8 }}>
                {env.allowSignup ? (
                  <Link className="btn block" href="/signup">
                    Kostenloses Cloud-Konto anlegen
                  </Link>
                ) : (
                  <Link className="btn block" href="/login">
                    In der Cloud anmelden
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 8 }}>
        <div className="container">
          <div className="cta-band">
            <h2>Bereit für deine erste Streuobstwiese?</h2>
            <p>
              Lade die Android-App herunter, wirf einen Blick in unsere 5-Minuten-Anleitung oder betreibe PomoKat auf deinem eigenen Server.
            </p>
            <div className="row">
              <Link className="btn big btn-accent" href="/download">
                <Icon name="download" /> App laden &amp; installieren
              </Link>
              <Link className="btn big secondary" href="/hilfe">
                <Icon name="help-circle-outline" /> Erste Schritte &amp; FAQ
              </Link>
            </div>
            <p className="small" style={{ marginTop: 4 }}>
              Für Admins &amp; Entwicklerinnen:{' '}
              <Link href="/selbsthosten">Eigene Instanz per Docker starten oder am Open-Source-Projekt mitwirken →</Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
