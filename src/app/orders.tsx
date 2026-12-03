import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, RotateCcw, Search, X } from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBottomRoom } from '@/components/cart-bar';
import { LiveOrderCard } from '@/components/live-order-card';
import { OrderSheet } from '@/components/order-sheet';
import { toast } from '@/components/toast';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { addQty } from '@/lib/cart';
import { PRODUCTS } from '@/lib/catalog';
import { clockSnapshot, serverClockSnapshot, subscribeClock } from '@/lib/clock';
import {
  allOrders,
  localOrdersSnapshot,
  serverLocalOrdersSnapshot,
  subscribeOrders,
  trackOf,
} from '@/lib/orders';
import type { CustomerOrder } from '@/lib/types';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Your orders.
 *
 * They were visible only inside the Wallet tab, interleaved with the money
 * ledger — Wi-Fi passes, top-ups and share payments between them — and the
 * More sheet's "Your purchases" row quietly pointed at that same tab. What
 * someone bought and what they spent are different questions, and the
 * answer to the first was buried in the answer to the second.
 *
 * Two sources, one list. `allOrders` merges what the CRM holds with what
 * this device raised, newest first, so an order paid in the app sits in the
 * same history as one logged by staff rather than in a separate "recent"
 * section that quietly disagrees with it.
 *
 * Split in two at the top, though, and that split is the point of the
 * screen. An order still coming is a live thing with a question attached —
 * where is it, when — and an order from March is a receipt. Merging them
 * into one reverse-chronological list is technically correct and useless:
 * the one row somebody came here for sits at the top of a hundred that look
 * exactly like it.
 *
 * Search deliberately covers both. Someone looking for a reference does not
 * know or care which half it is in.
 */
