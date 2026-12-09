import { useData } from '@/lib/store';
import { getSettings } from '@/db/repo';
import type { Photo } from '@/domain/types';
import { cachedAuthHeader } from './cloudAuth';

/**
 * Bildquelle eines Fotos: lokale Datei, sonst (Fotos anderer Geräte/Nutzer)
 * aus der Cloud – expo-image lädt bei Bedarf und speichert im Disk-Cache.
 */
export function usePhotoSource(photo: Pick<Photo, 'id' | 'uri' | 'remote_file'>) {
  const { data: settings } = useData(getSettings);
  if (photo.uri) return { uri: photo.uri };
  if (photo.remote_file && settings?.cloudUrl) {
    return { uri: `${settings.cloudUrl}/api/v1/photos/${photo.id}/file`, headers: cachedAuthHeader(), cacheKey: `pomokat-photo-${photo.id}` };
  }
  return null;
}
