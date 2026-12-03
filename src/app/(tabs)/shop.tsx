import { Image } from 'expo-image';
import { ChevronDown, ChevronLeft, Search, X } from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ShareCard, SHARE_BLURB } from '@/components/share-card';
import { ShareSheet } from '@/components/share-sheet';
import { useBottomRoom } from '@/components/cart-bar';
import { Sheet } from '@/components/sheet';
import { ProductRow } from '@/components/product-row';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { addQty, cartSnapshot, serverCartSnapshot, subscribeCart } from '@/lib/cart';
import {
  type Announcement,
  announcementsFor,
  requestedShares,
  type ShareRequest,
  serverSharesSnapshot,
  sharesSnapshot,
  subscribeShares,
} from '@/lib/announcements';
import { CATEGORIES, type Category, STORES, shelfFor } from '@/lib/catalog';
import { profileFor } from '@/lib/crm';
import { serverStoreSnapshot, setStore, storeSnapshot, subscribeStore } from '@/lib/prefs';
import { categoryIcon } from '@/lib/product-images';
import { TIER_OF } from '@/lib/tiers';
import { color, font, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The shopfront.
 *
 * Two states on one screen: a directory of every shelf, and the products on
 * one shelf. The directory is the default.
 *
 * It was a single horizontal row of all nineteen categories, which showed
 * about four and a half of them. That hid most of the shop: nothing told you
 * Honey or Kitchen existed, and reaching them meant swiping blind past
 * fourteen tiles. A row works for the eight-or-so services on a launcher; it
 * does not work as a directory of nineteen aisles.
 *
 * So every aisle is visible at once and products sit one tap behind the one
 * you pick, which is how a shop with this many shelves actually reads.
 * 'Browse everything' stays at the top so seeing the whole range is still
 * one tap rather than something that gets lost.
 *
 * Tier changes the price, never the shelf. Everyone sees the whole range;
 * the only thing that hides a product is location, because a ready meal made
 * at Alade genuinely cannot be collected in Ile-Ife.
 */
export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'all' | null>(null);
  const [storePickerOpen, setStorePickerOpen] = useState(false);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const discount = profile ? TIER_OF[profile.tier].walletDiscountPct : 0;
  const store = STORES.find((s) => s.id === storeId) ?? STORES[0];

  const shelf = useMemo(() => shelfFor(storeId), [storeId]);

  // Shares live beside the meat they are a share OF. Someone on the Ram shelf
  // is already thinking about ram; that is the moment the share is worth
  // showing, not a separate screen they may never open.
  const shareRequests = useSyncExternalStore(
    subscribeShares,
    sharesSnapshot,
    serverSharesSnapshot
  );
  const shares = useMemo(
    () => announcementsFor(storeId).filter((a) => a.kind === 'share'),
    [storeId]
  );
  const shelfShares = useMemo(
    () => (category ? shares.filter((a) => a.category === category) : []),
    [shares, category]
  );
  // The directory counts products, so a shelf whose only content is a share
  // was labelling itself "Soon" — telling someone nothing is there while a
  // ₦48,000 share sat one tap behind it.
  const shareCats = useMemo(
    () => new Set(shares.map((a) => a.category).filter(Boolean) as Category[]),
    [shares]
  );
  const [joining, setJoining] = useState<Announcement | null>(null);
  const room = useBottomRoom();

  /** How many sellable items each shelf holds here, so the directory can be
   *  honest about which ones are worth opening. */
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of shelf) {
      if (p.unavailableHere) continue;
      map.set(p.category, (map.get(p.category) ?? 0) + 1);
    }
    return map;
  }, [shelf]);

  const searching = query.trim().length > 0;

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shelf
      .filter((p) => (!q && category && category !== 'all' ? p.category === category : true))
      .filter((p) =>
        q ? p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) : true
      )
      // Things this store cannot supply sink rather than vanish: a customer
      // who looks for amala and sees nothing assumes the app is broken.
      .sort((a, b) => Number(a.unavailableHere) - Number(b.unavailableHere));
  }, [shelf, category, query]);

  const qtyFor = (id: string) => cart.find((l) => l.productId === id)?.qty ?? 0;
  const showingProducts = searching || category !== null;
  const openCat =
    category && category !== 'all' ? CATEGORIES.find((c) => c.key === category) : null;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable
          onPress={() => setStorePickerOpen(true)}
          accessibilityRole="button"
          style={styles.storeBtn}>
          <Text style={styles.storeLabel}>COLLECT FROM</Text>
          <View style={styles.storeRow}>
            <Text style={styles.storeName}>{store.name}</Text>
            <ChevronDown size={15} color="#fff" strokeWidth={2.6} />
          </View>
        </Pressable>

        <View style={styles.search}>
          <Search size={16} color={color.inkFaint} strokeWidth={2.4} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search the whole shop"
            placeholderTextColor={color.inkFaint}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {!!query && (
            <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search" hitSlop={15}>
              <X size={15} color={color.inkFaint} strokeWidth={2.6} />
            </Pressable>
          )}
        </View>
      </View>

      {!showingProducts ? (
        <CategoryDirectory
          counts={counts}
          shareCats={shareCats}
          shares={shares}
          requests={shareRequests}
          onJoinShare={setJoining}
          bottomInset={room}
          onPick={setCategory}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{
            paddingHorizontal: space.lg,
            paddingBottom: room,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
            <ShelfHeader
              icon={openCat?.icon}
              tint={openCat?.tint}
              title={searching ? `“${query.trim()}”` : (openCat?.label ?? 'All products')}
              count={items.length}
              onBack={() => {
                setQuery('');
                setCategory(null);
              }}
            />
            {/* Above the products, not among them: it is not one of them. */}
            {shelfShares.map((a) => (
              <ShareCard
                key={a.id}
                announcement={a}
                mine={requestedShares(a.id, shareRequests)}
                onPress={() => setJoining(a)}
              />
            ))}
            </>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {searching
                ? `Nothing matches “${query.trim()}”. Try a different word.`
                : `No ${openCat?.label.toLowerCase() ?? 'products'} at ${store.name} today.`}
            </Text>
          }
          renderItem={({ item }) => (
            <ProductRow
              item={item}
              qty={qtyFor(item.id)}
              discount={discount}
              onAdd={(d) => addQty(item.id, d)}
            />
          )}
        />
      )}

      <StorePicker
        open={storePickerOpen}
        value={storeId}
        onPick={(id) => {
          setStore(id);
          setStorePickerOpen(false);
        }}
        onClose={() => setStorePickerOpen(false)}
      />

      {!!joining && (
        <ShareSheet
          announcement={joining}
          alreadyMine={requestedShares(joining.id, shareRequests)}
          onClose={() => setJoining(null)}
        />
      )}
    </View>
  );
}

