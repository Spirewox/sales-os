import * as Linking from 'expo-linking';
import { MessageCircle, ShoppingBag, Wallet as WalletIcon, X } from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OrderSuccess } from '@/components/order-success';
import { Sheet } from '@/components/sheet';
import { TIER_OF } from '@/lib/tiers';
import { recordWalletOrder } from '@/lib/orders';
import { toast } from '@/components/toast';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { cartSnapshot, clearCart, serverCartSnapshot, subscribeCart } from '@/lib/cart';
import { PRODUCTS, STORE_OF, whatsappLink } from '@/lib/catalog';
import { profileFor } from '@/lib/crm';
import { serverStoreSnapshot, storeSnapshot, subscribeStore } from '@/lib/prefs';
import {
  balanceOf,
  serverWalletSnapshot,
  spend,
  subscribeWallet,
  tradePrice,
  walletSnapshot,
} from '@/lib/wallet';
import { clearsTabBar, color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The basket, and the two ways out of it.
 *
 * Both are first-class on purpose. In-app checkout handles the exact, listed,
 * priced order — a kilo of this, a repeat of last time — and settles from the
 * wallet, which is why no payment gateway is needed. WhatsApp handles the
 * negotiated one: cut it this way, how fresh is the tilapia, bulk for a
 * party, credit terms. In this market that is a lot of trade, and pushing it
 * in-app would lose it.
 *
 * The difference between them is not modern versus legacy. It is whether the
 * order needs a person.
 */
type Paid = { total: number; saved: number; items: number };

/**
 * The basket, visible from every tab.
 *
 * It used to live only on the shop screen, which meant adding something from
 * Home's "Buy again" dropped it into a basket with nothing on screen to say
 * so — the item was in there, the bar was one tab away, and the only way to
 * find out was to go looking. A basket you cannot see is a basket people
 * abandon.
 *
 * It derives the tier discount itself rather than taking it as a prop: it is
 * mounted once in the tab layout now, and a bar that had to be handed the
 * right discount by whichever screen happened to render it is a bar that will
 * eventually be handed the wrong one.
 *
 * `standalone` is for the screens that sell something from OUTSIDE the tabs —
 * the kitchen, so far. A pushed stack screen covers the tab bar, so the
 * clearance that keeps the basket above it there would leave it hovering in
 * mid-air here. Those screens mount their own bar and say so.
 */
export function CartBar({ standalone = false }: { standalone?: boolean } = {}) {
  const insets = useSafeAreaInsets();
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const [open, setOpen] = useState(false);
  // Held here rather than inside the checkout sheet: paying closes that
  // sheet, and anything rendered inside it unmounts with it. The success
  // screen has to outlive the thing that triggered it.
  const [paid, setPaid] = useState<Paid | null>(null);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const discount = profile ? TIER_OF[profile.tier].walletDiscountPct : 0;

  const lines = useMemo(
    () =>
      cart
        .map((l) => {
          const product = PRODUCTS.find((p) => p.id === l.productId);
          return product ? { ...l, product, each: tradePrice(product.price, discount) } : null;
        })
        .filter((l): l is NonNullable<typeof l> => l !== null),
    [cart, discount]
  );

  const total = lines.reduce((sum, l) => sum + l.each * l.qty, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);

  // The bar hides once the basket empties, but the success sheet must not go
  // with it: paying is exactly when the basket becomes empty.
  if (!lines.length && !paid) return null;

  return (
    <>
      {lines.length > 0 && (
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Basket, ${naira(total)}`}
        style={({ pressed }) => [
          styles.bar,
          { bottom: standalone ? Math.max(insets.bottom, space.md) : clearsTabBar(insets.bottom) },
          pressed && { opacity: 0.92 },
        ]}>
        <View style={styles.badge}>
          <ShoppingBag size={15} color="#fff" strokeWidth={2.5} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.barTitle}>
            {count % 1 === 0 ? count : count.toFixed(1)} in basket
          </Text>
          <Text style={styles.barSub}>Tap to check out</Text>
        </View>
        <Text style={styles.barTotal}>{naira(total)}</Text>
      </Pressable>
      )}

      <CheckoutSheet
        open={open}
        onClose={() => setOpen(false)}
        onPaid={setPaid}
        lines={lines}
        total={total}
        discount={discount}
      />

      <OrderSuccess
        open={!!paid}
        total={paid?.total ?? 0}
        saved={paid?.saved ?? 0}
        itemCount={paid?.items ?? 0}
        tier={profile?.tier}
        storeName={STORE_OF[storeId]?.name}
        onClose={() => setPaid(null)}
      />
    </>
  );
}

type Line = {
  productId: string;
  qty: number;
  product: (typeof PRODUCTS)[number];
  each: number;
};

function CheckoutSheet({
  open,
  onClose,
  onPaid,
  lines,
  total,
  discount,
}: {
  open: boolean;
  onClose: () => void;
  onPaid: (summary: Paid) => void;
  lines: Line[];
  total: number;
  discount: number;
}) {
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const ledger = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const balance = balanceOf(ledger);
  const store = STORE_OF[storeId];
  const affordable = balance >= total;

  const payFromWallet = () => {
    // spend() re-checks the balance and returns null rather than writing a
    // negative one. Belt and braces: two taps on a slow screen is all it
    // takes to try to spend the same money twice.
    const entry = spend(total, `Order · ${lines.length} ${lines.length === 1 ? 'item' : 'items'}`);
    if (!entry) {
      toast('Your balance has changed. Check it and try again.', 'error');
      return;
    }
    // Written only after the debit succeeds, and carrying the ledger entry's
    // id: the wallet line and the itemised order are then the same event seen
    // from two sides, rather than two records matched up by guessing.
    if (session) {
      recordWalletOrder({
        customerId: session.customerId,
        ledgerId: entry.id,
        collectFrom: store?.name,
        lines: lines.map((l) => ({
          name: l.product.name,
          sku: l.product.sku,
          quantity: l.qty,
          uom: l.product.unit,
          unitPrice: l.each,
          listPrice: l.product.price,
        })),
      });
    }
    const saved = lines.reduce((sum, l) => sum + (l.product.price - l.each) * l.qty, 0);
    onPaid({ total, saved, items: lines.length });
    clearCart();
    onClose();
  };

  const handOffToWhatsApp = async () => {
    const body = [
      `Hi FudFarmer, I'd like to order:`,
      '',
      ...lines.map(
        (l) =>
          `• ${l.product.name}, ${l.qty % 1 === 0 ? l.qty : l.qty.toFixed(1)} ${l.product.unit} (${naira(l.each * l.qty)})`
      ),
      '',
      `Total: ${naira(total)}`,
      store ? `Collecting from: ${store.name}` : null,
      profile ? `Name: ${profile.name}` : null,
    ]
      // Filtering on `null`, not falsy — the blank strings above are the
      // paragraph breaks, and .filter(Boolean) silently eats them.
      .filter((l) => l !== null)
      .join('\n');

    const url = whatsappLink(body);
    const can = await Linking.canOpenURL(url);
    if (!can) {
      toast('Could not open WhatsApp on this device', 'error');
      return;
    }
    await Linking.openURL(url);
    // The basket is deliberately NOT cleared. Nothing is an order until staff
    // log the sale — emptying it here would tell the customer something
    // happened that has not happened yet.
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>Your basket</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <X size={20} color={color.inkDim} strokeWidth={2.4} />
          </Pressable>
        </View>

        <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
          {lines.map((l) => (
            <View key={l.productId} style={styles.line}>
              <Text style={styles.lineQty}>
                {l.qty % 1 === 0 ? l.qty : l.qty.toFixed(1)}
                {l.product.unit === 'kg' ? 'kg' : `×`}
              </Text>
              <Text style={styles.lineName} numberOfLines={1}>
                {l.product.name}
              </Text>
              <Text style={styles.lineAmount}>{naira(l.each * l.qty)}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{naira(total)}</Text>
        </View>
        {discount > 0 && (
          <Text style={styles.saved}>{profile?.tier} member prices applied ({discount}% off)</Text>
        )}

        <Pressable
          onPress={payFromWallet}
          disabled={!affordable}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.primary,
            !affordable && styles.primaryOff,
            pressed && affordable && { opacity: 0.9 },
          ]}>
          <WalletIcon size={18} color={affordable ? '#fff' : color.inkFaint} strokeWidth={2.4} />
          <Text style={[styles.primaryText, !affordable && { color: color.inkFaint }]}>
            {affordable ? `Pay ${naira(total)} from wallet` : `Wallet has ${naira(balance)}`}
          </Text>
        </Pressable>

        {!affordable && (
          <Text style={styles.hint}>
            Top up your wallet to pay in the app, or send this order to WhatsApp and settle it
            the usual way.
          </Text>
        )}

        <Pressable
          onPress={handOffToWhatsApp}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.9 }]}>
          <MessageCircle size={18} color={color.brand} strokeWidth={2.4} />
          <Text style={styles.secondaryText}>Continue on WhatsApp</Text>
        </Pressable>

        <Text style={styles.fine}>
          Sending to WhatsApp is a request, not an order. It is confirmed when our team logs it.
        </Text>
    </Sheet>
  );
}

