import { json, readJson, withAuth } from '@/lib/api';
import { getProfileSettings, saveProfileSettings } from '@/lib/data/profile';

/** Profil-Kacheln (ein/aus, Reihenfolge, öffentlich/privat) – auch aus der App bearbeitbar. */
export const GET = withAuth(async (_req, auth) => json(await getProfileSettings(auth.user.id)));

export const PUT = withAuth(async (req, auth) => {
  const body = await readJson(req);
  if (!body) return json({ error: 'Ungültige Daten' }, 400);
  return json(await saveProfileSettings(auth.user.id, body));
});