export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const local = useSyncExternalStore(
    subscribeOrders,
    localOrdersSnapshot,
    serverLocalOrdersSnapshot
  );
  const room = useBottomRoom(true);
  const now = useSyncExternalStore(subscribeClock, clockSnapshot, serverClockSnapshot);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<CustomerOrder | null>(null);

  const orders = useMemo(
    () => (session ? allOrders(session.customerId, local) : []),
    [session, local]
  );

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    // Searches the reference and what was in it, because people look for an
    // order either by the number they were given or by the thing they bought.
    return orders.filter(
      (o) =>
        o.reference.toLowerCase().includes(q) ||
        o.lines.some((l) => l.name.toLowerCase().includes(q))
    );
  }, [orders, query]);

  const live = useMemo(
    () => shown.filter((o) => trackOf(o, now).step.key !== 'done'),
    [shown, now]
  );
  const past = useMemo(
    () => shown.filter((o) => trackOf(o, now).step.key === 'done'),
    [shown, now]
  );

  /** Puts everything from an order back in the basket, at today's prices.
   *  A line whose product is gone is skipped and counted, rather than
   *  silently dropped — a reorder that quietly returns four of five items
   *  is how someone gets home missing something. */
  const reorder = (o: CustomerOrder) => {
    let added = 0;
    let missing = 0;
    for (const line of o.lines) {
      const p = PRODUCTS.find((x) => x.sku === line.sku);
      if (!p) {
        missing += 1;
        continue;
      }
      addQty(p.id, line.quantity);
      added += 1;
    }
    if (added === 0) {
      toast('Nothing from that order is on sale today.', 'error');
      return;
    }
    toast(
      missing > 0
        ? `${added} back in your basket · ${missing} no longer sold`
        : `${added} ${added === 1 ? 'item' : 'items'} back in your basket`
    );
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}>
          <ChevronLeft size={22} color={color.ink} strokeWidth={2.6} />
        </Pressable>
        <Text style={styles.barTitle}>Your orders</Text>
      </View>

      {orders.length > 3 && (
        <View style={styles.searchWrap}>
          <View style={styles.search}>
            <Search size={15} color={color.inkFaint} strokeWidth={2.4} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Find an order or an item"
              placeholderTextColor={color.inkFaint}
              style={styles.searchInput}
            />
            {!!query && (
              <Pressable onPress={() => setQuery('')} hitSlop={14} accessibilityLabel="Clear">
                <X size={14} color={color.inkFaint} strokeWidth={2.6} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: room }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        {shown.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {query ? 'Nothing matches' : 'No orders yet'}
            </Text>
            <Text style={styles.emptyBody}>
              {query
                ? `Nothing here mentions “${query.trim()}”.`
                : 'Everything you buy — in the app or at the counter — shows up here.'}
            </Text>
          </View>
        ) : (
          <>
            {live.length > 0 && (
              <>
                <Text style={[styles.section, { marginTop: 0 }]}>
                  {live.length === 1 ? 'Waiting on' : `Waiting on ${live.length}`}
                </Text>
                {live.map((o) => (
                  <View key={o.id} style={{ marginBottom: space.sm }}>
                    <LiveOrderCard
                      order={o}
                      track={trackOf(o, now)}
                      now={now}
                      onPress={() => setOpen(o)}
                    />
                  </View>
                ))}
              </>
            )}

            {past.length > 0 && (
              <>
                {/* Only headed when there is something above it to tell it
                    apart from. A heading over the only list on screen is a
                    label for its own sake. */}
                {live.length > 0 && <Text style={styles.section}>Earlier</Text>}
                {past.map((o) => (
                  <OrderRow
                    key={o.id}
                    order={o}
                    now={now}
                    onOpen={() => setOpen(o)}
                    onReorder={() => reorder(o)}
                  />
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      <OrderSheet order={open} onClose={() => setOpen(null)} />
    </View>
  );
}

function OrderRow({
  order: o,
  now,
  onOpen,
  onReorder,
}: {
  order: CustomerOrder;
  now: number;
  onOpen: () => void;
  onReorder: () => void;
}) {
  const when = new Date(o.date);
  const cancelled = o.state === 'Cancelled';
  // What it was, in the customer's words rather than a count. "2 items" is
  // true of every order they have ever placed.
  const what = o.lines.map((l) => l.name).join(', ');

  // A finished order's chip says how it ended — Delivered, Collected — not
  // how it was paid for. The payment is already the figure beside it.
  const track = trackOf(o, now);
  const tone = cancelled
    ? { fg: color.clay, bg: color.clayWash }
    : { fg: color.brand, bg: color.brandWash };

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Order ${o.reference}, ${naira(o.amount)}`}
        style={({ pressed }) => [styles.cardTop, pressed && { opacity: 0.9 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.what} numberOfLines={1}>
            {what || 'Order'}
          </Text>
          <Text style={styles.meta}>
            {when.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
            {' · '}
            {o.reference}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Text style={[styles.amount, cancelled && styles.struck]}>{naira(o.amount)}</Text>
          <View style={[styles.chip, { backgroundColor: tone.bg }]}>
            <Text style={[styles.chipText, { color: tone.fg }]}>
              {cancelled ? 'Cancelled' : track.step.label}
            </Text>
          </View>
        </View>
        <ChevronRight size={17} color={color.inkFaint} strokeWidth={2.5} />
      </Pressable>

      {/* A cancelled order is not a shopping list. Offering to repeat one is
          offering to repeat whatever went wrong with it. */}
      {!cancelled && (
        <Pressable
          onPress={onReorder}
          accessibilityRole="button"
          accessibilityLabel={`Buy everything in order ${o.reference} again`}
          style={({ pressed }) => [styles.again, pressed && { opacity: 0.85 }]}>
          <RotateCcw size={14} color={color.brand} strokeWidth={2.6} />
          <Text style={styles.againText}>Buy it again</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },

  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  barTitle: { ...type.h1, color: color.ink },

  searchWrap: { paddingHorizontal: space.lg, paddingBottom: space.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 42,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: color.surface2,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 13,
    color: color.ink,
    height: '100%',
  },

  body: { paddingHorizontal: space.lg, paddingTop: space.sm },

  section: { ...type.h2, color: color.ink, marginTop: space.xl, marginBottom: space.md },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    marginBottom: space.sm,
    overflow: 'hidden',
    ...shadow.card,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  what: { fontFamily: font.bold, fontSize: 15, color: color.ink, letterSpacing: -0.2 },
  meta: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 2, ...numeric },
  amount: { fontFamily: font.extrabold, fontSize: 15, color: color.ink, ...numeric },
  struck: { color: color.inkFaint, textDecorationLine: 'line-through' },
  chip: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontFamily: font.bold, fontSize: 11 },

  again: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderTopWidth: 1,
    borderTopColor: color.line,
    backgroundColor: color.brandWash,
  },
  againText: { fontFamily: font.bold, fontSize: 11, color: color.brand },

  empty: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    alignItems: 'center',
    marginTop: space.lg,
    ...shadow.card,
  },
  emptyTitle: { ...type.h2, color: color.ink },
  emptyBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 4,
  },
});
