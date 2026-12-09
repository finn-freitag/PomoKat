#!/usr/bin/env node
/**
 * Nur für die lokale Entwicklung: legt zwei Testkonten an (falls nicht vorhanden).
 *   DATABASE_URL=… node scripts/dev-seed.mjs
 * Konten: anna / testpasswort-123 (Admin), bernd / testpasswort-456
 */
import { hash } from '@node-rs/argon2';
import postgres from 'postgres';

if (process.env.NODE_ENV === 'production') {
  console.error('dev-seed ist nur für die Entwicklung (legt Konten mit bekannten Passwörtern an).');
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL ?? 'postgres://pomokat@127.0.0.1:54329/pomokat', { max: 1, onnotice: () => {} });
const users = [
  { email: 'anna@example.test', username: 'anna', name: 'Anna Apfel', pw: 'testpasswort-123', role: 'admin' },
  { email: 'bernd@example.test', username: 'bernd', name: 'Bernd Birne', pw: 'testpasswort-456', role: 'user' },
];
for (const u of users) {
  const h = await hash(u.pw, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  await sql`INSERT INTO users (email, username, display_name, password_hash, role) VALUES (${u.email}, ${u.username}, ${u.name}, ${h}, ${u.role}) ON CONFLICT DO NOTHING`;
  console.log(`@${u.username} bereit`);
}
await sql.end();
