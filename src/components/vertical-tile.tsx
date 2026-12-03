import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { verticalIcon, type VerticalIcon } from '@/lib/product-images';
import { color, font, radius, shadow } from '@/theme/tokens';

/**
 * A vertical in the launcher.
 *
 * The icons are rendered 3D objects rather than line icons, which is what
 * Careem's service tiles actually are. They were generated as one sheet so
 * all eight share a camera angle, a light source and a material finish; eight
 * separate generations would have produced eight different styles. The tile
 * itself is plain white and the object carries the colour, again following
 * the reference: a tinted plate behind a coloured object fights with it.
 *
 * The press interaction runs on Reanimated's UI thread, so it keeps 60fps
 * while JS is busy. That matters here because tapping a tile also starts a
 * navigation, which is exactly when the JS thread is least available.
 */



const PRESS_IN = { damping: 18, stiffness: 420, mass: 0.6 };
const PRESS_OUT = { damping: 11, stiffness: 320, mass: 0.6 };

export function VerticalTile({
  icon,
  label,
  soon,
  onPress,
}: {
  icon: VerticalIcon;
  label: string;
  soon?: boolean;
  onPress?: () => void;
}) {
  const reduce = useReducedMotion();
  const pressed = useSharedValue(0);

  // The card and the object move by different amounts. A tile where both
  // scale together just looks like a shrinking picture; moving the object
  // further than its card is what reads as the object being lifted off it.
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduce ? 1 : 1 - pressed.get() * 0.04 }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: reduce ? 1 : 1 - pressed.get() * 0.1 },
      { translateY: reduce ? 0 : pressed.get() * 2 },
    ],
  }));

  // The shadow softens as the tile goes down, so it reads as settling onto
  // the surface rather than just getting smaller.
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: reduce ? 1 : 1 - pressed.get() * 0.5,
  }));

  // .set()/.get() rather than .value: assigning to .value is a mutation the
  // React Compiler rejects outright, and this project has it enabled.
  // Reanimated added these accessors for exactly that, so this is the
  // sanctioned API, not a lint workaround.
  const down = () => {
    pressed.set(reduce ? 0 : withSpring(1, PRESS_IN));
  };
  const up = () => {
    pressed.set(reduce ? 0 : withSpring(0, PRESS_OUT));
  };

  const handlePress = () => {
    // iOS only: Android's generic haptic is a buzz rather than a tap, and on
    // mid-range hardware it lands late enough to feel like a fault.
    if (Platform.OS === 'ios') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.();
  };

  return (
    <Pressable
      onPressIn={down}
      onPressOut={up}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={soon ? `${label}, coming soon` : label}
      style={styles.hit}>
      <Animated.View style={[styles.card, shadowStyle, cardStyle]}>
        <Animated.View style={iconStyle}>
          <Image source={verticalIcon(icon)} alt="" style={styles.icon} contentFit="contain" />
        </Animated.View>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        {soon && (
          <View style={styles.soon}>
            <Text style={styles.soonText}>SOON</Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: '22.6%' },
  card: {
    aspectRatio: 0.9,
    backgroundColor: color.surface,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    ...shadow.card,
  },
  icon: { width: 46, height: 46 },
  label: { fontFamily: font.bold, fontSize: 11, color: color.ink, letterSpacing: -0.1 },
  soon: {
    position: 'absolute',
    top: 5,
    right: 5,
    backgroundColor: color.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  soonText: { fontFamily: font.extrabold, fontSize: 10, color: '#fff', letterSpacing: 0.5 },
});
