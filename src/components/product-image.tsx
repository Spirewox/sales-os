import { StyleSheet, View, type DimensionValue } from 'react-native';

import { Image } from 'expo-image';

import { CATEGORIES, type Category } from '@/lib/catalog';
import { categoryIcon, productImage } from '@/lib/product-images';
import { color, radius } from '@/theme/tokens';

/**
 * A product's photo, or the next best thing.
 *
 * Several products have no shot yet. Rather than a broken frame or an empty
 * grey box, the fallback is the category's own tint and 3D icon, which at
 * least tells you it is fish and not beef and keeps the shelf reading as a
 * palette instead of a list of holes.
 *
 * `frameStyle` is for the grid card, which bleeds the photo to the card's
 * own edges and lets the card do the clipping. The fallback has to take the
 * same shape, or a product with no shot would be the only one on the shelf
 * with rounded corners. Its type is the handful of keys that mean the same
 * thing to a View and an Image — the two branches below are different
 * elements, and a full ViewStyle does not fit an Image.
 */
type Frame = {
  width?: DimensionValue;
  height?: DimensionValue;
  aspectRatio?: number;
  borderRadius?: number;
};

export function ProductImage({
  image,
  category,
  size = 64,
  frameStyle,
}: {
  image?: string;
  category: Category;
  size?: number;
  frameStyle?: Frame;
}) {
  const src = productImage(image);
  const cat = CATEGORIES.find((c) => c.key === category);

  if (!src) {
    return (
      <View
        style={[
          styles.frame,
          { width: size, height: size, backgroundColor: cat?.tint ?? color.surface2 },
          frameStyle,
        ]}>
        <Image
          source={categoryIcon(cat?.icon ?? '')}
          alt=""
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={{ width: size * 0.66, height: size * 0.66 }}
          contentFit="contain"
        />
      </View>
    );
  }

  return (
    <Image
      source={src}
      // Decorative, deliberately. Every caller renders the product's name
      // immediately beside it, so a label here would make a screen reader
      // announce the same thing twice.
      alt=""
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[styles.frame, { width: size, height: size }, frameStyle]}
      contentFit="cover"
      transition={120}
    />
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface2,
    overflow: 'hidden',
  },
});
