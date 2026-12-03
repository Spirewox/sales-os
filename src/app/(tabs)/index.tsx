import { StatusBar } from 'expo-status-bar';
import { type Href, router } from 'expo-router';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { ChevronRight, Search } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BuyAgain } from '@/components/buy-again';
import { useBottomRoom } from '@/components/cart-bar';
import { LiveOrderCard } from '@/components/live-order-card';
import { MoreSheet } from '@/components/more-sheet';
import { PromoRail } from '@/components/promo-rail';
import { TierRow } from '@/components/tier-row';
import { VerticalTile } from '@/components/vertical-tile';
import { promosFor } from '@/lib/promos';
import type { VerticalIcon } from '@/lib/product-images';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { clockSnapshot, serverClockSnapshot, subscribeClock } from '@/lib/clock';
import { creditFor, profileFor } from '@/lib/crm';
import {
  allOrders,
  localOrdersSnapshot,
  serverLocalOrdersSnapshot,
  subscribeOrders,
  trackOf,
} from '@/lib/orders';
import { OrderSheet } from '@/components/order-sheet';
import type { CustomerOrder } from '@/lib/types';
import {
  addressById,
  addressesSnapshot,
  serverAddressesSnapshot,
  subscribeAddresses,
} from '@/lib/addresses';
import {
  fulfilmentSnapshot,
  serverFulfilmentSnapshot,
  subscribeFulfilment,
} from '@/lib/fulfilment';
import { serverStoreSnapshot, storeSnapshot, subscribeStore } from '@/lib/prefs';
import { STORES } from '@/lib/catalog';
import { TIER_OF } from '@/lib/tiers';
import { balanceOf, serverWalletSnapshot, subscribeWallet, walletSnapshot } from '@/lib/wallet';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * Home — "what's running".
 *
 * The front door's job is to give a reason to open the app TODAY, so anything
 * live and ticking comes first and the launcher sits under it. The shop is one
 * tile among many rather than the thing you have to walk past.
 *
 * Everything on this screen is read through useSyncExternalStore against the
 * same stores the web app uses. No effect copies storage into state.
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const ledger = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const promos = useMemo(() => promosFor(storeId), [storeId]);
  const [moreOpen, setMoreOpen] = useState(false);
  const room = useBottomRoom();
  const now = useSyncExternalStore(subscribeClock, clockSnapshot, serverClockSnapshot);
  const f = useSyncExternalStore(
    subscribeFulfilment,
    fulfilmentSnapshot,
    serverFulfilmentSnapshot
  );
  const addresses = useSyncExternalStore(
    subscribeAddresses,
    addressesSnapshot,
    serverAddressesSnapshot
  );
  const localOrders = useSyncExternalStore(
    subscribeOrders,
    localOrdersSnapshot,
    serverLocalOrdersSnapshot
  );
  // Both sources, same as the Orders screen. Home read the CRM's list alone,
  // so an order placed in the app five minutes ago — the one case where
  // somebody is definitely still waiting — was the one Home could not see.
  const orders = useMemo(
    () => (session ? allOrders(session.customerId, localOrders) : []),
    [session, localOrders]
  );
  const credit = useMemo(() => (session ? creditFor(session.customerId) : []), [session]);
  const [tracking, setTracking] = useState<CustomerOrder | null>(null);

  const balance = balanceOf(ledger);
  // Same tier discount the shop applies, so a price on this screen matches
  // the price on the shelf.
  const discount = profile ? TIER_OF[profile.tier].walletDiscountPct : 0;
  const owed = credit.reduce((sum, c) => sum + c.amountOwed, 0);
  const overdue = credit.some((c) => c.status === 'Overdue');
  // The one most recently placed, because that is the one with the most
  // left to happen. Only one shows here: Home is a summary, and the full
  // waiting list is a tap away on Orders.
  const waiting = useMemo(
    () => orders.filter((o) => trackOf(o, now).step.key !== 'done'),
    [orders, now]
  );
  const waitingOn = waiting[0];
  const store = STORES.find((s) => s.id === storeId) ?? STORES[0];
  const deliverTo = f.mode === 'delivery' ? addressById(f.addressId, addresses) : undefined;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = profile?.name.split(' ')[0] ?? '';

  return (
    <View style={styles.screen}>
      {/* The header is a block of brand green, so this screen alone wants
          light status-bar content. */}
      <StatusBar style="light" />
      {/* Pinned, not scrolled. Inside the ScrollView it rode up under the
          status bar and the wordmark collided with the clock. Shop pins its
          header for the same reason, so the two now behave alike. */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.logo}>
          füd<Text style={styles.logoLight}>farmer</Text> Go
        </Text>
        <Pressable style={styles.search} accessibilityRole="search">
          <Search size={16} color={color.inkFaint} strokeWidth={2.4} />
          <Text style={styles.searchText}>Search beef, hake, power banks…</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: room }]}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.greeting}>
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </Text>

        {/* Nothing is live yet — the rental vertical is next, and this is where
            a running power bank or Wi-Fi pass will sit. Until then the strip
            below carries the state that does exist. */}
        <View style={styles.strip}>
          <Chip label="Wallet" value={naira(balance)} hint={balance > 0 ? 'Spend it' : 'Top up'} />
          {owed > 0 ? (
            <Chip
              label="You owe"
              value={naira(owed)}
              hint={overdue ? 'Past due' : 'On track'}
              tone={overdue ? 'clay' : 'default'}
            />
          ) : (
            /* The chip reports the setting, it does not assume one. Somebody
               who switched to delivery at checkout yesterday opens the app
               today to a strip that told them, until now, that they were
               collecting. */
            deliverTo ? (
              <Chip label="Deliver to" value={deliverTo.label} hint={deliverTo.line} />
            ) : (
              <Chip label="Collect from" value={store.name} hint="Change" />
            )
          )}
        </View>

        {/* The reason to open this app when you are not buying anything.
            It used to be a row labelled "Track" with nothing behind the
            label — no handler, and reading a single hardcoded CRM status
            that app orders never carry. */}
        {!!waitingOn && (
          <View style={{ marginTop: space.md }}>
            <LiveOrderCard
              order={waitingOn}
              track={trackOf(waitingOn, now)}
              now={now}
              onPress={() => setTracking(waitingOn)}
            />
            {/* Home shows the newest one in full. Without this line the
                others are invisible from here — somebody with two orders
                in flight would see one and have to go looking for the
                second through a menu. */}
            {waiting.length > 1 && (
              <Pressable
                onPress={() => router.push('/orders')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.moreWaiting, pressed && { opacity: 0.7 }]}>
                <Text style={styles.moreWaitingText}>
                  {waiting.length - 1} more order{waiting.length - 1 === 1 ? '' : 's'} on the way
                </Text>
                <ChevronRight size={14} color={color.brand} strokeWidth={2.8} />
              </Pressable>
            )}
          </View>
        )}

        <View style={styles.grid}>
          {VERTICALS.map((v) => (
            <VerticalTile
              key={v.label}
              icon={v.icon}
              label={v.label}
              soon={v.soon}
              onPress={
                v.icon === 'more'
                  ? () => setMoreOpen(true)
                  : v.href
                    ? () => router.push(v.href as Href)
                    : undefined
              }
            />
          ))}
        </View>

        {/* Breaks the screen's gutter on purpose: the rail scrolls edge to
            edge, so its own padding puts the first card on the page margin
            while the next one bleeds off the right. That is what tells you
            there is more without needing a row of dots. */}
        <View style={styles.railWrap}>
          <PromoRail promos={promos} />
        </View>

        {/* Was a card with a chevron that did nothing. A chevron is a promise
            that something is behind it. */}
        <View style={{ marginTop: space.lg }}>
          <TierRow
            tier={profile?.tier ?? 'Bronze'}
            subtitle="See this month’s gifts"
            onPress={() => router.push('/rewards')}
          />
        </View>

        {/* Built from this customer's own order history, so it is empty for a
            brand-new account by design. That is the case the welcome card
            below covers. */}
        <BuyAgain orders={orders} discount={discount} onSeeAll={() => router.push('/orders')} />

        {!orders.length && (
          <View style={styles.welcome}>
            <Text style={styles.welcomeTitle}>Nothing here yet</Text>
            <Text style={styles.welcomeBody}>
              Your orders, wallet and rewards fill this screen once you have shopped. Start with
              what is in today at {store.name}.
            </Text>
            <Pressable
              onPress={() => router.push('/shop')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.welcomeCta, pressed && { opacity: 0.9 }]}>
              <Text style={styles.welcomeCtaText}>Browse the shop</Text>
              <ChevronRight size={16} color="#fff" strokeWidth={2.6} />
            </Pressable>
          </View>
        )}
      </ScrollView>

      <OrderSheet order={tracking} onClose={() => setTracking(null)} />

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
    </View>
  );
}

