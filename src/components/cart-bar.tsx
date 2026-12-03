import * as Linking from 'expo-linking';
import {
  Check,
  ChevronDown,
  Hash,
  MapPin,
  MessageCircle,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react-native';
import { type ReactNode, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  DELIVERY_FEE_IS_PLACEHOLDER,
  feeFor,
  fulfilmentSnapshot,
  type Mode,
  ready,
  serverFulfilmentSnapshot,
  setFulfilment,
  subscribeFulfilment,
} from '@/lib/fulfilment';
import { PayBlock } from '@/components/pay-block';
import { type PayMethod, settle } from '@/lib/pay';
import {
  balanceOf,
  serverWalletSnapshot,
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

  const f = useSyncExternalStore(
    subscribeFulfilment,
    fulfilmentSnapshot,
    serverFulfilmentSnapshot
  );
  const fee = feeFor(f.mode);
  const grand = total + fee;
  const blocker = ready(f);

  const [busy, setBusy] = useState(false);
  const [expand, setExpand] = useState<'none' | 'get'>('none');


  /**
   * Emptying the basket asks twice.
   *
   * There is no undo — the lines are gone and rebuilding them means finding
   * every product again — and the control sits a thumb's width from the
   * close button on a sheet people open to check a total. A single tap that
   * silently destroys the work is the wrong trade for saving one tap.
   *
   * Inline rather than a dialog: the question is about the thing on screen,
   * and a modal over a modal to ask "are you sure" is heavier than what it
   * is protecting.
   */
  const [confirmClear, setConfirmClear] = useState(false);


  const close = () => {
    setConfirmClear(false);
    onClose();
  };

  const clearBasket = () => {
    const n = lines.length;
    clearCart();
    setConfirmClear(false);
    onClose();
    toast(`Basket cleared · ${n} ${n === 1 ? 'item' : 'items'} removed`);
  };

  /**
   * Take the money, then write the order.
   *
   * One handler for the wallet and the gateway: lib/pay.ts settles either
   * and hands back a reference, so the order is recorded identically
   * whichever way it was paid for. Nothing is written until that reference
   * exists — a frontend that records optimistically and reconciles later
   * shows someone a receipt for a payment that declined.
   */
  const payFor = async (method: PayMethod) => {
    setBusy(true);
    const out = await settle(
      grand,
      `Order · ${lines.length} ${lines.length === 1 ? 'item' : 'items'}${f.mode === 'delivery' ? ' + delivery' : ''}`,
      method
    );
    setBusy(false);
    if (!out.ok) {
      if (!('cancelled' in out)) toast(out.reason, 'error');
      return;
    }
    if (session) {
      recordWalletOrder({
        customerId: session.customerId,
        ledgerId: out.reference,
        // Only a pickup has a shop to collect from. A delivery that claimed
        // one would print a collection point on an order nobody collects.
        collectFrom: f.mode === 'pickup' ? store?.name : undefined,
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
    onPaid({ total: grand, saved, items: lines.length });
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
    <Sheet open={open} onClose={close}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>Your basket</Text>
          <View style={styles.headActions}>
            {confirmClear ? (
              <View style={styles.confirm}>
                <Text style={styles.confirmText}>Empty it?</Text>
                <Pressable
                  onPress={clearBasket}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Yes, remove all ${lines.length} items`}>
                  <Text style={styles.confirmYes}>Yes</Text>
                </Pressable>
                <Pressable
                  onPress={() => setConfirmClear(false)}
                  hitSlop={10}
                  accessibilityRole="button">
                  <Text style={styles.confirmNo}>Keep</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => setConfirmClear(true)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Clear basket"
                style={styles.clearBtn}>
                <Trash2 size={14} color={color.inkDim} strokeWidth={2.4} />
                <Text style={styles.clearText}>Clear</Text>
              </Pressable>
            )}
            <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close">
              <X size={20} color={color.inkDim} strokeWidth={2.4} />
            </Pressable>
          </View>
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

        <Choice
          icon={f.mode === 'pickup' ? Store : Truck}
          label={f.mode === 'pickup' ? 'Pick up' : 'Delivery'}
          value={f.mode === 'pickup' ? (store?.name ?? 'At the shop') : `+${naira(fee)}`}
          open={expand === 'get'}
          onToggle={() => setExpand((e) => (e === 'get' ? 'none' : 'get'))}>
          <Option
            label="Pick up"
            sub={store?.name}
            on={f.mode === 'pickup'}
            onPress={() => {
              setFulfilment({ ...f, mode: 'pickup' as Mode });
              setExpand('none');
            }}
          />
          <Option
            label="Delivery"
            sub={`${naira(feeFor('delivery'))}${DELIVERY_FEE_IS_PLACEHOLDER ? ' · not yet confirmed' : ''}`}
            on={f.mode === 'delivery'}
            onPress={() => setFulfilment({ ...f, mode: 'delivery' as Mode })}
          />
          {f.mode === 'delivery' && (
            <View style={styles.deliveryBox}>
              <View style={styles.fieldRow}>
                <MapPin size={15} color={color.inkDim} strokeWidth={2.4} />
                <TextInput
                  value={f.address ?? ''}
                  onChangeText={(v) => setFulfilment({ ...f, address: v })}
                  placeholder="Where should we bring it?"
                  placeholderTextColor={color.inkFaint}
                  style={styles.field}
                />
              </View>
              <View style={styles.fieldRow}>
                <Hash size={15} color={color.inkDim} strokeWidth={2.4} />
                <TextInput
                  value={f.phone ?? ''}
                  onChangeText={(v) => setFulfilment({ ...f, phone: v })}
                  placeholder="Phone for the rider"
                  placeholderTextColor={color.inkFaint}
                  keyboardType="phone-pad"
                  style={styles.field}
                />
              </View>
            </View>
          )}
        </Choice>

        <View style={styles.totalRow}>
          <View>
            <Text style={styles.totalLabel}>Total</Text>
            {f.mode === 'delivery' && (
              <Text style={styles.totalSub}>
                {naira(total)} + {naira(fee)} delivery
              </Text>
            )}
            {discount > 0 && (
              <Text style={styles.saved}>{profile?.tier} prices applied ({discount}% off)</Text>
            )}
          </View>
          <Text style={styles.totalValue}>{naira(grand)}</Text>
        </View>

        {blocker.ok ? (
          <PayBlock amount={grand} balance={balance} busy={busy} onPay={payFor} />
        ) : (
          <View style={[styles.primary, styles.primaryOff]}>
            <Text style={[styles.primaryText, { color: color.inkDim }]}>{blocker.why}</Text>
          </View>
        )}

        <Pressable
          onPress={handOffToWhatsApp}
          accessibilityRole="button"
          style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.9 }]}>
          <MessageCircle size={18} color={color.brand} strokeWidth={2.4} />
          <Text style={styles.secondaryText}>Order via WhatsApp</Text>
        </Pressable>

        <Text style={styles.fine}>
          A WhatsApp order is confirmed when our team logs it.
        </Text>
    </Sheet>
  );
}

/** The bar's own height plus the gap above it. */
/**
 * One decision, as a single row.
 *
 * This was two big side-by-side tiles per decision, which made a basket with
 * one line in it taller than the screen. Four tiles, two headings, a totals
 * block and three buttons is a lot of furniture around "yes, that one".
 *
 * So each decision collapses to a row carrying its current answer — Pick up,
 * Alade Market — and opens only when someone wants to change it. The common
 * case, which is accepting both defaults, is now two lines instead of ten.
 */
function Choice({
  icon: Icon,
  label,
  value,
  open,
  onToggle,
  children,
}: {
  icon: typeof Store;
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label}: ${value}. Tap to change.`}
        style={({ pressed }) => [styles.choice, pressed && { opacity: 0.85 }]}>
        <Icon size={17} color={color.inkDim} strokeWidth={2.4} />
        <Text style={styles.choiceLabel}>{label}</Text>
        <Text style={styles.choiceValue} numberOfLines={1}>
          {value}
        </Text>
        <ChevronDown
          size={15}
          color={color.inkFaint}
          strokeWidth={2.6}
          style={open ? { transform: [{ rotate: '180deg' }] } : undefined}
        />
      </Pressable>
      {open && <View style={styles.options}>{children}</View>}
    </View>
  );
}

function Option({
  label,
  sub,
  on,
  onPress,
}: {
  label: string;
  sub?: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.option, on && styles.optionOn]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionLabel, on && { color: color.brand }]}>{label}</Text>
        {!!sub && <Text style={styles.optionSub}>{sub}</Text>}
      </View>
      {on && <Check size={16} color={color.brand} strokeWidth={3} />}
    </Pressable>
  );
}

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

  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
  },
  choiceLabel: { fontFamily: font.bold, fontSize: 14, color: color.ink },
  choiceValue: {
    flex: 1,
    textAlign: 'right',
    fontFamily: font.semibold,
    fontSize: 13,
    color: color.inkDim,
    ...numeric,
  },
  options: { paddingVertical: space.sm, gap: 6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    borderRadius: radius.tile,
    backgroundColor: color.surface2,
  },
  optionOn: { backgroundColor: color.brandWash },
  optionLabel: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  optionSub: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },

  deliveryBox: {
    backgroundColor: color.surface2,
    borderRadius: radius.tile,
    padding: space.md,
    gap: 4,
    marginTop: 2,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  field: { flex: 1, fontFamily: font.medium, fontSize: 13, color: color.ink, paddingVertical: 6 },
  totalSub: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },



  headActions: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  clearText: { fontFamily: font.bold, fontSize: 12, color: color.inkDim },
  confirm: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  confirmText: { fontFamily: font.bold, fontSize: 12, color: color.ink },
  confirmYes: { fontFamily: font.extrabold, fontSize: 13, color: color.danger },
  confirmNo: { fontFamily: font.extrabold, fontSize: 13, color: color.brand },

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
