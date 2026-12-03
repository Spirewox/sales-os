import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { Wordmark } from '@/components/wordmark';
import { color } from '@/theme/tokens';

/**
 * The first second of the app.
 *
 * There are two splash screens and only one of them is ours. The OS paints
 * the native one — a green field and the icon, configured in app.json —
 * from the moment the app is tapped until React has something to show. It
 * cannot animate, and it is the only thing on screen while the JS bundle and
 * the fonts load.
 *
 * This is the second one: an ordinary React view, in the SAME green, that
 * takes over the instant the native one lifts. Because the two grounds match
 * exactly, the handoff is invisible — the icon vanishes behind a green field
 * that was already green, and the lockup fades up in its place.
 *
 * ──────────────────────────────────────────────────────────────────────
 * IT ALWAYS LEAVES. The sequence is time-based and self-contained: it waits
 * on nothing, checks nothing, and cannot be left open by a slow network or a
 * store that failed to read. A splash that stays up is indistinguishable
 * from a crash, and it is the first thing anybody sees.
 * ──────────────────────────────────────────────────────────────────────
 *
 * THE WHOLE LOCKUP, AND BARELY ANY MOVEMENT.
 *
 * This briefly did something far more elaborate: the GO detached from the
 * wordmark and zoomed out through the screen. It was wrong twice over. It
 * took the mark apart, so the thing on screen at the biggest moment was
 * half a logo — and a splash is not where an app should be asking for
 * attention. It is a doorway. Somebody opening this five times a day wants
 * it out of the way, and the only thing it owes them is one clean look at
 * the brand.
 *
 * So the mark appears whole, sits still, and the screen goes. The single
 * concession to movement is six points of rise on the way in, which reads
 * as arriving rather than as blinking into existence. Nothing scales,
 * nothing detaches, and the exit is one opacity over the whole screen.
 */

/** The lockup's height on the splash. */
const MARK_H = 34;

/** In, held, out. The whole thing is a shade over a second. */
const IN_MS = 320;
const HOLD_MS = 440;
const OUT_MS = 300;

export function Splash({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const mark = useSharedValue(0);
  const veil = useSharedValue(1);

  useEffect(() => {
    // Shared-value writes and a callback, never setState: a sequence driven
    // by setState in an effect is a cascade of renders, and the compiler
    // rejects it.
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) runOnJS(onDone)();
    };

    if (reduce) {
      // The mark still appears — a green flash with nothing in it reads as a
      // rendering fault — but nothing travels, and it is over in half the
      // time.
      mark.set(withTiming(1, { duration: 120 }));
      veil.set(withDelay(300, withTiming(0, { duration: 160 }, finish)));
      return;
    }

    mark.set(withTiming(1, { duration: IN_MS, easing: Easing.out(Easing.cubic) }));
    veil.set(
      withDelay(
        IN_MS + HOLD_MS,
        withTiming(0, { duration: OUT_MS, easing: Easing.in(Easing.quad) }, finish)
      )
    );
  }, [mark, veil, reduce, onDone]);

  const markStyle = useAnimatedStyle(() => ({
    opacity: mark.get(),
    // Six points, not twenty: the mark should look like it arrived, not like
    // it was thrown.
    transform: [{ translateY: (1 - mark.get()) * 6 }],
  }));

  const veilStyle = useAnimatedStyle(() => ({ opacity: veil.get() }));

  return (
    <Animated.View style={[styles.fill, veilStyle]} pointerEvents="none">
      {/* White content, because this screen is a block of brand green.
          Unmounting hands the bar back to whatever is underneath. */}
      <StatusBar style="light" />
      <View style={styles.centre}>
        <Animated.View style={markStyle}>
          <Wordmark height={MARK_H} tone="reversed" />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    // Written out rather than spread from StyleSheet.absoluteFillObject,
    // which this React Native's types no longer declare.
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.brand,
    // Above everything, including the toaster and the floating tab bar.
    zIndex: 100,
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
