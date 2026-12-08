import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, font, radius, space, touch } from '@/theme';
import { haptic, Icon, Input } from './ui';

/**
 * Notizfeld mit großer Diktier-Taste.
 * Nutzt expo-speech-recognition (in Development-/Release-Builds, wenn möglich
 * auf dem Gerät/offline). In Umgebungen ohne das native Modul (z. B. Expo Go)
 * bleibt die Mikrofon-Taste der Bildschirmtastatur als Alternative.
 */

type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

function loadSpeech(): SpeechModule | null {
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoSpeechRecognition')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition').ExpoSpeechRecognitionModule as SpeechModule;
    return mod.isRecognitionAvailable() ? mod : null;
  } catch {
    return null;
  }
}

let cached: SpeechModule | null | undefined;
const getSpeech = () => (cached === undefined ? (cached = loadSpeech()) : cached);

export function DictationInput({ value, onChangeText, placeholder }: { value: string; onChangeText: (t: string) => void; placeholder?: string }) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const baseRef = useRef(value);
  const subs = useRef<{ remove: () => void }[]>([]);
  const speech = getSpeech();

  const cleanup = () => {
    subs.current.forEach((s) => s.remove());
    subs.current = [];
  };
  useEffect(() => () => {
    cleanup();
    if (listening) speech?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = async () => {
    if (!speech) return;
    setError(null);
    const perm = await speech.requestPermissionsAsync();
    if (!perm.granted) {
      setError('Mikrofon-Berechtigung fehlt.');
      return;
    }
    baseRef.current = value;
    cleanup();
    subs.current.push(
      speech.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (e.isFinal) {
          const sep = baseRef.current && !/\s$/.test(baseRef.current) ? ' ' : '';
          baseRef.current = baseRef.current + sep + text;
          onChangeText(baseRef.current);
          setPartial('');
        } else setPartial(text);
      }),
      speech.addListener('end', () => {
        setListening(false);
        setPartial('');
        cleanup();
      }),
      speech.addListener('error', (e) => {
        if (e.error !== 'no-speech' && e.error !== 'aborted') setError('Spracherkennung nicht verfügbar – bitte Tastatur-Mikrofon nutzen.');
      }),
    );
    haptic('success');
    setListening(true);
    speech.start({ lang: 'de-DE', interimResults: true, continuous: true, requiresOnDeviceRecognition: false, addsPunctuation: true });
  };

  const stop = () => {
    haptic();
    speech?.stop();
  };

  return (
    <View style={{ gap: space.sm }}>
      <Input value={listening && partial ? `${value} ${partial}` : value} onChangeText={onChangeText} placeholder={placeholder} multiline />
      {speech ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Diktat beenden' : 'Notiz diktieren'}
          onPress={listening ? stop : start}
          style={({ pressed }) => [styles.mic, listening && styles.micActive, pressed && { opacity: 0.7 }]}>
          <Icon name={listening ? 'stop-circle' : 'microphone'} size={30} color={listening ? '#fff' : colors.primary} />
          <Text style={[styles.micText, listening && { color: '#fff' }]}>{listening ? 'Zuhören … tippen zum Beenden' : 'Diktieren'}</Text>
        </Pressable>
      ) : (
        <Text style={styles.hint}>Tipp: Zum Diktieren die Mikrofon-Taste der Tastatur verwenden.</Text>
      )}
      {error ? <Text style={[styles.hint, { color: colors.accent }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mic: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: touch.min, borderRadius: radius.md, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  micActive: { backgroundColor: colors.accent, borderColor: '#8C1D17' },
  micText: { fontSize: font.label, fontWeight: '700', color: colors.primary },
  hint: { fontSize: font.small, color: colors.textMuted },
});
