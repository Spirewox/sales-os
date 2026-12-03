import { router } from 'expo-router';
import {
  CalendarDays,
  ChevronLeft,
  Clock,
  Tag,
} from 'lucide-react-native';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SHARE_BLURB } from '@/components/share-card';
import { ShareSheet } from '@/components/share-sheet';
import {
  type Announcement,
  ANNOUNCEMENTS,
  announcementsFor,
  daysLeft,
  requestedShares,
  serverSharesSnapshot,
  type ShareRequest,
  sharesSnapshot,
  subscribeShares,
} from '@/lib/announcements';
import { STORE_OF } from '@/lib/catalog';
import { serverStoreSnapshot, storeSnapshot, subscribeStore } from '@/lib/prefs';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * What is on at your shop.
 *
 * Two kinds of thing, one list, because to a customer they are the same
 * question — "is there anything on, and when does it end":
 *
 *   A SHARE is a whole animal split between buyers. Slots are finite and
 *   there is a collection date, so it is a commitment. Joining one is a
 *   REQUEST that staff confirm and take payment for; the slot is not yours
 *   until they do, and every piece of copy here says so rather than letting
 *   someone turn up on collection day expecting meat.
 *
 *   A SALE is a price cut for a window. Nothing to reserve, so the only
 *   action is to go and shop.
 *
 * Both are scoped to the shop you collect from. A cow share running in Lagos
 * is not an offer to someone in Ile-Ife, and showing it would be a lie by
 * omission the first time they tried to join.
 */
export default function WhatsOnScreen() {
  const insets = useSafeAreaInsets();
  const storeId = useSyncExternalStore(subscribeStore, storeSnapshot, serverStoreSnapshot);
  const requests = useSyncExternalStore(subscribeShares, sharesSnapshot, serverSharesSnapshot);
  const [joining, setJoining] = useState<Announcement | null>(null);

  const store = STORE_OF[storeId];
  const live = useMemo(() => announcementsFor(storeId), [storeId]);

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
        <View style={{ flex: 1 }}>
          <Text style={styles.barTitle}>What&rsquo;s on</Text>
          {!!store && <Text style={styles.barSub}>At {store.name}</Text>}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xxl }]}
        showsVerticalScrollIndicator={false}>
        {live.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing on right now</Text>
            <Text style={styles.emptyBody}>
              Shares and sales come and go. When one opens at {store?.name ?? 'your shop'}, it
              shows here.
            </Text>
          </View>
        ) : (
          <>
          {/* Moved here from the shopfront, where it sat above the products
              and pushed them off the screen. This is the screen about
              shares, so it is where explaining one belongs. */}
          {live.some((a) => a.kind === 'share') && (
            <Text style={styles.shareBlurb}>{SHARE_BLURB}</Text>
          )}
          {live.map((a) =>
            a.kind === 'share' ? (
              <ShareCard
                key={a.id}
                announcement={a}
                mine={requestedShares(a.id, requests)}
                onJoin={() => setJoining(a)}
              />
            ) : (
              <SaleCard key={a.id} announcement={a} />
            )
          )}
          </>
        )}

        {requests.length > 0 && (
          <>
            <Text style={styles.section}>Your share requests</Text>
            {requests.map((r) => (
              <RequestRow key={r.id} request={r} />
            ))}
          </>
        )}
      </ScrollView>

      {!!joining && (
        <ShareSheet
          announcement={joining}
          alreadyMine={requestedShares(joining.id, requests)}
          onClose={() => setJoining(null)}
        />
      )}
    </View>
  );
}

/* ─────────── share ─────────── */

