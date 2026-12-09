import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { InstanceInfo, TokenResponse } from '@pomokat/shared';

/**
 * Anmeldung an einer PomoKat-Cloud. Access- und Refresh-Token liegen in
 * expo-secure-store (im Web nur zum Entwickeln: localStorage).
 */

type Tokens = { access: string; refresh: string; expiresAt: number };

const KEY = 'pomokat.cloud.tokens';
let cached: Tokens | null | undefined;

async function readTokens(): Promise<Tokens | null> {
  if (cached !== undefined) return cached;
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    cached = raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    cached = null;
  }
  return cached;
}

async function writeTokens(t: Tokens | null) {
  cached = t;
  if (Platform.OS === 'web') {
    if (t) globalThis.localStorage?.setItem(KEY, JSON.stringify(t));
    else globalThis.localStorage?.removeItem(KEY);
    return;
  }
  if (t) await SecureStore.setItemAsync(KEY, JSON.stringify(t));
  else await SecureStore.deleteItemAsync(KEY);
}

export async function hasTokens() {
  return !!(await readTokens());
}

/** Aktueller Authorization-Header (synchron, für Bild-Anfragen); leer, solange nicht geladen. */
export function cachedAuthHeader(): Record<string, string> {
  return cached ? { Authorization: `Bearer ${cached.access}` } : {};
}

export function normalizeUrl(input: string): string {
  let u = input.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
}

export class CloudError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

async function readError(res: Response) {
  try {
    const j = (await res.json()) as { error?: string };
    return j.error ?? `Fehler ${res.status}`;
  } catch {
    return `Fehler ${res.status}`;
  }
}

export async function fetchInstance(url: string): Promise<InstanceInfo> {
  let res: Response;
  try {
    res = await fetch(`${url}/api/v1/instance`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new CloudError('Server nicht erreichbar. Adresse und Internetverbindung prüfen.');
  }
  if (!res.ok) throw new CloudError('Unter dieser Adresse läuft keine PomoKat-Cloud.', res.status);
  const j = (await res.json().catch(() => null)) as (InstanceInfo & { pomokat?: boolean }) | null;
  if (!j?.pomokat) throw new CloudError('Unter dieser Adresse läuft keine PomoKat-Cloud.');
  return j;
}

export async function loginRequest(url: string, identifier: string, password: string, deviceName: string): Promise<TokenResponse> {
  let res: Response;
  try {
    res = await fetch(`${url}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, device_name: deviceName }),
    });
  } catch {
    throw new CloudError('Server nicht erreichbar.');
  }
  if (!res.ok) throw new CloudError(await readError(res), res.status);
  const t = (await res.json()) as TokenResponse;
  await writeTokens({ access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + (t.expires_in - 60) * 1000 });
  return t;
}

let refreshing: Promise<boolean> | null = null;

async function refresh(url: string): Promise<boolean> {
  refreshing ??= (async () => {
    const t = await readTokens();
    if (!t) return false;
    try {
      const res = await fetch(`${url}/api/v1/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: t.refresh }) });
      if (res.status === 401) {
        await writeTokens(null);
        return false;
      }
      if (!res.ok) return false;
      const j = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
      await writeTokens({ access: j.access_token, refresh: j.refresh_token, expiresAt: Date.now() + (j.expires_in - 60) * 1000 });
      return true;
    } catch {
      return false;
    }
  })().finally(() => (refreshing = null));
  return refreshing;
}

/** Ein abgelaufenes Access-Token wird automatisch erneuert. */
export async function authHeader(url: string): Promise<Record<string, string>> {
  let t = await readTokens();
  if (!t) throw new CloudError('Nicht angemeldet', 401);
  if (Date.now() > t.expiresAt) {
    await refresh(url);
    t = await readTokens();
    if (!t) throw new CloudError('Sitzung abgelaufen – bitte neu anmelden.', 401);
  }
  return { Authorization: `Bearer ${t.access}` };
}

/** Authentifizierte API-Anfrage (JSON) mit einmaligem Refresh bei 401. */
export async function api<T>(url: string, path: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(await authHeader(url)), ...(init.headers as Record<string, string>) };
    let res: Response;
    try {
      res = await fetch(`${url}${path}`, { ...init, headers });
    } catch {
      throw new CloudError('Server nicht erreichbar.');
    }
    if (res.status === 401 && attempt === 0 && (await refresh(url))) continue;
    if (!res.ok) throw new CloudError(await readError(res), res.status);
    return (await res.json()) as T;
  }
  throw new CloudError('Sitzung abgelaufen – bitte neu anmelden.', 401);
}

export async function logoutRequest(url: string) {
  try {
    await api(url, '/api/v1/auth/logout', { method: 'POST' });
  } catch {
    // offline: Token wird trotzdem lokal gelöscht
  }
  await writeTokens(null);
}

export async function clearTokens() {
  await writeTokens(null);
}
