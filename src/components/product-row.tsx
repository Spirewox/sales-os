import { Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import type { ShelfItem } from '@/lib/catalog';
import { tradePrice } from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space } from '@/theme/tokens';

/**
 * One sellable line: picture, name, availability, price, and the control
 * that puts it in the basket.
 *
 * Lifted out of the shopfront when the kitchen needed the same row. Every
 * screen that sells something has to say the same four things in the same
 * order — what it is, whether you can have it, what it costs you, and how to
 * take it — and two copies of that drift the moment one of them gains a
 * stock state the other does not.
 *
 * `subtitle` exists because a shelf and a kitchen describe availability
 * differently: a shelf says "per kg", a kitchen says who cooks it. The
 * fallback is the shelf's wording, so nothing has to pass it.
 */
export function ProductRow({
  item,
  qty,
  discount,
  subtitle,
  step = 0.5,
  onAdd,
}: {
  item: ShelfItem;
  qty: number;
  discount: number;
  subtitle?: string;
  /** How much one tap of the stepper is worth. Meat sells by the half kilo;
   *  a cooked plate does not come in halves, so the kitchen passes 1. */
  step?: number;
  onAdd: (delta: number) => void;
}) {
  const trade = tradePrice(item.price, discount);
  const discounted = trade < item.price;
  const blocked = item.unavailableHere || item.stock === 'out';

  return (
    <View style={[styles.row, blocked && styles.rowBlocked]}>
      <ProductImage image={item.image} category={item.category} size={62} />

      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.unit} numberOfLines={1}>
          {item.unavailableHere
            ? 'Not at this store'
            : item.stock === 'out'
              ? 'Out of stock'
              : item.stock === 'low'
                ? `Low stock · per ${item.unit}`
                : (subtitle ?? `per ${item.unit}`)}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{naira(trade)}</Text>
          {discounted && <Text style={styles.was}>{naira(item.price)}</Text>}
          {/* The catalogue flags prices fudfarmer.com never published. Showing
              one as if it were real is how a customer turns up expecting it. */}
          {item.pricePlaceholder && <Text style={styles.tbc}>to confirm</Text>}
        </View>
      </View>

      {blocked ? null : qty > 0 ? (
        <View style={styles.stepper}>
          {/* hitSlop to 44pt: the glyph is 15pt and the stepper is the
              most-tapped control on this screen. */}
          <Pressable onPress={() => onAdd(-step)} hitSlop={15} accessibilityLabel="Less">
            <Minus size={15} color={color.brand} strokeWidth={3} />
          </Pressable>
          {/* Fractional on purpose: meat sells by the kilo and 1.5kg is a
              normal thing to want. */}
          <Text style={styles.qty}>{qty % 1 === 0 ? qty : qty.toFixed(1)}</Text>
          <Pressable onPress={() => onAdd(step)} hitSlop={15} accessibilityLabel="More">
            <Plus size={15} color={color.brand} strokeWidth={3} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={() => onAdd(1)}
          accessibilityRole="button"
          accessibilityLabel={`Add ${item.name}`}
          style={({ pressed }) => [styles.add, pressed && { opacity: 0.8 }]}>
          <Text style={styles.addText}>ADD</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.sm,
    ...shadow.card,
  },
  rowBlocked: { opacity: 0.55 },
  name: { fontFamily: font.bold, fontSize: 15, color: color.ink, letterSpacing: -0.2 },
  unit: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  price: {
    fontFamily: font.extrabold,
    fontSize: 15,
    color: color.ink,
    letterSpacing: -0.3,
    ...numeric,
  },
  was: {
    fontFamily: font.semibold,
    fontSize: 11,
    color: color.inkFaint,
    textDecorationLine: 'line-through',
    ...numeric,
  },
  tbc: { fontFamily: font.bold, fontSize: 10, color: color.warn },

  add: {
    backgroundColor: color.brandWash,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontFamily: font.extrabold, fontSize: 11, color: color.brand, letterSpacing: 0.4 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: color.brandWash,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    height: 44,
  },
  qty: {
    fontFamily: font.extrabold,
    fontSize: 13,
    color: color.brand,
    minWidth: 24,
    textAlign: 'center',
    ...numeric,
  },
});
