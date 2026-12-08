import { Tabs } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import type { IconName } from '@/domain/constants';
import { colors, font } from '@/theme';

const tabIcon = (name: IconName) =>
  function TabIcon({ color }: { color: unknown }) {
    return <Icon name={name} size={30} color={String(color)} />;
  };

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { height: 72 + insets.bottom, paddingTop: 8, paddingBottom: insets.bottom + 8, backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1 },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '700' },
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { fontSize: font.title, fontWeight: '800', color: colors.text },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Karte', headerShown: false, tabBarIcon: tabIcon('map-marker-radius') }} />
      <Tabs.Screen name="trees" options={{ title: 'Bäume', tabBarIcon: tabIcon('tree') }} />
      <Tabs.Screen name="meadows" options={{ title: 'Flächen', tabBarIcon: tabIcon('vector-polygon') }} />
      <Tabs.Screen name="settings" options={{ title: 'Mehr', tabBarIcon: tabIcon('cog-outline') }} />
    </Tabs>
  );
}
