import { Check, Clock, MapPin, Truck } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Sheet } from '@/components/sheet';
import { etaWindow } from '@/lib/delivery';
import type { Mode } from '@/lib/fulfilment';
import { color, font, naira, numeric, radius, shadow, size, space, type } from '@/theme/tokens';

/**
 * The peak.
 *
 * Paying is the one moment in this app people will actually remember, and it
 * used to be a toast. A toast is an acknowledgement, not a peak.
 *
 * Two deliberate choices about what it says:
 *
 *  - It leads with the saving, not the spend. "Your Gold price saved you
 *    ₦750" is about who they are rather than what they just did, which is
 *    the thing worth reinforcing: the tier is the reason to come back.
 *    A customer with no tier discount never sees that line rather than
 *    seeing a hollow one.
 *
 *  - It closes the loop. Where to collect and what happens next, so the
 *    screen ends the task instead of dropping the customer back on a shelf
 *    with an empty basket and no idea what they just set in motion.
 *
 * It closed the WRONG loop for a while. It was handed the customer's chosen
 * store no matter how the order was going, so paying for delivery ended on
 * "Collect from Alade Market" — the screen whose entire job is telling you
 * what happens next, telling a delivery customer to go and fetch it.
 *
 * Now it is told the mode, and the two endings are genuinely different: a
 * pickup says where, a delivery says where to and roughly when.
 */
export function OrderSuccess({
  open,
  total,
  saved,
  itemCount,
  tier,
  paidWith,
  mode,
  where,
  placedAt,
  onClose,
}: {
  open: boolean;
  total: number;
  saved: number;
  itemCount: number;
  tier?: string;
  /** "Wallet", "Card", "Bank transfer" — whatever actually took the money. */
  paidWith: string;
  mode: Mode;
  /** The shop for a pickup, the address for a delivery. */
  where?: string;
  /** When the order went in, for the arrival estimate. */
  placedAt?: string;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const pop = useSharedValue(0);
  const rise = useSharedValue(0);

  useEffect(() => {
    if (!open) {
      pop.set(0);
      rise.set(0);
      return;
    }
    if (reduce) {
      pop.set(1);
      rise.set(1);
      return;
    }
    // The tick lands first and the copy follows it. Reversing that reads as
    // the text waiting for the animation rather than the animation
    // introducing the text.
    pop.set(withSpring(1, { damping: 9, stiffness: 180, mass: 0.7 }));
    rise.set(withDelay(110, withTiming(1, { duration: 280 })));
  }, [open, reduce, pop, rise]);

  const tickStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.get() }],
  }));
  const copyStyle = useAnimatedStyle(() => ({
    opacity: rise.get(),
    transform: [{ translateY: (1 - rise.get()) * 10 }],
  }));

  return (
    <Sheet open={open} onClose={onClose} animation="fade">
      <Animated.View style={[styles.tick, tickStyle]}>
        <Check size={30} color="#fff" strokeWidth={3.5} />
      </Animated.View>

      <Animated.View style={copyStyle}>
        {saved > 0 && tier ? (
          <>
            <Text style={styles.headline}>Your {tier} price saved you</Text>
            <Text style={styles.saved}>{naira(saved)}</Text>
            <Text style={styles.sub}>
              on this order. {naira(total)} paid
              {paidWith === 'Wallet' ? ' from your wallet' : ` by ${paidWith.toLowerCase()}`}.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.headline}>
              {paidWith === 'Wallet' ? 'Paid from your wallet' : `Paid by ${paidWith.toLowerCase()}`}
            </Text>
            <Text style={styles.saved}>{naira(total)}</Text>
            <Text style={styles.sub}>
              {itemCount} {itemCount === 1 ? 'item' : 'items'} on the way.
            </Text>
          </>
        )}

        {!!where && (
          <View style={styles.collect}>
            {mode === 'delivery' ? (
              <Truck size={15} color={color.brand} strokeWidth={2.4} />
            ) : (
              <MapPin size={15} color={color.brand} strokeWidth={2.4} />
            )}
            <Text style={styles.collectText}>
              {mode === 'delivery'
                ? `On its way to ${where}.`
                : `Collect from ${where}. We will tell you when it is ready.`}
            </Text>
          </View>
        )}

        {/* The estimate is its own line rather than another clause on the
            one above. It is the thing they will come back to the app for,
            and burying it in a sentence about an address makes it something
            to re-read rather than something to remember. */}
        {!!placedAt && (
          <View style={styles.eta}>
            <Clock size={14} color={color.inkDim} strokeWidth={2.4} />
            <Text style={styles.etaText}>
              {mode === 'delivery' ? 'Arriving' : 'Ready'} {etaWindow(placedAt, mode)}
            </Text>
          </View>
        )}

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}>
          <Text style={styles.ctaText}>Done</Text>
        </Pressable>
      </Animated.View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  tick: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.lg,
    ...shadow.lift,
  },
  headline: { ...type.h2, color: color.inkDim },
  saved: {
    fontFamily: font.extrabold,
    fontSize: 28,
    color: color.ink,
    letterSpacing: -0.9,
    marginTop: 2,
    ...numeric,
  },
  sub: { ...type.small, color: color.inkDim, marginTop: 6, lineHeight: 19 },
  collect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: color.brandWash,
    borderRadius: radius.chip,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    marginTop: space.lg,
  },
  collectText: { flex: 1, fontFamily: font.semibold, fontSize: 13, color: color.brand, lineHeight: 18 },
  eta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md },
  etaText: { fontFamily: font.bold, fontSize: size.caption, color: color.inkDim, ...numeric },
  cta: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: space.lg,
  },
  ctaText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },
});
