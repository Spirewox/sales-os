/**
 * FudFarmer Go — design tokens.
 *
 * Ported from the web app's globals.css so the two don't drift while both
 * exist. The reasoning behind the values is worth keeping:
 *
 *   The app must NOT feel like the CRM or the POS. Those are tools — grey
 *   surfaces, dense caps labels, system font. This is a shopfront: deep
 *   forest green rather than supermarket green, generous radii and air.
 *
 * The ground was a warm cream (#faf7f0) and is now white. Two things had
 * already moved under that decision: cards became outline-led rather than
 * shadowed, so they no longer need a tinted ground to separate from, and
 * every ink in the palette tests BETTER on white than it did on cream
 * (inkFaint goes 4.51 to 4.83, brand 4.65 to 5.15).
 *
 * What stops it going clinical is that the neutrals are still warm — every
 * grey below is biased R > G > B, so the recessed fills, the hairlines and
 * the disabled states carry the warmth the ground used to. White page,
 * warm furniture.
 */

import { Platform } from 'react-native';

export const color = {
  /* Ground & surfaces. White page; every neutral under it stays warm. */
  bg: '#ffffff',
  surface: '#ffffff',
  /* Recessed fills: sheet fields, steppers, chips. Lightened from #f4efe4,
   * which was both too yellow and too dark on white — 10pt inkFaint caps on
   * it measured 4.21:1, under AA. This is 4.51:1. */
  surface2: '#f8f7f4',
  /* Disabled fills. inkDim on it is 4.54:1. */
  sand: '#e9e7e1',
  /* The hairline now carries every card on its own, so it is firmer than the
   * old #e9e1d1: 1.40:1 against white rather than 1.30:1. Still a hairline,
   * not a rule. */
  line: '#dcdad3',

  /* Ink — warm near-black, never pure #000 */
  ink: '#1a1c16',
  inkDim: '#6d675a',
  /* Darkened from #a39c8c, which was 2.55:1 against the cream ground. Every
   * 10pt caps label in the app uses this, so it was the single widest
   * accessibility failure in the palette. 4.51:1 on cream, 4.83:1 on white. */
  inkFaint: '#797161',

  /**
   * Brand — matched to the fudfarmer.com wordmark, which samples #008d36.
   * Nudged two shades darker: white text on the exact logo green is 4.32:1,
   * under the 4.5 AA threshold, and these green panels carry 10px white
   * labels. #008733 is 4.65:1 and visually identical to the logo.
   */
  /* Nudged from #008733 to clear AA for small green text on the green wash
   * (4.08:1 before). Still the logo green to the eye, and white text on it
   * improves from 4.65:1 to 5.15:1 as a side effect. */
  brand: '#007f30',
  brandBright: '#00a841',
  brandInk: '#ffffff',
  brandWash: '#e7f3ea',

  /* Warm accents, for appetite */
  amber: '#dc9a2e',
  amberWash: '#fcf3e2',
  /* 3.88:1 on its own wash before; past-due figures are the last thing that
   * should be hard to read. Now 4.50:1. */
  clay: '#b05239',
  clayWash: '#fbeee9',

  warn: '#b45309',
  danger: '#c62f2f',
} as const;

/**
 * Corners.
 *
 * Rectangles are 4. Cards were 22, tiles 16 and chips 14 — a soft, rounded
 * shopfront — and the whole set came down together on purpose: a card at 4
 * with a 16pt tile nested inside it has an inner corner rounder than its
 * container, which reads as a mistake rather than a style.
 *
 * `pill` stays full. That is the documented exception and the only one:
 * buttons and status chips are pills, everything rectangular is 4, and a
 * reader can tell which from the shape alone.
 *
 * `sheet` is the two big structural curves — a bottom sheet's top edge and
 * the green header's bottom edge. They were 28 and 26, and a lone 26pt
 * sweep in an app where everything else is 4 reads as something nobody got
 * round to rather than as emphasis. It is its own token because those two
 * are a brand shape and may want to move independently later.
 */
export const radius = { card: 4, pill: 999, tile: 4, chip: 4, sheet: 4 } as const;

/** 8-point grid. Every value divisible by 4; xl was 22, which was not. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/**
 * Tabular figures, for any number that CHANGES in place.
 *
 * Geist's default figures are proportional, so a wallet balance going from
 * ₦0 to ₦50,000, a basket total recalculating, or a countdown ticking all
 * shift sideways on every update. That reads as a glitch. Tabular figures
 * are the same width, so the number changes without the layout moving.
 *
 * Not applied to static numbers: proportional figures are better spaced and
 * a shelf price that never changes has nothing to jitter against.
 */
export const numeric = { fontVariant: ['tabular-nums'] as const };

/**
 * Font families, not weights.
 *
 * React Native resolves a font by family name; `fontWeight` on a custom font
 * is unreliable across platforms and silently synthesises on Android. So each
 * weight is registered as its own family and referenced by name.
 *
 * These files are built by scripts/build-fonts.py, not downloaded from Google
 * — stock Geist has no naira sign, and every price in this app starts with
 * one. See that script for the whole story.
 */
