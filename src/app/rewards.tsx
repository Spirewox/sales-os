import { router } from 'expo-router';
import { Check, ChevronLeft, Gift, Lock } from 'lucide-react-native';
import { useMemo, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RewardsCard, TIER_SKIN } from '@/components/rewards-card';
import { serverSessionSnapshot, sessionSnapshot, subscribeSession } from '@/lib/auth';
import { profileFor } from '@/lib/crm';
import { deriveTier, TIERS, type TierDef } from '@/lib/tiers';
import { color, font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The whole ladder, not just the rung you are on.
 *
 * The wallet screen shows your tier and the gifts it carries. This screen
 * exists for the question that one raises and cannot answer: what is above
 * me, and what do I get there. A loyalty scheme that will not show you the
 * top rung is asking you to climb in the dark.
 *
 * Two deliberate choices:
 *
 *  - Every tier's gifts are listed, including the ones you have not reached.
 *    Hiding them would make the ladder a surprise, and a surprise you cannot
 *    plan for does not change what anyone buys.
 *
 *  - The qualifying rule is stated in full, in money and in orders. The CRM
 *    derives tiers from lifetime spend OR order count, whichever gets the
 *    customer further; leaving that implicit would make a promotion look
 *    arbitrary to the person it happened to.
 */
export default function RewardsScreen() {
  const insets = useSafeAreaInsets();
  const session = useSyncExternalStore(subscribeSession, sessionSnapshot, serverSessionSnapshot);
  const profile = useMemo(() => (session ? profileFor(session.customerId) : null), [session]);

  const spent = profile?.totalSpent ?? 0;
  const orders = profile?.totalOrders ?? 0;
  const current = profile?.tier ?? deriveTier(spent, orders);
  const currentIndex = TIERS.findIndex((t) => t.key === current);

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
        <Text style={styles.barTitle}>Rewards</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space.xxl }]}
        showsVerticalScrollIndicator={false}>
        <RewardsCard tier={current} totalSpent={spent} totalOrders={orders} />

        <View style={styles.stats}>
          <Stat label="SPENT WITH US" value={naira(spent)} />
          <View style={styles.statDivider} />
          <Stat label="ORDERS" value={String(orders)} />
        </View>

        <Text style={styles.section}>Every level</Text>
        {TIERS.map((t, i) => (
          <Rung
            key={t.key}
            tier={t}
            state={i < currentIndex ? 'passed' : i === currentIndex ? 'current' : 'locked'}
          />
        ))}

        <View style={styles.rules}>
          <Text style={styles.rulesTitle}>How you move up</Text>
          <Text style={styles.rulesBody}>
            You reach a level by total spend <Text style={styles.rulesStrong}>or</Text> by number
            of orders — whichever gets you there first. Buying little and often counts as much as
            buying a lot at once.
          </Text>
          <Text style={styles.rulesBody}>
            Levels are worked out from what you have bought from us, nothing else. You never go
            down a level.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function Rung({ tier: t, state }: { tier: TierDef; state: 'passed' | 'current' | 'locked' }) {
  const skin = TIER_SKIN[t.key];
  const locked = state === 'locked';

  // The qualifying line, in whichever terms actually apply to this rung.
  const requirement =
    t.minSpent === 0 && t.minOrders === 0
      ? 'Where everyone starts'
      : t.minOrders > 0
        ? `${naira(t.minSpent)} spent, or ${t.minOrders} orders`
        : `${naira(t.minSpent)} spent`;

  return (
    <View style={[styles.rung, state === 'current' && styles.rungCurrent]}>
      <View style={styles.rungHead}>
        <View style={[styles.medal, { backgroundColor: skin.medal }]}>
          {state === 'passed' ? (
            <Check size={15} color="#fff" strokeWidth={3.2} />
          ) : locked ? (
            <Lock size={14} color="#fff" strokeWidth={2.8} />
          ) : (
            <View style={[styles.medalDot, { backgroundColor: '#fff' }]} />
          )}
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[styles.rungName, locked && { color: color.inkDim }]}>{t.label}</Text>
          <Text style={styles.rungReq}>{requirement}</Text>
        </View>

        {state === 'current' && (
          <View style={styles.youAre}>
            <Text style={styles.youAreText}>YOU</Text>
          </View>
        )}
      </View>

      <View style={styles.rungGifts}>
        {t.gifts.map((g) => (
          <View key={g} style={styles.giftRow}>
            <Gift
              size={13}
              color={locked ? color.inkFaint : color.brand}
              strokeWidth={2.6}
            />
            <Text style={[styles.giftText, locked && { color: color.inkDim }]}>{g}</Text>
          </View>
        ))}
        {/* The wallet discount is a price, not a gift, so it sits under them
            rather than among them — see the rewards card. Free delivery is
            the same kind of thing and joins the same line rather than
            starting a third list under a rung that already has two. */}
        <Text style={styles.rungPrice}>
          {t.walletDiscountPct}% off everything paid from your wallet
          {t.freeDelivery ? ', and free delivery on every order' : ''}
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

  body: { paddingHorizontal: space.lg, paddingTop: space.sm },

  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.xl,
    marginTop: space.md,
    ...shadow.card,
  },
  // The rule needs air on both sides or it stops reading as a divider and
  // starts reading as a mark attached to the column on its right, which is
  // what it was doing with the second column hard against it.
  statDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: color.line,
    marginHorizontal: space.xl,
  },
  statLabel: { ...type.label, color: color.inkFaint },
  statValue: {
    fontFamily: font.extrabold,
    fontSize: 24,
    letterSpacing: -0.7,
    color: color.ink,
    marginTop: 4,
    ...numeric,
  },

  section: { ...type.h2, color: color.ink, marginTop: space.xl, marginBottom: space.md },

  rung: {
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.sm,
    ...shadow.card,
  },
  rungCurrent: { borderWidth: 2, borderColor: color.brand },
  rungHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  medal: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalDot: { width: 10, height: 10, borderRadius: 5 },
  rungName: { fontFamily: font.extrabold, fontSize: 15, color: color.ink },
  rungReq: { fontFamily: font.semibold, fontSize: 11, color: color.inkDim, marginTop: 2, ...numeric },
  youAre: {
    backgroundColor: color.brand,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  youAreText: { fontFamily: font.extrabold, fontSize: 10, color: '#fff', letterSpacing: 0.8 },

  rungGifts: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.line,
    gap: 6,
  },
  giftRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  giftText: { flex: 1, fontFamily: font.bold, fontSize: 13, color: color.ink },
  rungPrice: { fontFamily: font.medium, fontSize: 11, color: color.inkDim, marginTop: 2 },

  rules: {
    backgroundColor: color.surface2,
    borderRadius: radius.card,
    padding: space.lg,
    marginTop: space.lg,
    gap: space.sm,
  },
  rulesTitle: { fontFamily: font.bold, fontSize: 13, color: color.ink },
  rulesBody: { fontFamily: font.medium, fontSize: 13, color: color.inkDim, lineHeight: 19 },
  rulesStrong: { fontFamily: font.extrabold, color: color.ink },
});
