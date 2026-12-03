import { Minus, Plus, ShoppingBag } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { Sheet } from '@/components/sheet';
import { addQty } from '@/lib/cart';
import { CATEGORIES, type ShelfItem, STORE_OF } from '@/lib/catalog';
import { tradePrice } from '@/lib/wallet';
import { color, font, naira, numeric, radius, space, type } from '@/theme/tokens';

/**
 * One product, in full.
 *
 * The grid card has room for a name, a unit and a price, which is enough to
 * recognise something you already know. It is not enough to decide on
 * something you do not: the catalogue carries a blurb for most products
 * ("No bones, no cartilage, no ponmo") and until now nothing in the app
 * showed it.
 *
 * Everything here is from the catalogue rather than written for the sheet.
 * A detail view is where invented copy creeps in — a serving suggestion, a
 * provenance claim — and anything this screen says about a product has to
 * be something the business actually said.
 */
export function ProductSheet({
  item,
  discount,
  qty,
  onClose,
}: {
  item: ShelfItem | null;
  discount: number;
  qty: number;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  // Starts at one, or at what is already in the basket, so the button is
  // never offering to add a quantity the person did not choose.
  const [want, setWant] = useState(0);

  if (!item) return null;

  const trade = tradePrice(item.price, discount);
  const discounted = trade < item.price;
  const blocked = item.unavailableHere || item.stock === 'out';
  const cat = CATEGORIES.find((c) => c.key === item.category);
  const chosen = want || 1;

  const add = () => {
    addQty(item.id, chosen);
    setWant(0);
    onClose();
  };

  return (
    <Sheet open={!!item} onClose={onClose} tall>
      <ProductImage
        image={item.image}
        category={item.category}
        size={width}
        frameStyle={{ width: width - space.lg * 2, height: 220, borderRadius: radius.card }}
      />

      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{item.name}</Text>
          {/* The shelf it lives on. Useful here in a way it is not on a card:
              this is where someone asks "what sort of thing is this". */}
          <Text style={styles.shelf}>{cat?.label ?? item.category}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.price}>{naira(trade)}</Text>
          <Text style={styles.per}>per {item.unit}</Text>
        </View>
      </View>

      {/* The blurb sits directly under the thing it describes. It used to be
          below the saving line, which put merchandising between a product
          and its own description.

          The boxed "SOLD BY / the kg" and "AVAILABILITY / In stock" pair is
          gone. Labels are a last resort: "per kg" is already in the price
          block two lines up, so the label restated it, and "In stock" needs
          no heading to be understood. One quiet line carries what is left. */}
      {!!item.blurb && <Text style={styles.blurb}>{item.blurb}</Text>}

      <View style={styles.statusRow}>
        <Text
          style={[
            styles.status,
            {
              color: blocked
                ? color.clay
                : item.stock === 'low'
                  ? color.warn
                  : color.brand,
            },
          ]}>
          {item.unavailableHere
            ? 'Not at this store'
            : item.stock === 'out'
              ? 'Out of stock'
              : item.stock === 'low'
                ? 'Low stock'
                : 'In stock'}
        </Text>
        {discounted && (
          <Text style={styles.saving}>
            · was {naira(item.price)}, saving {naira(item.price - trade)}
          </Text>
        )}
      </View>

      {item.pricePlaceholder && (
        <Text style={styles.tbc}>
          This price is not confirmed. Check it with the shop before you come.
        </Text>
      )}

      {/* Location is the only thing that hides a product, so when it bites,
          say which shops can actually supply it rather than leaving someone
          to switch stores one at a time to find out. */}
      {item.unavailableHere && !!item.stores?.length && (
        <Text style={styles.where}>
          Available at {item.stores.map((id) => STORE_OF[id]?.name).filter(Boolean).join(' and ')}.
        </Text>
      )}

      {blocked ? (
        <View style={[styles.add, styles.addOff]}>
          <Text style={[styles.addText, { color: color.inkDim }]}>
            {item.unavailableHere ? 'Not sold here' : 'Out of stock'}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.qtyRow}>
            <Text style={styles.qtyLabel}>How {item.unit === 'kg' ? 'much' : 'many'}?</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => setWant((n) => Math.max(0.5, (n || 1) - 0.5))}
                hitSlop={12}
                accessibilityLabel="Less">
                <Minus size={16} color={color.ink} strokeWidth={3} />
              </Pressable>
              <Text style={styles.qty}>
                {chosen % 1 === 0 ? chosen : chosen.toFixed(1)}
                {item.unit === 'kg' ? 'kg' : ''}
              </Text>
              <Pressable
                onPress={() => setWant((n) => (n || 1) + 0.5)}
                hitSlop={12}
                accessibilityLabel="More">
                <Plus size={16} color={color.ink} strokeWidth={3} />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={add}
            accessibilityRole="button"
            style={({ pressed }) => [styles.add, pressed && { opacity: 0.9 }]}>
            <ShoppingBag size={17} color="#fff" strokeWidth={2.5} />
            <Text style={styles.addText}>
              Add {naira(trade * chosen)} to basket
            </Text>
          </Pressable>

          {qty > 0 && (
            <Text style={styles.already}>
              You already have {qty % 1 === 0 ? qty : qty.toFixed(1)}
              {item.unit === 'kg' ? 'kg' : ''} in the basket. This adds to it.
            </Text>
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, marginTop: space.lg },
  name: { ...type.h1, color: color.ink },
  shelf: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },
  price: {
    fontFamily: font.extrabold,
    fontSize: 24,
    color: color.ink,
    letterSpacing: -0.6,
    ...numeric,
  },
  per: { fontFamily: font.medium, fontSize: 11, color: color.inkDim },
  tbc: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: space.sm },
  blurb: {
    fontFamily: font.medium,
    fontSize: 15,
    color: color.inkDim,
    lineHeight: 20,
    marginTop: space.md,
  },
  // One line, one weight, colour doing the work — rather than two headed
  // columns in a box for four words.
  statusRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: space.md },
  status: { fontFamily: font.bold, fontSize: 13 },
  saving: { fontFamily: font.medium, fontSize: 13, color: color.inkDim },

  where: {
    fontFamily: font.semibold,
    fontSize: 11,
    color: color.clay,
    marginTop: space.md,
    lineHeight: 17,
  },

  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xl,
  },
  qtyLabel: { ...type.h2, color: color.ink },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    height: 48,
  },
  qty: {
    fontFamily: font.extrabold,
    fontSize: 15,
    color: color.ink,
    minWidth: 46,
    textAlign: 'center',
    ...numeric,
  },

  add: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  addOff: { backgroundColor: color.surface2 },
  addText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },
  already: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    marginTop: space.md,
  },
});
