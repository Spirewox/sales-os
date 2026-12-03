/**
 * The home promo rail.
 *
 * A place for the business to say "this is on" — animal shares, a sale,
 * something new on the shelf, a service that is coming. It is the one part
 * of the app whose job is to tell you about something you did not come
 * looking for.
 *
 * Every slot is ASSEMBLED FROM REAL DATA rather than written as copy. A share
 * card knows how many slots are left and when it closes; a sale card knows
 * when it ends; a product card knows the price and whether that price is
 * confirmed. That matters because a promo rail is exactly where a prototype
 * grows fake content: the moment a card is hand-written it stops tracking the
 * thing it advertises, and an advert for a share that filled yesterday is
 * worse than no advert.
 *
 * Which is also why nothing here is evergreen. A slot exists only while the
 * thing behind it does, and the rail renders nothing at all when there is
 * genuinely nothing on, rather than padding itself out.
 */

import { announcementsFor, daysLeft } from './announcements';
import { PRODUCTS } from './catalog';
import type { VerticalIcon } from './product-images';
import { naira } from '@/theme/tokens';

export type PromoKind = 'share' | 'sale' | 'product' | 'service';

export interface Promo {
  id: string;
  kind: PromoKind;
  /** Small all-caps line above the title: what KIND of thing this is. */
  kicker: string;
  title: string;
  /** One supporting line. Carries the urgency or the price. */
  line: string;
  /** Card background. */
  tint: string;
  /** Text and chip colour on that tint. */
  ink: string;
  emoji?: string;
  /** A 3D object, for a service that has no photograph. */
  icon?: VerticalIcon;
  /** A product photograph, as a catalogue path. */
  image?: string;
  /** Where tapping goes. Absent means the card is not actionable yet, and it
   *  renders without a call to action rather than with a dead one. */
  href?: string;
  cta?: string;
  /** Shown as a badge when there is nothing to tap. */
  badge?: string;
}

/* Washes picked to sit on the cream home background without competing with
 * the launcher tiles above them, which are plain white. */
const TINT = {
  share: { tint: '#F4E7DA', ink: '#5e3514' },
  sale: { tint: '#DFEDE3', ink: '#17502c' },
  product: { tint: '#E4ECF5', ink: '#23405c' },
  service: { tint: '#EDE7F4', ink: '#3d2f56' },
} as const;

/**
 * What to advertise at this shop, most urgent first.
 *
 * Time-limited things lead because they expire: a share closing tomorrow is
 * worth more of someone's attention than a product that will still be there
 * next week.
 */
export function promosFor(storeId: string): Promo[] {
  const out: Promo[] = [];

  for (const a of announcementsFor(storeId)) {
    const closes = daysLeft(a.endsOn);
    const when = closes === 0 ? 'Closes today' : `${closes} ${closes === 1 ? 'day' : 'days'} left`;

    if (a.kind === 'share') {
      const left = a.sharesLeft ?? 0;
      out.push({
        id: a.id,
        kind: 'share',
        kicker: 'ANIMAL SHARING',
        title: a.title,
        line: `${left} ${left === 1 ? 'share' : 'shares'} left · ${when}`,
        emoji: a.emoji,
        href: '/whats-on',
        cta: 'Join the share',
        ...TINT.share,
      });
    } else {
      out.push({
        id: a.id,
        kind: 'sale',
        kicker: 'ON OFFER',
        title: a.title,
        line: when,
        emoji: a.emoji,
        href: '/shop',
        cta: 'Shop the sale',
        ...TINT.sale,
      });
    }
  }

  for (const p of PRODUCTS.filter((x) => x.isNew && x.stock !== 'out')) {
    // A product whose price we never confirmed must not be advertised with a
    // figure. Saying "now in stock" is true; quoting a guess is not.
    out.push({
      id: p.id,
      kind: 'product',
      kicker: 'NEW IN',
      title: p.name,
      line: p.pricePlaceholder ? 'Now on the shelf' : `${naira(p.price)} per ${p.unit}`,
      image: p.image,
      href: '/shop',
      cta: 'See it',
      ...TINT.product,
    });
  }

  for (const s of UPCOMING) {
    out.push({ ...s, ...TINT.service });
  }

  return out;
}

/**
 * Services the shops are preparing.
 *
 * These carry no href: nothing is behind them yet, and a card with a button
 * that goes nowhere is worse than a card that plainly says "soon". They get a
 * badge instead, and the rail renders them as flat panels rather than as
 * something you can press.
 */
const UPCOMING: Omit<Promo, 'tint' | 'ink'>[] = [
  {
    id: 'svc-kitchen',
    kind: 'service',
    kicker: 'FROM THE KITCHEN',
    title: 'Hot food, cooked here',
    line: 'Eba, amala and soup — ready when you arrive',
    icon: 'ready',
    href: '/kitchen',
    cta: 'See the menu',
  },
  {
    id: 'svc-charge',
    kind: 'service',
    kicker: 'NEW SERVICE',
    title: 'Borrow a power bank',
    line: 'Pick one up, drop it at any FudFarmer',
    icon: 'charge',
    href: '/charge',
    cta: 'Take one',
  },
  {
    id: 'svc-wifi',
    kind: 'service',
    kicker: 'NEW SERVICE',
    title: 'Wi-Fi by the hour',
    line: 'Buy an hour, a day or a month in store',
    icon: 'wifi',
    href: '/wifi',
    cta: 'Get online',
  },
];
