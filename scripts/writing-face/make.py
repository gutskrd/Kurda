"""Makes the typewriter's face for the app and, without its casts, for the website: python3 make.py <folder with the TT2020 files>

A worn machine's letters, from TT2020 (Fredrick R. Brennan, SIL Open Font Licence 1.1; its styles E and B from
https://github.com/ctrlcctrlv/TT2020, dist/). Each letter in mobile/src/writing/typeLetters.ts is cast several times, each cast
from another of the source's worn drawings, set a little high or low, leaning, or struck deep, and put on a private code
of its own. Needs fonttools and brotli.
"""
import re
import sys
from math import cos, pi, radians, sin
from pathlib import Path
from random import Random

from fontTools import subset
from fontTools.pens.pointInsidePen import PointInsidePen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / 'mobile/assets/fonts/HevaloType-Regular.ttf'
WEB = ROOT / 'web/public/fonts/HevaloType-Regular.woff2'
NAME = 'HevaloType'

letters = (ROOT / 'mobile/src/writing/typeLetters.ts').read_text(encoding='utf8')
LETTERS = re.search(r"TYPE_LETTERS = '([^']+)'", letters).group(1)
CASTS = int(re.search(r'TYPE_CASTS = (\d+)', letters).group(1))
CODES = int(re.search(r'TYPE_CODES = (0x[0-9a-f]+)', letters).group(1), 16)

# The source's drawing each cast is made from (style, which of its nine), how far it is moved right and up, in
# thousandths of the size, how it leans, in degrees, and how many flecks of paper show through its ink. The third is
# struck deep and the sixth from a drying ribbon: mobile/src/writing/typed.ts inks them dark and pale.
CASTING = [
    ('E', 0, 0, 0, 0.0, 7),
    ('E', 2, 6, 15, 1.3, 9),
    ('B', 1, 0, -7, -0.7, 4),
    ('E', 4, -7, -17, -1.6, 8),
    ('E', 5, 4, 7, 0.8, 10),
    ('E', 7, -4, 24, -0.6, 22),
    ('E', 8, 8, -9, 2.1, 9),
]
# What else a text may hold, cast once.
REST = ''.join(map(chr, range(0x20, 0x7F))) + 'ªº«»¡¿§°·×÷±¹²³¼½¾¢£¥€₺–—‘’‚“”„…•™©®øØ'