function ShareCard({
  announcement: a,
  mine,
  onJoin,
}: {
  announcement: Announcement;
  mine: number;
  onJoin: () => void;
}) {
  const left = a.sharesLeft ?? 0;
  const total = a.totalShares ?? 0;
  const taken = total - left;
  const closes = daysLeft(a.endsOn);
  // Under a quarter left is worth saying out loud; a progress bar alone does
  // not read as urgency on a card someone is scrolling past.
  const scarce = total > 0 && left / total <= 0.25;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.emoji}>{a.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{a.title}</Text>
          <Text style={styles.cardBlurb}>{a.blurb}</Text>
        </View>
      </View>

      <View style={styles.facts}>
        <Fact label="A SHARE COSTS" value={naira(a.pricePerShare ?? 0)} />
        <Fact label="YOU GET" value={a.yieldPerShare ?? '—'} />
      </View>

      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${total ? (taken / total) * 100 : 0}%` },
            scarce && { backgroundColor: color.clay },
          ]}
        />
      </View>
      <Text style={[styles.left, scarce && { color: color.clay }]}>
        {left} of {total} shares left
      </Text>

      <View style={styles.meta}>
        <Chip
          icon={Clock}
          label={closes === 0 ? 'Closes today' : `${closes} ${closes === 1 ? 'day' : 'days'} to join`}
        />
        {!!a.collectionOn && (
          <Chip
            icon={CalendarDays}
            label={`Collect ${new Date(a.collectionOn).toLocaleDateString('en-NG', {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}`}
          />
        )}
      </View>

      {mine > 0 && (
        <Text style={styles.mine}>
          You have asked for {mine} {mine === 1 ? 'share' : 'shares'}. We will confirm it.
        </Text>
      )}

      <Pressable
        onPress={onJoin}
        disabled={left <= 0}
        accessibilityRole="button"
        accessibilityState={{ disabled: left <= 0 }}
        style={({ pressed }) => [
          styles.cta,
          left <= 0 && styles.ctaOff,
          pressed && { opacity: 0.9 },
        ]}>
        <Text style={[styles.ctaText, left <= 0 && { color: color.inkDim }]}>
          {left <= 0 ? 'Fully taken' : mine > 0 ? 'Ask for another share' : 'Ask for a share'}
        </Text>
      </Pressable>
    </View>
  );
}

function SaleCard({ announcement: a }: { announcement: Announcement }) {
  const closes = daysLeft(a.endsOn);
  return (
    <View style={[styles.card, styles.saleCard]}>
      <View style={styles.cardHead}>
        <Text style={styles.emoji}>{a.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{a.title}</Text>
          <Text style={styles.cardBlurb}>{a.blurb}</Text>
        </View>
      </View>

      <View style={styles.meta}>
        <Chip icon={Tag} label={a.discountPct ? `${a.discountPct}% off` : 'On offer'} />
        <Chip
          icon={Clock}
          label={closes === 0 ? 'Ends today' : `${closes} ${closes === 1 ? 'day' : 'days'} left`}
        />
      </View>

      {/* Nothing to reserve on a sale — the only useful action is to go and
          buy, so that is the only button. */}
      <Pressable
        onPress={() => router.push('/shop')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]}>
        <Text style={styles.ctaText}>Shop the sale</Text>
      </Pressable>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

function Chip({ icon: Icon, label }: { icon: typeof Clock; label: string }) {
  return (
    <View style={styles.chip}>
      <Icon size={12} color={color.inkDim} strokeWidth={2.6} />
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

function RequestRow({ request: r }: { request: ShareRequest }) {
  const a = useMemo(
    // The full list, not announcementsFor(): a request outlives the window
    // it was made in, and filtering by store and date would drop the row the
    // moment the share closed — which is exactly when someone checks it.
    () => ANNOUNCEMENTS.find((x) => x.id === r.announcementId),
    [r.announcementId]
  );
  const tone =
    r.status === 'confirmed'
      ? { fg: color.brand, bg: color.brandWash }
      : r.status === 'declined'
        ? { fg: color.clay, bg: color.clayWash }
        : { fg: color.warn, bg: color.amberWash };

  return (
    <View style={styles.request}>
      <View style={{ flex: 1 }}>
        <Text style={styles.requestTitle}>{a?.title ?? 'Share'}</Text>
        <Text style={styles.requestMeta}>
          {r.shares} {r.shares === 1 ? 'share' : 'shares'} ·{' '}
          {new Date(r.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}
          {/* Whether the money has left the wallet is the first thing anyone
              checking this row wants to know, and it is not the same question
              as whether the share is confirmed. */}
          {r.paid !== undefined ? ` · ${naira(r.paid)} paid` : ' · not paid yet'}
        </Text>
      </View>
      <View style={[styles.status, { backgroundColor: tone.bg }]}>
        <Text style={[styles.statusText, { color: tone.fg }]}>
          {r.status === 'requested' ? 'Awaiting confirmation' : r.status}
        </Text>
      </View>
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
  barSub: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim },

  shareBlurb: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    lineHeight: 18,
    marginBottom: space.md,
  },
  body: { paddingHorizontal: space.lg, paddingTop: space.sm },

  empty: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xxl,
    alignItems: 'center',
    ...shadow.card,
  },
  emptyTitle: { fontFamily: font.extrabold, fontSize: 15, color: color.ink },
  emptyBody: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },

  card: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    marginBottom: space.md,
    ...shadow.card,
  },
  saleCard: { backgroundColor: color.brandWash },
  cardHead: { flexDirection: 'row', gap: space.md },
  emoji: { fontSize: 30 },
  cardTitle: { ...type.h2, color: color.ink },
  cardBlurb: {
    fontFamily: font.medium,
    fontSize: 13,
    color: color.inkDim,
    marginTop: 2,
    lineHeight: 18,
  },

  facts: { flexDirection: 'row', gap: space.lg, marginTop: space.lg },
  factLabel: { ...type.label, color: color.inkFaint },
  factValue: { fontFamily: font.extrabold, fontSize: 15, color: color.ink, marginTop: 4, ...numeric },

  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: color.surface2,
    overflow: 'hidden',
    marginTop: space.lg,
  },
  fill: { height: '100%', borderRadius: 4, backgroundColor: color.brand },
  left: { fontFamily: font.bold, fontSize: 13, color: color.inkDim, marginTop: space.sm, ...numeric },

  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { fontFamily: font.bold, fontSize: 11, color: color.inkDim },

  mine: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: space.md },

  cta: {
    marginTop: space.lg,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaOff: { backgroundColor: color.surface2 },
  ctaText: { fontFamily: font.extrabold, fontSize: 14, color: '#fff' },

  section: { ...type.h2, color: color.ink, marginTop: space.lg, marginBottom: space.md },
  request: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    padding: 13,
    marginBottom: space.sm,
    ...shadow.card,
  },
  requestTitle: { fontFamily: font.bold, fontSize: 14, color: color.ink },
  requestMeta: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2 },
  status: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
  statusText: { fontFamily: font.extrabold, fontSize: 10 },

  sheetTitle: { ...type.h1, color: color.ink },
  sheetBlurb: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, marginTop: 2 },

  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginTop: space.xl },
  step: {
    width: 52,
    height: 52,
    borderRadius: 4,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  count: { flex: 1, alignItems: 'center' },
  countValue: { fontFamily: font.extrabold, fontSize: 28, color: color.ink, ...numeric },
  countLabel: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim },
  capped: { fontFamily: font.bold, fontSize: 11, color: color.warn, marginTop: space.md },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xl,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  totalLabel: { ...type.h2, color: color.ink },
  totalValue: { fontFamily: font.extrabold, fontSize: 24, color: color.ink, ...numeric },

  send: {
    marginTop: space.lg,
    height: 54,
    borderRadius: radius.pill,
    backgroundColor: color.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  sendText: { fontFamily: font.extrabold, fontSize: 15, color: '#fff' },
  fine: {
    fontFamily: font.medium,
    fontSize: 11,
    color: color.inkDim,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: space.md,
  },
});
