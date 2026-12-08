import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, font, radius, space } from '@/theme';
import { haptic, Icon } from './ui';

type ToastOpts = { message: string; actionLabel?: string; onAction?: () => void; duration?: number };
const Ctx = createContext<(o: ToastOpts) => void>(() => {});

/** Bestätigungsmeldung mit optionalem „Rückgängig“ – ersetzt Rückfragen bei der Schnellerfassung. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOpts & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const show = useCallback((o: ToastOpts) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ ...o, key: Date.now() });
    timer.current = setTimeout(() => setToast(null), o.duration ?? (o.actionLabel ? 6000 : 3000));
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <Ctx.Provider value={show}>
      {children}
      {toast ? (
        <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 96 }]}>
          <View style={styles.toast} accessibilityLiveRegion="polite">
            <Icon name="check-circle" color="#9FD67F" size={26} />
            <Text style={styles.msg}>{toast.message}</Text>
            {toast.actionLabel ? (
              <Pressable
                accessibilityRole="button"
                style={styles.action}
                onPress={() => {
                  haptic('warning');
                  toast.onAction?.();
                  setToast(null);
                }}>
                <Text style={styles.actionText}>{toast.actionLabel}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.text, borderRadius: radius.lg, paddingLeft: space.lg, paddingRight: space.sm, minHeight: 64, width: '100%', maxWidth: 560, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, elevation: 8 },
  msg: { color: '#fff', fontSize: font.body, fontWeight: '600', flex: 1, paddingVertical: space.md },
  action: { minHeight: 52, paddingHorizontal: space.lg, justifyContent: 'center', borderRadius: radius.md, backgroundColor: '#3A342C' },
  actionText: { color: '#FFD27A', fontSize: font.label, fontWeight: '800' },
});
