import { MapPin, Store, Truck, X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Sheet } from '@/components/sheet';
import type { LocalOrder } from '@/lib/orders';
import type { CustomerOrder } from '@/lib/types';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * What one purchase was made of.
 *
 * The same sheet for an order paid in the app and one staff logged in the
 * CRM, because to the customer they are the same thing — a day they bought
 * food. Where the money came from is a line of metadata, not a different
 * screen.
 *
 * Every line shows quantity, unit price and line total rather than a tidy
 * single figure. People check receipts against what they received, and "25kg
 * × ₦11,000" is the part that gets checked.
 */
export function OrderSheet({
  order,
  onClose,
}: {
  order: CustomerOrder | null;
  onClose: () => void;
}) {
  const local = order as LocalOrder | null;
  const saved = local?.saved ?? 0;

  const day = order
    ? new Date(order.date).toLocaleDateString('en-NG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  return (
    <Sheet open={!!order} onClose={onClose}>
          {!!order && (
            <>
              <View style={styles.head}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{naira(order.amount)}</Text>
                  <Text style={styles.day}>{day}</Text>
                </View>
                <Pressable onPress={onClose} hitSlop={14} accessibilityLabel="Close">
                  <X size={20} color={color.inkDim} strokeWidth={2.4} />
                </Pressable>
              </View>

              <View style={styles.meta}>
                <Chip
                  icon={order.channel === 'Delivery' ? Truck : Store}
                  label={order.channel === 'App' ? 'Paid in the app' : (order.channel ?? 'In store')}
                />
                <Chip label={order.state} tone={order.state === 'On credit' ? 'clay' : 'brand'} />
                {!!order.deliveryStatus && <Chip label={order.deliveryStatus} />}
              </View>

              <View style={styles.card}>
                {order.lines.map((l, i) => (
                  <View key={`${l.sku ?? l.name}-${i}`} style={[styles.line, i > 0 && styles.lineTop]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lineName}>{l.name}</Text>
                      <Text style={styles.lineQty}>
                        {l.quantity % 1 === 0 ? l.quantity : l.quantity.toFixed(1)} {l.uom} ×{' '}
                        {naira(l.unitPrice)}
                      </Text>
                    </View>
                    <Text style={styles.lineTotal}>{naira(l.lineTotal)}</Text>
                  </View>
                ))}

                <View style={[styles.line, styles.totalRow]}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>{naira(order.amount)}</Text>
                </View>

                {saved > 0 && (
                  <View style={styles.savedRow}>
                    <Text style={styles.savedText}>
                      Your member price saved you {naira(saved)} on this order
                    </Text>
                  </View>
                )}
              </View>

              {!!local?.collectFrom && (
                <View style={styles.collect}>
                  <MapPin size={15} color={color.brand} strokeWidth={2.4} />
                  <Text style={styles.collectText}>Collect from {local.collectFrom}</Text>
                </View>
              )}

              <Text style={styles.ref}>
                Reference <Text style={styles.refMono}>{order.reference}</Text>
              </Text>
            </>
          )}
    </Sheet>
  );
}

function Chip({
  icon: Icon,
  label,
  tone,
}: {
  icon?: typeof Store;
  label: string;
  tone?: 'brand' | 'clay';
}) {
  const fg = tone === 'clay' ? color.clay : tone === 'brand' ? color.brand : color.inkDim;
  const bg =
    tone === 'clay' ? color.clayWash : tone === 'brand' ? color.brandWash : color.surface2;
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {!!Icon && <Icon size={12} color={fg} strokeWidth={2.6} />}
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({

  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  title: { fontFamily: font.extrabold, fontSize: 28, color: color.ink, letterSpacing: -1, ...numeric },
  day: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim, marginTop: 2 },

  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { fontFamily: font.extrabold, fontSize: 11 },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
    marginTop: space.lg,
    ...shadow.card,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  lineTop: { borderTopWidth: 1, borderTopColor: color.line },
  lineName: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  lineQty: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 2, ...numeric },
  lineTotal: { fontFamily: font.extrabold, fontSize: 15, color: color.ink, ...numeric },

  totalRow: { borderTopWidth: 1, borderTopColor: color.ink },
  totalLabel: { flex: 1, ...type.h2, color: color.ink },
  totalValue: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, ...numeric },

  savedRow: {
    borderTopWidth: 1,
    borderTopColor: color.line,
    paddingVertical: 12,
  },
  savedText: { fontFamily: font.bold, fontSize: 13, color: color.brand, lineHeight: 18 },

  collect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: color.brandWash,
    borderRadius: radius.chip,
    padding: space.md,
    marginTop: space.md,
  },
  collectText: { flex: 1, fontFamily: font.semibold, fontSize: 13, color: color.brand },

  ref: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    marginTop: space.lg,
  },
  refMono: { fontFamily: font.monoBold, color: color.ink },
});