/* ─────────── The launcher ───────────
 * Charge is a power bank RENTAL, not a charging booth (see lib/charge.ts):
 * the customer takes the unit away and brings it back, which is why it gets
 * its own tile rather than living inside a store page. Both it and Wi-Fi run
 * against mocked adapters — the screens are real, the cabinets and the
 * router are not.
 *
 * 'Ready' goes to the kitchen, not the shop: ready meals are deliberately
 * not one of the fresh shop's nineteen shelves, so the tile used to land on
 * a screen that did not contain the thing it advertised. */
const VERTICALS: { icon: VerticalIcon; label: string; soon?: boolean; href?: string }[] = [
  { icon: 'fresh', label: 'Fresh', href: '/shop' },
  { icon: 'charge', label: 'Charge', href: '/charge' },
  { icon: 'wifi', label: 'Wi-Fi', href: '/wifi' },
  { icon: 'ready', label: 'Ready', href: '/kitchen' },
  { icon: 'events', label: 'Events', href: '/events' },
  { icon: 'rewards', label: 'Rewards', href: '/rewards' },
  { icon: 'wallet', label: 'Wallet', href: '/wallet' },
  { icon: 'more', label: 'More' },
];




function Chip({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string;
  hint: string;
  tone?: 'default' | 'clay';
}) {
  const clay = tone === 'clay';
  return (
    <View style={[styles.chip, clay && { backgroundColor: color.clayWash }]}>
      <Text style={styles.chipLabel}>{label.toUpperCase()}</Text>
      <Text style={[styles.chipValue, clay && { color: color.clay }]} numberOfLines={1}>
        {value}
      </Text>
      {/* Capped to one line like the value above it. The hint is a street
          address in one case, and a chip that grows to two lines while the
          one beside it stays at one leaves the pair visibly uneven. */}
      <Text style={[styles.chipHint, clay && { color: color.clay }]} numberOfLines={1}>
        {hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },

  header: {
    backgroundColor: color.brand,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    zIndex: 2,
  },
  logo: { fontFamily: font.extrabold, fontSize: 24, color: '#fff', letterSpacing: -0.7 },
  logoLight: { fontFamily: font.medium, opacity: 0.75 },
  search: {
    marginTop: space.md,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  searchText: { fontFamily: font.medium, fontSize: 13, color: color.inkFaint },

  body: { paddingHorizontal: space.lg, paddingTop: space.lg },
  moreWaiting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: space.md,
  },
  moreWaitingText: { fontFamily: font.bold, fontSize: 13, color: color.brand },
  greeting: { ...type.h1, color: color.ink, marginBottom: space.md },

  strip: { flexDirection: 'row', gap: space.sm },
  chip: {
    flex: 1,
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    paddingVertical: 10,
    paddingHorizontal: 12,
    ...shadow.card,
  },
  chipLabel: { ...type.label, color: color.inkFaint },
  chipValue: {
    fontFamily: font.extrabold,
    fontSize: 18,
    color: color.ink,
    marginTop: 3,
    letterSpacing: -0.4,
    ...numeric,
  },
  chipHint: { fontFamily: font.bold, fontSize: 11, color: color.brand, marginTop: 1 },

  railWrap: { marginTop: space.lg, marginHorizontal: -space.lg },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.lg,
  },
  tile: {
    width: '22.6%',
    aspectRatio: 0.92,
    backgroundColor: color.surface,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...shadow.card,
  },
  tileIcon: { width: 38, height: 38, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontFamily: font.bold, fontSize: 11, color: color.ink, letterSpacing: -0.1 },
  soon: {
    position: 'absolute',
    top: 5,
    right: 5,
    // Was inkFaint, which put white 7px text at 2.73:1 against its own
    // background. Ink is 17:1 and reads as a deliberate chip rather than a
    // smudge.
    backgroundColor: color.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  soonText: { fontFamily: font.extrabold, fontSize: 10, color: '#fff', letterSpacing: 0.5 },

  welcome: {
    marginTop: space.xl,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    ...shadow.card,
  },
  welcomeTitle: { fontFamily: font.extrabold, fontSize: 18, color: color.ink, letterSpacing: -0.35 },
  welcomeBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 5,
    lineHeight: 19,
  },
  welcomeCta: {
    marginTop: space.lg,
    alignSelf: 'flex-start',
    height: 44,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  welcomeCtaText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },
});
