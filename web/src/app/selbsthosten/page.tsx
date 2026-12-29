import type { Metadata } from 'next';
import Link from 'next/link';

import { CopyCode } from '@/components/CopyCode';
import { Icon } from '@/components/Icon';
import { env } from '@/lib/env';

export const metadata: Metadata = {
  title: 'Selbst hosten & Mitmachen',
  description:
    'Betreibe deine eigene PomoKat-Cloud mit Docker Compose auf deinem Server oder dem deines Streuobstvereins – und erfahre, wie du zum Open-Source-Projekt beitragen kannst.',
};

const ENV_VARS = [
  {
    name: 'BASE_URL',
    required: true,
    desc: 'Öffentliche HTTPS-Adresse der Instanz (z. B. https://pomokat.example.org) – genutzt für Cookies, E-Mail-Links und QR-Plaketten.',
  },
  {
    name: 'SECRET',
    required: true,
    desc: 'Geheimer Schlüssel mit mindestens 32 Zeichen (erzeugen mit openssl rand -base64 48). Ohne SECRET startet der Server nicht.',
  },
  {
    name: 'POSTGRES_PASSWORD',
    required: true,
    desc: 'Passwort für die PostgreSQL-Datenbank im Docker-Compose-Stack (Migrationen laufen beim Start automatisch).',
  },
  {
    name: 'ADMIN_EMAIL',
    required: false,
    desc: 'Konto mit dieser E-Mail wird nach Bestätigung Administrator. Ohne SMTP vergibst du die Rolle per scripts/admin.mjs make-admin.',
  },
  {
    name: 'ALLOW_SIGNUP',
    required: false,
    desc: 'true oder false – nach Einrichtung eigener Vereinskonten einfach auf false setzen, um weitere Registrierungen zu schließen.',
  },
  {
    name: 'SELF_PICK_MAP',
    required: false,
    desc: 'true schaltet die öffentliche Selbstpflück-Karte (/selbstpfluecken) samt Menüpunkt und Startseiten-Hinweis ein. Bei false oder ohne Angabe gibt es sie nicht.',
  },
  {
    name: 'SMTP_HOST / SMTP_*',
    required: false,
    desc: 'E-Mail-Bestätigung, Passwort-Reset, Admin-Nachrichten und Versand von Meldungen. Empfohlen, sobald sich andere registrieren können. Ohne SMTP hilft das CLI-Admin-Werkzeug.',
  },
  {
    name: 'IMPRINT_MARKDOWN / PRIVACY_MARKDOWN / TERMS_MARKDOWN',
    required: false,
    desc: 'Text für /impressum, /datenschutz und optionale /nutzungsbedingungen als Markdown oder Datei (*_FILE). Vorlagen liegen in web/docs/. Mit TERMS_MARKDOWN müssen neue Konten den Nutzungsbedingungen zustimmen, und Web und App verlinken sie. Ohne bleiben sie ausgeblendet.',
  },
  {
    name: 'REPORT_EMAIL',
    required: false,
    desc: 'Moderationsadresse: Meldungen zu Inhalten und Personen aus App und Web gehen per E-Mail dorthin (Art. 16 DSA). Ohne SMTP öffnet „Melden“ nur das Mailprogramm, und die Adresse ist öffentlich sichtbar. Leer = Melden ausgeblendet.',
  },
  {
    name: 'TRUST_PROXY_HOPS',
    required: false,
    desc: 'Anzahl eigener Reverse-Proxys vor der App für Rate-Limiting (Standard 1 für Caddy/nginx/Traefik; 2 bei zusätzlichem CDN).',
  },
  {
    name: 'S3_BUCKET / S3_*',
    required: false,
    desc: 'Optionaler S3-kompatibler Objektspeicher (MinIO, Hetzner, AWS) für Fotos – sonst landen Uploads lokal im Volume /data/uploads.',
  },
];

const CONTRIBUTE = [
  {
    icon: 'food-apple-outline',
    title: 'Sortenliste & Pomologie ergänzen',
    text: 'Fehlt eine wichtige Regionalsorte, ein Synonym oder eine belegte Blütezeit/Ploidie? Die 162 mitgelieferten Sorten liegen offen in packages/shared/src/varieties.ts und freuen sich über fachliche Ergänzungen.',
  },
  {
    icon: 'alert-outline',
    title: 'Fehler melden & Praxis-Feedback',
    text: 'Du nutzt PomoKat auf deiner Streuobstwiese und stolperst über ein Problem oder hast eine Idee für den Feldeinsatz? Eröffne einfach ein GitHub Issue mit kurzer Beschreibung.',
  },
  {
    icon: 'book-open-variant',
    title: 'Dokumentation & Übersetzungen',
    text: 'Hilf anderen Vereinen mit verständlichen Anleitungen, Beispiel-Workflows oder weiteren Sprachen – alle Oberflächentexte im Web sind zentral in web/src/lib/i18n.ts gesammelt.',
  },
  {
    icon: 'code-tags',
    title: 'Code & Pull Requests beitragen',
    text: 'PomoKat ist ein TypeScript-Monorepo aus packages/shared, mobile (Expo / React Native) und web (Next.js 16 + Drizzle + PostgreSQL) unter der freien MIT-Lizenz.',
  },
];

