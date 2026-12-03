/**
 * Toasts.
 *
 * The web app used sonner. Rather than pull a dependency for two messages,
 * this is the same external-store shape as every other piece of state here:
 * a module-level store, a `toast()` anyone can call without a hook or a
 * context, and one `<Toaster/>` mounted at the root.
 *
 * Deliberately minimal. Toasts are for things the user did not ask to see —
 * "that code is not right", "we already had you". Field validation belongs
 * under the field, where the problem is.
 */

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, font, radius, shadow } from '@/theme/tokens';

export type ToastKind = 'success' | 'error';

interface ToastState {
  id: number;
  kind: ToastKind;
  message: string;
  /**
   * Dismissing flips this rather than clearing the toast, so the message is
   * still there to render while it fades. Keeping that in the store instead
   * of a ref matters: reading a ref during render is a real violation, not a
   * lint nitpick, and the React Compiler is enabled on this project.
   */
  visible: boolean;
}

let current: ToastState | null = null;
let seq = 0;
const listeners = new Set<() => void>();
let hideTimer: ReturnType<typeof setTimeout> | null = null;

function emit(): void {
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const snapshot = (): ToastState | null => current;

export function toast(message: string, kind: ToastKind = 'success'): void {
  if (hideTimer) clearTimeout(hideTimer);
  current = { id: ++seq, kind, message, visible: true };
  emit();
  // Errors sit longer: they usually ask the person to do something.
  hideTimer = setTimeout(
    () => {
      if (current) current = { ...current, visible: false };
      emit();
    },
    kind === 'error' ? 4200 : 2800
  );
}

export function Toaster() {
  const t = useSyncExternalStore(subscribe, snapshot, snapshot);
  const insets = useSafeAreaInsets();
  // useState's initializer rather than the usual useRef(...).current: with
  // the React Compiler on, reading .current during render is a violation,
  // and a state initializer is the stable-identity escape hatch that isn't.
  const [anim] = useState(() => new Animated.Value(0));
  const shown = t?.visible ?? false;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: shown ? 1 : 0,
      duration: shown ? 220 : 160,
      easing: shown ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [shown, anim]);

  if (!t) return null;
  const error = t.kind === 'error';

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrap,
        {
          top: insets.top + 8,
          opacity: anim,
          transform: [
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) },
          ],
        },
      ]}>
      <View style={[styles.toast, error && styles.error]}>
        <Text style={styles.text}>{t.message}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14, zIndex: 50, alignItems: 'center' },
  toast: {
    backgroundColor: color.ink,
    borderRadius: radius.pill,
    paddingVertical: 11,
    paddingHorizontal: 18,
    maxWidth: '100%',
    ...shadow.lift,
  },
  error: { backgroundColor: color.danger },
  text: { fontFamily: font.bold, fontSize: 13, color: '#fff', textAlign: 'center' },
});
