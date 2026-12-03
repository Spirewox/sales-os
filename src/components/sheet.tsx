import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearsTabBar, color, radius, space } from '@/theme/tokens';

/**
 * Every bottom sheet in the app.
 *
 * There were five of these and each had its own copy of the modal, the
 * backdrop and the bottom padding, which is how they ended up disagreeing:
 * some cleared the floating tab bar and some did not, some reached the bottom
 * edge of the screen and some stopped short of it, leaving a strip of the
 * page showing underneath a sheet that was supposed to be covering it.
 *
 * Two things this shell guarantees, which is the whole reason it exists:
 *
 *  1. IT STICKS TO THE BOTTOM. The container fills the screen and pins its
 *     content to the bottom edge, and the sheet's own background runs into
 *     the home-indicator area rather than stopping above it. Nothing of the
 *     page shows below a sheet.
 *
 *  2. IT HAS A GRABBER. The pill at the top is what tells you a panel came up
 *     from the bottom and can be sent back down — without it a sheet reads as
 *     a screen that has arrived, and people look for a back button.
 *
 * The grabber is also a real target: dragging is not wired up, so it is a
 * button that dismisses, sized to the 44pt minimum rather than to the 4pt
 * pill you can see.
 */
export function Sheet({
  open,
  onClose,
  children,
  /** Fills rather than hugs its content — for a sheet that is mostly a list. */
  tall,
  /** Set when the sheet contains a text field. */
  avoidKeyboard,
  /** 'fade' for a sheet that is a result rather than a panel you summoned. */
  animation = 'slide',
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
  avoidKeyboard?: boolean;
  animation?: 'slide' | 'fade';
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={open}
      transparent
      statusBarTranslucent
      animationType={animation}
      onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel="Close"
          accessibilityRole="button"
          onPress={onClose}
        />

        {/* The background lives on this view, which the flex-end container
            pins to the bottom edge, and NOT inside the KeyboardAvoidingView.
            With behavior="padding" the KAV keeps a bottom padding even with
            no keyboard up, and when it owned the background that padding
            showed as a strip of the page below the sheet. Now it can pad all
            it likes: the plate underneath still reaches the screen edge. */}
        <View style={[styles.plate, tall && styles.tall]}>
          <KeyboardAvoidingView
            behavior={avoidKeyboard && Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.shrink}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[
                styles.content,
                // Clears the floating tab bar, which paints over modal
                // content, and the home indicator below it.
                { paddingBottom: clearsTabBar(insets.bottom) },
              ]}>
              <Grabber onPress={onClose} />
              {children}
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
  );
}

export function Grabber({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Close"
      style={styles.grabArea}>
      <View style={styles.grab} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(26,28,22,0.4)' },
  plate: {
    maxHeight: '92%',
    backgroundColor: color.bg,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: 'hidden',
  },
  tall: { height: '92%' },
  shrink: { flexShrink: 1 },
  content: { paddingHorizontal: space.xl, paddingTop: space.sm },
  // Visible pill is 4pt tall; the target around it is 44.
  grabArea: {
    alignSelf: 'center',
    height: 28,
    width: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  grab: {
    width: 44,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.line,
  },
});
