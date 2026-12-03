import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ShareCard } from '@/components/share-card';
import { ShareSheet } from '@/components/share-sheet';
import { useBottomRoom } from '@/components/cart-bar';
import { Sheet } from '@/components/sheet';
import { ProductCard } from '@/components/product-card';
import { ProductSheet } from '@/components/product-sheet';
import { PromoBanner } from '@/components/promo-rail';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { addQty, cartSnapshot, serverCartSnapshot, subscribeCart } from '@/lib/cart';
import {
  type Announcement,
  announcementsFor,
  requestedShares,
  serverSharesSnapshot,
  sharesSnapshot,
  subscribeShares,
} from '@/lib/announcements';
import { CATEGORIES, type Category, type ShelfItem, STORES, shelfFor } from '@/lib/catalog';
import { profileFor } from '@/lib/crm';
import {
  fulfilmentSnapshot,
  serverFulfilmentSnapshot,
  subscribeFulfilment,
} from '@/lib/fulfilment';
import { serverStoreSnapshot, setStore, storeSnapshot, subscribeStore } from '@/lib/prefs';
import { categoryIcon } from '@/lib/product-images';
import { type Promo, promosFor } from '@/lib/promos';
import {
  allOrders,
  frequentSkus,
  localOrdersSnapshot,
  serverLocalOrdersSnapshot,
  subscribeOrders,
} from '@/lib/orders';
import { MENU } from '@/lib/kitchen';
import { TIER_OF } from '@/lib/tiers';
import { color, font, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The shopfront.
 *
 * It opens on the products. That is the whole of this screen's design, and
 * it is a reversal: the shop used to open on a directory of nineteen
 * shelves, with every product one tap behind whichever one you picked.
 *
 * The directory was built to solve a real problem — a single scrolling row
 * of nineteen categories showed four and a half of them, so most of the shop
 * was invisible. Making every shelf visible at once fixed that, but it
 * answered it with a screen that sells nothing. You arrived at a shop and
 * were shown a contents page.
 *
 * So the categories became a filter instead of a gate. Every shelf is still
 * reachable and still named, in the order the business lists them, and each
 * chip still carries its count — the directory's information survives, it
 * just stopped standing in front of the thing it describes.
 *
 * The open shop is SECTIONED, the filtered shop is a plain grid. Browsing
 * and looking for something are different jobs: browsing wants a route
 * through the range — what sells, what you keep buying, what is cooked
 * today — while a search or a shelf wants every match in one undecorated
 * list. Sections in front of four search results would be furniture in the
 * way.
 *
 * Tier changes the price, never the shelf. Everyone sees the whole range;
 * the only thing that hides a product is location, because a ready meal made
 * at Alade genuinely cannot be collected in Ile-Ife — and even then it sinks
 * to the bottom rather than vanishing, because someone who searches for
 * amala and sees nothing assumes the app is broken.
 */
export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const { mode } = useSyncExternalStore(
    subscribeFulfilment,
    fulfilmentSnapshot,
    serverFulfilmentSnapshot
  );
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  // Held by id, not by object: the shelf is rebuilt whenever the store or the
  // basket changes, and a captured copy would go stale behind the sheet.
  const [openId, setOpenId] = useState<string | null>(null);

  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);
  const discount = profile ? TIER_OF[profile.tier].walletDiscountPct : 0;
  const store = STORES.find((s) => s.id === storeId) ?? STORES[0];

  const shelf = useMemo(() => shelfFor(storeId), [storeId]);

  // Shares live beside the meat they are a share OF. Someone filtered to Ram
  // is already thinking about ram; that is the moment the share is worth
  // showing. On 'all' they lead the grid, because a share closes and a shelf
  // does not.
  const shareRequests = useSyncExternalStore(
    subscribeShares,
    sharesSnapshot,
    serverSharesSnapshot
  );
  const shares = useMemo(
    () => announcementsFor(storeId).filter((a) => a.kind === 'share'),
    [storeId]
  );
  const searching = query.trim().length > 0;
  const shownShares = useMemo(() => {
    if (searching) return [];
    return category === 'all' ? shares : shares.filter((a) => a.category === category);
  }, [shares, category, searching]);

  const [joining, setJoining] = useState<Announcement | null>(null);
  const room = useBottomRoom();

  /** How many sellable items each shelf holds here, so a chip can be honest
   *  about whether it is worth tapping. */
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of shelf) {
      if (p.unavailableHere) continue;
      map.set(p.category, (map.get(p.category) ?? 0) + 1);
    }
    return map;
  }, [shelf]);

  /** A shelf with no products but an open share is not empty — it has the
   *  most committing thing in the shop on it. */
  const shareCats = useMemo(
    () => new Set(shares.map((a) => a.category).filter(Boolean) as Category[]),
    [shares]
  );

  /**
   * Prepared food is NOT a shelf in the fresh shop — see lib/catalog.ts. It
   * has its own vertical, its own screen and its own rules about which store
   * can cook it, so it gets its own section here and is cut out of the grid
   * rather than filed between the palm oil and the beef.
   */
  const MEAL_IDS = useMemo(() => new Set(MENU.map((m) => m.id)), []);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shelf
      .filter((p) => (!q && category !== 'all' ? p.category === category : true))
      // Searching reaches everything, including the kitchen: someone typing
      // "amala" wants the amala, not a lesson in how the range is organised.
      .filter((p) => (q || category !== 'all' ? true : !MEAL_IDS.has(p.id)))
      .filter((p) =>
        q ? p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) : true
      )
      .sort((a, b) => Number(a.unavailableHere) - Number(b.unavailableHere));
  }, [shelf, category, query, MEAL_IDS]);

  const sectioned = !searching && category === 'all';

  /** What the shop sells most of. Merchandising, and labelled as such. */
  const bestSellers = useMemo(
    () => (sectioned ? shelf.filter((p) => p.topSeller && !p.unavailableHere) : []),
    [shelf, sectioned]
  );

  /** The one rail built from this customer rather than from the shop. Empty
   *  for a new account by design — there is nothing honest to put in it.
   *
   *  Both sources. It read the CRM alone, so something bought in the app
   *  last week never counted towards "you buy this often" — the rail
   *  ignored the purchases the app itself was responsible for. */
  const localOrders = useSyncExternalStore(
    subscribeOrders,
    localOrdersSnapshot,
    serverLocalOrdersSnapshot
  );
  const orders = useMemo(
    () => (session ? allOrders(session.customerId, localOrders) : []),
    [session, localOrders]
  );
  const again = useMemo(() => {
    if (!sectioned) return [];
    const byId = new Map(shelf.map((p) => [p.sku, p]));
    return frequentSkus(orders)
      .map(({ sku }) => byId.get(sku))
      .filter((p): p is (typeof shelf)[number] => !!p && !p.unavailableHere)
      .slice(0, 8);
  }, [orders, shelf, sectioned]);

  /** Cooked here today. Empty at a store with no kitchen, which is most. */
  const meals = useMemo(
    () => (sectioned ? shelf.filter((p) => MEAL_IDS.has(p.id) && !p.unavailableHere) : []),
    [shelf, sectioned, MEAL_IDS]
  );

  const qtyFor = (id: string) => cart.find((l) => l.productId === id)?.qty ?? 0;
  const openItem = useMemo(() => shelf.find((p) => p.id === openId) ?? null, [shelf, openId]);
  const openCat = category !== 'all' ? CATEGORIES.find((c) => c.key === category) : null;

  /**
   * The grid, as rows of two with advertising cut in.
   *
   * FlatList's own numColumns cannot do this: every cell in a numColumns
   * list is the same width, so a full-bleed banner has no way to span the
   * pair. Pairing the products by hand and rendering one row per item is
   * what lets an ad be a row of its own.
   *
   * ADS GO BETWEEN ROWS, NEVER IN PLACE OF A PRODUCT. A banner occupying one
   * of the two slots leaves a hole beside it and teaches people that the
   * grid has gaps in it.
   */
  const promos = useMemo(() => promosFor(storeId), [storeId]);
  const rows = useMemo(() => {
    const pairs: Row[] = [];
    for (let i = 0; i < items.length; i += 2) {
      pairs.push({ kind: 'pair', key: items[i].id, items: items.slice(i, i + 2) });
    }

    // A filtered shelf is someone looking for one thing; cutting adverts
    // into four results is interrupting a search. Only the open grid
    // carries them, and never when searching.
    if (searching || category !== 'all' || promos.length === 0) return pairs;

    const out: (Row | Ad)[] = [];
    let next = 0;
    pairs.forEach((row, i) => {
      out.push(row);
      // Every third row, and only while there are promos left to show. No
      // repeats: the same card twice on one screen reads as a bug.
      if ((i + 1) % 3 === 0 && next < promos.length) {
        out.push({ kind: 'ad', key: `ad-${promos[next].id}`, promo: promos[next] });
        next += 1;
      }
    });
    return out;
  }, [items, promos, searching, category]);

  // Measured rather than guessed: two even columns at any phone width, and
  // the gutters stay on the 8-point grid.
  const cardWidth = (width - space.lg * 2 - space.md) / 2;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Pressable
          onPress={() => setStorePickerOpen(true)}
          accessibilityRole="button"
          style={styles.storeBtn}>
          {/* The shop still decides what is on the shelf — stock is per
              location — so this control matters either way. What changes is
              what the shop IS to this customer today: somewhere to walk to,
              or the kitchen the bag leaves from. A header that says COLLECT
              FROM to somebody who has chosen delivery is the app forgetting
              its own setting one screen later. */}
          <Text style={styles.storeLabel}>
            {mode === 'delivery' ? 'DELIVERED FROM' : 'COLLECT FROM'}
          </Text>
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

      <FilterRail
        value={category}
        counts={counts}
        shareCats={shareCats}
        onPick={(c) => {
          setQuery('');
          setCategory(c);
        }}
        onOpenAll={() => setFilterOpen(true)}
      />

      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        contentContainerStyle={{
          paddingHorizontal: space.lg,
          paddingBottom: room,
          gap: space.md,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            {/* Shares sit above the grid, never inside it: a ₦85,000
                commitment is not one of the products. */}
            {shownShares.length > 0 && (
              <View style={{ paddingTop: space.md }}>
                {/* The heading stays, the explanation does not: two lines of
                    it pushed the first product off the screen, which is the
                    one thing this layout exists to prevent. It now lives on
                    What's on, the screen devoted to shares. */}
                {category === 'all' && (
                  <Text style={[styles.sectionTitle, styles.standaloneTitle]}>Buy a share</Text>
                )}
                {shownShares.map((a) => (
                  <ShareCard
                    key={a.id}
                    announcement={a}
                    mine={requestedShares(a.id, shareRequests)}
                    onPress={() => setJoining(a)}
                  />
                ))}
              </View>
            )}

            {sectioned && (
              <>
                <ProductRail
                  title="Best sellers"
                  items={bestSellers}
                  qtyFor={qtyFor}
                  discount={discount}
                  onOpen={setOpenId}
                />
                <ProductRail
                  title="You buy this often"
                  items={again}
                  qtyFor={qtyFor}
                  discount={discount}
                  onOpen={setOpenId}
                />
                <ProductRail
                  title="From the kitchen"
                  caption={`Cooked at ${store.name} and collected there.`}
                  items={meals}
                  qtyFor={qtyFor}
                  discount={discount}
                  onOpen={setOpenId}
                  action={{ label: 'See the menu', onPress: () => router.push('/kitchen') }}
                />
              </>
            )}

            <View style={styles.countRow}>
              <Text style={styles.countText}>
                {searching
                  ? `${items.length} ${items.length === 1 ? 'result' : 'results'} for “${query.trim()}”`
                  : sectioned
                    ? `All fresh products · ${items.length} ${items.length === 1 ? 'item' : 'items'}`
                    : `${items.length} ${items.length === 1 ? 'item' : 'items'}${
                        openCat ? ` in ${openCat.label}` : ''
                      }`}
              </Text>
              {(searching || category !== 'all') && (
                <Pressable
                  onPress={() => {
                    setQuery('');
                    setCategory('all');
                  }}
                  accessibilityRole="button"
                  hitSlop={10}>
                  <Text style={styles.clearText}>Clear</Text>
                </Pressable>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {searching
              ? `Nothing matches “${query.trim()}”. Try a different word.`
              : `No ${openCat?.label.toLowerCase() ?? 'products'} at ${store.name} today.`}
          </Text>
        }
        renderItem={({ item: row }) =>
          row.kind === 'ad' ? (
            <PromoBanner promo={row.promo} />
          ) : (
            <View style={{ flexDirection: 'row', gap: space.md }}>
              {row.items.map((p) => (
                <ProductCard
                  key={p.id}
                  item={p}
                  qty={qtyFor(p.id)}
                  discount={discount}
                  width={cardWidth}
                  onAdd={(d) => addQty(p.id, d)}
                  onOpen={() => setOpenId(p.id)}
                />
              ))}
            </View>
          )
        }
      />

      <ProductSheet
        item={openItem}
        discount={discount}
        qty={openItem ? qtyFor(openItem.id) : 0}
        onClose={() => setOpenId(null)}
      />

      <CategorySheet
        open={filterOpen}
        value={category}
        counts={counts}
        shareCats={shareCats}
        onPick={(c) => {
          setQuery('');
          setCategory(c);
          setFilterOpen(false);
        }}
        onClose={() => setFilterOpen(false)}
      />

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

/**
 * A section of the open shop, as a horizontal rail.
 *
 * Rails rather than more grid, for the same reason the promo rail is one: a
 * stack of full-width sections pushes the range off the screen, and these
 * are routes INTO the range, not the range itself. The grid below is where
 * everything actually lives.
 *
 * Renders nothing at all when it has nothing. A heading over an empty strip
 * reads as something that failed to load, and two of these three are empty
 * for a new customer or a store without a kitchen.
 */
function ProductRail({
  title,
  caption,
  items,
  qtyFor,
  discount,
  action,
  onOpen,
}: {
  title: string;
  caption?: string;
  items: ShelfItem[];
  qtyFor: (id: string) => number;
  discount: number;
  action?: { label: string; onPress: () => void };
  onOpen: (id: string) => void;
}) {
  if (items.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {!!caption && <Text style={styles.sectionCaption}>{caption}</Text>}
        </View>
        {!!action && (
          <Pressable onPress={action.onPress} hitSlop={14} accessibilityRole="button">
            <Text style={styles.sectionAction}>{action.label}</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.railRow}>
        {items.map((p) => (
          <ProductCard
            key={p.id}
            item={p}
            qty={qtyFor(p.id)}
            discount={discount}
            width={RAIL_CARD}
            onAdd={(d) => addQty(p.id, d)}
            onOpen={() => onOpen(p.id)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

/** Narrower than a grid card on purpose: the next one has to be visible at
 *  the edge or nobody swipes it. */
const RAIL_CARD = 156;

/** One number for the space under every section heading, so a heading in a
 *  rail and a heading on its own cannot drift apart. */
const SECTION_GAP = space.md;

type Row = { kind: 'pair'; key: string; items: ShelfItem[] };
type Ad = { kind: 'ad'; key: string; promo: Promo };

/**
 * The category filter.
 *
 * Nineteen shelves do not fit across a phone, which is what killed the old
 * single row and produced the full-screen directory. A rail works here where
 * it did not there, for one reason: it is no longer the only way in. Nothing
 * is hidden behind it — the products are already on screen — so the rail
 * only has to be good at narrowing, and the button on its left opens all
 * nineteen at once for anyone who wants to look rather than scroll.
 *
 * Order is the business's own, not by count. Sorting by stock would make the
 * chips move between visits, and a filter whose items change places is one
 * people stop trusting.
 */
function FilterRail({
  value,
  counts,
  shareCats,
  onPick,
  onOpenAll,
}: {
  value: Category | 'all';
  counts: Map<string, number>;
  shareCats: Set<Category>;
  onPick: (c: Category | 'all') => void;
  onOpenAll: () => void;
}) {
  const total = [...counts.values()].reduce((a, b) => a + b, 0);

  return (
    <View style={styles.railWrap}>
      <Pressable
        onPress={onOpenAll}
        accessibilityRole="button"
        accessibilityLabel="All categories"
        style={({ pressed }) => [styles.railBtn, pressed && { opacity: 0.85 }]}>
        <SlidersHorizontal size={16} color={color.ink} strokeWidth={2.5} />
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}>
        <Chip
          label="All"
          count={total}
          on={value === 'all'}
          onPress={() => onPick('all')}
        />
        {CATEGORIES.map((c) => {
          const n = counts.get(c.key) ?? 0;
          return (
            <Chip
              key={c.key}
              label={c.label}
              icon={c.icon}
              count={n}
              share={n === 0 && shareCats.has(c.key)}
              on={value === c.key}
              onPress={() => onPick(c.key)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

function Chip({
  label,
  icon,
  count,
  share,
  on,
  onPress,
}: {
  label: string;
  icon?: string;
  count: number;
  share?: boolean;
  on: boolean;
  onPress: () => void;
}) {
  const empty = count === 0 && !share;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={
        share
          ? `${label}, a share is open`
          : `${label}, ${count} ${count === 1 ? 'item' : 'items'}`
      }
      style={({ pressed }) => [
        styles.chip,
        on && styles.chipOn,
        empty && !on && styles.chipEmpty,
        pressed && { opacity: 0.85 },
      ]}>
      {!!icon && (
        <Image
          source={categoryIcon(icon)}
          alt=""
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={styles.chipIcon}
          contentFit="contain"
        />
      )}
      <Text style={[styles.chipText, on && { color: '#fff' }]} numberOfLines={1}>
        {label}
      </Text>
      {/* Honest about thin shelves, exactly as the directory was. */}
      <Text
        style={[
          styles.chipCount,
          on && { color: 'rgba(255,255,255,0.8)' },
          share && !on && { color: color.clay },
        ]}>
        {share ? 'share' : count === 0 ? 'soon' : count}
      </Text>
    </Pressable>
  );
}

/** Every shelf at once, for picking rather than scrolling. The old
 *  directory's grid, kept — demoted from the front door to a drawer. */
function CategorySheet({
  open,
  value,
  counts,
  shareCats,
  onPick,
  onClose,
}: {
  open: boolean;
  value: Category | 'all';
  counts: Map<string, number>;
  shareCats: Set<Category>;
  onPick: (c: Category | 'all') => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} tall>
      <Text style={styles.sheetTitle}>Shop by category</Text>
      <Text style={styles.sheetBody}>
        Nineteen shelves, as the business keeps them. A count of “soon” means nothing is on that
        shelf at this store today.
      </Text>

      <Pressable
        onPress={() => onPick('all')}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.allRow,
          value === 'all' && styles.allRowOn,
          pressed && { opacity: 0.9 },
        ]}>
        <Text style={styles.allText}>Everything</Text>
        <Text style={styles.allCount}>
          {[...counts.values()].reduce((a, b) => a + b, 0)}
        </Text>
      </Pressable>

      <View style={styles.grid}>
        {CATEGORIES.map((c) => {
          const n = counts.get(c.key) ?? 0;
          const hasShare = shareCats.has(c.key);
          const on = value === c.key;
          return (
            <Pressable
              key={c.key}
              onPress={() => onPick(c.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={
                hasShare && n === 0
                  ? `${c.label}, a share is open`
                  : `${c.label}, ${n} ${n === 1 ? 'item' : 'items'}`
              }
              style={({ pressed }) => [styles.cat, pressed && { opacity: 0.85 }]}>
              <View
                style={[
                  styles.catTile,
                  { backgroundColor: c.tint },
                  on && styles.catTileOn,
                ]}>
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
    </Sheet>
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
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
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

  /* ── the filter rail ── */
  railWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.lg,
    paddingVertical: space.md,
  },
  railBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  rail: { gap: space.sm, paddingRight: space.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 13,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    ...shadow.card,
  },
  chipOn: { backgroundColor: color.brand, borderColor: color.brand },
  chipEmpty: { opacity: 0.55 },
  chipIcon: { width: 20, height: 20 },
  chipText: { fontFamily: font.bold, fontSize: 13, color: color.ink, letterSpacing: -0.2 },
  chipCount: { fontFamily: font.semibold, fontSize: 11, color: color.inkFaint, ...numeric },

  /* ── the grid ── */
  section: { marginBottom: space.lg },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.md,
    marginBottom: SECTION_GAP,
  },
  // Type only. The gap below a heading is layout, and baking it into the
  // text style is how "Buy a share" ended up flush against its card while
  // every rail had room: the rails got their gap from sectionHead, and the
  // standalone heading had nothing to get it from.
  sectionTitle: { ...type.h2, color: color.ink },
  standaloneTitle: { marginBottom: SECTION_GAP },
  sectionCaption: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    marginTop: 2,
  },
  sectionAction: { fontFamily: font.bold, fontSize: 13, color: color.brand },
  /* Breaks the page gutter so the rail scrolls edge to edge: the first card
     sits on the margin and the next bleeds off the right, which is what
     tells you there is more without a row of dots. */
  railRow: { gap: space.md, paddingRight: space.lg },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.sm,
    paddingBottom: space.md,
  },
  countText: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, ...numeric },
  clearText: { fontFamily: font.bold, fontSize: 11, color: color.brand },

  empty: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: space.xxl,
    lineHeight: 20,
  },

  /* ── the category sheet ── */
  allRow: {
    height: 52,
    borderRadius: radius.chip,
    backgroundColor: color.surface2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    marginTop: space.md,
    marginBottom: space.lg,
  },
  allRowOn: { backgroundColor: color.brandWash },
  allText: { fontFamily: font.extrabold, fontSize: 15, color: color.ink },
  allCount: { fontFamily: font.extrabold, fontSize: 15, color: color.inkDim, ...numeric },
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
  catTileOn: { borderWidth: 2, borderColor: color.brand },
  catImage: { width: '72%', height: '72%' },
  catLabel: { fontFamily: font.bold, fontSize: 11, color: color.ink, textAlign: 'center' },
  catCount: { fontFamily: font.semibold, fontSize: 10, color: color.inkDim, ...numeric },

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
