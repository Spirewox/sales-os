import { Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { addQty } from '@/lib/cart';
import { PRODUCTS } from '@/lib/catalog';
import type { CustomerOrder } from '@/lib/types';
import { color, font, naira, shadow, space } from '@/theme/tokens';

/**
 * Buy again.
 *
 * Careem's home leads with a reorder strip, and it is the right instinct: the
 * strongest thing a shop can show someone who has bought before is the thing
 * they bought before. It is also the only rail here built from the customer's
 * own history rather than merchandising.
 *
 * Matched on SKU, not name. The CRM records the full product name
 * ("Hake (Frozen Cut)") while the shelf uses the shop name ("Hake"), so a
 * name match silently returns nothing and the rail just never appears. The
 * SKU is the same on both sides and is the actual identity of the thing.
 *
 * A line whose SKU no longer maps to a sellable product is dropped rather
 * than rendered as a dead tile: a "buy again" button that cannot buy anything
 * is worse than one fewer tile.
 */
export function BuyAgain({
  orders,
  discount,
  onSeeAll,
}: {
  orders: CustomerOrder[];
  discount: number;
  onSeeAll: () => void;
}) {
  const items = useMemo(() => {
    const counts = new Map<string, number>();
    for (const order of orders) {
      if (order.state === 'Cancelled') continue;
      for (const line of order.lines) {
        if (!line.sku) continue;
        counts.set(line.sku, (counts.get(line.sku) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([sku, times]) => {
        const product = PRODUCTS.find((p) => p.sku === sku);
        return product ? { product, times } : null;
      })
      .filter((x): x is { product: (typeof PRODUCTS)[number]; times: number } => x !== null)
      .slice(0, 6);
  }, [orders]);

  if (!items.length) return null;

  return (
    <View style={{ marginTop: space.xl }}>
      <View style={styles.head}>
        <Text style={styles.title}>Buy again</Text>
        <Pressable onPress={onSeeAll} hitSlop={16}>
          <Text style={styles.all}>All products</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}>
        {items.map(({ product, times }) => {
          const price = discount > 0 ? Math.round((product.price * (1 - discount / 100)) / 50) * 50 : product.price;
          return (
            <View key={product.id} style={styles.card}>
              <ProductImage image={product.image} category={product.category} size={116} />
              <Pressable
                onPress={() => addQty(product.id, 1)}
                accessibilityRole="button"
                accessibilityLabel={`Add ${product.name}`}
                style={({ pressed }) => [styles.add, pressed && { opacity: 0.85 }]}>
                <Plus size={16} color="#fff" strokeWidth={3} />
              </Pressable>
              <Text style={styles.name} numberOfLines={1}>
                {product.name}
              </Text>
              <Text style={styles.meta}>
                {times === 1 ? 'Bought once' : `Bought ${times} times`}
              </Text>
              <Text style={styles.price}>{naira(price)}</Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
  title: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, letterSpacing: -0.35 },
  all: { fontFamily: font.bold, fontSize: 13, color: color.brand },
  rail: { gap: space.md, paddingRight: space.lg },
  card: { width: 116 },
  add: {
    position: 'absolute',
    top: 80,
    right: 6,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  name: {
    fontFamily: font.bold,
    fontSize: 13,
    color: color.ink,
    marginTop: space.sm,
    letterSpacing: -0.15,
  },
  meta: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },
  price: { fontFamily: font.extrabold, fontSize: 13, color: color.ink, marginTop: 3 },
});

