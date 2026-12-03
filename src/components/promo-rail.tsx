import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Promo } from '@/lib/promos';
import { productImage, verticalIcon } from '@/lib/product-images';
import { color, font, radius, shadow, space, type } from '@/theme/tokens';

/**
 * The advertising rail.
 *
 * A horizontal row rather than a stack, because these compete with the
 * shopping below them and a stack of four full-width banners would push the
 * things people actually came for off the screen.
 *
 * Cards are 82% of the screen wide and snap. The next card is deliberately
 * visible at the edge: a carousel whose cards fill the width looks like a
 * single banner, and nobody swipes a banner.
 *
 * A card with somewhere to go is pressable and carries a call to action. A
 * card for something that does not exist yet carries a badge and is not
 * pressable at all — see lib/promos.ts.
 *
 * The same card is exported as `PromoBanner` for the shopfront, which runs
 * them full-width between rows of products rather than side by side. One
 * implementation on purpose: two copies of this card would disagree about
 * the badge-versus-call-to-action rule within a month, and that rule is the
 * one that stops the app advertising something you cannot reach.
 */
const CARD = Math.round(Dimensions.get('window').width * 0.82);
const GAP = 12;

export function PromoRail({ promos }: { promos: Promo[] }) {
  // Nothing on is a real state, and an empty rail with a heading over it
  // reads as something failing to load.
  if (promos.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="fast"
      snapToInterval={CARD + GAP}
      snapToAlignment="start"
      contentContainerStyle={styles.rail}>
      {promos.map((p) => (
        <PromoCard key={p.id} promo={p} />
      ))}
    </ScrollView>
  );
}

/** Full-width, for slotting between rows of a product grid. */
export function PromoBanner({ promo }: { promo: Promo }) {
  return <PromoCard promo={promo} full />;
}

function PromoCard({ promo: p, full }: { promo: Promo; full?: boolean }) {
  const art = (
    <View style={styles.art}>
      {p.image ? (
        <Image
          source={productImage(p.image)}
          style={styles.photo}
          contentFit="cover"
          accessibilityElementsHidden
          importantForAccessibility="no"
          alt=""
        />
      ) : p.icon ? (
        <Image
          source={verticalIcon(p.icon)}
          style={styles.object}
          contentFit="contain"
          accessibilityElementsHidden
          importantForAccessibility="no"
          alt=""
        />
      ) : (
        <Text style={styles.emoji}>{p.emoji}</Text>
      )}
    </View>
  );

  const body = (
    <>
      <View style={{ flex: 1 }}>
        <Text style={[styles.kicker, { color: p.ink }]} numberOfLines={1}>
          {p.kicker}
        </Text>
        <Text style={[styles.title, { color: p.ink }]} numberOfLines={2}>
          {p.title}
        </Text>
        <Text style={[styles.line, { color: p.ink }]} numberOfLines={2}>
          {p.line}
        </Text>

        {p.href ? (
          <View style={styles.ctaRow}>
            <Text style={[styles.cta, { color: p.ink }]}>{p.cta}</Text>
            <ArrowRight size={14} color={p.ink} strokeWidth={2.8} />
          </View>
        ) : (
          !!p.badge && (
            <View style={[styles.badge, { borderColor: p.ink }]}>
              <Text style={[styles.badgeText, { color: p.ink }]}>{p.badge}</Text>
            </View>
          )
        )}
      </View>
      {art}
    </>
  );

  const shape = [styles.card, full && styles.full, { backgroundColor: p.tint }];

  if (!p.href) {
    return <View style={shape}>{body}</View>;
  }

  return (
    <Pressable
      onPress={() => router.push(p.href as Href)}
      accessibilityRole="button"
      accessibilityLabel={`${p.kicker}. ${p.title}. ${p.line}. ${p.cta}.`}
      style={({ pressed }) => [...shape, pressed && { opacity: 0.88 }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rail: { paddingHorizontal: space.lg, gap: GAP },
  card: {
    width: CARD,
    minHeight: 132,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.card,
    padding: space.lg,
    ...shadow.card,
  },

  full: { width: '100%', minHeight: 124 },
  kicker: { ...type.label, opacity: 0.75 },
  title: { fontFamily: font.extrabold, fontSize: 17, letterSpacing: -0.4, marginTop: 4 },
  line: { fontFamily: font.semibold, fontSize: 13, marginTop: 3, lineHeight: 18, opacity: 0.9 },
  ctaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: space.sm },
  cta: { fontFamily: font.extrabold, fontSize: 13 },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: space.sm,
    opacity: 0.7,
  },
  badgeText: { fontFamily: font.extrabold, fontSize: 10, letterSpacing: 0.4 },

  art: { width: 86, height: 86, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 86, height: 86, borderRadius: radius.chip, backgroundColor: color.surface2 },
  object: { width: 86, height: 86 },
  emoji: { fontSize: 50 },
});
