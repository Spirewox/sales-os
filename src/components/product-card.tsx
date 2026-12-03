import { Minus, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import type { ShelfItem } from '@/lib/catalog';
import { tradePrice } from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space } from '@/theme/tokens';

/**
 * One product, as a grid cell.
 *
 * The shelf used to be a list of rows behind a directory of categories. A
 * row is the right shape for a menu — the kitchen still uses one — but it is
 * the wrong shape for browsing, because it gives a 62pt thumbnail to a
 * business whose whole range is photographed. Two columns of cards show
 * roughly five products per screen against a row's four, and each of them
 * at four times the picture.
 *
 * The add control sits ON the photo rather than under the price. It keeps
 * the text block to three predictable lines, so cards in a row line up
 * however long their names are, and it puts the most-tapped target in the
 * same place on every card.
 *
 * The card itself opens the detail sheet. Two targets, one inside the other:
 * the + is for the product you already know and the rest of the card is for
 * the one you are deciding on. React Native gives the inner Pressable the
 * touch, so adding never opens the sheet by accident.
 */
export function ProductCard({
  item,
  qty,
  discount,
  width,
  onAdd,
  onOpen,
}: {
  item: ShelfItem;
  qty: number;
  discount: number;
  /** Measured by the grid, so the two columns stay even at any phone width. */
  width: number;
  onAdd: (delta: number) => void;
  onOpen?: () => void;
}) {
  const trade = tradePrice(item.price, discount);
  const discounted = trade < item.price;
  const blocked = item.unavailableHere || item.stock === 'out';

  // At most one, and in this order: being unable to buy it beats being
  // nearly out of it, which beats being popular.
  const flag = item.unavailableHere
    ? { text: 'Not at this store', tone: styles.flagMuted }
    : item.stock === 'out'
      ? { text: 'Out of stock', tone: styles.flagMuted }
      : item.stock === 'low'
        ? { text: 'Low stock', tone: styles.flagWarn }
        : item.topSeller
          ? { text: 'Top seller', tone: styles.flagBrand }
          : null;

  return (
    <Pressable
      onPress={onOpen}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`${item.name}, ${naira(trade)} per ${item.unit}`}
      style={({ pressed }) => [styles.card, { width }, pressed && onOpen && { opacity: 0.92 }]}>
      <View>
        {/* Explicit pixels, not '100%' + aspectRatio: the component's own
            default height would otherwise win the cascade and collapse the
            photo to 64pt in the corner of a 180pt card. */}
        <ProductImage
          image={item.image}
          category={item.category}
          size={width}
          frameStyle={{ width, height: width, borderRadius: 0 }}
        />
        {blocked && <View style={styles.dim} />}

        {!!flag && (
          <View style={[styles.flag, flag.tone]}>
            <Text style={styles.flagText}>{flag.text}</Text>
          </View>
        )}

        {!blocked &&
          (qty > 0 ? (
            <View style={styles.stepper}>
              <Pressable onPress={() => onAdd(-0.5)} hitSlop={12} accessibilityLabel="Less">
                <Minus size={14} color="#fff" strokeWidth={3} />
              </Pressable>
              {/* Fractional on purpose: meat sells by the kilo and 1.5kg is
                  a normal thing to want. */}
              <Text style={styles.qty}>{qty % 1 === 0 ? qty : qty.toFixed(1)}</Text>
              <Pressable onPress={() => onAdd(0.5)} hitSlop={12} accessibilityLabel="More">
                <Plus size={14} color="#fff" strokeWidth={3} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => onAdd(1)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${item.name}`}
              hitSlop={8}
              style={({ pressed }) => [styles.add, pressed && { opacity: 0.85 }]}>
              <Plus size={19} color="#fff" strokeWidth={3} />
            </Pressable>
          ))}
      </View>

      <View style={styles.body}>
        {/* The slack for a second line of name sits BELOW the price, not
            between the name and the unit. Reserving it inside the group put
            18px between "Hake" and "per kg" and 1px between "per kg" and the
            price — which reads as the name belonging to something else.
            Now the three lines are one tight group and the card still ends
            level with its neighbour. */}
        <Text style={styles.name} numberOfLines={2}>
          {item.name}
        </Text>
        <Text style={styles.unit} numberOfLines={1}>
          per {item.unit}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{naira(trade)}</Text>
          {discounted && <Text style={styles.was}>{naira(item.price)}</Text>}
        </View>
        {/* The catalogue flags prices fudfarmer.com never published. Showing
            one as if it were real is how a customer turns up expecting it. */}
        {item.pricePlaceholder && <Text style={styles.tbc}>price to confirm</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    overflow: 'hidden',
    ...shadow.card,
  },

  dim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255,255,255,0.58)',
  },

  flag: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  flagWarn: { backgroundColor: color.amberWash },
  flagBrand: { backgroundColor: color.brandWash },
  flagMuted: { backgroundColor: color.surface2 },
  flagText: { fontFamily: font.bold, fontSize: 11, color: color.ink, letterSpacing: 0.2 },

  add: {
    position: 'absolute',
    right: space.sm,
    bottom: space.sm,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.lift,
  },
  stepper: {
    position: 'absolute',
    right: space.sm,
    bottom: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 19,
    backgroundColor: color.brand,
    ...shadow.lift,
  },
  qty: {
    fontFamily: font.extrabold,
    fontSize: 13,
    color: '#fff',
    minWidth: 18,
    textAlign: 'center',
    ...numeric,
  },

  // Two lines of name, a unit and a price, with the slack at the end.
  body: { padding: space.md, minHeight: 92 },
  name: {
    fontFamily: font.bold,
    fontSize: 15,
    color: color.ink,
    letterSpacing: -0.2,
    lineHeight: 18,
  },
  unit: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  price: {
    fontFamily: font.extrabold,
    fontSize: 15,
    color: color.ink,
    letterSpacing: -0.4,
    ...numeric,
  },
  was: {
    fontFamily: font.semibold,
    fontSize: 11,
    color: color.inkFaint,
    textDecorationLine: 'line-through',
    ...numeric,
  },
  tbc: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: 2 },
});
