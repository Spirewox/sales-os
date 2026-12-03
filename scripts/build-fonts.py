#!/usr/bin/env python3
"""
Build the app's Geist fonts, with the naira sign added.

Geist ships no U+20A6. Checked against the cmap of the full family, not
guessed: it maps 728 codepoints including the pound, euro and rupee signs,
but not the naira. Geist Mono does not have it either.

On the web that was fixable with a @font-face scoped to `unicode-range`,
because CSS falls back per glyph. React Native does not: a Text node has one
fontFamily, and a missing glyph drops to whatever the OS picks — San
Francisco on iOS, Roboto on Android. Since every price, balance and debt in
this app opens with the naira sign, that would mean one character in a
different typeface on every screen.

So the glyph goes INTO the font. Each weight is instanced from the Geist
variable font, a naira glyph is built from that instance's own N plus two
bars drawn to its own stem weight, and the result is saved as a normal static
TTF that React Native loads like any other.

Proportions come from Red Rose, which this app used for headings before the
switch to Geist and which draws a correct two-bar naira. Measured, not
eyeballed:

    bar thickness  = 0.795 x the H crossbar thickness   (70 / 88)
    bar centres    = 0.392 and 0.608 of cap height      (235, 365 / 600)
    side overhang  = 0.115 of cap height                (Red Rose .133, Jakarta .107)

Run manually; output is committed. Needs fonttools + brotli, which are NOT
project dependencies:

    python3 -m venv /tmp/ftenv && /tmp/ftenv/bin/pip install fonttools brotli
    /tmp/ftenv/bin/python scripts/build-fonts.py

Source: Geist variable, latin subset, from Google Fonts
https://fonts.googleapis.com/css2?family=Geist:wght@100..900
"""

import os
import sys
import urllib.request
from copy import deepcopy

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import ttProgram
from fontTools.varLib import instancer

# React Native resolves a font by family NAME, not by numeric weight, so each
# weight ships as its own family and the theme names them explicitly.
WEIGHTS = {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold'}

BAR_THICKNESS_RATIO = 0.795
BAR_CENTRES = (0.392, 0.608)
SIDE_OVERHANG = 0.115

HERE = os.path.dirname(__file__)
OUT_DIR = os.path.join(HERE, '..', 'assets', 'fonts')
CACHE = os.path.join(HERE, '.cache')
GEIST_CSS = 'https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap'
MONO_CSS = 'https://fonts.googleapis.com/css2?family=Geist+Mono:wght@100..900&display=swap'
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')


def fetch_variable(css_url, cache_name):
    """Grab the latin variable woff2 Google serves to modern browsers."""
    path = os.path.join(CACHE, cache_name)
    if os.path.exists(path):
        return path
    req = urllib.request.Request(css_url, headers={'User-Agent': UA})
    css = urllib.request.urlopen(req).read().decode()
    block = css.split('/* latin */')[1]
    url = block.split('url(')[1].split(')')[0]
    os.makedirs(CACHE, exist_ok=True)
    urllib.request.urlretrieve(url, path)
    return path


def crossbar_thickness(font, cap):
    """Thickness of H's crossbar.

    Not a scanline: Geist chamfers the junction where the bar meets each stem,
    so a scanline reports only the short fully-joined band in the middle — 16
    units at Regular, which would be a hairline. The four y-coordinates
    nearest the middle are the bar's two edges plus the two chamfer corners,
    so the outer pair is the true thickness.
    """
    glyf = font['glyf']
    g = glyf['H']
    g.expand(glyf)
    ys = sorted({p[1] for p in g.coordinates})
    near = sorted(sorted(ys, key=lambda y: abs(y - cap / 2))[:4])
    return max(near) - min(near)


def first_contour_clockwise(coords, end):
    """Signed area of the first contour, so the bars can match its winding.

    TrueType fills by non-zero winding. Bars wound against the N would punch
    holes through it wherever they overlap the stems instead of filling.
    """
    pts = [coords[i] for i in range(0, end + 1)]
    area = 0.0
    for i in range(len(pts)):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % len(pts)]
        area += x0 * y1 - x1 * y0
    return area < 0