def main(source: Path) -> None:
    styles = {s: TTFont(source / f'TT2020Style{s}-Regular.ttf') for s in 'EB'}
    face = styles['E']
    cmap = face.getBestCmap()
    alternates = {s: rotations(f) for s, f in styles.items()}
    glyphs, metrics = face['glyf'], face['hmtx']
    added: dict[int, str] = {}
    missing = [c for c in LETTERS if ord(c) not in cmap]
    if missing:
        raise SystemExit(f'The source has no {"".join(missing)}')
    order = face.getGlyphOrder()
    for at, letter in enumerate(LETTERS):
        base = cmap[ord(letter)]
        for cast in range(CASTS):
            style, which, dx, dy, lean, flecks = CASTING[cast]
            # Letters slip each in their own way, so that no cast is known by its slip.
            turn = Random(f'{letter}{cast}')
            dy, lean = dy * turn.choice((1, 1, -1)), lean * turn.choice((1, -1))
            # The next of the source's nine for each letter, for the same reason.
            which += at
            name = f'{base}.cast{cast}'
            drawing = alternates[style][base][which % len(alternates[style][base])]
            added[CODES + at * CASTS + cast] = name
            glyphs.glyphs[name] = placed(styles[style], drawing, dx, dy, lean, flecks, turn)
            order.append(name)
            metrics[name] = (metrics[base][0], 0)
    face.setGlyphOrder(order)
    for name in added.values():
        glyph = glyphs[name]
        glyph.recalcBounds(glyphs)
        metrics[name] = (metrics[name][0], getattr(glyph, 'xMin', 0))
    for table in face['cmap'].tables:
        if table.isUnicode() and table.format in (4, 12):
            table.cmap.update(added)
    for tag in ('GSUB', 'GPOS', 'GDEF', 'kern', 'DSIG', 'FFTM', 'PfEd', 'TTFA'):
        if tag in face:
            del face[tag]
    options = subset.Options(layout_features=[], name_IDs=['*'], notdef_outline=True, hinting=False, glyph_names=False)
    cut = subset.Subsetter(options)
    cut.populate(unicodes={ord(c) for c in LETTERS + REST if ord(c) in cmap} | set(added))
    cut.subset(face)
    named(face)
    face.save(OUT)
    print(OUT, OUT.stat().st_size // 1024, 'KB', len(face.getGlyphOrder()), 'drawings')

    plain = TTFont(OUT)
    options.flavor = plain.flavor = 'woff2'
    cut = subset.Subsetter(options)
    cut.populate(unicodes=[c for c in plain.getBestCmap() if c not in added])
    cut.subset(plain)
    plain.save(WEB)
    print(WEB, WEB.stat().st_size // 1024, 'KB')


def rotations(face: TTFont) -> dict[str, list[str]]:
    """A letter's nine drawings: the source turns from one to the next as the same row of letters goes on."""
    turns: dict[str, str] = {}
    steps: list[dict[str, str]] = []
    for lookup in face['GSUB'].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, 'ExtSubTable', sub)
            if sub.LookupType == 1 and len(sub.mapping) > 100:
                steps.append(sub.mapping)
    for step in steps:
        for a, b in step.items():
            turns.setdefault(a + '|' + b, b)
    rows: dict[str, list[str]] = {}
    for key in turns:
        a, b = key.split('|')
        rows.setdefault(a, [a]).append(b)
    return {name: rows.get(name, [name]) for name in face.getGlyphOrder()}


def placed(face: TTFont, name: str, dx: float, dy: float, lean: float, flecks: int, turn: Random):
    glyph_set = face.getGlyphSet()
    drawn = DecomposingRecordingPen(glyph_set)
    glyph_set[name].draw(drawn)
    pen = TTGlyphPen(None)
    c, s = cos(radians(lean)), sin(radians(lean))
    # Leans about the middle of a small letter.
    mx, my = glyph_set[name].width / 2, 220
    moved = TransformPen(pen, (c, s, -s, c, mx - c * mx + s * my + dx, my - s * mx - c * my + dy))
    drawn.replay(moved)

    def inked(x: float, y: float) -> bool:
        inside = PointInsidePen(None, (x, y))
        drawn.replay(inside)
        return bool(inside.getResult())

    done = 0
    for _ in range(400):
        if done == flecks:
            break
        x, y, r = turn.uniform(20, 527), turn.uniform(-150, 640), turn.uniform(7, 15)
        # Wholly inside the ink: a hole that crosses its edge would be drawn as a blot outside it.
        if not all(inked(x + r * 1.5 * cos(a * pi / 3), y + r * 1.5 * sin(a * pi / 3)) for a in range(6)):
            continue
        done += 1
        corners = [(x + r * turn.uniform(0.7, 1.4) * cos(a * pi / 2.5), y + r * turn.uniform(0.7, 1.4) * sin(a * pi / 2.5)) for a in range(5)]
        moved.moveTo(corners[0])
        for corner in corners[1:]:
            moved.lineTo(corner)
        moved.closePath()
    return pen.glyph()


def named(face: TTFont) -> None:
    keep = {0, 13, 14}
    table = face['name']
    table.names = [n for n in table.names if n.nameID in keep and n.platformID == 3]
    for id_, text in {1: 'Hevalo Type', 2: 'Regular', 3: f'{NAME}-Regular 1.0', 4: 'Hevalo Type', 5: 'Version 1.0', 6: f'{NAME}-Regular'}.items():
        table.setName(text, id_, 3, 1, 0x409)


main(Path(sys.argv[1]))
