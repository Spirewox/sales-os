/**
 * Nutrition notes for the catalogue.
 *
 * These are general nutrition facts, not health advice, and they are written
 * to be TRUE first and appetising second. Figures are typical values per 100g
 * cooked, which is how this kind of thing is normally quoted — real content
 * varies by cut, feed and cooking method.
 *
 * Deliberately avoided: any claim that a food treats, prevents or cures
 * anything. A shop telling customers what their dinner will do to their heart
 * is both wrong and a liability. Nutrients and cooking, nothing more.
 */

export interface NutritionNote {
  /** Matches Product.sku. */
  sku: string;
  headline: string;
  /** Two or three facts worth knowing. */
  facts: string[];
  /** Approximate protein, grams per 100g cooked. */
  protein?: number;
  /** Something a cook can act on tonight. */
  tip: string;
  /** Goes well with — drives a genuinely useful second purchase. */
  pairsWith?: string[];
}

export const NUTRITION: NutritionNote[] = [
  {
    sku: 'FSH-TTS',
    headline: 'One of the richest omega-3 sources you can buy',
    facts: [
      'Titus (Atlantic mackerel) is an oily fish — around 2.5g of omega-3 per 100g, among the highest of any fish sold in Nigeria.',
      'A strong source of vitamin D and vitamin B12.',
      'Roughly 19g of protein per 100g cooked.',
    ],
    protein: 19,
    tip: 'Grill or roast rather than deep-fry — the oil that makes Titus valuable renders out into the pan when it is fried hard.',
    pairsWith: ['Palm Oil', 'Premium Beef Cuts'],
  },
  {
    sku: 'FSH-HKE',
    headline: 'Lean, mild, and the easiest fish to cook well',
    facts: [
      'A lean white fish — about 18g of protein per 100g with very little fat.',
      'Good source of selenium and vitamin B12.',
      'Mild flavour, so it carries pepper, ginger and garlic without fighting them.',
    ],
    protein: 18,
    tip: 'Hake dries out fast. Take it off the heat the moment the flesh turns opaque and flakes.',
    pairsWith: ['Palm Oil'],
  },
  {
    sku: 'FSH-MLT',
    headline: 'Everyday fish that still brings the good oils',
    facts: [
      'Moderately oily — more omega-3 than white fish, less than Titus.',
      'Around 19g of protein per 100g.',
      'Holds its shape in stews and peppered sauces better than flakier fish.',
    ],
    protein: 19,
    tip: 'Score the sides before grilling so the heat reaches the middle without overcooking the outside.',
  },
  {
    sku: 'TKY-WNG',
    headline: 'More protein per naira than most cuts on the shelf',
    facts: [
      'About 27g of protein per 100g cooked.',
      'Supplies zinc, selenium and several B vitamins.',
      'Most of the fat sits in the skin, so you control it at the pan.',
    ],
    protein: 27,
    tip: 'Parboil with onion, pepper and seasoning first, then finish in the oven — tender inside, crisp outside.',
    pairsWith: ['Palm Oil'],
  },
  {
    sku: 'CHK-WHL',
    headline: 'The one that stretches furthest',
    facts: [
      'Around 27g of protein per 100g cooked.',
      'Good source of vitamin B6 and niacin.',
      'One bird gives you a roast, a stew and a stock — three meals from one buy.',
    ],
    protein: 27,
    tip: 'Keep the carcass. Simmered with onion and pepper for an hour, it makes a stock far better than any cube.',
  },
  {
    sku: 'BEF-PRM',
    headline: 'The iron your body absorbs most easily',
    facts: [
      'Red meat carries heme iron, the form the body takes up far more readily than the iron in plants.',
      'About 26g of protein per 100g, plus zinc and vitamin B12.',
      'Our cuts come without bone, cartilage or ponmo, so you pay for meat only.',
    ],
    protein: 26,
    tip: 'For stew, cut across the grain and brown hard before any liquid goes in. That crust is where the flavour comes from.',
    pairsWith: ['Palm Oil'],
  },
  {
    sku: 'GOT-PRM',
    headline: 'Leaner than beef, and most people do not know it',
    facts: [
      'Goat is notably lean — typically less fat per serving than beef or lamb.',
      'Around 27g of protein per 100g cooked, with good iron and B12.',
      'Farm-raised and cut to order.',
    ],
    protein: 27,
    tip: 'Lean meat punishes rushing. Goat wants low heat and time — an hour or more — or it turns tough.',
    pairsWith: ['Palm Oil'],
  },
  {
    sku: 'OIL-PLM',
    headline: 'Use it for what it does best — and use it sparingly',
    facts: [
      'Red palm oil carries vitamin E and the carotenes that give it its colour.',
      'It is high in saturated fat, so it is a flavour base rather than an everyday frying oil.',
      'Unrefined oil keeps its colour and aroma; overheating destroys both.',
    ],
    tip: 'Bleach it only as far as the recipe needs. Taking it to smoking point burns off the very things that make it worth buying.',
  },
];

export const NUTRITION_BY_SKU: Record<string, NutritionNote> =
  NUTRITION.reduce((a, n) => { a[n.sku] = n; return a; }, {} as Record<string, NutritionNote>);
