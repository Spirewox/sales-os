import { ChevronRight, Clock } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type Announcement, daysLeft } from '@/lib/announcements';
import { color, font, naira, numeric, radius, shadow, space } from '@/theme/tokens';

/**
 * A share, summarised.
 *
 * Deliberately small. The full thing — what a share yields, when it is cut,
 * how many are gone, how many you want — is a lot to put on a shelf someone
 * is scrolling past, and a share is a ₦48,000 commitment that deserves a
 * screen of its own rather than a corner of a browse view. So this card
 * carries only what decides whether to look closer: which animal, what a
 * share costs, how many are left and how long you have. Everything else is
 * one tap away in the sheet.
 *
 * It must also not read as a product. A product row has a price and an ADD
 * button and goes in the basket; this has a chevron, because what happens
 * next is a conversation, not a purchase.
 */
export function ShareCard({
  announcement: a,
  mine,
  onPress,
}: {
  announcement: Announcement;
  /** Shares this customer has already asked for. */
  mine: number;
  onPress: () => void;
}) {
  const left = a.sharesLeft ?? 0;
  const total = a.totalShares ?? 0;
  const closes = daysLeft(a.endsOn);
  const gone = left <= 0;
  const scarce = total > 0 && left / total <= 0.25;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${a.title}. ${naira(a.pricePerShare ?? 0)} a share. ${
        gone ? 'All taken' : `${left} of ${total} left`
      }. See the share.`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}>
      <Text style={styles.emoji}>{a.emoji}</Text>

      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{a.title}</Text>
        <Text style={styles.price}>
          {naira(a.pricePerShare ?? 0)} a share
          {!!a.yieldPerShare && (
            <Text style={styles.yield}> · {a.yieldPerShare}</Text>
          )}
        </Text>

        <View style={styles.meta}>
          <Text style={[styles.left, scarce && !gone && { color: color.clay }]}>
            {gone ? 'All taken' : `${left} of ${total} left`}
          </Text>
          {!gone && (
            <View style={styles.chip}>
              <Clock size={10} color={color.inkDim} strokeWidth={2.8} />
              <Text style={styles.chipText}>
                {closes === 0 ? 'Closes today' : `${closes}${closes === 1 ? ' day' : ' days'}`}
              </Text>
            </View>
          )}
          {mine > 0 && (
            <View style={[styles.chip, styles.mineChip]}>
              <Text style={[styles.chipText, { color: color.warn }]}>
                {mine} asked for
              </Text>
            </View>
          )}
        </View>
      </View>

      <ChevronRight
        size={18}
        color={color.inkFaint}
        strokeWidth={2.6}
        style={{ alignSelf: 'center' }}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // An icon beside a multi-line block aligns to the FIRST line, not to the
  // block's centre. Centred, the emoji floated beside the second line with
  // nothing to relate to, and the card read as two things that happened to
  // be adjacent rather than one thing with a picture of itself.
  //
  // The chevron is the exception and keeps itself centred: it refers to the
  // whole card, not to the title.
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    backgroundColor: color.surface,
    borderRadius: radius.card,
    padding: space.lg,
    marginBottom: space.sm,
    ...shadow.card,
  },
  emoji: { fontSize: 36, marginTop: -2 },
  title: { fontFamily: font.extrabold, fontSize: 15, color: color.ink, letterSpacing: -0.3 },
  price: { fontFamily: font.semibold, fontSize: 13, color: color.inkDim, marginTop: 2, ...numeric },
  yield: { fontFamily: font.medium, color: color.inkFaint },

  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  left: { fontFamily: font.bold, fontSize: 11, color: color.inkDim, ...numeric },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: color.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  mineChip: { backgroundColor: color.amberWash },
  chipText: { fontFamily: font.bold, fontSize: 10, color: color.inkDim },
});

/** Kept out of the card so the section heading can use the same voice. */
export const SHARE_BLURB =
  'One animal, split between buyers. Cut to order and bagged for each share.';