export default function SelfHostPage() {
  const repo = `https://github.com/${env.githubRepo}`;

  const composeQuickstart = `mkdir pomokat && cd pomokat
curl -O https://raw.githubusercontent.com/${env.githubRepo}/main/web/docker-compose.yml
curl -o .env https://raw.githubusercontent.com/${env.githubRepo}/main/web/.env.example
# .env anpassen: mindestens BASE_URL, SECRET (openssl rand -base64 48) und POSTGRES_PASSWORD
docker compose up -d`;

  const caddyExample = `pomokat.example.org {
  reverse_proxy 127.0.0.1:3000
}`;

  const opsCommands = `# Aktualisieren auf das neueste Image
docker compose pull && docker compose up -d

# Administrator vergeben (z. B. ohne SMTP), Passwort zurücksetzen oder Konto löschen (DSGVO)
docker compose exec web node scripts/admin.mjs make-admin <benutzername>
docker compose exec web node scripts/admin.mjs reset-password <benutzername>
docker compose exec web node scripts/admin.mjs delete-user <benutzername>
docker compose exec web node scripts/admin.mjs list-users

# Datenbank sichern (zusätzlich das Volume /data/uploads sichern!)
docker compose exec db pg_dump -U pomokat pomokat > pomokat-sicherung.sql`;

  const devCommands = `git clone ${repo}.git
cd PomoKat
npm install
npm test
npm run typecheck
npm run lint`;

  return (
    <>
      <section className="page-hero">
        <div className="container stack">
          <span className="kicker">
            <Icon name="server" size={18} /> Selbst hosten &amp; Open Source
          </span>
          <h1>Eigene PomoKat-Cloud betreiben – oder am Projekt mitwirken</h1>
          <p className="lead">
            Die komplette PomoKat-Cloud läuft in wenigen Minuten per Docker Compose auf deinem eigenen Server oder dem deines Streuobstvereins. Der gesamte Quellcode steht unter
            der MIT-Lizenz.
          </p>
          <div className="chips" style={{ marginTop: 8 }}>
            <a className="chip" href="#docker">
              Docker-Schnellstart
            </a>
            <a className="chip" href="#konfiguration">
              Wichtige .env-Werte
            </a>
            <a className="chip" href="#betrieb">
              Betrieb &amp; App verbinden
            </a>
            <a className="chip" href="#mitmachen">
              Mitmachen &amp; Beitragen
            </a>
          </div>
        </div>
      </section>

      <section className="section" id="docker">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="kicker">Teil 1 · Selbst hosten</span>
            <h2>In 5 Minuten startklar mit Docker Compose</h2>
            <p>
              <strong>Voraussetzungen:</strong> Ein Linux-Server (amd64 oder arm64) mit Docker und Docker Compose sowie ein Reverse-Proxy mit HTTPS (z. B. Caddy, Traefik oder
              nginx). Fertige Container-Images stehen auf <code className="mono">ghcr.io/finn-freitag/pomokat-web</code> bereit.
            </p>
          </div>

          <div className="stack">
            <h3>1. Compose-Datei &amp; Konfiguration laden</h3>
            <CopyCode code={composeQuickstart} label="Docker-Compose-Befehle kopieren" />
            <p className="small muted">
              Die Web-App bindet bewusst nur an <code className="mono">127.0.0.1:3000</code> (<code className="mono">WEB_PORT</code>), damit sie ausschließlich über deinen
              HTTPS-Reverse-Proxy erreichbar ist und keine Firewall-Regeln umgeht. Beim Start werden alle Datenbank-Migrationen automatisch ausgeführt.
            </p>
          </div>

          <div className="grid-2">
            <div className="card stack">
              <h3 style={{ margin: 0 }}>2. HTTPS per Reverse-Proxy (Beispiel Caddy)</h3>
              <p className="small muted" style={{ margin: 0 }}>
                Caddy holt automatisch ein Let&rsquo;s-Encrypt-Zertifikat und setzt <code className="mono">X-Forwarded-For</code> korrekt für das Rate-Limiting:
              </p>
              <CopyCode code={caddyExample} label="Caddy-Konfiguration kopieren" />
            </div>

            <div className="card stack">
              <h3 style={{ margin: 0 }}>3. Android-App mit eigenem Server verbinden</h3>
              <p className="small muted" style={{ margin: 0 }}>
                Nachdem du auf deiner neuen Instanz ein Konto registriert hast, öffnest du in der PomoKat Android-App den Reiter{' '}
                <strong>Mehr → PomoKat-Cloud</strong> und trägst dort einfach deine eigene <code className="mono">https://</code>-Adresse samt Benutzername und Passwort ein.
              </p>
              <p className="small muted" style={{ margin: 0 }}>
                Die App prüft die Instanz über <code className="mono">/api/v1/instance</code> und synchronisiert ab sofort direkt mit deinem Server – ohne Umweg über Dritte.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section alt" id="konfiguration">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <h2>Wichtige Einstellungen in der .env</h2>
            <p>
              Alle Optionen sind ausführlich in{' '}
              <a href={`${repo}/blob/main/web/.env.example`} rel="noopener noreferrer">
                web/.env.example
              </a>{' '}
              und im{' '}
              <a href={`${repo}/blob/main/web/README.md`} rel="noopener noreferrer">
                web/README.md
              </a>{' '}
              dokumentiert.
            </p>
          </div>

          <div className="alert warn" role="note">
            <b>Können sich andere Leute registrieren?</b> Dann setze unbedingt auch <code className="mono">TERMS_MARKDOWN</code> (oder{' '}
            <code className="mono">TERMS_MARKDOWN_FILE</code>), <code className="mono">REPORT_EMAIL</code> und <code className="mono">SMTP_*</code>. Erst damit gelten auf deiner
            Instanz klare Regeln, und Nutzerinnen und Nutzer können dir Verstöße melden. Für die Moderation deiner Instanz bist du selbst zuständig.
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Variable</th>
                  <th>Status</th>
                  <th>Zweck</th>
                </tr>
              </thead>
              <tbody>
                {ENV_VARS.map((v) => (
                  <tr key={v.name}>
                    <td className="mono bold">{v.name}</td>
                    <td>{v.required ? <span className="badge pick">Pflicht</span> : <span className="badge unbestimmt">Optional</span>}</td>
                    <td className="muted">{v.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section" id="betrieb">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <h2>Updates, Sicherungen &amp; Admin-Werkzeug</h2>
            <p>
              Das erste registrierte Konto wird aus Sicherheitsgründen <em>nicht</em> automatisch Administrator. Nutze entweder <code className="mono">ADMIN_EMAIL</code> mit
              SMTP oder das mitgelieferte CLI-Werkzeug:
            </p>
          </div>

          <CopyCode code={opsCommands} label="Betriebs-Befehle kopieren" />

          <div className="row">
            <a className="btn secondary" href={`${repo}/blob/main/web/README.md`} rel="noopener noreferrer">
              <Icon name="file-document-outline" size={20} /> Ausführliche Doku (web/README.md)
            </a>
            <a className="btn secondary" href={`${repo}/blob/main/web/.env.example`} rel="noopener noreferrer">
              <Icon name="cog" size={20} /> Vollständige .env.example
            </a>
          </div>
        </div>
      </section>

      <section className="section surface" id="mitmachen">
        <div className="container stack-lg">
          <div className="section-head" style={{ marginBottom: 0 }}>
            <span className="kicker">
              <Icon name="heart-outline" size={16} /> Teil 2 · Mitmachen &amp; Beitragen
            </span>
            <h2>PomoKat lebt von der Gemeinschaft</h2>
            <p>
              PomoKat ist freie Software unter der <strong>MIT-Lizenz</strong>. Du musst nicht programmieren können, um zu helfen – gerade pomologisches Wissen und Rückmeldungen
              aus dem Vereinsalltag machen die Software besser.
            </p>
          </div>

          <div className="grid-2">
            {CONTRIBUTE.map((c) => (
              <div className="card feature" key={c.title}>
                <div className="ic">
                  <Icon name={c.icon} size={26} />
                </div>
                <div>
                  <h3>{c.title}</h3>
                  <p className="muted small" style={{ margin: 0 }}>
                    {c.text}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="card stack">
            <h3 style={{ margin: 0 }}>Lokal mitentwickeln (Monorepo)</h3>
            <p className="small muted" style={{ margin: 0 }}>
              Abhängigkeiten werden einmal im Repository-Root über npm-Workspaces installiert. Gemeinsame Typen, Sortenliste, Filter, Exporte und das Sync-Protokoll liegen in{' '}
              <code className="mono">packages/shared</code>; die Mobile-App in <code className="mono">mobile/</code> und die Cloud in <code className="mono">web/</code>.
            </p>
            <CopyCode code={devCommands} label="Entwicklungs-Befehle kopieren" />
            <div className="row" style={{ marginTop: 4 }}>
              <a className="btn" href={repo} rel="noopener noreferrer">
                <Icon name="github" size={20} /> Repository auf GitHub
              </a>
              <a className="btn secondary" href={`${repo}/issues`} rel="noopener noreferrer">
                <Icon name="alert-outline" size={20} /> Issues &amp; Ideen
              </a>
              <a className="btn secondary" href={`${repo}/pulls`} rel="noopener noreferrer">
                <Icon name="source-branch" size={20} /> Pull Requests
              </a>
              <Link className="btn secondary" href="/download">
                <Icon name="download" size={20} /> Zur App-Download-Seite
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
