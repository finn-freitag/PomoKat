#!/usr/bin/env node
/**
 * Admin-Werkzeug für den Betrieb (läuft im Container):
 *   docker compose exec web node scripts/admin.mjs reset-password <username|email>
 *   docker compose exec web node scripts/admin.mjs create-user <email> <username> "<Anzeigename>"
 *   docker compose exec web node scripts/admin.mjs make-admin <username>
 *   docker compose exec web node scripts/admin.mjs list-users
 * Das neue Passwort kommt aus PASSWORD=… oder wird zufällig erzeugt und ausgegeben.
 */
import { randomBytes } from 'node:crypto';

import { hash } from '@node-rs/argon2';
import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL ist nicht gesetzt.');
  process.exit(1);
}
const sql = postgres(url, { max: 1, onnotice: () => {} });
const [cmd, ...args] = process.argv.slice(2);
const newPassword = () => process.env.PASSWORD || randomBytes(12).toString('base64url');
const hashPw = (pw) => hash(pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 });

async function findUser(id) {
  const v = String(id ?? '').trim().toLowerCase();
  const [u] = await sql`SELECT id, username, email FROM users WHERE username = ${v} OR email = ${v}`;
  if (!u) throw new Error(`Konto „${v}“ nicht gefunden.`);
  return u;
}

try {
  switch (cmd) {
    case 'reset-password': {
      const u = await findUser(args[0]);
      const pw = newPassword();
      await sql`UPDATE users SET password_hash = ${await hashPw(pw)}, updated_at = now() WHERE id = ${u.id}`;
      await sql`DELETE FROM sessions WHERE user_id = ${u.id}`;
      console.log(`Neues Passwort für @${u.username}: ${pw}\nAlle Sitzungen wurden abgemeldet.`);
      break;
    }
    case 'create-user': {
      const [email, username, ...name] = args;
      if (!email || !username) throw new Error('Aufruf: create-user <email> <username> "<Anzeigename>"');
      const pw = newPassword();
      const [{ c }] = await sql`SELECT COUNT(*)::int AS c FROM users`;
      await sql`INSERT INTO users (email, username, display_name, password_hash, role)
        VALUES (${email.toLowerCase()}, ${username.toLowerCase()}, ${name.join(' ') || username}, ${await hashPw(pw)}, ${c === 0 ? 'admin' : 'user'})`;
      console.log(`Konto @${username.toLowerCase()} angelegt. Passwort: ${pw}`);
      break;
    }
    case 'make-admin': {
      const u = await findUser(args[0]);
      await sql`UPDATE users SET role = 'admin' WHERE id = ${u.id}`;
      console.log(`@${u.username} ist jetzt Administrator.`);
      break;
    }
    case 'list-users': {
      const rows = await sql`SELECT username, email, role, disabled_at, created_at FROM users ORDER BY created_at`;
      for (const r of rows) console.log(`${r.username.padEnd(30)} ${r.email.padEnd(40)} ${r.role}${r.disabled_at ? ' (gesperrt)' : ''}`);
      break;
    }
    default:
      console.log('Befehle: reset-password <username|email> · create-user <email> <username> "<Name>" · make-admin <username> · list-users');
  }
} catch (e) {
  console.error(e.message ?? e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
