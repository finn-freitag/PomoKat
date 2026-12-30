import Link from 'next/link';

import { resolveVisibility, TILE_SOURCES } from '@pomokat/shared';
import { ActionForm, SubmitButton } from '@/components/forms';
import { EXPORT_FORMATS } from '@/components/ExportLinks';
import { Icon } from '@/components/Icon';
import { getUserById } from '@/lib/accounts';
import { requireAuth } from '@/lib/auth/current';
import { PASSWORD_MIN } from '@/lib/auth/password';
import { listSessions } from '@/lib/auth/sessions';
import { listBlocks } from '@/lib/data/blocks';
import { getUserSettings } from '@/lib/data/queries';
import { fmtBytes, storageUsed } from '@/lib/data/storageLimit';
import { env } from '@/lib/env';
import { fmtDateTime } from '@/lib/i18n';
import { mailEnabled } from '@/lib/mail';
import { deleteAccountAction, resendVerifyAction, revokeOthersAction, revokeSessionAction, saveEmailAction, saveNameAction, savePasswordAction, saveUsernameAction, unblockAction } from './actions';
import { AccountVisibility, TileSourcePicker } from './SettingsClient';

export const metadata = { title: 'Konto' };

export default async function SettingsPage() {
  const auth = await requireAuth();
  const u = auth.user;
  const [settings, sessions, full, blocks, used] = await Promise.all([getUserSettings(u.id), listSessions(u.id), getUserById(u.id), listBlocks(u.id), storageUsed(u.id)]);
  const pendingEmail = full?.pending_email ?? null;
  return (
    <div className="container page stack-lg" style={{ maxWidth: 860 }}>
      <h1>Konto & Einstellungen</h1>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>App verbinden</h2>
        <p style={{ margin: 0 }}>
          In der PomoKat-App unter <b>Mehr → PomoKat-Cloud</b> diese Server-Adresse eintragen und mit deinem Benutzernamen oder deiner E-Mail anmelden:
        </p>
        <pre className="code">{env.baseUrl}</pre>
      </section>

      <section className="grid-2">
        <div className="card">
          <h2>Anzeigename</h2>
          <ActionForm action={saveNameAction}>
            <input className="input" name="displayName" defaultValue={settings.display_name} aria-label="Anzeigename" required minLength={2} maxLength={80} />
            <SubmitButton variant="secondary">Speichern</SubmitButton>
          </ActionForm>
        </div>
        <div className="card">
          <h2>Benutzername</h2>
          <ActionForm action={saveUsernameAction}>
            <input className="input" name="username" defaultValue={u.username} aria-label="Benutzername" required />
            <span className="hint">Profil: {env.baseUrl.replace(/^https?:\/\//, '')}/{u.username}</span>
            <SubmitButton variant="secondary">Ändern</SubmitButton>
          </ActionForm>
        </div>
        <div className="card">
          <h2>E-Mail-Adresse</h2>
          <ActionForm action={saveEmailAction}>
            <input className="input" name="email" type="email" defaultValue={u.email} aria-label="E-Mail-Adresse" required />
            <input className="input" name="password" type="password" placeholder="Aktuelles Passwort" aria-label="Aktuelles Passwort" required autoComplete="current-password" />
            {u.email_verified_at ? <span className="hint">bestätigt</span> : <span className="hint">noch nicht bestätigt</span>}
            {pendingEmail ? <span className="hint">Neue Adresse {pendingEmail} wartet auf Bestätigung (Link in der Mail an diese Adresse).</span> : null}
            <SubmitButton variant="secondary">Ändern</SubmitButton>
          </ActionForm>
          {!u.email_verified_at && mailEnabled() ? (
            <ActionForm action={resendVerifyAction}>
              <SubmitButton variant="secondary">Bestätigungsmail erneut senden</SubmitButton>
            </ActionForm>
          ) : null}
        </div>
        <div className="card">
          <h2>Passwort</h2>
          <ActionForm action={savePasswordAction} resetOnOk>
            <input className="input" name="current" type="password" placeholder="Aktuelles Passwort" aria-label="Aktuelles Passwort" required autoComplete="current-password" />
            <input className="input" name="password" type="password" placeholder={`Neues Passwort (mind. ${PASSWORD_MIN} Zeichen)`} aria-label="Neues Passwort" required minLength={PASSWORD_MIN} autoComplete="new-password" />
            <input className="input" name="password2" type="password" placeholder="Neues Passwort wiederholen" aria-label="Neues Passwort wiederholen" required autoComplete="new-password" />
            <SubmitButton variant="secondary">Ändern</SubmitButton>
          </ActionForm>
        </div>
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Luftbildquelle</h2>
        <TileSourcePicker sources={[...TILE_SOURCES.map((t) => ({ id: t.id, name: t.name, description: t.description })), { id: 'custom', name: 'Eigene Kartenquelle (XYZ / WMS)', description: 'XYZ-Vorlage mit {z}/{x}/{y} oder WMS-Dienst mit Layer-Angabe' }]} value={settings.tile_source} customUrl={settings.custom_tile_url} />
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Sichtbarkeit (Konto-Standard)</h2>
        <p className="muted" style={{ margin: 0 }}>
          Gilt für alle Flächen und Bäume, solange dort nichts anderes eingestellt ist. Standard ist privat. Die Profilseite und ihre Kacheln stellst du unter <Link href="/app/profile">Profil</Link> ein.
        </p>
        <AccountVisibility value={settings.default_visibility} base={resolveVisibility()} />
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Blockierte Personen</h2>
        <p className="muted" style={{ margin: 0 }}>
          Diese Personen können dir nichts mehr freigeben. Blockieren kannst du unter <Link href="/app/shares">Freigaben</Link> oder nach einer Meldung.
        </p>
        {blocks.length ? (
          <ul className="list">
            {blocks.map((b) => (
              <li key={b.user_id} className="list-item">
                <Icon name="account-cancel-outline" />
                <span style={{ flex: 1 }}>
                  <span className="bold" style={{ display: 'block' }}>
                    {b.display_name}
                  </span>
                  <span className="muted small">
                    @{b.username} · seit {fmtDateTime(b.created_at)}
                  </span>
                </span>
                <form action={unblockAction.bind(null, b.user_id)}>
                  <button className="btn secondary compact" title="Frühere Freigaben kommen dadurch nicht zurück">
                    Blockierung aufheben
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: 0 }}>Du hast niemanden blockiert.</p>
        )}
      </section>

      <section className="card stack">
        <div className="row-between">
          <h2 style={{ margin: 0 }}>Sitzungen & Geräte</h2>
          <form action={revokeOthersAction}>
            <button className="btn secondary compact">Alle anderen abmelden</button>
          </form>
        </div>
        <ul className="list">
          {sessions.map((s) => (
            <li key={s.id} className="list-item">
              <Icon name={s.kind === 'app' ? 'cellphone' : 'web'} />
              <span style={{ flex: 1 }}>
                <span className="bold" style={{ display: 'block' }}>
                  {s.kind === 'app' ? (s.device_name ?? 'App') : browserName(s.user_agent)}
                  {s.id === auth.sessionId ? ' (diese Sitzung)' : ''}
                </span>
                <span className="muted small">
                  zuletzt aktiv {fmtDateTime(s.last_used_at)} · seit {fmtDateTime(s.created_at)}
                  {s.ip ? ` · ${s.ip} (gekürzt)` : ''}
                </span>
              </span>
              {s.id !== auth.sessionId ? (
                <form action={revokeSessionAction.bind(null, s.id)}>
                  <button className="btn danger compact">Abmelden</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack">
        <h2 style={{ margin: 0 }}>Deine Daten</h2>
        <p style={{ margin: 0 }}>
          Speicher für Fotos: <b>{fmtBytes(used)}</b>
          {env.storageLimitBytes ? ` von ${fmtBytes(env.storageLimitBytes)}` : ''} belegt
        </p>
        <div className="row">
          <a className="btn secondary" href="/api/v1/export/backup?account=1">
            <Icon name="database-export-outline" /> Vollständiger Datenexport (DSGVO)
          </a>
          {EXPORT_FORMATS.map((f) => (
            <a key={f.href} className="btn secondary" href={f.href} title={f.hint}>
              {f.label}
            </a>
          ))}
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Die Exporte enthalten deine eigenen und die für dich freigegebenen Bäume mit genauer Position. Status und Auswahlwerte stehen als lesbare Namen in der Datei. Den Maßnahmennachweis je Fläche (Förderung) gibt es auf der Seite der Fläche.
        </p>
      </section>

      <section className="card stack" style={{ borderColor: 'var(--accent)' }}>
        <h2 style={{ margin: 0 }}>Konto löschen</h2>
        <p style={{ margin: 0 }}>Löscht dein Konto mit allen Flächen, Bäumen, Einträgen, Fotos und Freigaben endgültig. Freigaben anderer an dich enden. Das kann nicht rückgängig gemacht werden.</p>
        <ActionForm action={deleteAccountAction}>
          <input className="input" name="confirm" placeholder={`Zur Bestätigung „${u.username}“ eingeben`} aria-label="Benutzername zur Bestätigung" required />
          <input className="input" name="password" type="password" placeholder="Passwort" aria-label="Passwort" required autoComplete="current-password" />
          <SubmitButton variant="danger" icon="delete-outline">
            Konto endgültig löschen
          </SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}

function browserName(ua: string | null) {
  if (!ua) return 'Browser';
  if (/Firefox\//.test(ua)) return 'Firefox';
  if (/Edg\//.test(ua)) return 'Edge';
  if (/Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Browser';
}
