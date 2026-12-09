import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { changeUsername, checkLogin, signup, usernameAvailable } from '@/lib/accounts';
import { authenticateToken, createAppSession, refreshAppSession, revokeSession } from '@/lib/auth/sessions';
import { sqlClient } from '@/lib/db';
import { resetDb } from './helpers';

beforeEach(resetDb);
afterAll(() => sqlClient.end());

const input = { email: 'Anna@Example.test', username: 'Anna', displayName: 'Anna Apfel', password: 'langes-passwort' };

describe('Konten', () => {
  it('Registrierung normalisiert, Dubletten abgewiesen (erstes Konto ist kein Admin mehr)', async () => {
    const r = await signup(input);
    expect(r.ok && r.value.username).toBe('anna');
    expect(r.ok && r.value.email).toBe('anna@example.test');
    expect(r.ok && r.value.role).toBe('user');
    const dup = await signup({ ...input, email: 'other@example.test', username: 'ANNA' });
    expect(dup.ok).toBe(false);
    const dupMail = await signup({ ...input, username: 'anna2' });
    expect(dupMail.ok).toBe(false);
    const second = await signup({ ...input, email: 'b@example.test', username: 'bernd' });
    expect(second.ok && second.value.role).toBe('user');
  });

  it('reservierte Namen und schwache Passwörter werden abgewiesen', async () => {
    expect((await signup({ ...input, username: 'admin' })).ok).toBe(false);
    expect((await signup({ ...input, username: 'b' })).ok).toBe(false);
    expect((await signup({ ...input, password: 'kurz' })).ok).toBe(false);
  });

  it('Login mit E-Mail oder Username, falsches Passwort scheitert', async () => {
    await signup(input);
    expect((await checkLogin('anna', 'langes-passwort')).ok).toBe(true);
    expect((await checkLogin('ANNA@example.test', 'langes-passwort')).ok).toBe(true);
    expect((await checkLogin('anna', 'falsch-falsch')).ok).toBe(false);
    expect((await checkLogin('niemand', 'langes-passwort')).ok).toBe(false);
  });

  it('alter Username bleibt reserviert', async () => {
    const r = await signup(input);
    if (!r.ok) throw new Error();
    expect((await changeUsername(r.value.id, 'obstwiese')).ok).toBe(true);
    expect(await usernameAvailable('anna')).toBe(false);
    const other = await signup({ ...input, email: 'x@example.test', username: 'anna' });
    expect(other.ok).toBe(false);
    // Zurückwechseln ist erlaubt
    expect((await changeUsername(r.value.id, 'anna')).ok).toBe(true);
  });

  it('App-Tokens: Access, Refresh-Rotation, Widerruf', async () => {
    const r = await signup(input);
    if (!r.ok) throw new Error();
    const t = await createAppSession({ userId: r.value.id, deviceName: 'Test' });
    expect((await authenticateToken(t.access_token, 'app'))?.user.username).toBe('anna');
    expect(await authenticateToken(t.access_token, 'web')).toBeNull();
    const n = await refreshAppSession(t.refresh_token);
    expect(n).not.toBeNull();
    expect(await authenticateToken(t.access_token, 'app')).toBeNull(); // altes Token ungültig
    expect(await refreshAppSession(t.refresh_token)).toBeNull(); // Refresh nur einmal
    await revokeSession(r.value.id, t.sessionId);
    expect(await authenticateToken(n!.access_token, 'app')).toBeNull();
  });
});