/** Every shelf, visible at once. Four columns is the widest that keeps a
 *  label like "Oil & spice" on one line at phone width. */
function CategoryDirectory({
  counts,
  shareCats,
  shares,
  requests,
  onJoinShare,
  bottomInset,
  onPick,
}: {
  counts: Map<string, number>;
  shareCats: Set<Category>;
  shares: Announcement[];
  requests: ShareRequest[];
  onJoinShare: (a: Announcement) => void;
  bottomInset: number;
  onPick: (c: Category | 'all') => void;
}) {
  return (
    <ScrollView
      contentContainerStyle={[styles.dirWrap, { paddingBottom: bottomInset }]}
      showsVerticalScrollIndicator={false}>
      <Pressable
        onPress={() => onPick('all')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.allRow, pressed && { opacity: 0.9 }]}>
        <Text style={styles.allText}>Browse everything</Text>
        <ChevronLeft
          size={16}
          color={color.brand}
          strokeWidth={2.8}
          style={{ transform: [{ rotate: '180deg' }] }}
        />
      </Pressable>

      {/* Before the shelves, because a share closes and a shelf does not.
          Nothing renders when none is running — a heading over an empty
          space reads as something that failed to load. */}
      {shares.length > 0 && (
        <>
          <Text style={styles.dirTitle}>Buy a share</Text>
          <Text style={styles.dirBlurb}>{SHARE_BLURB}</Text>
          {shares.map((a) => (
            <ShareCard
              key={a.id}
              announcement={a}
              mine={requestedShares(a.id, requests)}
              onPress={() => onJoinShare(a)}
            />
          ))}
        </>
      )}

      <Text style={styles.dirTitle}>Shop by category</Text>

      <View style={styles.grid}>
        {CATEGORIES.map((c) => {
          const n = counts.get(c.key) ?? 0;
          const hasShare = shareCats.has(c.key);
          return (
            <Pressable
              key={c.key}
              onPress={() => onPick(c.key)}
              accessibilityRole="button"
              accessibilityLabel={
                hasShare && n === 0
                  ? `${c.label}, a share is open`
                  : `${c.label}, ${n} ${n === 1 ? 'item' : 'items'}`
              }
              style={({ pressed }) => [styles.cat, pressed && { opacity: 0.85 }]}>
              <View style={[styles.catTile, { backgroundColor: c.tint }]}>
                <Image
                  source={categoryIcon(c.icon)}
                  alt=""
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={styles.catImage}
                  contentFit="contain"
                />
              </View>
              <Text numberOfLines={1} style={styles.catLabel}>
                {c.label}
              </Text>
              {/* Honest about thin shelves. A shelf with no products but an
                  open share is not "Soon" — it has the most committing thing
                  in the shop on it. */}
              <Text
                style={[
                  styles.catCount,
                  n === 0 && { color: color.inkFaint },
                  hasShare && n === 0 && { color: color.clay },
                ]}>
                {n === 0 ? (hasShare ? 'Share' : 'Soon') : n}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

function ShelfHeader({
  icon,
  tint,
  title,
  count,
  onBack,
}: {
  icon?: string;
  tint?: string;
  title: string;
  count: number;
  onBack: () => void;
}) {
  return (
    <View style={styles.shelfHead}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel="All categories"
        hitSlop={12}
        style={styles.back}>
        <ChevronLeft size={19} color={color.ink} strokeWidth={2.6} />
      </Pressable>
      {!!icon && (
        <View style={[styles.shelfIcon, { backgroundColor: tint ?? color.surface2 }]}>
          <Image
            source={categoryIcon(icon)}
            alt=""
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{ width: 28, height: 28 }}
            contentFit="contain"
          />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.shelfTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.shelfCount}>
          {count} {count === 1 ? 'item' : 'items'}
        </Text>
      </View>
    </View>
  );
}

function StorePicker({
  open,
  value,
  onPick,
  onClose,
}: {
  open: boolean;
  value: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose}>
      <View style={styles.pickerBody}>
        <Text style={styles.sheetTitle}>Collect from</Text>
        <Text style={styles.sheetBody}>
          This sets what we can sell you. Some items are made at one store only.
        </Text>
        {STORES.map((s) => {
          const on = s.id === value;
          return (
            <Pressable
              key={s.id}
              onPress={() => onPick(s.id)}
              style={[styles.storeOption, on && styles.storeOptionOn]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.storeOptName, on && { color: color.brand }]}>{s.name}</Text>
                {!!s.area && <Text style={styles.storeOptArea}>{s.area}</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },

  header: {
    backgroundColor: color.brand,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    zIndex: 2,
  },
  storeBtn: { alignSelf: 'flex-start' },
  storeLabel: { ...type.label, color: 'rgba(255,255,255,0.85)' },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  storeName: { fontFamily: font.extrabold, fontSize: 18, color: '#fff', letterSpacing: -0.3 },
  search: {
    marginTop: space.md,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  searchInput: { flex: 1, fontFamily: font.medium, fontSize: 13, color: color.ink, height: '100%' },

  /* ── the directory ── */
  dirWrap: { paddingHorizontal: space.lg, paddingTop: space.lg },
  allRow: {
    height: 52,
    borderRadius: radius.chip,
    backgroundColor: color.brandWash,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
  },
  allText: { fontFamily: font.extrabold, fontSize: 15, color: color.brand },
  dirBlurb: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: -space.sm,
    marginBottom: space.md,
    lineHeight: 18,
  },
  dirTitle: { ...type.h2, color: color.ink, marginTop: space.xl, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cat: { width: '22.6%', alignItems: 'center', gap: 5, marginBottom: space.md },
  catTile: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  catImage: { width: '72%', height: '72%' },
  catLabel: { fontFamily: font.bold, fontSize: 11, color: color.ink, textAlign: 'center' },
  catCount: { fontFamily: font.semibold, fontSize: 10, color: color.inkDim, ...numeric },

  /* ── one shelf ── */
  shelfHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
  },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  shelfIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfTitle: { ...type.h2, color: color.ink },
  shelfCount: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, ...numeric },



  empty: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    textAlign: 'center',
    marginTop: space.xxl,
    lineHeight: 20,
  },

  pickerBody: { gap: space.sm },
  sheetTitle: { ...type.h2, color: color.ink },
  sheetBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginBottom: space.sm,
    lineHeight: 18,
  },
  storeOption: {
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    paddingHorizontal: space.lg,
    paddingVertical: 13,
    ...shadow.card,
  },
  storeOptionOn: { backgroundColor: color.brandWash },
  storeOptName: { fontFamily: font.bold, fontSize: 15, color: color.ink },
  storeOptArea: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 1 },
});
