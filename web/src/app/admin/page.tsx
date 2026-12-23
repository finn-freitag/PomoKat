import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth/current';
import { revokeAllSessions } from '@/lib/auth/sessions';
import { db } from '@/lib/db';
import { getEmailTemplateSettings } from '@/lib/email/settings';
import { APP_VERSION, env } from '@/lib/env';
import { fmtDateTime } from '@/lib/i18n';
import { AdminMail } from './AdminMail';
import { AdminMailTemplate } from './AdminMailTemplate';

export const metadata = { title: 'Administration' };

async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== 'admin') notFound();
  return u;
}

async function setRole(id: string, role: 'admin' | 'user') {
  'use server';
  const me = await requireAdmin();
  if (id === me.id) return; // sich selbst nicht entmachten
  await db.execute(sql`UPDATE users SET role = ${role} WHERE id = ${id}`);
  revalidatePath('/admin');
}

async function setDisabled(id: string, disabled: boolean) {
  'use server';
  const me = await requireAdmin();
  if (id === me.id) return;
  await db.execute(sql`UPDATE users SET disabled_at = ${disabled ? new Date().toISOString() : null} WHERE id = ${id}`);
  if (disabled) await revokeAllSessions(id);
  revalidatePath('/admin');
}

export default async function AdminPage() {
  const me = await requireAdmin();
  const users = await db.execute<{ id: string; username: string; display_name: string; email: string; role: string; email_verified_at: string | null; disabled_at: string | null; created_at: string; trees: number; meadows: number; last: string | null }>(sql`
    SELECT u.id, u.username, u.display_name, u.email, u.role, u.email_verified_at, u.disabled_at, u.created_at,
      (SELECT COUNT(*)::int FROM trees t WHERE t.owner_id = u.id AND t.deleted_at IS NULL) AS trees,
      (SELECT COUNT(*)::int FROM meadows m WHERE m.owner_id = u.id AND m.deleted_at IS NULL) AS meadows,
      (SELECT MAX(last_used_at) FROM sessions s WHERE s.user_id = u.id) AS last
    FROM users u ORDER BY u.created_at`);
  const [size] = await db.execute<{ photos: number; bytes: number }>(sql`SELECT COUNT(*)::int AS photos, COALESCE(SUM(file_size), 0)::bigint AS bytes FROM photos WHERE deleted_at IS NULL AND file_key IS NOT NULL`);
  const emailTemplate = await getEmailTemplateSettings();
  return (
    <div className="container page stack-lg">
      <h1>Administration</h1>
      <section className="card">
        <dl style={{ margin: 0 }}>
          <div className="kv"><dt>Version</dt><dd>{APP_VERSION}</dd></div>
          <div className="kv"><dt>Basis-URL</dt><dd>{env.baseUrl}</dd></div>
          <div className="kv"><dt>Registrierung</dt><dd>{env.allowSignup ? 'offen' : 'geschlossen'} (ALLOW_SIGNUP)</dd></div>
          <div className="kv"><dt>E-Mail-Versand</dt><dd>{env.smtp ? env.smtp.host : 'nicht eingerichtet'}</dd></div>
          <div className="kv"><dt>Fotospeicher</dt><dd>{env.s3 ? `S3: ${env.s3.bucket}` : env.uploadDir}</dd></div>
          <div className="kv"><dt>Fotos</dt><dd>{size.photos} ({(size.bytes / 1024 / 1024).toFixed(1)} MB)</dd></div>
        </dl>
      </section>
      <p className="muted" style={{ margin: 0 }}>
        Passwort zurücksetzen oder Konto per CLI löschen (z. B. DSGVO-Löschanfrage):{' '}
        <span className="mono">docker compose exec web node scripts/admin.mjs reset-password &lt;username&gt;</span> ·{' '}
        <span className="mono">delete-user &lt;username&gt;</span>
      </p>
      <AdminMailTemplate initial={emailTemplate} instanceName={env.instanceName} />
      <AdminMail smtp={!!env.smtp} users={users.map((u) => ({ id: u.id, display_name: u.display_name, username: u.username, email: u.email, disabled: !!u.disabled_at, verified: !!u.email_verified_at }))} />
      <h2 style={{ margin: 0 }}>Konten ({users.length})</h2>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Konto</th>
              <th>E-Mail</th>
              <th className="num">Flächen</th>
              <th className="num">Bäume</th>
              <th>Registriert / aktiv</th>
              <th>Rolle</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={u.disabled_at ? { opacity: 0.55 } : undefined}>
                <td>
                  <b>{u.display_name}</b>
                  <div className="tiny muted">@{u.username}</div>
                </td>
                <td className="small">{u.email}</td>
                <td className="num">{u.meadows}</td>
                <td className="num">{u.trees}</td>
                <td className="small">
                  {fmtDateTime(u.created_at)}
                  <div className="tiny muted">{u.last ? fmtDateTime(u.last) : '–'}</div>
                </td>
                <td>{u.role === 'admin' ? 'Admin' : 'Nutzer'}{u.disabled_at ? ' · gesperrt' : ''}</td>
                <td>
                  {u.id !== me.id ? (
                    <div className="row" style={{ gap: 6 }}>
                      <form action={setRole.bind(null, u.id, u.role === 'admin' ? 'user' : 'admin')}>
                        <button className="btn secondary compact">{u.role === 'admin' ? 'Admin entziehen' : 'Zum Admin'}</button>
                      </form>
                      <form action={setDisabled.bind(null, u.id, !u.disabled_at)}>
                        <button className="btn danger compact">{u.disabled_at ? 'Entsperren' : 'Sperren'}</button>
                      </form>
                    </div>
                  ) : (
                    <span className="muted small">du</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
