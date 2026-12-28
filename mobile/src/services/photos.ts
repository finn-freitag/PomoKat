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
 * Beim Import aus der Galerie ist Mehrfachauswahl aktiviert.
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
  // copy() ist asynchron: erst abwarten, sonst löscht der nächste Schritt die Quelle vor dem Kopieren
  await src.copy(dest);
  if (!dest.exists || !dest.size) throw new Error('Fotodatei ist leer oder fehlt');
  if (clean !== uri) {
    try {
      src.delete();
    } catch {}
  }
  return dest.uri;
}

/**
 * Nimmt ein Kamerafoto auf oder importiert ein bzw. mehrere Fotos aus der Galerie.
 * Gibt die Liste der angelegten Foto-IDs zurück (leer bei Abbruch).
 */
export async function capturePhotos(
  source: 'camera' | 'library',
  meta: Omit<NewPhoto, 'uri'> & { kind: PhotoKind },
): Promise<string[]> {
  try {
    if (source === 'camera' && Platform.OS !== 'web') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Kamera', 'Bitte erlaube den Kamerazugriff in den Einstellungen.');
        return [];
      }
    }
    const res =
      source === 'camera' && Platform.OS !== 'web'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, exif: false })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
            exif: false,
            allowsMultipleSelection: true,
            orderedSelection: true,
          });
    if (res.canceled || !res.assets?.length) return [];

    const savedIds: string[] = [];
    for (const asset of res.assets) {
      if (!asset?.uri) continue;
      const uri = await persist(asset.uri);
      const id = await addPhoto({
        ...meta,
        uri,
        upload_status: Platform.OS === 'web' ? 'local_only' : 'pending',
      });
      savedIds.push(id);
    }
    if (savedIds.length > 0) processUploadQueue().catch(() => {});
    return savedIds;
  } catch (e) {
    console.warn(e);
    Alert.alert('Foto', 'Die Fotos konnten nicht gespeichert werden.');
    return [];
  }
}

export async function capturePhoto(
  source: 'camera' | 'library',
  meta: Omit<NewPhoto, 'uri'> & { kind: PhotoKind },
): Promise<string | null> {
  const ids = await capturePhotos(source, meta);
  return ids[0] ?? null;
}

/** Kamera oder Galerie (Mehrfachauswahl) wählen lassen. */
export function askPhotoSource(onPick: (s: 'camera' | 'library') => void) {
  if (Platform.OS === 'web') return onPick('library');
  Alert.alert('Foto hinzufügen', undefined, [
    { text: 'Kamera', onPress: () => onPick('camera') },
    { text: 'Aus Galerie (auch mehrere)', onPress: () => onPick('library') },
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
