import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Icon } from '@/components/Icon';
import { getUser } from '@/lib/auth/current';
import { env } from '@/lib/env';
import { latestApk } from '@/lib/releases';

const FEATURES = [
  { icon: 'map-outline', title: 'Flächen & Bäume auf dem Luftbild', text: 'Flächen als Polygon zeichnen, Bäume per Fadenkreuz oder gemitteltem GPS verorten. Amtliche Orthophotos (z. B. NRW, Bayern) und Esri.' },
  { icon: 'food-apple-outline', title: 'Sorten & Bestimmung', text: 'Mehrsortenbäume, Bestimmungsstatus „unbestimmt / vermutet / gesichert“, „nicht bestimmbar“, „Sämling“ und „Unterlage durchgewachsen“, Bestimmer, Begründung und Fotos von Frucht, Kelch und Stiel.' },
  { icon: 'content-cut', title: 'Pflege mit 2 Taps', text: 'Schnitt, Misteln, Wühlmausschutz und mehr direkt am Baum erfassen. Sammel-Einsätze für ganze Flächen mit Stunden und Beteiligten.' },
  { icon: 'chart-bar', title: 'Erträge & Alternanz', text: 'Behangsbonitur 0–5 und kg, Vorjahre nachtragbar. Auswertungen nach Sorte, Fläche und Baum.' },
  { icon: 'qrcode', title: 'QR-Plaketten für Bäume und Flächen', text: 'Alu-Schilder mit QR-Code und Sorte. Die Flächen-Plakette führt zur Übersicht mit Karte, Sorten und Reifekalender – alles aktualisiert sich ohne neues Schild.' },
  { icon: 'account-multiple-outline', title: 'Gemeinsam arbeiten', text: 'Flächen oder einzelne Bäume zum Lesen oder Bearbeiten freigeben – ideal für Vereine, Kommunen und Patenschaften.' },
  { icon: 'hand-heart-outline', title: 'Selbstpflücken', text: 'Kennzeichnen, wo Obst kostenlos gepflückt werden darf – auf der Infoseite, der Karte und im Profil.' },
  { icon: 'lock-outline', title: 'Privat als Standard', text: 'Du bestimmst pro Konto, Fläche und Baum, was öffentlich ist – Position auch nur ungefähr, gegen Vandalismus und Erntediebstahl.' },
];

const FIELD = [
  { icon: 'gesture-tap-hold', title: 'Für draußen gebaut', text: 'Große Bedienelemente (auch mit Handschuhen), hoher Kontrast, warmer Hintergrund gegen Blendung, Diktierfunktion.' },
  { icon: 'wifi-off', title: 'Offline-fähig', text: 'Die App arbeitet komplett ohne Netz, inklusive Offline-Luftbildern. Synchronisiert wird, sobald wieder Empfang da ist.' },
  { icon: 'open-source-initiative', title: 'Open Source & kostenlos', text: 'MIT-Lizenz. App und Cloud sind frei – keine Werbung, kein Tracking, deine Daten gehören dir.' },
  { icon: 'server', title: 'Selbst hosten', text: 'Die Cloud läuft mit einem Befehl auf deinem eigenen Server oder dem deines Vereins.' },
];

export default async function Home() {
  if (await getUser()) redirect('/app');
  const apk = await latestApk();
  const repo = `https://github.com/${env.githubRepo}`;
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <h1>Streuobstbäume dokumentieren – direkt auf der Wiese.</h1>
            <p className="lead">
              PomoKat ist die freie Software für Pomologinnen und Pomologen, Streuobstvereine und Kommunen: Flächen, Bäume, Sorten, Bestimmung, Pflege, Erträge und Fotos – offline in
              der App und gemeinsam in der Cloud.
            </p>
            <div className="row" style={{ marginTop: 24 }}>
              <a className="btn big btn-accent" href={apk.url}>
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
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pomokat-icon.svg" alt="PomoKat-Logo: Apfel als Kartenmarker" width={320} height={320} />
        </div>
      </section>

      <section className="section" id="funktionen">
        <div className="container stack-lg">
          <div>
            <h2>Für wen?</h2>
            <p className="muted" style={{ maxWidth: 760 }}>
              Für alle, die alte Obstsorten erhalten: Pomologen bei der Sortenbestimmung, Vereine bei Pflegeeinsätzen, Kommunen bei der Verwaltung ihrer Streuobstwiesen und Paten, die
              „ihren“ Baum verfolgen wollen.
            </p>
          </div>
          <div className="grid-2">
            {FEATURES.map((f) => (
              <div className="feature" key={f.title}>
                <div className="ic">
                  <Icon name={f.icon} size={28} />
                </div>
                <div>
                  <h3>{f.title}</h3>
                  <p className="muted">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: 'var(--surface-alt)' }}>
        <div className="container grid-2">
          {FIELD.map((f) => (
            <div className="card" key={f.title}>
              <div className="row" style={{ marginBottom: 8 }}>
                <Icon name={f.icon} size={30} color="var(--primary)" />
                <h3 style={{ margin: 0 }}>{f.title}</h3>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                {f.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="selbsthosten">
        <div className="container stack">
          <h2>Eigene PomoKat-Cloud betreiben</h2>
          <p className="muted" style={{ maxWidth: 760 }}>
            Du brauchst einen Server mit Docker. Die Anleitung mit allen Einstellungen (E-Mail, Speicher, Impressum) steht im{' '}
            <a href={`${repo}/blob/main/web/README.md`}>web/README.md</a>.
          </p>
          <pre className="code">{`mkdir pomokat && cd pomokat
curl -O https://raw.githubusercontent.com/${env.githubRepo}/main/web/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/${env.githubRepo}/main/web/.env.example
# .env anpassen: BASE_URL, SECRET, POSTGRES_PASSWORD, Impressum …
docker compose up -d`}</pre>
          <div className="row">
            <a className="btn secondary" href={repo}>
              <Icon name="github" /> Quellcode auf GitHub
            </a>
            <a className="btn secondary" href={`${repo}/releases`}>
              <Icon name="cellphone" /> Alle App-Versionen
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
