/**
 * Product photographs, as a static map.
 *
 * `Product.image` holds a web path like `/products/hake.jpg`, which is what
 * the web build serves. React Native cannot use it: Metro resolves assets at
 * bundle time, so `require(product.image)` with a runtime string does not
 * work — the require has to be literal.
 *
 * Hence this map. The keys are the same paths the catalogue already carries,
 * so the catalogue stays the single source of truth about which product has a
 * photo and nothing has to be kept in step by hand except this list.
 *
 * Missing is a normal case, not an error — several products have no shot yet
 * and the UI falls back to a tinted category mark rather than a broken frame.
 */

import type { Image } from 'expo-image';
import type { ComponentProps } from 'react';

/**
 * Derived from the component rather than named directly: `require()` of an
 * asset returns a module id (a number) on native and an object on web, and
 * expo-image's accepted union is wider than react-native's. Taking the type
 * from the prop that consumes it means this cannot drift from either.
 */
type ImageSource = ComponentProps<typeof Image>['source'];

/* eslint-disable @typescript-eslint/no-require-imports --
   Metro resolves static assets through require(); an ESM import of a .jpg
   does not give the Image component a source it can resolve. */
const IMAGES: Record<string, ImageSource> = {
  '/products/hake.jpg': require('@/assets/products/hake.jpg'),
  '/products/titus.jpg': require('@/assets/products/titus.jpg'),
  '/products/mullet.jpg': require('@/assets/products/mullet.jpg'),
  '/products/turkey.jpg': require('@/assets/products/turkey.jpg'),
  '/products/beef.jpg': require('@/assets/products/beef.jpg'),
  '/products/goat.jpg': require('@/assets/products/goat.jpg'),
  '/products/eba.jpg': require('@/assets/products/eba.jpg'),
  '/products/amala.jpg': require('@/assets/products/amala.jpg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export function productImage(path?: string): ImageSource | undefined {
  return path ? IMAGES[path] : undefined;
}

/**
 * Category icons: the 3D set, keyed by the `icon` field on CATEGORIES.
 *
 * These replaced product photography in the category row. The photographs
 * were good, but the launcher had already moved to 3D objects and running
 * two visual registers in one app is the thing that makes it feel assembled
 * rather than designed.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- Metro resolves
   static assets through require(); a runtime string cannot be resolved. */
const CATEGORY_ICONS: Record<string, ImageSource> = {
  'cat-beef-exotic': require('@/assets/icons/cat-beef-exotic.png'),
  'cat-cow': require('@/assets/icons/cat-cow.png'),
  'cat-fish': require('@/assets/icons/cat-fish.png'),
  'cat-flour': require('@/assets/icons/cat-flour.png'),
  'cat-goat': require('@/assets/icons/cat-goat.png'),
  'cat-grain': require('@/assets/icons/cat-grain.png'),
  'cat-honey': require('@/assets/icons/cat-honey.png'),
  'cat-kitchen': require('@/assets/icons/cat-kitchen.png'),
  'cat-oil-spice': require('@/assets/icons/cat-oil-spice.png'),
  'cat-palm-oil': require('@/assets/icons/cat-palm-oil.png'),
  'cat-poultry': require('@/assets/icons/cat-poultry.png'),
  'cat-ram': require('@/assets/icons/cat-ram.png'),
  'cat-sausage': require('@/assets/icons/cat-sausage.png'),
  'cat-seafood': require('@/assets/icons/cat-seafood.png'),
  'cat-sheep': require('@/assets/icons/cat-sheep.png'),
  'cat-snacks': require('@/assets/icons/cat-snacks.png'),
  'cat-staples': require('@/assets/icons/cat-staples.png'),
  'cat-tuber': require('@/assets/icons/cat-tuber.png'),
  'cat-turkey': require('@/assets/icons/cat-turkey.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export function categoryIcon(icon: string): ImageSource | undefined {
  return CATEGORY_ICONS[icon];
}

/**
 * The launcher's 3D objects — the same set the home grid uses.
 *
 * Lifted out of the tile component once the wallet screen needed the wallet
 * and gift objects too: two require maps over one folder is how an asset
 * gets renamed in one place and silently disappears from the other.
 */
export type VerticalIcon =
  | 'fresh'
  | 'charge'
  | 'wifi'
  | 'ready'
  | 'events'
  | 'rewards'
  | 'wallet'
  | 'more';

/* eslint-disable @typescript-eslint/no-require-imports --
   Metro resolves static assets through require(); a runtime string cannot be
   resolved at bundle time. */
const VERTICAL_ICONS: Record<VerticalIcon, ImageSource> = {
  fresh: require('@/assets/icons/fresh.png'),
  charge: require('@/assets/icons/charge.png'),
  wifi: require('@/assets/icons/wifi.png'),
  ready: require('@/assets/icons/ready.png'),
  events: require('@/assets/icons/events.png'),
  rewards: require('@/assets/icons/rewards.png'),
  wallet: require('@/assets/icons/wallet.png'),
  more: require('@/assets/icons/more.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export function verticalIcon(icon: VerticalIcon): ImageSource {
  return VERTICAL_ICONS[icon];
}
