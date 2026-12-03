import { StyleSheet, View } from 'react-native';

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
 */
export function ProductImage({
  image,
  category,
  size = 64,
}: {
  image?: string;
  category: Category;
  size?: number;
}) {
  const src = productImage(image);
  const cat = CATEGORIES.find((c) => c.key === category);

  if (!src) {
    return (
      <View
        style={[
          styles.frame,
          { width: size, height: size, backgroundColor: cat?.tint ?? color.surface2 },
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
      style={[styles.frame, { width: size, height: size }]}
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
