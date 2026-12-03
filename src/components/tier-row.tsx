import { ChevronRight, Medal } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TIER_SKIN } from '@/components/rewards-card';
import type { Tier } from '@/lib/types';
import { font, radius, space } from '@/theme/tokens';

/**
 * "Gold member", wearing gold.
 *
 * This row appeared twice — on Home and on You — and both times in brand
 * green with a green gift icon. Green is the shop's colour, not the
 * customer's: it told you FudFarmer made this row, which you already knew,
 * and said nothing about the one fact the row exists to carry.
 *
 * So the row takes the metal of whatever tier you are, and the icon is a
 * medal rather than a gift, because a gift is what the tier gives you and a
 * medal is what the tier IS. The gifts are listed one tap away.
 *
 * The medal is a dark metal disc with a bright glyph struck into it, not a
 * pale disc on a pale wash: a gold coin on a gold background is a gold
 * rectangle. Contrast figures are in TIER_SKIN.
 */
export function TierRow({
  tier,
  subtitle,
  onPress,
}: {
  tier: Tier;
  /** Second line, when the row needs one. Home says what is behind it. */
  subtitle?: string;
  onPress: () => void;
}) {
  const skin = TIER_SKIN[tier];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${tier} member.${subtitle ? ` ${subtitle}.` : ''} See your rewards.`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: skin.wash },
        pressed && { opacity: 0.85 },
      ]}>
      <View style={[styles.medal, { backgroundColor: skin.medal }]}>
        <Medal size={17} color={skin.glyph} strokeWidth={2.4} />
      </View>

      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: skin.ink }]}>{tier} member</Text>
        {!!subtitle && (
          <Text style={[styles.sub, { color: skin.ink }]} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>

      <ChevronRight size={16} color={skin.ink} strokeWidth={2.6} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.chip,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  medal: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: font.extrabold, fontSize: 15 },
  // The subtitle carries the tier's ink at reduced opacity rather than a
  // grey: a neutral grey next to a warm metal reads as a different family.
  sub: { fontFamily: font.medium, fontSize: 13, marginTop: 1, opacity: 0.8 },
});