/** The bar's own height plus the gap above it. */
const BAR_ROOM = 60 + space.md;

/**
 * How much room a scrolling screen must leave at the bottom.
 *
 * The basket bar is mounted once in the tab layout now, so it floats over
 * every screen — and the first thing that did was bury the sign-out button
 * on You. Screens cannot each guess at this: the bar appears and disappears
 * with the basket, so the number changes while you are looking at it.
 *
 * One hook, so a screen asks rather than remembers, and the answer is right
 * on the frame the basket empties.
 *
 * `standalone` matches the prop of the same name on the bar: a pushed screen
 * has no tab bar under it, so it reserves the bar's height and nothing else.
 */
export function useBottomRoom(standalone = false): number {
  const insets = useSafeAreaInsets();
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);
  const floor = standalone ? Math.max(insets.bottom, space.md) : clearsTabBar(insets.bottom);
  return floor + (cart.length > 0 ? BAR_ROOM : 0);
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: space.md,
    ...shadow.bar,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barTitle: { fontFamily: font.extrabold, fontSize: 13, color: '#fff', letterSpacing: -0.2 },
  barSub: { fontFamily: font.medium, fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 1 },
  barTotal: { fontFamily: font.extrabold, fontSize: 18, color: '#fff', letterSpacing: -0.3, ...numeric },

  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.md,
  },
  sheetTitle: { ...type.h2, color: color.ink },

  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  lineQty: {
    fontFamily: font.monoBold,
    fontSize: 11,
    color: color.inkDim,
    minWidth: 42,
  },
  lineName: { flex: 1, fontFamily: font.semibold, fontSize: 13, color: color.ink },
  lineAmount: { fontFamily: font.extrabold, fontSize: 13, color: color.ink, ...numeric },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space.lg,
  },
  totalLabel: { ...type.label, color: color.inkFaint },
  totalValue: { fontFamily: font.extrabold, fontSize: 24, color: color.ink, letterSpacing: -0.6, ...numeric },
  saved: { fontFamily: font.bold, fontSize: 11, color: color.brand, marginTop: 3 },

  primary: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  primaryOff: { backgroundColor: color.sand },
  primaryText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },

  secondary: {
    marginTop: space.sm,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brandWash,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  secondaryText: { fontFamily: font.extrabold, fontSize: 15, color: color.brand },

  hint: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    marginTop: space.sm,
    lineHeight: 18,
  },
  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkFaint,
    marginTop: space.md,
    textAlign: 'center',
    lineHeight: 17,
  },
});