def add_naira(font):
    """Add a U+20A6 glyph built from this instance's own N."""
    cap = font['OS/2'].sCapHeight
    thickness = round(crossbar_thickness(font, cap) * BAR_THICKNESS_RATIO)
    pad = round(cap * SIDE_OVERHANG)

    glyf = font['glyf']
    n = glyf['N']
    n.expand(glyf)
    adv, _lsb = font['hmtx']['N']
    x_min = min(p[0] for p in n.coordinates)
    x_max = max(p[0] for p in n.coordinates)

    naira = deepcopy(n)
    # Clear the N's hinting rather than inherit it. Those instructions address
    # a specific point count and this glyph is about to grow four contours, so
    # keeping them makes the rasteriser do something undefined at small sizes.
    # It has to be an EMPTY program, not a missing one: compile() reads
    # .program unconditionally.
    naira.program = ttProgram.Program()
    naira.program.fromBytecode(b'')

    # Shift the N right to open a margin the bars can overhang into.
    for i in range(len(naira.coordinates)):
        naira.coordinates[i] = (naira.coordinates[i][0] + pad, naira.coordinates[i][1])

    clockwise = first_contour_clockwise(naira.coordinates, naira.endPtsOfContours[0])

    left = x_min
    right = x_max + 2 * pad
    for centre in BAR_CENTRES:
        bottom = round(cap * centre - thickness / 2)
        top = bottom + thickness
        rect = [(left, bottom), (right, bottom), (right, top), (left, top)]
        if clockwise:
            rect.reverse()
        for pt in rect:
            naira.coordinates.append(pt)
            naira.flags.append(1)  # on-curve; the bars are straight lines
        naira.endPtsOfContours.append(len(naira.coordinates) - 1)
    naira.numberOfContours = len(naira.endPtsOfContours)
    naira.recalcBounds(glyf)

    # The glyf table keeps its own glyph order alongside the font's, and
    # saving asserts the two are the same length. Assigning into glyf only
    # touches its dict, so both lists have to be extended by hand.
    order = list(font.getGlyphOrder())
    if 'uni20A6' not in order:
        order.append('uni20A6')
    font.setGlyphOrder(order)
    glyf['uni20A6'] = naira
    glyf.glyphOrder = order
    font['hmtx']['uni20A6'] = (adv + 2 * pad, naira.xMin)
    for table in font['cmap'].tables:
        table.cmap[0x20A6] = 'uni20A6'
    return thickness, pad, cap


def build(src, weight, suffix, family, out_dir, naira=True):
    # recalcTimestamp=False, or save() stamps head.modified with the current
    # time and every rebuild emits different bytes for identical outlines.
    font = TTFont(src, recalcTimestamp=False)
    instancer.instantiateVariableFont(font, {'wght': weight}, inplace=True)

    info = None
    if naira:
        info = add_naira(font)

    name = font['name']
    full = f'{family}-{suffix}'
    for nid, value in [(1, f'{family} {suffix}'), (2, 'Regular'),
                       (4, f'{family} {suffix}'), (6, full)]:
        name.setName(value, nid, 3, 1, 0x409)
        name.setName(value, nid, 1, 0, 0)
    font['OS/2'].usWeightClass = weight
    font['head'].created = font['head'].modified = 3786825600  # 2024-01-01

    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f'{full}.ttf')
    font.save(path)
    return path, os.path.getsize(path), info


def main():
    sans = fetch_variable(GEIST_CSS, 'geist-var-latin.woff2')
    mono = fetch_variable(MONO_CSS, 'geist-mono-var-latin.woff2')

    print('Geist (naira added):')
    for w, suffix in WEIGHTS.items():
        path, size, (thick, pad, cap) = build(sans, w, suffix, 'Geist', OUT_DIR)
        print(f'  {os.path.basename(path):<22} {size//1024:>4}KB   '
              f'bar {thick} ({thick/cap:.3f} cap)  overhang {pad}')

    # Mono carries account numbers, references and the OTP — no currency, so
    # it needs no naira and stays stock.
    print('Geist Mono (stock):')
    for w, suffix in {400: 'Regular', 700: 'Bold'}.items():
        path, size, _ = build(mono, w, suffix, 'GeistMono', OUT_DIR, naira=False)
        print(f'  {os.path.basename(path):<22} {size//1024:>4}KB')

    # A font that silently lost its naira would be worse than no script.
    for w, suffix in WEIGHTS.items():
        f = TTFont(os.path.join(OUT_DIR, f'Geist-{suffix}.ttf'))
        assert 0x20A6 in f.getBestCmap(), f'Geist-{suffix} has no naira'
    print('\nVerified: every Geist weight maps U+20A6.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
