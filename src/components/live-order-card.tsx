import { ChevronRight, Store, Truck } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { etaLine, progressOf } from '@/lib/delivery';
import { fulfilmentOf, type Track } from '@/lib/orders';
import type { CustomerOrder } from '@/lib/types';
import { color, font, naira, numeric, radius, shadow, size, space } from '@/theme/tokens';

/**
 * An order you are waiting on.
 *
 * The card that justifies opening the app when you are not buying anything.
 * Home had a version of this — an "In transit" row — that read one hardcoded
 * CRM status, had no tap handler under its "Track" label, and never saw an
 * order placed in the app at all. So the single most common reason to open a
 * shopping app was answered by a dead control.
 *
 * Three things, in the order they are wanted: what stage, when, what it was.
 * The progress bar is the only horizontal one in the app and it carries no
 * labels — it is a glance, and the named steps live in the sheet this card
 * opens.
 */
export function LiveOrderCard({
  order,
  track,
  now,
  onPress,
}: {
  order: CustomerOrder;
  track: Track;
  now: number;
  onPress: () => void;
}) {
  const f = fulfilmentOf(order);
  const pct = Math.round(progressOf(order.date, f.mode, now) * 100);
  const items = order.lines.length;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${track.step.label}. ${etaLine(order.date, f.mode, now)}. ${items} ${
        items === 1 ? 'item' : 'items'
      }, ${naira(order.amount)}. Open for details.`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}>
      <View style={styles.top}>
        <View style={styles.bubble}>
          {f.mode === 'delivery' ? (
            <Truck size={16} color={color.brand} strokeWidth={2.4} />
          ) : (
            <Store size={16} color={color.brand} strokeWidth={2.4} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.stage}>{track.step.label}</Text>
          <Text style={styles.eta}>{etaLine(order.date, f.mode, now)}</Text>
        </View>
        <ChevronRight size={16} color={color.inkFaint} strokeWidth={2.6} />
      </View>

      <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no">
        {/* A floor of 4% so a just-placed order shows a sliver rather than an
            empty trough, which reads as nothing having happened. */}
        <View style={[styles.fill, { width: `${Math.max(4, pct)}%` }]} />
      </View>

      <Text style={styles.what} numberOfLines={1}>
        {items} {items === 1 ? 'item' : 'items'} · {naira(order.amount)} ·{' '}
        <Text style={styles.ref}>{order.reference}</Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    ...shadow.card,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  bubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: { fontFamily: font.extrabold, fontSize: size.body, color: color.ink, letterSpacing: -0.3 },
  eta: { fontFamily: font.bold, fontSize: size.meta, color: color.brand, marginTop: 1, ...numeric },

  track: {
    height: 5,
    borderRadius: 3,
    backgroundColor: color.sand,
    overflow: 'hidden',
    marginTop: space.md,
  },
  fill: { height: '100%', borderRadius: 3, backgroundColor: color.brand },

  what: { fontFamily: font.medium, fontSize: size.meta, color: color.inkDim, marginTop: space.sm },
  ref: { fontFamily: font.monoBold, color: color.inkFaint },
});
