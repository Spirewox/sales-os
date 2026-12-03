import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { verticalIcon } from '@/lib/product-images';
import { TIERS, TIER_OF, tierProgress } from '@/lib/tiers';
import type { Tier } from '@/lib/types';
import { font, naira, numeric, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The tier card.
 *
 * The previous version was white text on gold, which does not work: gold is a
 * LIGHT metal. To make white readable on it the card had to be darkened with
 * a scrim, and gold dark enough for white text is not gold, it is olive. The
 * card was fighting its own colour.
 *
 * So the ink is dark and the metal stays bright. That is also how gold foil
 * actually looks — a light plate with dark engraving — and it means the
 * gradient can be as saturated as it likes without a single overlay. Every
 * stop clears 4.5:1 against the ink, worst case 5.65:1.
 *
 * One ink per tier, varied by weight and size. The old card used a second,
 * paler colour for secondary lines; on a metal that just reads as dirt.
 *
 * It lives on the Rewards screen and nowhere else. It was also the second
 * thing on the Wallet tab, which is a tab about money — a tier card there
 * interrupted the balance with something that is not a balance, and was the
 * card's third copy after Home's row and Rewards itself.
 *
 * It briefly folded its gifts away behind a toggle. That only made sense
 * while it was somewhere the gifts were a distraction; on the screen about
 * rewards, hiding the rewards behind a tap is the wrong trade.
 *
 * ONE GIFT SYMBOL. The 3D box in the corner is it. The gifts below are a
 * list, and a list marker that restates "gift" on every row — in the same
 * metaphor as the object already sitting above it — is decoration competing
 * with itself. They are dots.
 */

interface Skin {
  /** The plate: shadow, highlight, shadow across the diagonal. All light —
   *  the card is a metal catching the light, not a dark card with a tint. */
  sweep: readonly [string, string, string];
  /** The engraving. Every piece of text on the card uses this one colour. */
  ink: string;
  /** Pale background for a tier row on a cream screen (see tier-row). */
  wash: string;
  /** Dark disc for a medal or gift marker. */
  medal: string;
  /** The bright glyph struck into that disc. */
  glyph: string;
}

export const TIER_SKIN: Record<Tier, Skin> = {
  Bronze: {
    sweep: ['#e8b588', '#f6d6ba', '#d9a06c'],
    ink: '#4a2a0c',
    wash: '#f7ece1',
    medal: '#7d4318',
    glyph: '#ffd9b0',
  },
  Silver: {
    sweep: ['#dde4ec', '#f5f8fb', '#c9d3dd'],
    ink: '#2f353d',
    wash: '#eef1f5',
    medal: '#555f6b',
    glyph: '#f1f5f9',
  },
  Gold: {
    sweep: ['#f3d377', '#fdefc4', '#e6bc4c'],
    ink: '#4a3206',
    wash: '#fdf2d9',
    medal: '#8a5a08',
    glyph: '#ffe9a8',
  },
  Platinum: {
    sweep: ['#d7dee7', '#f1f4f8', '#c2cbd6'],
    ink: '#272c34',
    wash: '#ecf0f4',
    medal: '#3a424e',
    glyph: '#eaf0f7',
  },
};

export function RewardsCard({
  tier,
  totalSpent,
  totalOrders,
}: {
  tier: Tier;
  totalSpent: number;
  totalOrders: number;
}) {
  const skin = TIER_SKIN[tier];
  const def = TIER_OF[tier];
  const level = TIERS.findIndex((t) => t.key === tier) + 1;
  const { next, fraction, remaining } = tierProgress(totalSpent, totalOrders);

  return (
    <LinearGradient
      colors={skin.sweep}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}>
      {/* No scrim over this one. The object sits on the plate at full
          strength, cropped by the corner, and the text column below is held
          clear of it rather than being laid over it. */}
      <Image
        source={verticalIcon('rewards')}
        style={styles.object}
        contentFit="contain"
        accessibilityElementsHidden
        importantForAccessibility="no"
        alt=""
      />
      <View style={styles.hairline} pointerEvents="none" />

      <View style={styles.headRoom}>
        {/* The level, stated three ways: pips you can count, a number, and
            the name. Redundant on purpose — this is the one part of the app
            meant to be read in half a second. */}
        <View style={styles.pips}>
          {TIERS.map((t, i) => (
            <View
              key={t.key}
              style={[
                styles.pip,
                i < level
                  ? { backgroundColor: skin.ink, width: i === level - 1 ? 22 : 8 }
                  : { backgroundColor: 'rgba(0,0,0,0.16)' },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.levelLabel, { color: skin.ink }]}>
          LEVEL {level} OF {TIERS.length}
        </Text>

        <Text style={[styles.tier, { color: skin.ink }]}>{def.label}</Text>
      </View>

      {next ? (
          <>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${Math.max(5, fraction * 100)}%`, backgroundColor: skin.ink },
              ]}
            />
          </View>
          <Text style={[styles.toGo, { color: skin.ink }]}>
            {remaining && remaining.spend > 0
              ? `${naira(remaining.spend)} more to reach ${next.label}`
              : remaining && remaining.orders > 0
                ? `${remaining.orders} more ${remaining.orders === 1 ? 'order' : 'orders'} to reach ${next.label}`
                : `You have reached ${next.label}`}
          </Text>
        </>
      ) : (
        <Text style={[styles.toGo, { color: skin.ink }]}>
          Top of the ladder. Nothing above this one.
        </Text>
      )}

      {/* The actual rewards: things, not percentages. */}
      {def.gifts.length > 0 && (
        <View style={styles.gifts}>
          <Text style={[styles.giftsLabel, { color: skin.ink }]}>
            YOURS AS A {def.label.toUpperCase()} MEMBER
          </Text>
          {def.gifts.map((g) => (
            <View key={g} style={styles.giftRow}>
              <View style={[styles.giftDot, { backgroundColor: skin.medal }]} />
              <Text style={[styles.giftText, { color: skin.ink }]}>{g}</Text>
            </View>
          ))}
          <Text style={[styles.giftNote, { color: skin.ink }]}>
            Collect them with your next order at any shop.
          </Text>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 4,
    padding: space.xl,
    overflow: 'hidden',
    ...shadow.lift,
  },
  object: {
    position: 'absolute',
    right: -10,
    // The new cut-out is trimmed tight to the object, so a negative top
    // clipped the bow against the card edge rather than bleeding it.
    top: 2,
    width: 114,
    height: 114,
    transform: [{ rotate: '-8deg' }],
  },
  /** The lit edge a metal plate has. Light comes from somewhere. */
  hairline: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },

  // Only the level and the tier name sit beside the object, so only they are
  // held clear of it. Constraining the whole column squeezed the meter and
  // wrapped its caption for no reason.
  headRoom: { width: '64%' },

  pips: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pip: { width: 8, height: 8, borderRadius: 4 },
  levelLabel: { ...type.label, marginTop: space.sm },
  tier: {
    fontFamily: font.extrabold,
    fontSize: 36,
    letterSpacing: -1.4,
    marginTop: 2,
  },

  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.14)',
    overflow: 'hidden',
    marginTop: space.md,
    // Stops short of the object; the caption under it still runs full width,
    // which is what was wrapping before.
    width: '76%',
  },
  fill: { height: '100%', borderRadius: 4 },
  toGo: {
    fontFamily: font.bold,
    fontSize: 13,
    marginTop: space.sm,
    lineHeight: 18,
    ...numeric,
  },

  giftsLabel: { ...type.label, marginBottom: space.md },
  gifts: {
    marginTop: space.lg,
    // Frosted light, not a dark hole: the panel is part of the same plate.
    backgroundColor: 'rgba(255,255,255,0.38)',
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    padding: space.lg,
  },

  giftRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm },
  giftDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    // Sits on the first line's optical centre rather than the row's, so a
    // gift that wraps to two lines keeps its marker beside the first.
    marginTop: 7,
  },
  giftText: { flex: 1, fontFamily: font.bold, fontSize: 15, lineHeight: 19 },
  giftNote: { fontFamily: font.semibold, fontSize: 11, marginTop: space.xs },
});