export const font = {
  regular: 'Geist-Regular',
  medium: 'Geist-Medium',
  semibold: 'Geist-SemiBold',
  bold: 'Geist-Bold',
  extrabold: 'Geist-ExtraBold',
  mono: 'GeistMono-Regular',
  monoBold: 'GeistMono-Bold',
} as const;

/**
 * Warm-tinted shadows. A neutral grey shadow on a cream ground reads dirty.
 *
 * Android gets `elevation`, which can't take a colour, so it renders a touch
 * harder than iOS. Compensated by keeping Android elevations low rather than
 * matching the iOS blur radius.
 */
export const shadow = {
  /**
   * Cards are OUTLINED, not shadowed.
   *
   * A drop shadow on every card gave a screen of eight of them a soft grey
   * haze and no edges — things floated without ever quite separating. A
   * hairline does the separating, so the surface can stay flat and the only
   * things that lift off the page are the ones that genuinely sit above it:
   * sheets, the tab bar, and the two hero cards, which keep `lift`.
   *
   * The whisper of shadow that remains used to be what kept a white card from
   * dissolving into the cream. On a white ground it cannot do that — the
   * border is the only thing separating card from page, which is why the
   * border got firmer when the ground went white. The shadow stays because it
   * still softens the edge on iOS, and it is doing a much smaller job.
   *
   * The border is part of the token on purpose: fifteen files spread this,
   * and a card treatment that has to be remembered in fifteen places is a
   * card treatment that will be wrong in three of them.
   */
  card: {
    borderWidth: 1,
    borderColor: color.line,
    ...Platform.select({
      ios: {
        shadowColor: '#1a1c16',
        shadowOpacity: 0.035,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 0 },
      default: {},
    }),
  },
  lift: Platform.select({
    ios: {
      shadowColor: '#1a1c16',
      shadowOpacity: 0.16,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 10 },
    },
    android: { elevation: 5 },
    default: {},
  }),
  bar: Platform.select({
    ios: {
      shadowColor: '#1a1c16',
      shadowOpacity: 0.22,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
    },
    android: { elevation: 10 },
    default: {},
  }),
} as const;

/**
 * Type scale: seven steps, and nothing off it.
 *
 * This started as 20 distinct sizes including half-points (10.5, 11.5, 12.5,
 * 13.5, 14.5, 15.5), which is not a scale, it is improvisation. Seven steps
 * is enough to build every screen in the app and few enough that two
 * elements of the same importance actually match.
 *
 * Headings use tight tracking because Geist's default spacing is set for
 * text sizes and reads loose above about 24px.
 */
/**
 * The type scale.
 *
 * There were twenty-one sizes, six of them inside a 5px band — 11, 12, 13,
 * 14, 15, 16 — which is not a hierarchy, it is noise. Two things the same
 * size look the same; two things 1px apart look like a mistake. The scale
 * below is nine steps and every one has a job:
 *
 *   10  all-caps micro labels (needs weight and tracking to read)
 *   11  metadata — dates, units, counts, fine print
 *   13  secondary body — blurbs, captions, option subtitles
 *   15  body and most control labels
 *   18  section headings
 *   20  a card's own title
 *   24  screen titles
 *   28  a figure that is the point of the screen
 *   36  a hero number
 *
 * Steps widen as they climb, which is what keeps the small end legible and
 * the large end dramatic.
 */
export const size = {
  label: 10,
  meta: 11,
  caption: 13,
  body: 15,
  heading: 18,
  title: 20,
  screen: 24,
  figure: 28,
  hero: 36,
} as const;

export const type = {
  display: { fontFamily: font.extrabold, fontSize: size.figure, letterSpacing: -0.9 },
  h1: { fontFamily: font.extrabold, fontSize: size.screen, letterSpacing: -0.7 },
  h2: { fontFamily: font.bold, fontSize: size.heading, letterSpacing: -0.35 },
  body: { fontFamily: font.regular, fontSize: size.body },
  bodyStrong: { fontFamily: font.semibold, fontSize: size.body },
  small: { fontFamily: font.medium, fontSize: size.caption },
  /** All-caps micro labels. Always paired with inkFaint or an on-brand white. */
  label: { fontFamily: font.extrabold, fontSize: size.label, letterSpacing: 1.4 },
} as const;

export const naira = (n: number): string => `₦${n.toLocaleString()}`;

/**
 * The floating tab bar's own geometry, and the room anything rising from the
 * bottom of the screen has to leave for it.
 *
 * The bar is absolutely positioned and paints over modal content, so a sheet
 * whose button sits in the last 96pt is a button with a tab bar across it.
 * Three sheets already had their own guess at this number; one constant means
 * they cannot disagree, and moving the bar moves them all.
 */
export const tabBar = { height: 62, inset: 10 } as const;

export const clearsTabBar = (insetBottom: number): number =>
  Math.max(insetBottom, tabBar.inset) + tabBar.height + space.md;
