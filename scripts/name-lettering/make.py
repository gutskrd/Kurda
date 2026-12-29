"""Draws Hevalo's name in its own lettering: python3 make.py <Fraunces, the variable font with all its axes, .ttf or .woff2>

The heaviest, softest cut of Fraunces (The Fraunces Project Authors, SIL Open Font Licence 1.1). Writes the name's letters as a
font of their own for the phone app, where the name also stands inside a line of text, and as outlines for everything else
(shared/src/brand/hevalo.ts): emails, the website, the console and pictures. Needs fonttools, brotli and uharfbuzz.
"""
import io
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'mobile/assets/fonts/HevaloName-Black.ttf'
OUTLINES = ROOT / 'shared/src/brand/hevalo.ts'
CUT = {'wght': 900, 'opsz': 144, 'SOFT': 100, 'WONK': 0}
# The name, its plus, and the marks that keep it reading from the left in Arabic script, which show nothing.
LETTERS = 'Hevalo+ '
MARKS = [0x200E, 0x200F, 0x2066, 0x2067, 0x2068, 0x2069]
# How far a line of it reaches over and under its foot, in shares of its size: as the app's own face, so a line keeps its height.
ABOVE, BELOW = 0.95, 0.25


def cut(source: str) -> TTFont:
    font = instancer.instantiateVariableFont(TTFont(source), CUT)
    font.flavor = None
    return font


def phone_font(font: TTFont) -> None:
    space = font.getBestCmap()[0x20]
    for table in font['cmap'].tables:
        for mark in MARKS:
            table.cmap[mark] = 'mark'
    font.setGlyphOrder([*font.getGlyphOrder(), 'mark'])
    font['glyf']['mark'] = font['glyf'][space]
    font['hmtx']['mark'] = (0, 0)
    options = subset.Options(layout_features=['kern'], name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14], notdef_outline=True, hinting=False)
    only = subset.Subsetter(options)
    only.populate(unicodes=[*map(ord, LETTERS), *MARKS])
    only.subset(font)
    for entry in font['name'].names:
        if entry.nameID in (1, 3, 4, 6):
            entry.string = 'HevaloName-Black' if entry.nameID == 6 else 'HevaloName'
    em = font['head'].unitsPerEm
    font['hhea'].ascent = font['OS/2'].sTypoAscender = font['OS/2'].usWinAscent = round(ABOVE * em)
    font['hhea'].descent = font['OS/2'].sTypoDescender = -round(BELOW * em)
    font['OS/2'].usWinDescent = round(BELOW * em)
    font['hhea'].lineGap = font['OS/2'].sTypoLineGap = 0
    font.save(FONT)
    print(f'{FONT.name} {FONT.stat().st_size / 1024:.1f} kB')


def outline(font: TTFont, word: str) -> str:
    """The word set as its letters stand together, a capital 100 units tall."""
    data = io.BytesIO()
    font.save(data)
    shaper = hb.Font(hb.Face(data.getvalue()))
    line = hb.Buffer()
    line.add_str(word)
    line.guess_segment_properties()
    hb.shape(shaper, line, {'kern': True})
    glyphs, names, scale = font.getGlyphSet(), font.getGlyphOrder(), 100 / font['OS/2'].sCapHeight
    placed, x, bounds = [], 0, BoundsPen(glyphs)
    for glyph, at in zip(line.glyph_infos, line.glyph_positions):
        placed.append((names[glyph.codepoint], x + at.x_offset))
        glyphs[placed[-1][0]].draw(TransformPen(bounds, (1, 0, 0, 1, placed[-1][1], 0)))
        x += at.x_advance
    left, foot, right, top = bounds.bounds
    path = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.removesuffix('.0'))
    for name, at in placed:
        glyphs[name].draw(TransformPen(path, (scale, 0, 0, -scale, (at - left) * scale, top * scale)))
    return f"{{\n  width: {(right - left) * scale:.1f},\n  height: {(top - foot) * scale:.1f},\n  path: '{path.getCommands()}',\n}}"


HEADER = '''/**
 * Hevalo's name in its own lettering, wherever it stands as a name of its own: beside the mark, over a page, on a card. In a
 * sentence it is written like any other word. Drawn by scripts/name-lettering/make.py, with where the letters come from; the
 * phone app sets the same letters as a font (mobile/src/theme/HevaloName.tsx). It stays out of the package's index, so that
 * the phone does not carry it twice.
 *
 * A capital is 100 units tall. `HEVALO_PLUS_LETTERING` is the same with its plus, for the membership.
 */
export interface Lettering {
  /** the letters' outlines, one path */
  path: string;
  width: number;
  height: number;
}
'''


if __name__ == '__main__':
    letters = cut(sys.argv[1])
    OUTLINES.write_text(
        f"{HEADER}\nexport const HEVALO_LETTERING: Lettering = {outline(letters, 'Hevalo')};\n\nexport const HEVALO_PLUS_LETTERING: Lettering = {outline(letters, 'Hevalo+')};\n",
        encoding='utf8',
    )
    phone_font(letters)
