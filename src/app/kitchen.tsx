import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ChevronLeft, Clock, MapPin } from 'lucide-react-native';
import { useMemo, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CartBar, useBottomRoom } from '@/components/cart-bar';
import { ProductRow } from '@/components/product-row';
import { toast } from '@/components/toast';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { addQty, cartSnapshot, serverCartSnapshot, subscribeCart } from '@/lib/cart';
import { STORE_OF } from '@/lib/catalog';
import { profileFor } from '@/lib/crm';
import { cooksHere, elsewhere, kitchens, menuAt, PREP_MINUTES } from '@/lib/kitchen';
import { serverStoreSnapshot, setStore, storeSnapshot, subscribeStore } from '@/lib/prefs';
import { verticalIcon } from '@/lib/product-images';
import { TIER_OF } from '@/lib/tiers';
import { color, font, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The kitchen.
 *
 * Cooked food, which is a different kind of shopping from the fresh shelves
 * and so gets its own screen rather than a shelf inside them: the question
 * is "what is being cooked, and where" long before it is "what does it
 * cost".
 *
 * Which is why the shop that cooks leads. Everything else on this screen is
 * a menu; the first thing it says is whose kitchen the menu belongs to, and
 * when you are standing somewhere that does not cook, it says that first
 * instead and offers the nearest one that does.
 */
export default function KitchenScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);
  // Standalone: /kitchen is pushed over the tabs, so the tab bar is not
  // under it and this screen carries its own basket.
  const room = useBottomRoom(true);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const discount = profile ? TIER_OF[profile.tier].walletDiscountPct : 0;

  const store = STORE_OF[storeId];
  const cooking = useMemo(() => menuAt(storeId), [storeId]);
  const missing = useMemo(() => elsewhere(storeId), [storeId]);
  const others = useMemo(() => kitchens().filter((k) => k.id !== storeId), [storeId]);
  const open = cooksHere(storeId);

  const qtyFor = (id: string) => cart.find((l) => l.productId === id)?.qty ?? 0;

  const moveTo = (id: string) => {
    setStore(id);
    toast(`Collecting from ${STORE_OF[id].name}.`);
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
        <Text style={styles.barTitle}>Kitchen</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: room }]}
        showsVerticalScrollIndicator={false}>
        {/* The hero carries the one fact the rest of the screen depends on:
            whose kitchen this is. When it is nobody's, it says so in the
            same place rather than leaving a menu-shaped hole. */}
        <View style={[styles.hero, !open && styles.heroShut]}>
          <Image
            source={verticalIcon('ready')}
            style={styles.object}
            contentFit="contain"
            accessibilityElementsHidden
            importantForAccessibility="no"
            alt=""
          />
          <Text style={[styles.heroLabel, !open && styles.heroLabelShut]}>
            {open ? 'COOKING AT' : 'NO KITCHEN AT'}
          </Text>
          <Text style={[styles.heroTitle, !open && styles.heroTitleShut]}>{store.name}</Text>
          <Text style={[styles.heroBody, !open && styles.heroBodyShut]}>
            {open
              ? `Hot plates, made here and collected here. Ready in about ${PREP_MINUTES} minutes once you arrive — ask at the counter.`
              : `${store.area} has the shelves but not the pots. The kitchens are at ${others
                  .map((k) => k.name)
                  .join(' and ')}.`}
          </Text>
        </View>

        {open && (
          <>
            <View style={styles.noteRow}>
              <Clock size={14} color={color.inkDim} strokeWidth={2.4} />
              <Text style={styles.note}>
                Prep time is an estimate, not a booking — the kitchen does not see your basket
                until you get there.
              </Text>
            </View>

            <Text style={styles.section}>On today</Text>
            {cooking.map((m) => (
              <ProductRow
                key={m.id}
                item={{ ...m, unavailableHere: false }}
                qty={qtyFor(m.id)}
                discount={discount}
                // Unit first: the row clips at one line, and what one tap buys
                // matters more than the rest of the description.
                subtitle={`per ${m.unit} · ${m.blurb}`}
                step={1}
                onAdd={(d) => addQty(m.id, d)}
              />
            ))}
          </>
        )}

        {/* Shown whether or not this shop cooks. Greying a dish out with the
            name of the kitchen that makes it teaches someone something true;
            hiding it makes the app look like it has lost the dish. */}
        {missing.length > 0 && (
          <>
            <Text style={[styles.section, open && { marginTop: space.xl }]}>
              {open ? 'Cooked elsewhere' : 'On the menu'}
            </Text>
            {missing.map(({ item, at }) => (
              <View key={item.id} style={styles.away}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.awayName}>{item.name}</Text>
                  <Text style={styles.awayBlurb} numberOfLines={1}>
                    {item.blurb}
                  </Text>
                </View>
                <Pressable
                  onPress={() => moveTo(at[0].id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Collect from ${at[0].name} instead`}
                  style={({ pressed }) => [styles.move, pressed && { opacity: 0.85 }]}>
                  <MapPin size={13} color={color.brand} strokeWidth={2.6} />
                  <Text style={styles.moveText}>{at.map((s) => s.name).join(' / ')}</Text>
                </Pressable>
              </View>
            ))}
            <Text style={styles.foot}>
              Tap a kitchen to collect from there instead. A cooked plate cannot be moved between
              shops, so the dish follows the kitchen rather than you.
            </Text>
          </>
        )}
      </ScrollView>

      <CartBar standalone />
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

  body: { paddingHorizontal: space.lg, paddingTop: space.sm },

  hero: {
    backgroundColor: color.clay,
    borderRadius: 26,
    padding: space.xl,
    overflow: 'hidden',
    ...shadow.lift,
  },
  /* Shut reads as a plain panel, not an alarm: a shop without a kitchen is
     an ordinary fact about that shop, not an error. */
  heroShut: { backgroundColor: color.surface2, ...shadow.card },
  object: { position: 'absolute', right: -12, top: -10, width: 118, height: 118 },
  heroLabel: { ...type.label, color: 'rgba(255,255,255,0.76)' },
  heroLabelShut: { color: color.inkFaint },
  heroTitle: {
    fontFamily: font.extrabold,
    fontSize: 30,
    color: '#fff',
    letterSpacing: -1.1,
    marginTop: 4,
  },
  heroTitleShut: { color: color.ink },
  heroBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.94)',
    marginTop: space.md,
    maxWidth: '84%',
    lineHeight: 19,
  },
  heroBodyShut: { color: color.inkDim },

  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    marginTop: space.lg,
    paddingRight: space.sm,
  },
  note: { flex: 1, fontFamily: font.medium, fontSize: 12, color: color.inkDim, lineHeight: 17 },

  section: {
    ...type.h2,
    color: color.ink,
    marginTop: space.xl,
    marginBottom: space.md,
  },

  away: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.md,
    marginBottom: space.sm,
    ...shadow.card,
  },
  awayName: { fontFamily: font.bold, fontSize: 15, color: color.ink, letterSpacing: -0.2 },
  awayBlurb: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 2 },
  move: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: color.brandWash,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    height: 40,
  },
  moveText: { fontFamily: font.extrabold, fontSize: 11, color: color.brand, letterSpacing: -0.1 },

  foot: {
    fontFamily: font.medium,
    fontSize: 12,
    color: color.inkFaint,
    lineHeight: 17,
    marginTop: space.sm,
  },
});
