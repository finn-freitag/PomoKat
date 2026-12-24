import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon } from '@/components/Icon';
import { PhoneFrame } from '@/components/PhoneFrame';
import { env } from '@/lib/env';
import { LOCALE } from '@/lib/i18n';
import { latestApk } from '@/lib/releases';

export const metadata: Metadata = {
  title: 'Android-App laden & installieren',
  description:
    'Lade die kostenlose PomoKat Android-App (APK) herunter und installiere sie in vier einfachen Schritten – oder nutze PomoKat-Cloud direkt im Browser.',
};

function formatMb(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`;
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(LOCALE, { dateStyle: 'medium' });
}

export default async function DownloadPage() {
  const apk = await latestApk();
  const repo = `https://github.com/${env.githubRepo}`;
  const sizeLabel = formatMb(apk.sizeBytes);
  const dateLabel = formatDate(apk.publishedAt);

  return (
    <>
      <section className="page-hero">
        <div className="container stack">
          <span className="kicker">
            <Icon name="android" size={18} /> PomoKat für Android &amp; Web
          </span>
          <h1>App laden &amp; in 2 Minuten startklar sein</h1>
          <p className="lead">
            Die PomoKat Android-App ist kostenlos, werbefrei und funktioniert sofort offline – ganz ohne Konto. Du lädst sie als signierte APK direkt aus den offiziellen
            GitHub-Releases.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container stack-lg">
          <div className="card download-card">
            <div className="stack">
              <div className="row">
                <span className="badge gesichert">
                  <Icon name="android" size={16} /> Android (APK)
                </span>
                {apk.version ? <span className="badge species">{apk.version}</span> : null}
                {sizeLabel ? <span className="small muted">{sizeLabel}</span> : null}
                {dateLabel ? <span className="small muted">· Stand {dateLabel}</span> : null}
              </div>
              <h2 style={{ margin: 0 }}>PomoKat für Android herunterladen</h2>
              <p className="muted" style={{ margin: 0 }}>
                Kompatibel mit modernen Android-Smartphones und -Tablets. Alle 162 mitgelieferten Obstsorten sind direkt in der App enthalten.
              </p>
              <div className="row" style={{ marginTop: 6 }}>
                <a className="btn big btn-accent" href={apk.url} rel="noopener noreferrer">
                  <Icon name="download" /> APK herunterladen{apk.version ? ` (${apk.version})` : ''}
                </a>
                <a className="btn secondary" href={`${repo}/releases`} rel="noopener noreferrer">
                  <Icon name="github" size={20} /> Alle Versionen
                </a>
              </div>
              {apk.assetName ? <p className="tiny muted mono" style={{ margin: 0 }}>Datei: {apk.assetName}</p> : null}
            </div>

            <div className="card soft stack" style={{ gap: 10 }}>
              <div className="row" style={{ gap: 8 }}>
                <Icon name="shield-check-outline" size={24} color="var(--primary)" />
                <strong>Warum direkt als APK?</strong>
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                PomoKat ist ein unabhängiges Open-Source-Projekt ohne kommerzielles Konto im Play Store. Jede APK wird transparent per GitHub Actions direkt aus dem öffentlichen
                Quellcode gebaut und signiert – ohne Tracker, ohne Werbung, unter MIT-Lizenz.
              </p>
              <a className="small" href={repo} rel="noopener noreferrer">
                Quellcode &amp; Build-Workflow auf GitHub ansehen →
              </a>
            </div>
          </div>

          <div className="feature-split" style={{ alignItems: 'start' }}>
            <div className="stack-lg">
              <div>
                <h2>So installierst du die APK auf Android</h2>
                <p className="muted">
                  Weil die App nicht aus dem Google Play Store kommt, fragt Android beim ersten Mal einmalig nach deiner Bestätigung. Das dauert nur wenige Sekunden:
                </p>
              </div>

              <ol className="steps">
                <li className="step">
                  <span className="step-num">1</span>
                  <div>
                    <h3>APK-Datei herunterladen</h3>
                    <p className="muted small">
                      Tippe oben auf deinem Android-Gerät auf <strong>„APK herunterladen“</strong>. Falls dein Browser meldet <em>„Datei könnte schädlich sein“</em>, ist das der
                      Standard-Hinweis von Android bei jeder APK – tippe auf <strong>„Trotzdem herunterladen“</strong>.
                    </p>
                  </div>
                </li>

                <li className="step">
                  <span className="step-num">2</span>
                  <div>
                    <h3>Heruntergeladene Datei öffnen</h3>
                    <p className="muted small">
                      Tippe nach dem Download in der Benachrichtigung auf <strong>„Öffnen“</strong> (oder öffne deine <em>Dateien</em>-App unter <strong>Downloads</strong> und
                      tippe auf die <code className="mono">.apk</code>-Datei).
                    </p>
                  </div>
                </li>

                <li className="step">
                  <span className="step-num">3</span>
                  <div>
                    <h3>Installation aus dieser Quelle erlauben</h3>
                    <p className="muted small">
                      Beim ersten Mal zeigt Android ein Fenster mit <strong>„Einstellungen“</strong>. Aktiviere dort den Schalter{' '}
                      <strong>„Installation aus dieser Quelle zulassen“</strong> (für deinen Browser bzw. die Dateien-App) und gehe einen Schritt zurück.
                    </p>
                  </div>
                </li>

                <li className="step">
                  <span className="step-num">4</span>
                  <div>
                    <h3>Installieren &amp; sofort loslegen</h3>
                    <p className="muted small">
                      Tippe auf <strong>„Installieren“</strong> und danach auf <strong>„Öffnen“</strong>. PomoKat startet direkt mit deiner lokalen Datenbank – du kannst sofort
                      Flächen einzeichnen und Bäume anlegen, auch ohne Internet oder Konto.
                    </p>
                  </div>
                </li>
              </ol>

              <div className="grid-2">
                <div className="card stack">
                  <div className="row" style={{ gap: 8 }}>
                    <Icon name="information-outline" size={24} color="var(--info)" />
                    <h3 style={{ margin: 0 }}>Wie funktionieren Updates?</h3>
                  </div>
                  <p className="small muted" style={{ margin: 0 }}>
                    Wenn eine neue Version erscheint, lädst du einfach die neue APK von dieser Seite herunter und tippst auf <strong>„Aktualisieren“</strong>. Alle deine lokal
                    gespeicherten Bäume, Flächen, Fotos und Einstellungen bleiben dabei vollständig erhalten.
                  </p>
                </div>

                <div className="card stack">
                  <div className="row" style={{ gap: 8 }}>
                    <Icon name="shield-check-outline" size={24} color="var(--primary)" />
                    <h3 style={{ margin: 0 }}>Hinweis zu Google Play Protect</h3>
                  </div>
                  <p className="small muted" style={{ margin: 0 }}>
                    Bei sehr neuen Releases fragt Google Play Protect manchmal, ob die unbekannte App geprüft werden soll. Tippe auf <strong>„Weitere Details → Trotzdem
                    installieren“</strong> (oder lass die Prüfung kurz durchlaufen).
                  </p>
                </div>
              </div>
            </div>

            <div className="feature-media">
              <PhoneFrame
                src="/screenshots/app-trees.webp"
                alt="PomoKat Android-App nach der Installation mit Baumliste und Filtern"
                title="Sofort einsatzbereit"
                caption="Ohne Kontozwang, mit 162 vorinstallierten Obstsorten."
                size="md"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="section alt" id="web">
        <div className="container">
          <div className="card stack">
            <div className="row">
              <Icon name="web" size={30} color="var(--primary)" />
              <div>
                <h2 style={{ margin: 0 }}>Kein Android? PomoKat am PC, Mac oder iPhone/iPad nutzen</h2>
                <span className="small muted">Vollwertige Web-App direkt im Browser</span>
              </div>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Eine native iOS-App gibt es derzeit noch nicht – aber mit einem kostenlosen Konto in der PomoKat-Cloud nutzt du Karte, Flächen, Bäume, Sorten, Erträge, Auswertungen,
              QR-Plaketten und sogar die Diktierfunktion direkt im Browser auf Computer, Tablet oder iPhone.
            </p>
            <div className="row" style={{ marginTop: 6 }}>
              {env.allowSignup ? (
                <Link className="btn" href="/signup">
                  Kostenloses Cloud-Konto anlegen
                </Link>
              ) : (
                <Link className="btn" href="/login">
                  Anmelden
                </Link>
              )}
              <Link className="btn secondary" href="/hilfe">
                Erste Schritte &amp; FAQ
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
