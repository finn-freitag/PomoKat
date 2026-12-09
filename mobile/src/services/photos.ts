import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

import { addPhoto, type NewPhoto } from '@/db/repo';
import type { PhotoKind } from '@/domain/types';
import { uuid } from '@/lib/id';
import { processUploadQueue } from './uploadQueue';

/**
 * Fotos werden immer zuerst lokal im App-Speicher abgelegt (funktioniert
 * offline) und mit Status „pending“ in die Upload-Warteschlange gestellt.
 */

function photoDir() {
  const d = new Directory(Paths.document, 'photos');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

/**
 * Bild neu als JPEG kodieren: Die Kamera-/Galerie-Datei enthält EXIF-Daten
 * (u. a. GPS-Koordinaten, Gerät, Aufnahmezeit), die image-picker beim
 * Komprimieren mitkopiert. Die neu gerenderte Datei enthält keine Metadaten
 * (der Server entfernt sie zusätzlich). Schlägt das fehl, bleibt das Original.
 */
async function stripMetadata(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  try {
    const img = await ImageManipulator.manipulate(uri).renderAsync();
    const out = await img.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    return out.uri;
  } catch (e) {
    console.warn('[PomoKat] Foto konnte nicht neu kodiert werden', e);
    return uri;
  }
}

async function persist(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  const clean = await stripMetadata(uri);
  const src = new File(clean);
  const ext = (src.extension || '.jpg').toLowerCase();
  const dest = new File(photoDir(), `${uuid()}${ext}`);
  src.copy(dest);
  if (clean !== uri) {
    try {
      src.delete();
    } catch {}
  }
  return dest.uri;
}

export async function capturePhoto(
  source: 'camera' | 'library',
  meta: Omit<NewPhoto, 'uri'> & { kind: PhotoKind },
): Promise<string | null> {
  try {
    if (source === 'camera' && Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Kamera', 'Bitte erlaube den Kamerazugriff in den Einstellungen.');
        return null;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, exif: false };
    const res = source === 'camera' && Platform.OS !== 'web' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) return null;
    const uri = await persist(res.assets[0].uri);
    const id = await addPhoto({ ...meta, uri, upload_status: Platform.OS === 'web' ? 'local_only' : 'pending' });
    processUploadQueue().catch(() => {});
    return id;
  } catch (e) {
    console.warn(e);
    Alert.alert('Foto', 'Das Foto konnte nicht gespeichert werden.');
    return null;
  }
}

/** Kamera oder Galerie wählen lassen. */
export function askPhotoSource(onPick: (s: 'camera' | 'library') => void) {
  if (Platform.OS === 'web') return onPick('library');
  Alert.alert('Foto hinzufügen', undefined, [
    { text: 'Kamera', onPress: () => onPick('camera') },
    { text: 'Aus Galerie', onPress: () => onPick('library') },
    { text: 'Abbrechen', style: 'cancel' },
  ]);
}

export function deletePhotoFile(uri: string) {
  if (Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}
