import { Store, Truck, X } from 'lucide-react-native';
import { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { OrderProgress } from '@/components/order-progress';
import { Sheet } from '@/components/sheet';
import { clockSnapshot, serverClockSnapshot, subscribeClock } from '@/lib/clock';
import { fulfilmentOf, type LocalOrder, trackOf } from '@/lib/orders';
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
 *
 * It opens on PROGRESS, not on the receipt. For an order that has arrived
 * this is a receipt and the timeline sits quietly at the top saying so; for
 * one that has not, the receipt is the least interesting thing on the screen
 * and the question is where the food is. Same sheet, and the order of its
 * parts does the adapting rather than a second screen.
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
  const now = useSyncExternalStore(subscribeClock, clockSnapshot, serverClockSnapshot);
  const track = order ? trackOf(order, now) : null;
  const f = order ? fulfilmentOf(order) : null;
  // What the food cost, with delivery stripped back out. `order.amount` is
  // the whole charge; a receipt that showed it as the goods total would be
  // ₦3,500 adrift of the lines printed under it.
  const goods = order ? order.lines.reduce((a, l) => a + l.lineTotal, 0) : 0;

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
                  icon={f?.mode === 'delivery' ? Truck : Store}
                  label={f?.mode === 'delivery' ? 'Delivery' : 'Pick up'}
                />
                {/* Payment state and progress are different facts and both
                    are chips, so the payment one says what it is. "Paid"
                    beside "Out for delivery" used to read as two guesses at
                    the same status.

                    State and channel are ONE chip when the channel is the
                    app: "Paid" next to "Paid in the app" is the same fact
                    told twice, and three chips in a row of which two start
                    with the same word is a row nobody reads. */}
                <Chip
                  label={
                    order.state === 'Paid' && order.channel === 'App'
                      ? 'Paid in the app'
                      : order.state
                  }
                  tone={order.state === 'On credit' ? 'clay' : 'brand'}
                />
                {!!order.channel && order.channel !== 'Delivery' && order.channel !== 'App' && (
                  <Chip label={order.channel} />
                )}
              </View>

              {!!track && (
                <View style={{ marginTop: space.lg }}>
                  <OrderProgress order={order} track={track} now={now} />
                </View>
              )}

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

                {/* Printed whether or not it cost anything. A delivered
                    order whose receipt has no delivery line is a receipt
                    that does not say it was delivered — and "Free" is the
                    line worth keeping, because it is the one somebody
                    checks when the next order is charged for it. */}
                {f?.mode === 'delivery' && (
                  <View style={[styles.line, styles.feeRow]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lineName}>Delivery</Text>
                      <Text style={styles.lineQty}>{naira(goods)} of goods</Text>
                    </View>
                    <Text style={[styles.lineTotal, f.fee === 0 && { color: color.brand }]}>
                      {f.fee === 0 ? 'Free' : naira(f.fee)}
                    </Text>
                  </View>
                )}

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
  chipText: { fontFamily: font.bold, fontSize: 11 },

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

  feeRow: { borderTopWidth: 1, borderTopColor: color.line },

  ref: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    marginTop: space.lg,
  },
  refMono: { fontFamily: font.monoBold, color: color.ink },
});
