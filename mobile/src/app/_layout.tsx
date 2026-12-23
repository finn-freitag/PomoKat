import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/Toast';
import { getDb } from '@/db/db';
import { startSyncWatcher } from '@/services/sync';
import { startUploadWatcher } from '@/services/uploadQueue';
import { colors, font } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDb()
      .then(() => setReady(true))
      .catch((e) => setError(String(e?.message ?? e)))
      .finally(() => SplashScreen.hideAsync().catch(() => {}));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const stopUpload = startUploadWatcher();
    const stopSync = startSyncWatcher();
    return () => {
      stopUpload();
      stopSync();
    };
  }, [ready]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        {!ready ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 24 }}>
            {error ? <Text style={{ color: colors.accent, fontSize: font.body }}>Datenbank-Fehler: {error}</Text> : <ActivityIndicator size="large" color={colors.primary} />}
          </View>
        ) : (
          <ToastProvider>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.primaryDark,
                headerTitleStyle: { fontSize: font.title, fontWeight: '800', color: colors.text },
                headerShadowVisible: true,
                contentStyle: { backgroundColor: colors.bg },
                headerBackButtonDisplayMode: 'minimal',
              }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="offline-maps" options={{ title: 'Offline-Karten' }} />
              <Stack.Screen name="scan" options={{ title: 'QR-Plakette scannen' }} />
              <Stack.Screen name="import" options={{ title: 'Daten importieren' }} />
            </Stack>
          </ToastProvider>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
